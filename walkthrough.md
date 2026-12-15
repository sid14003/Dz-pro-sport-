# Audit & Overhaul Walkthrough

## Security Summary

- **Telegram Authentication & Session Secrets**: Removed the static `'local'` fallback secret used for Telegram session signing and replaced it with a per-process 256-bit cryptographically random secret when environment tokens are unset. Bounded Telegram profile string lengths and validated numeric Telegram user IDs before constructing sessions.
- **Fail-Closed Webhook Verification**: Hardened `POST /api/auth/telegram/webhook` to reject incoming requests with HTTP `403` whenever `TELEGRAM_WEBHOOK_SECRET` is missing or mismatched.
- **Scoped Request Limits & Strict CORS**: Tightened the global JSON parser from `25mb` to `1mb` while scoping `25mb` strictly to multimodal AI analysis and file-import endpoints (`/api/ai/analyze-multimodal`, `/api/ai/chat`, `/api/import/parse-file`). Configured CORS checks to disallow wildcard `'*'` origin reflection and emit `Vary: Origin`.
- **Image Proxy Sandboxing**: Added `Content-Security-Policy: default-src 'none'; style-src 'none'; script-src 'none'; sandbox` response headers to `/api/proxy-image` so proxied remote images cannot execute scripts or styles if opened directly.
- **Hardened Firestore Access & Data Integrity**:
  - Enforced immutable `createdAt` timestamps on `app_installs/{deviceId}` documents and updated client install tracking to issue field updates rather than overwriting creation timestamps.
  - Split `chat_meta/{metaId}` create and update rules with monotonic `messageCount` bounds and `'general'` metadata locking.
  - Bounded `chat_groups/{groupId}` member join/leave `memberCount` changes to `±1` deltas for non-admins/non-founders.
  - Restricted `chat_groups/{groupId}/members/{userId}` listing and `chat_user_alerts/{alertId}` creation to authorized members, owners, group founders, or verified admins.
  - Replaced silent permission-error swallows on verified Firestore catalog, favorites, news, notifications, and audit-log writes with structured `handleFirestoreError` propagation.

## PoC Verification

- **Automated Test Suite (`npx tsx --test tests/*.test.ts`)**: All **125** unit and integration tests across **25** suites passed (`0` failures), including new security and storage compaction regression tests in `tests/auditOverhaul.test.ts` verifying:
  - Ephemeral Telegram session token signing without static fallback exposure.
  - Fail-closed HTTP `403` behavior on `/api/auth/telegram/webhook` when the secret is absent or wrong.
  - Origin-specific CORS reflection and omission on unauthorized origins.
  - Rejection of oversized (`>1mb`) JSON payloads on standard routes while preserving large-payload support on `/api/import/parse-file`.
  - Real-time compilation and invalidation of `server/moderationEngine.ts` blocked-word matchers.
  - Cloud catalog payload reduction from `>2.1 MB` to `<730 KB` (well beneath Firestore's `1 MiB` document limit) with deterministic client SVG restoration intact.
- **Security Rules Linting (`npx eslint firestore.rules`)**: Exited cleanly with `0` warnings and `0` errors.
- **Build & TypeScript Verification (`compile_applet` & `lint_applet`)**: Both `npm run build` and `tsc --noEmit` completed with zero errors.

## Performance, Architecture & UX Overhaul

- **Firestore Document Safety (`src/utils/catalogSerializer.ts`)**: Eliminated a silent cloud-sync failure where the full catalog exceeded Firestore's `1 MiB` limit (`2,125 KB` -> `712 KB`) by stripping regenerable inline SVG placeholders before cloud upload and compacting empty metadata or archived (`>90d`) match telemetry when approaching capacity.
- **Server Performance (`server/moderationEngine.ts`, `server.ts`)**: Cached compiled moderation word regexes across hot message paths with policy-update invalidation, added a 12-hour bounded cache (`60` entries) on `/api/ai/translate`, and switched Firebase Firestore transport to `experimentalAutoDetectLongPolling: true`.
- **Client Memory, Polling & Splash Boot (`src/App.tsx`, `SupportersChatModal.tsx`, `MatchesView.tsx`, `MatchDetailsModal.tsx`, `AuthAndProfileDrawer.tsx`)**:
  - Switched the initial splash overlay to session-aware fast timing (`~950ms` max, skipped on repeat opens within the session) and bounded `localStorage` caches for `publicUsers`, `predictions`, and `snapshots`.
  - Added `AbortController` cleanup to background match-enrichment fetches, paused chat/live polling while `document.hidden` is true, added `Escape` key dismissal across modals (`TeamDetailsModal`, `MatchDetailsModal`, `NewsView`, `AuthAndProfileDrawer`, `SupportersChatModal`), replaced raw `innerHTML` clearing with `replaceChildren()`, and added lazy/async image decoding to crests and news photos.
- **Mobile Ergonomics (`StandingsView.tsx`, `MatchesView.tsx`, `NewsView.tsx`, `FavoritesView.tsx`, `TeamLogo.tsx`)**: Upgraded cramped mobile icon buttons, tab toggles, and comment action controls to comfortable touch target sizes (`>= 36px–38px`) and unified fallback crest typography to `IBM Plex Sans Arabic` / `Plus Jakarta Sans`.
