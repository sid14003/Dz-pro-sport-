import express from 'express';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Type } from '@google/genai';
import {
  assertSafePublicUrl,
  compareAiProviders,
  extractCompetitionBatchWithGoogleGrounding,
  extractJsonFromAiText,
  extractTournamentWithGoogleGrounding,
  generateWithConfiguredAi,
  getAiProvidersPublicStatus,
  getAiUsageMetrics,
  getGeminiClient,
  pruneAiProviderCaches,
  safeFetchExternalUrl,
  testAiProviderConnection,
  updateServerAiPolicy,
  type ServerAiProviderId,
} from './server/aiProviders.ts';
import {
  evaluateMessageModeration,
  getServerModerationPolicy,
  listModerationIncidents,
  pruneModerationCaches,
  resolveModerationIncident,
  updateServerModerationPolicy,
  type ServerModerationPolicy,
} from './server/moderationEngine.ts';
import {
  buildMonthlyTeamInviteBatch,
  evaluateMessageRetentionCleanup,
  generateSixDigitInviteCode,
  verifyInviteCodeAttempt,
  type ServerInviteCodeState,
} from './server/chatEngine.ts';
import {
  authenticateTelegramPassword,
  checkTelegramCodeVerification,
  checkTelegramOtpDelivery,
  createTelegramCodeChallenge,
  createTelegramSessionToken,
  getTelegramBotCreds,
  isValidTelegramBotUsername,
  listTelegramUsersPublic,
  pruneTelegramBotState,
  recordTelegramBotMessage,
  recordVerifiedTelegramUser,
  requestTelegramFourDigitOtp,
  resolveTelegramBotCredsAsync,
  setTelegramUserPassword,
  verifyTelegramFourDigitOtp,
  verifyTelegramSessionToken,
} from './server/telegramBot.ts';
import {
  annotateDuplicatesAndValidate,
  parseDocumentBuffer,
} from './server/documentImporter.ts';
import {
  LIRF_GROUP_MAPPINGS,
  browseLirfCalendar,
  syncLirfInterRegions,
} from './server/lirf.ts';
import {
  MULTI_PROVIDER_BY_ID,
  browseMultiProvider,
  extractSportsPostWithOptionalAi,
  getProviderCatalogPublic,
  pruneMultiProviderCaches,
  syncMultiProviderSources,
  type MultiProviderSourceId,
} from './server/providers/index.ts';
import {
  fetchFootballDataCompetitionScorers,
  fetchFootballDataMatchDetails,
  getFootballDataPublicStatus,
  pruneFootballDataCaches,
  syncAllFootballDataOverview,
  syncDailyResultsBulk,
  syncSingleFootballDataCompetition,
} from './server/footballData.ts';
import {
  fetchOddsApiSportsCatalog,
  getOddsApiPublicStatus,
  pruneOddsApiCaches,
  syncOddsApiScoresBatch,
} from './server/oddsApi.ts';
import { findAndEnrichMatchViaEspn, pruneEspnCaches } from './server/espnEnrichment.ts';
import {
  createRateLimiter,
  deleteSupabaseAuthUserByAdmin,
  getBoundSupabaseConfig,
  getPublicSupabaseConfigStatus,
  getServerDiagnostics,
  normalizeServerSupabasePair,
  recordServerAuditEvent,
  recordServerError,
  resolveSupabaseUidByEmail,
  saveRuntimeSupabaseConfig,
  timingSafeCompare,
  toSafeApiError,
  verifyCallerAccess,
  verifySupabaseUserToken,
} from './server/security.ts';
import { createResponseCompressionMiddleware } from './server/httpCompression.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createDzSportApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(createResponseCompressionMiddleware());
  const standardJsonParser = express.json({ limit: '1mb' });
  const largeJsonParser = express.json({ limit: '25mb' });
  const LARGE_PAYLOAD_ROUTES = new Set([
    '/api/ai/analyze-multimodal',
    '/api/ai/chat',
    '/api/import/parse-file',
  ]);
  app.use((req, res, next) => {
    if (LARGE_PAYLOAD_ROUTES.has(req.path)) {
      return largeJsonParser(req, res, next);
    }
    return standardJsonParser(req, res, next);
  });

  // Baseline security headers & explicit CORS allowlist (never reflect arbitrary origins via '*')
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');

    const origin = req.headers.origin;
    const allowedList = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter((s) => Boolean(s) && s !== '*');
    const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (appUrl) allowedList.push(appUrl);

    if (origin && allowedList.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.append('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });

  // Route-scoped rate limiters
  const aiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 45, keyPrefix: 'ai' });
  const translateRateLimiter = createRateLimiter({ windowMs: 60_000, max: 25, keyPrefix: 'translate' });
  const importRateLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'import' });
  const adminRateLimiter = createRateLimiter({ windowMs: 60_000, max: 60, keyPrefix: 'admin' });
  const telegramRateLimiter = createRateLimiter({ windowMs: 60_000, max: 35, keyPrefix: 'tg' });
  const proxyRateLimiter = createRateLimiter({ windowMs: 60_000, max: 80, keyPrefix: 'proxy' });
  const chatRateLimiter = createRateLimiter({ windowMs: 60_000, max: 90, keyPrefix: 'chat' });
  const footballDataRateLimiter = createRateLimiter({ windowMs: 60_000, max: 120, keyPrefix: 'fd' });
  const oddsApiRateLimiter = createRateLimiter({ windowMs: 60_000, max: 60, keyPrefix: 'odds' });

  app.use('/api/ai', aiRateLimiter);
  app.use('/api/import', importRateLimiter);
  app.use('/api/admin', adminRateLimiter);
  app.use('/api/auth/telegram', telegramRateLimiter);
  app.use('/api/chat', chatRateLimiter);
  app.use('/api/football-data', footballDataRateLimiter);
  app.use('/api/odds-api', oddsApiRateLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', appUrl: (process.env.APP_URL || '').trim() || null });
  });

  app.get('/api/providers/status', async (_req, res) => {
    const ai = getAiProvidersPublicStatus();
    const tg = await resolveTelegramBotCredsAsync();
    const footballData = getFootballDataPublicStatus();
    const oddsApi = getOddsApiPublicStatus();
    const safeBotUsername = isValidTelegramBotUsername(tg.botUsername) ? tg.botUsername : null;
    res.json({
      ai,
      footballData,
      oddsApi,
      telegram: {
        configured: Boolean(tg.configured && safeBotUsername),
        botUsername: safeBotUsername,
      },
      domain: {
        appUrl: (process.env.APP_URL || '').trim() || null,
      },
    });
  });

  app.get('/api/proxy-image', proxyRateLimiter, async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || (!rawUrl.startsWith('https://') && !rawUrl.startsWith('http://'))) {
      return res.status(400).json({ error: 'Valid http(s) url is required.' });
    }
    try {
      const { response: upstream } = await safeFetchExternalUrl(rawUrl, {
        timeoutMs: 8000,
        headers: {
          'User-Agent': 'DZSPORT/1.1.1 (https://dzsport.dz)',
          Accept: 'image/*,*/*;q=0.8',
        },
      });

      if (!upstream || !upstream.ok) {
        const status = upstream?.status ?? 502;
        return res
          .status(status === 403 || status >= 500 ? 422 : status)
          .json({ error: 'Failed to fetch image.' });
      }
      const contentType = upstream.headers.get('content-type') || 'image/png';
      if (!contentType.startsWith('image/')) {
        return res.status(415).json({ error: 'Upstream URL is not an image.' });
      }
      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > 6 * 1024 * 1024) {
        return res.status(413).json({ error: 'Image too large.' });
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'none'; script-src 'none'; sandbox");
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(Buffer.from(arrayBuffer));
    } catch (err) {
      const msg = toSafeApiError(err, 'Image proxy failed.');
      const status = /blocked|invalid|private|dns/i.test(msg) ? 400 : 422;
      return res.status(status).json({ error: msg });
    }
  });

async function fetchWikipediaThumb(title: string, wikiLang = 'en'): Promise<string | undefined> {
  const clean = title.trim();
  if (clean.length < 2) return undefined;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const apiUrl = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      clean
    )}&redirects=1&prop=pageimages&pithumbsize=240&format=json`;
    const res = await fetch(apiUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'DZSPORT/1.1.1' },
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        query?: { pages?: Record<string, { thumbnail?: { source?: string } }> };
      };
      const pages = data?.query?.pages;
      if (pages) {
        for (const page of Object.values(pages)) {
          const src = page?.thumbnail?.source;
          if (src && src.startsWith('https://')) {
            return src;
          }
        }
      }
    }
  } catch {
    // Ignore transient Wikipedia lookup timeout
  }
  return undefined;
}

async function tryResolveClubCrestUrl(
  nameLatin: string,
  nameAr: string,
  extraTitles: string[] = []
): Promise<string | undefined> {
  const candidates: { title: string; lang: string }[] = [];
  for (const t of extraTitles) {
    if (t && t.trim().length > 1) {
      candidates.push({ title: t.trim(), lang: 'en' });
      candidates.push({ title: t.trim(), lang: 'fr' });
    }
  }
  if (nameLatin && nameLatin.trim().length > 1) {
    candidates.push({ title: nameLatin.trim(), lang: 'en' });
    candidates.push({ title: nameLatin.trim(), lang: 'fr' });
  }
  if (nameAr && nameAr.trim().length > 1) {
    candidates.push({ title: nameAr.trim(), lang: 'ar' });
  }

  const seen = new Set<string>();
  for (const cand of candidates) {
    const key = `${cand.lang}:${cand.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const found = await fetchWikipediaThumb(cand.title, cand.lang);
    if (found) return found;
  }
  return undefined;
}

const SPORTS_JSON_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    replyAr: { type: Type.STRING },
    extractedText: { type: Type.STRING },
    summaryAr: { type: Type.STRING },
    targetNodeId: { type: Type.STRING },
    replaceGroupTeams: { type: Type.BOOLEAN },
    autoResolveClubLogos: { type: Type.BOOLEAN },
    generateReturnRounds: {
      type: Type.OBJECT,
      properties: {
        fromRoundStart: { type: Type.INTEGER },
        fromRoundEnd: { type: Type.INTEGER },
        toRoundStart: { type: Type.INTEGER },
      },
    },
    categoriesToCreate: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tempId: { type: Type.STRING },
          parentNodeId: { type: Type.STRING },
          parentCategoryHint: { type: Type.STRING },
          sportType: { type: Type.STRING },
          kind: { type: Type.STRING },
          competitionFormat: { type: Type.STRING },
          gender: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          nameLatin: { type: Type.STRING },
          teamCount: { type: Type.INTEGER },
          promotionCount: { type: Type.INTEGER },
          relegationCount: { type: Type.INTEGER },
        },
      },
    },
    categoryLogosToUpdate: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nodeId: { type: Type.STRING },
          categoryHint: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          nameLatin: { type: Type.STRING },
          imageIndex: { type: Type.INTEGER },
          box2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
        },
      },
    },
    teamsToMove: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          teamId: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          nameLatin: { type: Type.STRING },
          fromNodeId: { type: Type.STRING },
          fromCategoryHint: { type: Type.STRING },
          toNodeId: { type: Type.STRING },
          toCategoryHint: { type: Type.STRING },
        },
      },
    },
    detectedLogos: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          imageIndex: { type: Type.INTEGER },
          matchedTeamId: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          nameLatin: { type: Type.STRING },
          shortCode: { type: Type.STRING },
          primaryColorHex: { type: Type.STRING },
          accentColorHex: { type: Type.STRING },
          box2d: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
        },
      },
    },
    teamsToCreate: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          teamId: { type: Type.STRING },
          targetNodeId: { type: Type.STRING },
          nameAr: { type: Type.STRING },
          nameLatin: { type: Type.STRING },
          shortCode: { type: Type.STRING },
          primaryColorHex: { type: Type.STRING },
          accentColorHex: { type: Type.STRING },
          country: { type: Type.STRING },
          gender: { type: Type.STRING },
          coachName: { type: Type.STRING },
          foundedYear: { type: Type.INTEGER },
          stadiumAr: { type: Type.STRING },
          stadiumLatin: { type: Type.STRING },
          stadiumCity: { type: Type.STRING },
          titlesCount: { type: Type.INTEGER },
          honors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
    stadiumsToUpdate: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          teamId: { type: Type.STRING },
          teamNameAr: { type: Type.STRING },
          teamNameLatin: { type: Type.STRING },
          stadiumAr: { type: Type.STRING },
          stadiumLatin: { type: Type.STRING },
          stadiumCity: { type: Type.STRING },
          stadiumCapacity: { type: Type.INTEGER },
        },
      },
    },
    teamCalendarNumbers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          teamId: { type: Type.STRING },
          teamNameAr: { type: Type.STRING },
          teamNameLatin: { type: Type.STRING },
          calendarNumber: { type: Type.STRING },
        },
      },
    },
    matches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          round: { type: Type.STRING },
          groupLabel: { type: Type.STRING },
          date: { type: Type.STRING },
          time: { type: Type.STRING },
          venueName: { type: Type.STRING },
          venueCity: { type: Type.STRING },
          referee: { type: Type.STRING },
          homeCode: { type: Type.STRING },
          awayCode: { type: Type.STRING },
          homeNameAr: { type: Type.STRING },
          homeNameLatin: { type: Type.STRING },
          awayNameAr: { type: Type.STRING },
          awayNameLatin: { type: Type.STRING },
          homeScore: { type: Type.NUMBER, nullable: true },
          awayScore: { type: Type.NUMBER, nullable: true },
          status: { type: Type.STRING },
          postponedReason: { type: Type.STRING },
          formationHome: { type: Type.STRING },
          formationAway: { type: Type.STRING },
          lineupHome: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          lineupAway: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          stats: {
            type: Type.OBJECT,
            properties: {
              possessionHome: { type: Type.NUMBER, nullable: true },
              shotsHome: { type: Type.NUMBER, nullable: true },
              shotsAway: { type: Type.NUMBER, nullable: true },
              shotsOnTargetHome: { type: Type.NUMBER, nullable: true },
              shotsOnTargetAway: { type: Type.NUMBER, nullable: true },
              cornersHome: { type: Type.NUMBER, nullable: true },
              cornersAway: { type: Type.NUMBER, nullable: true },
              foulsHome: { type: Type.NUMBER, nullable: true },
              foulsAway: { type: Type.NUMBER, nullable: true },
              yellowCardsHome: { type: Type.NUMBER, nullable: true },
              yellowCardsAway: { type: Type.NUMBER, nullable: true },
              redCardsHome: { type: Type.NUMBER, nullable: true },
              redCardsAway: { type: Type.NUMBER, nullable: true },
            },
          },
        },
      },
    },
    standingsTable: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          rank: { type: Type.NUMBER },
          teamNameAr: { type: Type.STRING },
          teamNameLatin: { type: Type.STRING },
          played: { type: Type.NUMBER },
          won: { type: Type.NUMBER },
          drawn: { type: Type.NUMBER },
          lost: { type: Type.NUMBER },
          goalsFor: { type: Type.NUMBER },
          goalsAgainst: { type: Type.NUMBER },
          diff: { type: Type.NUMBER },
          points: { type: Type.NUMBER },
        },
      },
    },
    athletes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fullNameAr: { type: Type.STRING },
          fullNameLatin: { type: Type.STRING },
          age: { type: Type.NUMBER },
          specialtyAr: { type: Type.STRING },
          specialtyLatin: { type: Type.STRING },
          gender: { type: Type.STRING },
          countryCode: { type: Type.STRING },
          gold: { type: Type.NUMBER },
          silver: { type: Type.NUMBER },
          bronze: { type: Type.NUMBER },
          rankPoints: { type: Type.NUMBER },
        },
      },
    },
    topScorers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          playerNameAr: { type: Type.STRING },
          playerNameLatin: { type: Type.STRING },
          teamNameAr: { type: Type.STRING },
          teamNameLatin: { type: Type.STRING },
          goals: { type: Type.NUMBER },
          assists: { type: Type.NUMBER },
        },
      },
    },
  },
};

function buildSportsSystemInstruction(
  sportType?: string,
  competitionName?: string,
  mode?: string,
  targetNodeId?: string
): string {
  return `You are the DZ PRO SPORT multimodal data, hierarchy, & club crest extraction assistant.
Convert the admin's pasted text and/or uploaded images into strict structured JSON.
Rules:
1. Respect default sportType="${sportType || 'football'}", competition="${competitionName || ''}", selectedTargetNodeId="${targetNodeId || ''}", mode="${mode || 'auto'}". Works for ALL covered sports (football, basketball, handball, volleyball, futsal, individual: running, boxing, karate, tennis, mma, formula1).
2. CATEGORY & DIVISION RESOLUTION (targetNodeId):
   - You are given "Available categories" (both folders and playable leagues/cups) with exact IDs and Arabic/Latin breadcrumbs (e.g. "fb-reg-alger-2 (football, league): كرة القدم › الدوريات › البطولة الجزائرية › الجهوي › رابطة الجزائر › الجهوي الثاني").
   - Whenever the admin text mentions a sport, region, league, or group, ALWAYS pick the exact matching category ID and put it in targetNodeId! If none is mentioned, keep "${targetNodeId || ''}".
3. CREATING DIVISIONS / GROUPS / FOLDERS (categoriesToCreate):
   - Whenever the admin asks to ADD divisions, groups, or folders (e.g. "أضف قسمين في الجهوي الثاني لرابطة الجزائر في كرة القدم: الجهوي الثاني أ و جهوي ثاني ب", or adding groups under a league in basketball/handball/volleyball/etc.):
   - Populate "categoriesToCreate" with one item per requested division/group!
   - Set "parentNodeId" to the EXACT ID of the parent node from "Available categories" (e.g. "fb-reg-alger-2" for "الجهوي الثاني" in "رابطة الجزائر", or a "tempId" created earlier in the same array if creating a parent + children at once). Also fill "parentCategoryHint" with the Arabic path just in case.
   - Set "kind" to "league" (for league divisions/groups), "cup" (for cups), or "folder" (only for container folders).
   - Set "sportType" accurately (football, basketball, handball, volleyball, etc.), and include "teamCount" (default 16), "promotionCount" (default 1), "relegationCount" (default 2) when appropriate.
   - Note: Even if the parent node currently shows kind="league" (such as "fb-reg-alger-2"), use it as "parentNodeId" — the system automatically upgrades it into a folder containing the new divisions!
   - Do NOT put new divisions into teamsToCreate! Put ONLY actual sports teams/clubs into teamsToCreate.
4. BULK TEAM LIST EXTRACTION & GROUP REPLACEMENT (teamsToCreate + replaceGroupTeams):
   - When the admin pastes a large list of teams (e.g. 16 teams for a group, numbered "1...", "2...", bullets, or plain lines):
     * Output ALL teams cleanly in "teamsToCreate" (never truncate 16+ teams!). Strip leading numbers/bullets.
     * Include "teamId" from "Existing teams" whenever a team already exists (ignore Arabic hamza differences إ/أ/ا and ة/ه).
     * Set "replaceGroupTeams": true whenever the admin says to fill/replace the group's teams or delete/remove any other teams there (e.g., "يمليء المجموعة", "احذف أي فريق آخر", "هذه فقط فرق المجموعة", "استبدال فرق المجموعة"), OR when they provide a complete 14-20 team group roster to populate the division. Otherwise set "replaceGroupTeams": false.
5. MOVING TEAMS BETWEEN GROUPS (teamsToMove):
   - Whenever the admin asks to MOVE teams to a specific group/division (e.g. "انقل هذه الفرق إلى مجموعة...", "انقل فرق X و Y من المجموعة أ إلى المجموعة ب"):
   - Populate "teamsToMove" (NOT teamsToCreate!) with each team's "teamId" (if matched in Existing teams), "nameAr", "nameLatin", optional "fromNodeId"/"fromCategoryHint", and "toNodeId"/"toCategoryHint" resolved from Available categories (or tempId from categoriesToCreate).
   - Also set root "targetNodeId" to the destination group ID if all teams move to one group.
6. BATCH & GRID IMAGE LOGO EXTRACTION (detectedLogos — up to 24 images):
   - You may receive up to 24 separate logo image files at once (e.g., 16 club crests for a target group) OR composite grids/sheets containing multiple logos.
   - ALWAYS emit a "detectedLogos" entry for EVERY club crest across ALL uploaded images (with exact "imageIndex" 0..N-1).
   - When 16 (or multiple) individual logo images are uploaded for a target group: inspect the emblem artwork, Arabic/Latin lettering inside the crest, club colors, AND the provided image filename to match each imageIndex to the right team in "[IN TARGET GROUP]" (or "Existing teams")! Set "matchedTeamId", exact "nameAr", "nameLatin", "shortCode", "primaryColorHex", "accentColorHex", and tight "box2d" [ymin, xmin, ymax, xmax] (0..1000) around ONLY the crest (use [0,0,1000,1000] if the whole image is the emblem).
   - If the admin explicitly provides a team name alongside a single uploaded logo image, bind that exact team name!
7. ROUND FIXTURES, RESULTS, LINEUPS & STATISTICS (matches):
   - When given an image or text of a matchday/round (e.g. الجولة 5, مباريات اليوم/الأسبوع): extract EVERY match cleanly!
   - Normalize "round" (e.g. "الجولة 5"), "date" (YYYY-MM-DD if shown, else ""), "time" (HH:MM ONLY if shown, else ""), "homeNameAr", "homeNameLatin", "awayNameAr", "awayNameLatin" matching "Existing teams" spelling whenever possible, "homeScore", "awayScore" (null if not played/postponed), "status" ("finished" if numeric final scores are shown, "postponed" if مؤجلة, "live" if جارية, else "scheduled"), and "postponedReason".
   - LINEUPS & STATS: When match lineups or stats appear, populate "formationHome", "formationAway", "lineupHome", "lineupAway", and "stats".
8. Provide a clear, concise Arabic summaryAr explaining what was extracted/planned.`;
}

function buildCategoriesContext(
  categories?: { id: string; sportType: string; kind: string; breadcrumbAr: string }[],
  preferredSport?: string
): string {
  if (!Array.isArray(categories)) return '';
  const sorted = [...categories].sort((a, b) => {
    const aSport = preferredSport && a.sportType === preferredSport ? 1 : 0;
    const bSport = preferredSport && b.sportType === preferredSport ? 1 : 0;
    if (aSport !== bSport) return bSport - aSport;
    const aPlayable = a.kind === 'league' || a.kind === 'cup' ? 1 : 0;
    const bPlayable = b.kind === 'league' || b.kind === 'cup' ? 1 : 0;
    return bPlayable - aPlayable;
  });
  const lines: string[] = [];
  let charCount = 0;
  for (const c of sorted.slice(0, 85)) {
    const line = `${c.id} (${c.sportType}, ${c.kind}): ${c.breadcrumbAr}`;
    if (charCount + line.length > 5500) break;
    lines.push(line);
    charCount += line.length + 1;
  }
  return lines.join('\n');
}

function buildTeamsContext(
  existingTeams?: {
    id: string;
    nameAr: string;
    nameLatin: string;
    nodeIds?: string[];
    inTargetGroup?: boolean;
  }[],
  targetNodeId?: string
): string {
  if (!Array.isArray(existingTeams)) return '';
  const sorted = [...existingTeams].sort((a, b) => {
    const aIn =
      a.inTargetGroup || (targetNodeId && Array.isArray(a.nodeIds) && a.nodeIds.includes(targetNodeId))
        ? 1
        : 0;
    const bIn =
      b.inTargetGroup || (targetNodeId && Array.isArray(b.nodeIds) && b.nodeIds.includes(targetNodeId))
        ? 1
        : 0;
    return bIn - aIn;
  });
  const lines: string[] = [];
  let charCount = 0;
  for (const t of sorted.slice(0, 110)) {
    const inTarget =
      t.inTargetGroup ||
      (targetNodeId && Array.isArray(t.nodeIds) && t.nodeIds.includes(targetNodeId));
    const line = `${inTarget ? '[IN TARGET GROUP] ' : ''}${t.id}: ${t.nameAr} / ${t.nameLatin}`;
    if (!inTarget && charCount + line.length > 5500) break;
    lines.push(line);
    charCount += line.length + 1;
  }
  return lines.join('\n');
}

app.post('/api/ai/parse-sports', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { text, mode, sportType, competitionName, targetNodeId, existingTeams, categories, aiProvider, aiModel } =
    req.body as {
      text?: string;
      mode?: string;
      sportType?: string;
      competitionName?: string;
      targetNodeId?: string;
      aiProvider?: string;
      aiModel?: string;
      existingTeams?: {
        id: string;
        nameAr: string;
        nameLatin: string;
        nodeIds?: string[];
        inTargetGroup?: boolean;
      }[];
      categories?: { id: string; sportType: string; kind: string; breadcrumbAr: string }[];
    };

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Input text is required.' });
  }

  try {
    const teamContext = buildTeamsContext(existingTeams, targetNodeId);
    const catContext = buildCategoriesContext(categories, sportType);

    const { text: rawJsonText, providerUsed, attempts } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
      operation: 'parse-sports',
      systemInstruction: buildSportsSystemInstruction(
        sportType,
        competitionName,
        mode,
        targetNodeId
      ),
      promptText: `Available categories:\n${catContext}\n\nExisting teams:\n${teamContext}\n\nAdmin pasted text:\n${text.slice(0, 48000)}`,
      geminiSchema: SPORTS_JSON_SCHEMA,
      expectJson: true,
    });

    const parsed = extractJsonFromAiText(rawJsonText) as {
      targetNodeId?: string;
      teamsToCreate?: {
        teamId?: string;
        nameAr: string;
        nameLatin: string;
        shortCode: string;
        primaryColorHex?: string;
        accentColorHex?: string;
        logoUrl?: string;
      }[];
      [key: string]: unknown;
    };

    if (Array.isArray(parsed.teamsToCreate) && parsed.teamsToCreate.length > 0) {
      const candidates = parsed.teamsToCreate
        .filter((tm) => !tm.teamId && (tm.nameAr || '').trim().length >= 5)
        .slice(0, 16);
      await Promise.all(
        candidates.map(async (tm) => {
          const foundLogo = await tryResolveClubCrestUrl(tm.nameLatin, tm.nameAr);
          if (foundLogo) {
            tm.logoUrl = foundLogo;
          }
        })
      );
    }

    recordServerAuditEvent({
      action: 'ai.parse-sports',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: providerUsed,
    });

    return res.json({ ...parsed, providerUsed, attempts });
  } catch (err) {
    const msg = toSafeApiError(err, 'Failed to parse sports text with AI.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/parse-sports', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/analyze-multimodal', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const {
    prompt,
    images,
    imageNames,
    mode,
    sportType,
    competitionName,
    targetNodeId,
    existingTeams,
    categories,
    aiProvider,
    aiModel,
  } = req.body as {
    prompt?: string;
    images?: { mimeType: string; data: string }[];
    imageNames?: string[];
    mode?: string;
    sportType?: string;
    competitionName?: string;
    targetNodeId?: string;
    aiProvider?: string;
    aiModel?: string;
    existingTeams?: {
      id: string;
      nameAr: string;
      nameLatin: string;
      nodeIds?: string[];
      inTargetGroup?: boolean;
    }[];
    categories?: { id: string; sportType: string; kind: string; breadcrumbAr: string }[];
  };

  const hasText = typeof prompt === 'string' && prompt.trim().length > 0;
  const validImages = Array.isArray(images)
    ? images.filter((img) => img && typeof img.data === 'string' && img.data.length > 20).slice(0, 24)
    : [];

  if (!hasText && validImages.length === 0) {
    return res.status(400).json({ error: 'Provide a text prompt or at least one image.' });
  }

  try {
    const teamContext = buildTeamsContext(existingTeams, targetNodeId);
    const catContext = buildCategoriesContext(categories, sportType);
    const imageFileList =
      validImages.length > 0
        ? validImages
            .map((_, idx) => `Image ${idx}: filename="${(imageNames?.[idx] || `image_${idx}`).trim()}"`)
            .join('\n')
        : 'none';

    const promptText = `Available categories:\n${catContext}\n\nExisting teams (use exact ID in matchedTeamId/teamId when matching):\n${teamContext}\n\nUploaded images (${validImages.length}):\n${imageFileList}\n\nAdmin request:\n${
      hasText
        ? prompt!.trim()
        : 'Extract all visible team logos (with tight box2d around each emblem only and match each imageIndex to its team), teams, matches/round results, or athletes from the uploaded image(s).'
    }`;

    const { text: rawJsonText, providerUsed, attempts } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
      operation: 'analyze-multimodal',
      systemInstruction: buildSportsSystemInstruction(
        sportType,
        competitionName,
        mode,
        targetNodeId
      ),
      promptText,
      images: validImages.map((img) => ({
        mimeType: img.mimeType || 'image/jpeg',
        data: img.data,
      })),
      geminiSchema: SPORTS_JSON_SCHEMA,
      expectJson: true,
    });

    const parsed = extractJsonFromAiText(rawJsonText) as {
      targetNodeId?: string;
      teamsToCreate?: {
        teamId?: string;
        nameAr: string;
        nameLatin: string;
        shortCode: string;
        primaryColorHex?: string;
        accentColorHex?: string;
        logoUrl?: string;
      }[];
      [key: string]: unknown;
    };

    if (
      validImages.length === 0 &&
      Array.isArray(parsed.teamsToCreate) &&
      parsed.teamsToCreate.length > 0
    ) {
      await Promise.all(
        parsed.teamsToCreate
          .filter((tm) => !tm.teamId && (tm.nameAr || '').trim().length >= 5)
          .slice(0, 16)
          .map(async (tm) => {
            const foundLogo = await tryResolveClubCrestUrl(tm.nameLatin, tm.nameAr);
            if (foundLogo) {
              tm.logoUrl = foundLogo;
            }
          })
      );
    }

    return res.json({ ...parsed, providerUsed, attempts });
  } catch (err) {
    const msg = toSafeApiError(err, 'Multimodal analysis failed.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/analyze-multimodal', status, err);
    return res.status(status).json({ error: msg });
  }
});

function buildUnifiedChatSystemInstruction(
  sportType?: string,
  competitionName?: string,
  targetNodeId?: string
): string {
  return `${buildSportsSystemInstruction(sportType, competitionName, 'auto', targetNodeId)}

UNIFIED CONVERSATIONAL MULTI-TASK CAPABILITIES:
9. CONVERSATIONAL REPLY ("replyAr"): Always write a helpful, clear Arabic response in "replyAr" (mirroring user intent, explaining what was extracted/converted, or answering sports/admin follow-up questions in conversation).
10. IMAGE & PDF / DOCUMENT TO TEXT ("extractedText"):
   - Whenever the admin uploads image(s), PDF(s), Word, Excel, CSV, or TXT files and asks to read them, transcribe them, OCR them, or convert them into text (or whenever converting scanned Arabic/French PDFs or photos of tables):
   - Populate "extractedText" with the FULL, clean, faithfully transcribed text (preserving headings, round numbers, team names, times, stadiums, scores, table columns/lines cleanly — never summarize or omit rows!).
   - If they ONLY want text conversion (without asking to save/import into matches/teams), still put the full clean text in "extractedText" and explain in "replyAr", and leave catalog arrays empty unless structured sports data is clearly intended to be imported.
11. STADIUM / VENUE NAMES ("stadiumsToUpdate" + "matches[].venueName"):
   - Whenever stadium/venue names appear alongside teams or matches (e.g. ملعب 5 جويلية، ملعب ميلود هدفي، ملعب نيلسون مانديلا), populate:
     * "venueName" and optional "venueCity" on every match item in "matches"
     * "stadiumsToUpdate" items ({ teamId, teamNameAr, teamNameLatin, stadiumAr, stadiumLatin, stadiumCity, stadiumCapacity }) whenever stadiums are assigned to teams/clubs.
12. COMPETITION / LEAGUE LOGOS ("categoryLogosToUpdate"):
   - Whenever an uploaded image contains a competition, league, federation, cup, or division logo (شعار بطولة أو قسم), OR the admin asks to set a competition logo, output items in "categoryLogosToUpdate" with { nodeId, categoryHint, nameAr, nameLatin, imageIndex, box2d } (and use "detectedLogos" for club crests).
13. FULL SEASON CALENDARS & DRAW NUMBERS ("teamCalendarNumbers" + "generateReturnRounds"):
   - When given a season calendar/draw (رزنامة الدوري أو أرقام الرزنامة 1..16 أو جدول ذهاب وإياب):
     * Extract all rounds and fixtures in "matches" (including "homeCode"/"awayCode" if calendar numbers are used).
     * Populate "teamCalendarNumbers" if teams are mapped to calendar numbers.
     * Set "generateReturnRounds" ({ fromRoundStart, fromRoundEnd, toRoundStart }) if asked to generate the reversed second-half return leg (مرحلة الإياب).
14. STANDINGS TABLES & TOP SCORERS ("standingsTable" + "topScorers"):
   - When given a league table / ranking screenshot, PDF, CSV, HTML, or pasted text, extract every row into "standingsTable" (rank, teamNameAr, teamNameLatin, played, won, drawn, lost, goalsFor, goalsAgainst, diff, points).
   - When top goalscorers appear (هدافو البطولة / top scorers / assists), populate "topScorers" ({ playerNameAr, playerNameLatin, teamNameAr, teamNameLatin, goals, assists }).
   - When club titles/championships count or honors appear, populate "titlesCount" and "honors" on the matching "teamsToCreate" items.
15. AUTOMATIC CREST SEARCH ("autoResolveClubLogos"):
   - Set "autoResolveClubLogos": true whenever the admin explicitly asks by text to load/fetch official club logos without uploading images.
16. STRICT JSON OBJECT SHAPE (for ALL AI providers including Grok):
   - Always return a single valid JSON object with keys such as:
     {
       "replyAr": "Arabic response text",
       "extractedText": "optional full OCR/transcribed text",
       "summaryAr": "concise Arabic action summary",
       "targetNodeId": "category ID or empty string",
       "replaceGroupTeams": false,
       "autoResolveClubLogos": false,
       "categoriesToCreate": [],
       "categoryLogosToUpdate": [],
       "teamsToCreate": [],
       "teamsToMove": [],
       "stadiumsToUpdate": [],
       "detectedLogos": [],
       "matches": [],
       "standingsTable": [],
       "topScorers": [],
       "athletes": []
     }
   - Only include non-empty arrays for the fields relevant to the admin request, and ALWAYS include "replyAr".`;
}

app.post('/api/ai/chat', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const {
    message,
    chatHistory,
    images,
    imageNames,
    files,
    urls,
    sportType,
    competitionName,
    targetNodeId,
    existingTeams,
    categories,
    aiProvider,
    aiModel,
  } = req.body as {
    message?: string;
    chatHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
    images?: Array<{ mimeType: string; data: string }>;
    imageNames?: string[];
    files?: Array<{ name: string; mimeType?: string; base64Data?: string; textData?: string }>;
    urls?: string[];
    sportType?: string;
    competitionName?: string;
    targetNodeId?: string;
    aiProvider?: string;
    aiModel?: string;
    existingTeams?: Array<{
      id: string;
      nameAr: string;
      nameLatin: string;
      nodeIds?: string[];
      inTargetGroup?: boolean;
    }>;
    categories?: Array<{ id: string; sportType: string; kind: string; breadcrumbAr: string }>;
  };

  const userMsg = typeof message === 'string' ? message.trim() : '';
  const validImages = Array.isArray(images)
    ? images.filter((img) => img && typeof img.data === 'string' && img.data.length > 20).slice(0, 24)
    : [];
  const validFiles = Array.isArray(files)
    ? files.filter((f) => f && typeof f.name === 'string' && f.name.trim()).slice(0, 6)
    : [];

  // Extract inline http(s) URLs from message + explicit urls[]
  const detectedUrls = new Set<string>();
  if (Array.isArray(urls)) {
    urls.forEach((u) => {
      if (typeof u === 'string' && /^https?:\/\//i.test(u.trim())) detectedUrls.add(u.trim());
    });
  }
  if (userMsg) {
    const inlineMatches = userMsg.match(/https?:\/\/[^\s<>"']+/gi) || [];
    inlineMatches.slice(0, 3).forEach((u) => detectedUrls.add(u.replace(/[.,;)\]]+$/, '')));
  }
  const cleanUrls = Array.from(detectedUrls).slice(0, 4);

  if (!userMsg && validImages.length === 0 && validFiles.length === 0 && cleanUrls.length === 0) {
    return res.status(400).json({ error: 'يرجى كتابة رسالة أو إرفاق صور أو ملفات أو رابط.' });
  }

  try {
    const nativePdfDocs: Array<{ mimeType: string; data: string }> = [];
    const parsedFileSections: string[] = [];
    const parsedFilesSummary: Array<{
      name: string;
      format: string;
      extractedChars: number;
      warnings: string[];
    }> = [];
    let directParsedResult: {
      matches: ReturnType<typeof parseDocumentBuffer>['matches'];
      teams: ReturnType<typeof parseDocumentBuffer>['teams'];
      standings: ReturnType<typeof parseDocumentBuffer>['standings'];
      extractedText: string;
    } = { matches: [], teams: [], standings: [], extractedText: '' };

    for (const file of validFiles) {
      const lowerName = file.name.trim().toLowerCase();
      const isPlainTxt =
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        (file.mimeType || '').startsWith('text/plain');

      if (isPlainTxt) {
        const txt = file.textData
          ? file.textData
          : file.base64Data
          ? Buffer.from(file.base64Data.replace(/^data:[^;]+;base64,/, ''), 'base64').toString('utf8')
          : '';
        const trimmed = txt.slice(0, 50000);
        parsedFileSections.push(`=== FILE (${file.name}, TXT) ===\n${trimmed}`);
        parsedFilesSummary.push({
          name: file.name,
          format: 'txt',
          extractedChars: trimmed.length,
          warnings: [],
        });
        if (!directParsedResult.extractedText) {
          directParsedResult.extractedText = trimmed;
        }
        continue;
      }

      try {
        const parsedDoc = parseDocumentBuffer({
          fileName: file.name,
          mimeType: file.mimeType,
          base64Data: file.base64Data,
          textData: file.textData,
        });

        parsedFilesSummary.push({
          name: file.name,
          format: parsedDoc.format,
          extractedChars: parsedDoc.extractedText.length,
          warnings: parsedDoc.warnings,
        });

        if (parsedDoc.format === 'pdf' && file.base64Data && nativePdfDocs.length < 3) {
          const rawB64 = file.base64Data.replace(/^data:[^;]+;base64,/, '');
          if (rawB64.length > 20 && rawB64.length < 11 * 1024 * 1024) {
            nativePdfDocs.push({ mimeType: 'application/pdf', data: rawB64 });
          }
        }

        const docParts: string[] = [];
        if (parsedDoc.extractedText.trim()) {
          docParts.push(parsedDoc.extractedText.slice(0, 32000));
        }
        if (parsedDoc.rows.length > 0) {
          docParts.push(`Structured rows (${parsedDoc.rows.length}): ${JSON.stringify(parsedDoc.rows.slice(0, 120))}`);
        }
        if (docParts.length > 0) {
          parsedFileSections.push(`=== FILE (${file.name}, ${parsedDoc.format.toUpperCase()}) ===\n${docParts.join('\n')}`);
        } else {
          parsedFileSections.push(`=== FILE (${file.name}, ${parsedDoc.format.toUpperCase()}) ===\n[Attached natively for visual/PDF OCR inspection]`);
        }

        if (parsedDoc.matches.length > 0) {
          directParsedResult.matches = [...directParsedResult.matches, ...parsedDoc.matches];
        }
        if (parsedDoc.teams.length > 0) {
          directParsedResult.teams = [...directParsedResult.teams, ...parsedDoc.teams];
        }
        if (parsedDoc.standings.length > 0) {
          directParsedResult.standings = [...directParsedResult.standings, ...parsedDoc.standings];
        }
        if (parsedDoc.extractedText.trim()) {
          directParsedResult.extractedText = [directParsedResult.extractedText, parsedDoc.extractedText]
            .filter(Boolean)
            .join('\n\n---\n\n');
        }
      } catch (fileErr) {
        parsedFilesSummary.push({
          name: file.name,
          format: 'error',
          extractedChars: 0,
          warnings: [toSafeApiError(fileErr, 'تعذرت قراءة الملف')],
        });
      }
    }

    // Optional URL scraping inside chat
    const sourcesUsed: { url: string; title: string; method: 'html_fetch' | 'gemini_url_context' }[] = [];
    const urlSections: string[] = [];
    if (cleanUrls.length > 0) {
      const geminiAi = getGeminiClient();
      for (const rawUrl of cleanUrls) {
        try {
          await assertSafePublicUrl(rawUrl);
          let directText = '';
          let pageTitle = rawUrl;
          try {
            const { response: resp } = await safeFetchExternalUrl(rawUrl, {
              timeoutMs: 9000,
              headers: {
                'User-Agent':
                  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'ar,fr;q=0.9,en;q=0.8',
              },
            });
            if (resp.ok) {
              const contentType = resp.headers.get('content-type') || '';
              const rawBody = await resp.text();
              if (contentType.includes('json')) {
                directText = rawBody.slice(0, 32000);
              } else {
                const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
                pageTitle = (titleMatch?.[1] || rawUrl).replace(/\s+/g, ' ').trim();
                directText = rawBody
                  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
                  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
                  .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
                  .replace(/<\/(tr|li|p|div|h1|h2|h3|h4|section|article)>/gi, '\n')
                  .replace(/<\/(td|th)>/gi, ' | ')
                  .replace(/<br\s*\/?>/gi, '\n')
                  .replace(/<[^>]+>/g, ' ')
                  .replace(/&nbsp;/gi, ' ')
                  .replace(/&amp;/gi, '&')
                  .replace(/[ \t]+/g, ' ')
                  .replace(/\n\s*\n+/g, '\n')
                  .trim()
                  .slice(0, 32000);
              }
            }
          } catch {
            // Fall back to Gemini URL context below
          }

          const looksBlocked =
            directText.length < 300 ||
            /enable javascript|cloudflare|access denied|attention required|just a moment/i.test(directText.slice(0, 1000));
          if (!looksBlocked) {
            sourcesUsed.push({ url: rawUrl, title: pageTitle, method: 'html_fetch' });
            urlSections.push(`=== URL: ${rawUrl} (${pageTitle}) ===\n${directText}`);
          } else if (geminiAi) {
            try {
              const browseResp = await geminiAi.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: `Read this sports webpage accurately: ${rawUrl}\nAdmin prompt: ${userMsg}\nTranscribe matches, scores, dates, times, stadiums, standings table rows, and key text.`,
                config: { tools: [{ urlContext: {} }, { googleSearch: {} }] },
              });
              const txt = (browseResp.text || '').trim();
              if (txt) {
                sourcesUsed.push({ url: rawUrl, title: pageTitle, method: 'gemini_url_context' });
                urlSections.push(`=== URL (URL Context): ${rawUrl} ===\n${txt.slice(0, 28000)}`);
              }
            } catch {
              // Ignore urlContext error
            }
          }
        } catch {
          // Ignore unsafe/invalid URL
        }
      }
    }

    const teamContext = buildTeamsContext(existingTeams, targetNodeId);
    const catContext = buildCategoriesContext(categories, sportType);
    const imageFileList =
      validImages.length > 0
        ? validImages
            .map((_, idx) => `Image ${idx}: filename="${(imageNames?.[idx] || `image_${idx}`).trim()}"`)
            .join('\n')
        : 'none';

    const promptSections: string[] = [
      `Available categories:\n${catContext || 'none'}`,
      `Existing teams (use exact ID in matchedTeamId/teamId when matching):\n${teamContext || 'none'}`,
    ];
    if (validImages.length > 0) {
      promptSections.push(`Uploaded images (${validImages.length}):\n${imageFileList}`);
    }
    if (parsedFileSections.length > 0) {
      promptSections.push(`Uploaded documents (${validFiles.length}):\n${parsedFileSections.join('\n\n')}`);
    }
    if (urlSections.length > 0) {
      promptSections.push(`Fetched URLs:\n${urlSections.join('\n\n')}`);
    }
    promptSections.push(
      `Admin message:\n${
        userMsg ||
        'حلّل الملفات أو الصور المرفقة بدقة: حوّل النص الموجود إلى نص قابل للقراءة في extractedText واستخرج أي مباريات أو نتائج أو جداول ترتيب أو فرق أو ملاعب أو شعارات أندية/بطولات.'
      }`
    );

    const { text: rawJsonText, providerUsed, modelUsed, attempts } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
      operation: 'unified-ai-chat',
      systemInstruction: buildUnifiedChatSystemInstruction(sportType, competitionName, targetNodeId),
      chatHistory: Array.isArray(chatHistory) ? chatHistory : [],
      promptText: promptSections.join('\n\n'),
      images: validImages.map((img) => ({
        mimeType: img.mimeType || 'image/jpeg',
        data: img.data,
      })),
      documents: nativePdfDocs,
      geminiSchema: SPORTS_JSON_SCHEMA,
      expectJson: true,
    });

    let parsed: {
      replyAr?: string;
      reply?: string;
      response?: string;
      message?: string;
      extractedText?: string;
      summaryAr?: string;
      targetNodeId?: string;
      autoResolveClubLogos?: boolean;
      teamsToCreate?: {
        teamId?: string;
        nameAr: string;
        nameLatin: string;
        shortCode: string;
        primaryColorHex?: string;
        accentColorHex?: string;
        logoUrl?: string;
      }[];
      matches?: Array<Record<string, unknown>>;
      standingsTable?: Array<Record<string, unknown>>;
      [key: string]: unknown;
    };

    try {
      parsed = extractJsonFromAiText(rawJsonText) as typeof parsed;
    } catch {
      const plainReply = (rawJsonText || '').trim();
      parsed = {
        replyAr: plainReply || 'تمت معالجة الطلب.',
      };
    }

    if (!parsed.replyAr) {
      parsed.replyAr =
        (typeof parsed.reply === 'string' && parsed.reply.trim()) ||
        (typeof parsed.response === 'string' && parsed.response.trim()) ||
        (typeof parsed.message === 'string' && parsed.message.trim()) ||
        (typeof parsed.summaryAr === 'string' && parsed.summaryAr.trim()) ||
        undefined;
    }

    // Merge directly parsed spreadsheet/CSV/JSON results if AI omitted them on structured spreadsheets
    if ((!Array.isArray(parsed.matches) || parsed.matches.length === 0) && directParsedResult.matches.length > 0) {
      parsed.matches = directParsedResult.matches as unknown as Array<Record<string, unknown>>;
    }
    if ((!Array.isArray(parsed.teamsToCreate) || parsed.teamsToCreate.length === 0) && directParsedResult.teams.length > 0) {
      parsed.teamsToCreate = directParsedResult.teams.map((tm) => ({
        nameAr: tm.nameAr,
        nameLatin: tm.nameLatin,
        shortCode: tm.shortCode,
        primaryColorHex: tm.primaryColorHex,
        accentColorHex: tm.accentColorHex,
        logoUrl: tm.logoUrl,
      }));
    }
    if ((!Array.isArray(parsed.standingsTable) || parsed.standingsTable.length === 0) && directParsedResult.standings.length > 0) {
      parsed.standingsTable = directParsedResult.standings as unknown as Array<Record<string, unknown>>;
    }
    if (!parsed.extractedText && directParsedResult.extractedText.trim()) {
      parsed.extractedText = directParsedResult.extractedText.slice(0, 60000);
    }

    // Resolve Wikipedia/web club logos when asked or when new teams are created from text
    const wantsLogoLookup =
      Boolean(parsed.autoResolveClubLogos) ||
      /شعار|شعارات|logo|crest|emblem/i.test(userMsg);
    if (
      validImages.length === 0 &&
      wantsLogoLookup &&
      Array.isArray(parsed.teamsToCreate) &&
      parsed.teamsToCreate.length > 0
    ) {
      await Promise.all(
        parsed.teamsToCreate
          .filter((tm) => !tm.logoUrl && (tm.nameAr || '').trim().length >= 3)
          .slice(0, 16)
          .map(async (tm) => {
            const foundLogo = await tryResolveClubCrestUrl(tm.nameLatin, tm.nameAr);
            if (foundLogo) tm.logoUrl = foundLogo;
          })
      );
    }

    recordServerAuditEvent({
      action: 'ai.chat',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${providerUsed}:${modelUsed}`,
    });

    return res.json({
      ...parsed,
      replyAr: parsed.replyAr || parsed.summaryAr || 'تم تحليل طلبك بنجاح.',
      sourcesUsed,
      parsedFilesSummary,
      providerUsed,
      modelUsed,
      attempts,
    });
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت معالجة المحادثة بالذكاء الاصطناعي.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/chat', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/auto-update-logos', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'competitions', 'sponsors', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { teams, aiProvider, aiModel } = req.body as {
    aiProvider?: string;
    aiModel?: string;
    teams?: {
      id: string;
      nameAr: string;
      nameLatin: string;
      shortCode?: string;
      colorHex?: string;
      sportType?: string;
    }[];
  };

  if (!Array.isArray(teams) || teams.length === 0) {
    return res.status(400).json({ error: 'teams array is required.' });
  }

  try {
    const batch = teams.slice(0, 40);
    const { text: rawJsonText, providerUsed } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
      operation: 'auto-update-logos',
      promptText: `For each sports team/national team below, return a JSON array of objects with: id, wikiTitles (array of canonical English/French Wikipedia titles), shortCode (2-4 chars), primaryColorHex, accentColorHex.\nTeams:\n${batch
        .map((t) => `${t.id} | ${t.nameAr} | ${t.nameLatin} | sport=${t.sportType || 'football'}`)
        .join('\n')}`,
      geminiSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            wikiTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
            shortCode: { type: Type.STRING },
            primaryColorHex: { type: Type.STRING },
            accentColorHex: { type: Type.STRING },
          },
        },
      },
      expectJson: true,
    });

    const parsedJson = extractJsonFromAiText(rawJsonText);
    const suggestions = Array.isArray(parsedJson)
      ? (parsedJson as {
          id: string;
          wikiTitles?: string[];
          shortCode?: string;
          primaryColorHex?: string;
          accentColorHex?: string;
        }[])
      : Array.isArray((parsedJson as { items?: unknown[] })?.items)
      ? ((parsedJson as { items: unknown[] }).items as {
          id: string;
          wikiTitles?: string[];
          shortCode?: string;
          primaryColorHex?: string;
          accentColorHex?: string;
        }[])
      : [];
    const suggMap = new Map(suggestions.map((s) => [s.id, s]));

    let resolvedCount = 0;
    const updatedTeams = await Promise.all(
      batch.map(async (tm) => {
        const meta = suggMap.get(tm.id);
        const foundUrl = await tryResolveClubCrestUrl(
          tm.nameLatin,
          tm.nameAr,
          meta?.wikiTitles || []
        );
        if (foundUrl) resolvedCount += 1;
        return {
          id: tm.id,
          logoUrl: foundUrl,
          colorHex: meta?.primaryColorHex || tm.colorHex || '#066839',
          accentColorHex: meta?.accentColorHex || '#D4AF37',
          shortCode: meta?.shortCode || tm.shortCode || 'DZ',
        };
      })
    );

    return res.json({ updatedTeams, resolvedCount, updatedCount: resolvedCount, providerUsed });
  } catch (err) {
    const msg = toSafeApiError(err, 'Auto-updating logos failed.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/auto-update-logos', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/scrape-sports-url', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { urls, prompt, sportType, competitionName, categories, existingTeams, aiProvider, aiModel } =
    req.body as {
      urls?: string[];
      prompt?: string;
      sportType?: string;
      competitionName?: string;
      aiProvider?: string;
      aiModel?: string;
      categories?: { id: string; sportType: string; kind: string; breadcrumbAr: string }[];
      existingTeams?: { id: string; nameAr: string; nameLatin: string }[];
    };

  const cleanUrls = Array.isArray(urls)
    ? urls
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  if (cleanUrls.length === 0) {
    return res.status(400).json({ error: 'At least one valid website URL is required.' });
  }

  for (const rawUrl of cleanUrls) {
    try {
      await assertSafePublicUrl(rawUrl);
    } catch (err) {
      return res.status(400).json({
        error: toSafeApiError(err, 'Invalid or blocked target URL.'),
      });
    }
  }

  const htmlToStructuredText = (html: string): { title: string; text: string } => {
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (titleMatch?.[1] || '').replace(/\s+/g, ' ').trim();
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<\/(tr|li|p|div|h1|h2|h3|h4|section|article)>/gi, '\n')
      .replace(/<\/(td|th)>/gi, ' | ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n')
      .trim();
    return { title, text: cleaned.slice(0, 42000) };
  };

  try {
    const sourcesUsed: { url: string; title: string; method: 'html_fetch' | 'gemini_url_context' }[] = [];
    const collectedChunks: string[] = [];
    const geminiAi = getGeminiClient();

    for (const targetUrl of cleanUrls) {
      let directText = '';
      let pageTitle = targetUrl;

      try {
        const { response: resp } = await safeFetchExternalUrl(targetUrl, {
          timeoutMs: 10000,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'ar,fr;q=0.9,en;q=0.8',
          },
        });
        if (resp.ok) {
          const contentType = resp.headers.get('content-type') || '';
          const rawBody = await resp.text();
          if (contentType.includes('json')) {
            directText = rawBody.slice(0, 40000);
          } else {
            const parsedHtml = htmlToStructuredText(rawBody);
            pageTitle = parsedHtml.title || targetUrl;
            directText = parsedHtml.text;
          }
        }
      } catch {
        // Fallback to Gemini urlContext below if configured
      }

      const looksBlockedOrEmpty =
        directText.length < 350 ||
        /enable javascript|cloudflare|access denied|attention required|just a moment/i.test(
          directText.slice(0, 1200)
        );

      if (!looksBlockedOrEmpty) {
        sourcesUsed.push({ url: targetUrl, title: pageTitle, method: 'html_fetch' });
        collectedChunks.push(`=== SOURCE URL: ${targetUrl} (${pageTitle}) ===\n${directText}`);
      } else if (geminiAi) {
        try {
          const browseResp = await geminiAi.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Visit and read this sports webpage URL carefully: ${targetUrl}\n${
              prompt ? `Admin instructions: ${prompt}\n` : ''
            }Transcribe ALL match fixtures, final/live scores, rounds, dates, times, and the FULL league standings table (rank, team name, played, won, drawn, lost, goals for, goals against, goal difference, points) visible on that page accurately without inventing data.`,
            config: {
              tools: [{ urlContext: {} }, { googleSearch: {} }],
            },
          });
          const groundedText = (browseResp.text || '').trim();
          if (groundedText) {
            sourcesUsed.push({ url: targetUrl, title: pageTitle, method: 'gemini_url_context' });
            collectedChunks.push(
              `=== SOURCE URL (URL Context): ${targetUrl} ===\n${groundedText.slice(0, 35000)}`
            );
          }
        } catch (browseErr) {
          console.warn('Gemini urlContext fallback failed for', targetUrl, browseErr);
        }
      }
    }

    if (collectedChunks.length === 0) {
      return res.status(422).json({
        error:
          'تعذر قراءة محتوى الروابط المحددة تلقائياً (قد يحظر الموقع الدخول الآلي). يمكنك نسخ جدول النتائج أو الترتيب ولصقه في خانة التحليل.',
      });
    }

    const categoriesSummary = (categories || [])
      .map((c) => `${c.id} [${c.sportType}/${c.kind}]: ${c.breadcrumbAr}`)
      .join('\n');

    const existingList = (existingTeams || [])
      .map((t) => `${t.id}: ${t.nameAr} (${t.nameLatin})`)
      .join(', ');

    const systemInstruction = `You are the DZ PRO SPORT AI web extraction engine.
Given raw text/tables fetched from sports website URL(s), extract:
1) summaryAr: clear Arabic summary of what was extracted from the website(s).
2) targetNodeId: best matching category ID from the provided catalog if clearly identifiable, else "".
3) categoriesToCreate: if this is a new tournament/group not yet in the catalog, include { sportType, kind, competitionFormat ("league"|"cup"|"groups_knockout"|"league_knockout"), gender ("men"|"women"), nameAr, nameLatin, teamCount, promotionCount, relegationCount }.
4) teamsToCreate: any teams appearing on the page (include Arabic name, Latin name, shortCode, primaryColorHex, accentColorHex, country, gender, coachName, foundedYear, stadiumAr, stadiumLatin, stadiumCity, titlesCount, honors when shown).
5) matches: ALL match results and upcoming fixtures found on the page (including venueName, venueCity, groupLabel). Normalize dates to YYYY-MM-DD when possible, status to scheduled|live|finished|postponed, and keep unplayed match scores as null.
6) standingsTable: If a league standings/ranking table is present on the page, extract every row accurately (rank, teamNameAr, teamNameLatin, played, won, drawn, lost, goalsFor, goalsAgainst, diff, points).
7) topScorers: If a top scorers list is present on the page, extract every scorer (playerNameAr, playerNameLatin, teamNameAr, teamNameLatin, goals, assists).
Never invent teams, scores, or table rows that do not appear in the scraped website data.

Catalog categories:
${categoriesSummary || 'none'}

ExistingTeams (match exact Arabic/Latin spelling when possible):
${existingList || 'none'}`;

    const { text: rawJsonText, providerUsed, attempts } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
      operation: 'scrape-sports-url',
      systemInstruction,
      promptText: `Selected sport: ${sportType || 'auto'}\nSelected competition: ${
        competitionName || 'auto'
      }\nAdmin note: ${prompt || 'استخرج كل النتائج والمباريات وجدول الترتيب والهدافين والملاعب بدقة'}\n\nScraped Website Content:\n${collectedChunks.join(
        '\n\n'
      )}`,
      geminiSchema: {
        type: Type.OBJECT,
        properties: {
          summaryAr: { type: Type.STRING },
          targetNodeId: { type: Type.STRING },
          categoriesToCreate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sportType: { type: Type.STRING },
                kind: { type: Type.STRING },
                competitionFormat: { type: Type.STRING },
                gender: { type: Type.STRING },
                nameAr: { type: Type.STRING },
                nameLatin: { type: Type.STRING },
                teamCount: { type: Type.INTEGER },
                promotionCount: { type: Type.INTEGER },
                relegationCount: { type: Type.INTEGER },
              },
            },
          },
          teamsToCreate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nameAr: { type: Type.STRING },
                nameLatin: { type: Type.STRING },
                shortCode: { type: Type.STRING },
                primaryColorHex: { type: Type.STRING },
                accentColorHex: { type: Type.STRING },
                country: { type: Type.STRING },
                gender: { type: Type.STRING },
                coachName: { type: Type.STRING },
                foundedYear: { type: Type.INTEGER },
                stadiumAr: { type: Type.STRING },
                stadiumLatin: { type: Type.STRING },
                stadiumCity: { type: Type.STRING },
                titlesCount: { type: Type.INTEGER },
                honors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
            },
          },
          matches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                round: { type: Type.STRING },
                groupLabel: { type: Type.STRING },
                date: { type: Type.STRING },
                time: { type: Type.STRING },
                venueName: { type: Type.STRING },
                venueCity: { type: Type.STRING },
                homeNameAr: { type: Type.STRING },
                homeNameLatin: { type: Type.STRING },
                awayNameAr: { type: Type.STRING },
                awayNameLatin: { type: Type.STRING },
                homeScore: { type: Type.NUMBER, nullable: true },
                awayScore: { type: Type.NUMBER, nullable: true },
                status: { type: Type.STRING },
                postponedReason: { type: Type.STRING },
              },
            },
          },
          standingsTable: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.NUMBER },
                teamNameAr: { type: Type.STRING },
                teamNameLatin: { type: Type.STRING },
                played: { type: Type.NUMBER },
                won: { type: Type.NUMBER },
                drawn: { type: Type.NUMBER },
                lost: { type: Type.NUMBER },
                goalsFor: { type: Type.NUMBER },
                goalsAgainst: { type: Type.NUMBER },
                diff: { type: Type.NUMBER },
                points: { type: Type.NUMBER },
              },
            },
          },
          topScorers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                playerNameAr: { type: Type.STRING },
                playerNameLatin: { type: Type.STRING },
                teamNameAr: { type: Type.STRING },
                teamNameLatin: { type: Type.STRING },
                goals: { type: Type.NUMBER },
                assists: { type: Type.NUMBER },
              },
            },
          },
        },
      },
      expectJson: true,
    });

    const parsed = extractJsonFromAiText(rawJsonText) as Record<string, unknown>;
    return res.json({
      ...parsed,
      sourcesUsed,
      providerUsed,
      attempts,
    });
  } catch (err) {
    const msg = toSafeApiError(err, 'Website scraping failed.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/scrape-sports-url', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/google-extract', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { query, competitionName, country, sportType, gender, season } = req.body as {
    query?: string;
    competitionName?: string;
    country?: string;
    sportType?: string;
    gender?: 'men' | 'women' | 'all';
    season?: string;
  };

  const cleanQuery = (query || competitionName || '').trim();
  if (!cleanQuery) {
    return res.status(400).json({ error: 'يرجى كتابة اسم البطولة أو الاستعلام المراد استخراجه من Google.' });
  }

  try {
    const result = await extractTournamentWithGoogleGrounding({
      query: cleanQuery,
      competitionName: competitionName?.trim(),
      country: country?.trim(),
      sportType: sportType?.trim(),
      gender,
      season: season?.trim(),
      actorUid: authCheck.uid,
    });

    recordServerAuditEvent({
      action: 'ai.google-extract',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${result.modelUsed}:${result.teams.length}teams`,
    });

    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر الاستخراج عبر بحث Google.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/google-extract', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/ai/google-extract-batch', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['results', 'news', 'standings', 'competitions', 'import', 'ai_use']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const { items } = req.body as {
    items?: Array<{
      nodeId?: string;
      query: string;
      competitionName?: string;
      country?: string;
      sportType?: string;
      gender?: 'men' | 'women' | 'all';
      season?: string;
    }>;
  };

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'يرجى تحديد بطولة واحدة على الأقل للاستخراج الدفعي.' });
  }

  try {
    const batchResult = await extractCompetitionBatchWithGoogleGrounding({
      items: items.slice(0, 6),
      actorUid: authCheck.uid,
    });

    recordServerAuditEvent({
      action: 'ai.google-extract-batch',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${batchResult.succeededCount}/${items.slice(0, 6).length}ok:${batchResult.totalTeamsExtracted}teams`,
    });

    return res.json(batchResult);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر الاستخراج الدفعي عبر بحث Google.');
    const status = msg.includes('أسرار الخادم') || msg.includes('الحد اليومي') ? 422 : 500;
    recordServerError('POST /api/ai/google-extract-batch', status, err);
    return res.status(status).json({ error: msg });
  }
});

// Unified Multi-AI Gateway Management Endpoints
app.post('/api/ai/test-provider', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['settings', 'ai_use', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { provider, model } = req.body as { provider?: ServerAiProviderId; model?: string };
  const validProviders: ServerAiProviderId[] = ['gemini', 'grok'];
  if (!provider || !validProviders.includes(provider)) {
    return res.status(400).json({ error: 'مزود الذكاء الاصطناعي غير صالح.' });
  }
  const result = await testAiProviderConnection(provider, model);
  return res.json(result);
});

app.post('/api/ai/compare', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['ai_use', 'results', 'news', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { providers, promptText, systemInstruction, expectJson } = req.body as {
    providers?: ServerAiProviderId[];
    promptText?: string;
    systemInstruction?: string;
    expectJson?: boolean;
  };
  if (!promptText || typeof promptText !== 'string' || !promptText.trim()) {
    return res.status(400).json({ error: 'يرجى إدخال نص للمقارنة.' });
  }
  try {
    const comparison = await compareAiProviders({
      providers: Array.isArray(providers) ? providers : ['gemini', 'grok'],
      promptText: promptText.slice(0, 12000),
      systemInstruction,
      expectJson: Boolean(expectJson),
      actorUid: authCheck.uid,
    });
    return res.json(comparison);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت مقارنة النماذج.');
    return res.status(422).json({ error: msg });
  }
});

app.get('/api/ai/metrics', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['settings', 'ai_use', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  return res.json(getAiUsageMetrics());
});

app.post('/api/ai/policy', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['all'], true);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const body = req.body as {
    defaultProvider?: ServerAiProviderId;
    fallbackOrder?: ServerAiProviderId[];
    disabledProviders?: ServerAiProviderId[];
    perUserDailyLimit?: number;
    preferredModels?: Partial<Record<ServerAiProviderId, string>>;
  };
  const updated = updateServerAiPolicy(body || {});
  recordServerAuditEvent({
    action: 'ai.policy.update',
    actorUid: authCheck.uid,
    role: 'admin',
    ok: true,
    detail: `default=${updated.defaultProvider || 'auto'}`,
  });
  return res.json({ policy: updated });
});

// Multi-Format Document & Batch Importer (CSV, JSON, XLSX, DOCX, PDF)
app.post('/api/import/parse-file', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['import', 'results', 'standings', 'competitions']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const {
    fileName,
    mimeType,
    base64Data,
    textData,
    useAiFallback,
    aiProvider,
    sportType,
    existingTeams,
    existingMatches,
  } = req.body as {
    fileName?: string;
    mimeType?: string;
    base64Data?: string;
    textData?: string;
    useAiFallback?: boolean;
    aiProvider?: string;
    sportType?: string;
    existingTeams?: Array<{ id: string; nameAr: string; nameLatin: string }>;
    existingMatches?: Array<{
      date: string;
      homeNameAr?: string;
      homeNameLatin?: string;
      awayNameAr?: string;
      awayNameLatin?: string;
    }>;
  };

  if (!fileName || typeof fileName !== 'string') {
    return res.status(400).json({ error: 'اسم الملف مطلوب.' });
  }

  try {
    const parsed = parseDocumentBuffer({
      fileName,
      mimeType,
      base64Data,
      textData,
    });

    // Optional AI assistance when extracting unstructured PDF/DOCX schedules
    let aiUsed: string | undefined;
    if (
      useAiFallback &&
      parsed.matches.length === 0 &&
      parsed.teams.length === 0 &&
      parsed.extractedText.trim().length > 20
    ) {
      try {
        const aiOut = await generateWithConfiguredAi({
          preferredProvider: aiProvider,
          allowedProviders: authCheck.allowedAiProviders,
          actorUid: authCheck.uid,
          operation: 'import-document-ai',
          systemInstruction: buildSportsSystemInstruction(sportType, '', 'auto', ''),
          promptText: `Extract teams, matches, and standings cleanly from this imported ${parsed.format.toUpperCase()} document text:\n${parsed.extractedText.slice(
            0,
            28000
          )}`,
          geminiSchema: SPORTS_JSON_SCHEMA,
          expectJson: true,
        });
        aiUsed = aiOut.providerUsed;
        const aiJson = extractJsonFromAiText(aiOut.text) as {
          matches?: typeof parsed.matches;
          teamsToCreate?: typeof parsed.teams;
          standingsTable?: typeof parsed.standings;
        };
        if (Array.isArray(aiJson.matches)) parsed.matches = aiJson.matches;
        if (Array.isArray(aiJson.teamsToCreate)) parsed.teams = aiJson.teamsToCreate;
        if (Array.isArray(aiJson.standingsTable)) parsed.standings = aiJson.standingsTable;
      } catch (aiErr) {
        parsed.warnings.push(
          `تعذر التحليل الآلي الإضافي بالنص: ${toSafeApiError(aiErr, 'AI fallback unavailable')}`
        );
      }
    }

    const validated = annotateDuplicatesAndValidate({
      matches: parsed.matches,
      teams: parsed.teams,
      existingTeams,
      existingMatches,
    });

    recordServerAuditEvent({
      action: 'import.parse-file',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${parsed.format}:${validated.matches.length}m/${validated.teams.length}t`,
    });

    return res.json({
      ...parsed,
      matches: validated.matches,
      teams: validated.teams,
      aiUsed,
    });
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت قراءة الملف المرفوع.');
    recordServerError('POST /api/import/parse-file', 422, err);
    return res.status(422).json({ error: msg });
  }
});

// Single-shot bulk today results sync (1 API call across all competitions)
app.post('/api/football-data/today-results', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { dateFrom, dateTo } = (req.body || {}) as { dateFrom?: string; dateTo?: string };
  try {
    const result = await syncDailyResultsBulk({
      dateFrom: typeof dateFrom === 'string' ? dateFrom : undefined,
      dateTo: typeof dateTo === 'string' ? dateTo : undefined,
    });
    recordServerAuditEvent({
      action: 'football-data.today-results',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${result.competitions.length}c/${result.matches.length}m`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر جلب نتائج اليوم دفعة واحدة.');
    const status = /غير مضبوط/.test(msg) ? 503 : /الحد المجاني/.test(msg) ? 429 : 502;
    recordServerError('POST /api/football-data/today-results', status, err);
    return res.status(status).json({ error: msg });
  }
});

// football-data.org Live Competitions, Teams & Matches Sync
app.post('/api/football-data/sync', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { dateFrom, dateTo, todayOnly } = (req.body || {}) as {
    dateFrom?: string;
    dateTo?: string;
    todayOnly?: boolean;
  };
  try {
    const result = todayOnly
      ? await syncDailyResultsBulk({
          dateFrom: typeof dateFrom === 'string' ? dateFrom : undefined,
          dateTo: typeof dateTo === 'string' ? dateTo : undefined,
        })
      : await syncAllFootballDataOverview({
          dateFrom: typeof dateFrom === 'string' ? dateFrom : undefined,
          dateTo: typeof dateTo === 'string' ? dateTo : undefined,
        });
    recordServerAuditEvent({
      action: todayOnly ? 'football-data.today-results' : 'football-data.sync',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${result.competitions.length}c/${result.matches.length}m`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت مزامنة football-data.org.');
    const status = /غير مضبوط/.test(msg) ? 503 : /الحد المجاني/.test(msg) ? 429 : 502;
    recordServerError('POST /api/football-data/sync', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.post('/api/football-data/competition', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { code, includeMatches, standingsOnly, matchesOnly } = (req.body || {}) as {
    code?: string;
    includeMatches?: boolean;
    standingsOnly?: boolean;
    matchesOnly?: boolean;
  };
  if (!code || typeof code !== 'string') {
    return res.status(400).json({ error: 'رمز البطولة مطلوب.' });
  }
  try {
    const result = await syncSingleFootballDataCompetition(code, {
      includeMatches: Boolean(includeMatches),
      standingsOnly: Boolean(standingsOnly),
      matchesOnly: Boolean(matchesOnly),
    });
    recordServerAuditEvent({
      action: 'football-data.competition',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${code}:${result.teams.length}t/${result.matches.length}m`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر جلب بيانات البطولة من football-data.org.');
    const status = /غير مضبوط/.test(msg)
      ? 503
      : /الحد المجاني/.test(msg)
      ? 429
      : /غير صالح/.test(msg)
      ? 400
      : 502;
    recordServerError('POST /api/football-data/competition', status, err);
    return res.status(status).json({ error: msg });
  }
});

// The Odds API: One-time free sports/tournaments discovery (0 quota cost)
app.post('/api/odds-api/sports', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { forceRefresh } = (req.body || {}) as { forceRefresh?: boolean };
  try {
    const result = await fetchOddsApiSportsCatalog({
      forceRefresh: Boolean(forceRefresh),
    });
    recordServerAuditEvent({
      action: 'odds-api.sports',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${result.sports.length}sports`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر استيراد قائمة البطولات من The Odds API.');
    const status = /غير مضبوط/.test(msg) ? 503 : /الحد المجاني|500 طلب/.test(msg) ? 429 : 502;
    recordServerError('POST /api/odds-api/sports', status, err);
    return res.status(status).json({ error: msg });
  }
});

// The Odds API: Scores & Results batch sync with 1-credit eco mode + 500/month quota enforcement
app.post('/api/odds-api/sync-scores', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { sportKeys, daysFrom, mode, sportMetaByKey } = (req.body || {}) as {
    sportKeys?: unknown;
    daysFrom?: unknown;
    mode?: unknown;
    sportMetaByKey?: Record<string, { group?: string; title?: string }>;
  };
  const syncMode = mode === 'selected_scores' ? 'selected_scores' : 'eco_single_credit';
  const sanitizedKeys = Array.isArray(sportKeys)
    ? sportKeys.filter((k): k is string => typeof k === 'string')
    : [];
  if (syncMode === 'selected_scores' && sanitizedKeys.length === 0) {
    return res.status(400).json({ error: 'يرجى تحديد بطولة واحدة على الأقل لمزامنة النتائج.' });
  }
  try {
    const result = await syncOddsApiScoresBatch({
      sportKeys: sanitizedKeys,
      daysFrom: typeof daysFrom === 'number' ? daysFrom : 0,
      mode: syncMode,
      sportMetaByKey:
        sportMetaByKey && typeof sportMetaByKey === 'object' ? sportMetaByKey : undefined,
    });
    recordServerAuditEvent({
      action: 'odds-api.sync-scores',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${syncMode}:${result.syncedSportKeys.length}k/${result.matches.length}m/-${result.creditsSpent}cr`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت مزامنة النتائج من The Odds API.');
    const status = /غير مضبوط/.test(msg)
      ? 503
      : /الحد المجاني|500 طلب/.test(msg)
      ? 429
      : /تحديد بطولة/.test(msg)
      ? 400
      : 502;
    recordServerError('POST /api/odds-api/sync-scores', status, err);
    return res.status(status).json({ error: msg });
  }
});

// LIRF.DZ Live Calendar & Standings Browser (read-only public 60s cached endpoint)
app.get('/api/lirf/calendar', proxyRateLimiter, async (req, res) => {
  const branchId =
    typeof req.query.branchId === 'string' && /^dz-inter-regions-[a-z0-9-]+$/.test(req.query.branchId.trim())
      ? req.query.branchId.trim()
      : undefined;
  const divisionRaw = typeof req.query.division === 'string' ? Number(req.query.division) : undefined;
  const divisionId = Number.isInteger(divisionRaw) ? divisionRaw : undefined;
  const matchdayRaw = typeof req.query.matchday === 'string' ? Number(req.query.matchday) : undefined;
  const matchday = Number.isInteger(matchdayRaw) ? matchdayRaw : undefined;
  const seasonRaw = typeof req.query.season === 'string' ? Number(req.query.season) : undefined;
  const seasonId = Number.isInteger(seasonRaw) ? seasonRaw : undefined;

  try {
    const result = await browseLirfCalendar({
      branchId,
      divisionId,
      matchday,
      seasonId,
    });
    return res.json({
      ...result,
      groups: LIRF_GROUP_MAPPINGS,
    });
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر جلب رزنامة ونتائج رابطة ما بين الرابطات (lirf.dz).');
    recordServerError('GET /api/lirf/calendar', 502, err);
    return res.status(502).json({ error: msg });
  }
});

// LIRF.DZ Live Results, Schedules, Logos & Standings Catalog Sync (Admin/Editor)
app.post('/api/lirf/sync', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const body = (req.body || {}) as {
    branchIds?: unknown;
    divisionIds?: unknown;
    mode?: unknown;
    fromRound?: unknown;
    toRound?: unknown;
    seasonId?: unknown;
  };
  const branchIds = Array.isArray(body.branchIds)
    ? body.branchIds.filter((b): b is string => typeof b === 'string' && /^dz-inter-regions-[a-z0-9-]+$/.test(b.trim()))
    : undefined;
  const divisionIds = Array.isArray(body.divisionIds)
    ? body.divisionIds.filter((d): d is number => typeof d === 'number' && Number.isInteger(d))
    : undefined;
  const mode =
    body.mode === 'range' || body.mode === 'all_rounds' ? body.mode : 'latest';
  const fromRound = typeof body.fromRound === 'number' ? body.fromRound : undefined;
  const toRound = typeof body.toRound === 'number' ? body.toRound : undefined;
  const seasonId = typeof body.seasonId === 'number' ? body.seasonId : undefined;

  try {
    const result = await syncLirfInterRegions({
      branchIds,
      divisionIds,
      mode,
      fromRound,
      toRound,
      seasonId,
    });
    recordServerAuditEvent({
      action: 'lirf.sync',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${mode}:${result.divisions.length}g/${result.matches.length}m/${result.standings.length}s`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت مزامنة نتائج ورزنامة ما بين الرابطات (lirf.dz).');
    recordServerError('POST /api/lirf/sync', 502, err);
    return res.status(502).json({ error: msg });
  }
});

// Multi-Provider Catalog (LNFA, El Heddaf, LNFF Women, 7 LRF Regionals, FABB, Post Extractor)
app.get('/api/multi-provider/catalog', (_req, res) => {
  return res.json({ sources: getProviderCatalogPublic() });
});

app.get('/api/multi-provider/browse', proxyRateLimiter, async (req, res) => {
  const rawSourceId = typeof req.query.sourceId === 'string' ? req.query.sourceId.trim() : '';
  const sourceSpec = MULTI_PROVIDER_BY_ID.get(rawSourceId as MultiProviderSourceId);
  if (!sourceSpec) {
    return res.status(400).json({ error: 'معرّف المزود غير صالح أو غير مدرج في القائمة المسموحة.' });
  }

  const rawDivisionKey =
    typeof req.query.divisionKey === 'string' && req.query.divisionKey.trim()
      ? req.query.divisionKey.trim()
      : undefined;
  if (rawDivisionKey && !sourceSpec.divisions.some((d) => d.divisionKey === rawDivisionKey)) {
    return res.status(400).json({ error: 'معرّف القسم غير مدرج تحت هذا المزود.' });
  }

  let roundNumber: number | undefined;
  if (typeof req.query.round === 'string' && req.query.round.trim() !== '') {
    const parsedRound = Number(req.query.round);
    if (!Number.isInteger(parsedRound) || parsedRound < 1 || parsedRound > 99) {
      return res.status(400).json({ error: 'رقم الجولة غير صالح.' });
    }
    roundNumber = parsedRound;
  }

  try {
    const payload = await browseMultiProvider({
      sourceId: sourceSpec.sourceId,
      divisionKey: rawDivisionKey,
      roundNumber,
    });
    return res.json(payload);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر تصفح الرزنامة والترتيب المباشر من المزود المختار.');
    recordServerError('GET /api/multi-provider/browse', 502, err);
    return res.status(502).json({ error: msg });
  }
});

app.post('/api/multi-provider/sync', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const body = (req.body || {}) as {
    sourceIds?: unknown;
    divisionKeysBySource?: unknown;
  };

  let sourceIds: MultiProviderSourceId[] | undefined;
  if (body.sourceIds !== undefined) {
    if (!Array.isArray(body.sourceIds)) {
      return res.status(400).json({ error: 'صيغة قائمة المزودين غير صالحة.' });
    }
    const filtered: MultiProviderSourceId[] = [];
    for (const raw of body.sourceIds) {
      if (typeof raw !== 'string') {
        return res.status(400).json({ error: 'معرّف مزود غير صالح.' });
      }
      const trimmed = raw.trim() as MultiProviderSourceId;
      if (!MULTI_PROVIDER_BY_ID.has(trimmed)) {
        return res.status(400).json({ error: `المزود "${trimmed}" غير مدرج في القائمة المسموحة.` });
      }
      if (!filtered.includes(trimmed)) filtered.push(trimmed);
    }
    sourceIds = filtered;
  }

  const divisionKeysBySource: Partial<Record<MultiProviderSourceId, string[]>> = {};
  if (body.divisionKeysBySource && typeof body.divisionKeysBySource === 'object' && !Array.isArray(body.divisionKeysBySource)) {
    for (const [sidRaw, keysRaw] of Object.entries(body.divisionKeysBySource as Record<string, unknown>)) {
      const spec = MULTI_PROVIDER_BY_ID.get(sidRaw as MultiProviderSourceId);
      if (!spec || !Array.isArray(keysRaw)) continue;
      const allowedSet = new Set(spec.divisions.map((d) => d.divisionKey));
      const cleanKeys = keysRaw.filter((k): k is string => typeof k === 'string' && allowedSet.has(k.trim())).map((k) => k.trim());
      if (cleanKeys.length > 0) {
        divisionKeysBySource[spec.sourceId] = cleanKeys;
      }
    }
  }

  try {
    const result = await syncMultiProviderSources({
      sourceIds,
      divisionKeysBySource,
    });
    recordServerAuditEvent({
      action: 'multi-provider.sync',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${result.syncedSources.length}src/${result.matches.length}m/${result.standings.length}s`,
    });
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذرت المزامنة متعددة المصادر للبطولات.');
    recordServerError('POST /api/multi-provider/sync', 502, err);
    return res.status(502).json({ error: msg });
  }
});

const EXTRACT_ALLOWED_SPORTS = new Set([
  'football',
  'basketball',
  'handball',
  'volleyball',
  'futsal',
]);

app.post('/api/multi-provider/extract-post', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['competitions', 'results', 'import'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const body = (req.body || {}) as {
    text?: unknown;
    targetNodeId?: unknown;
    sportType?: unknown;
    gender?: unknown;
    season?: unknown;
    useAiFallback?: unknown;
  };

  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 40_000) {
    return res.status(400).json({ error: 'يرجى لصق نص المنشور أو الجدول (بحد أقصى 40,000 حرف).' });
  }

  const targetNodeId = typeof body.targetNodeId === 'string' ? body.targetNodeId.trim() : '';
  if (!targetNodeId || targetNodeId.length > 120 || !/^[a-zA-Z0-9_-]+$/.test(targetNodeId)) {
    return res.status(400).json({ error: 'معرّف البطولة المستهدفة غير صالح.' });
  }

  const sportTypeRaw = typeof body.sportType === 'string' ? body.sportType.trim() : 'volleyball';
  if (!EXTRACT_ALLOWED_SPORTS.has(sportTypeRaw)) {
    return res.status(400).json({ error: 'نوع الرياضة غير مدعوم في مستخرج الجداول.' });
  }

  const gender: 'men' | 'women' = body.gender === 'women' ? 'women' : 'men';
  const season =
    typeof body.season === 'string' && body.season.trim()
      ? body.season.trim().slice(0, 30)
      : '2026/2027';
  const useAiFallback = Boolean(body.useAiFallback);

  try {
    const extracted = await extractSportsPostWithOptionalAi({
      text,
      targetNodeId,
      sportType: sportTypeRaw as 'football' | 'basketball' | 'handball' | 'volleyball' | 'futsal',
      gender,
      season,
      useAiFallback,
      allowedProviders: authCheck.allowedAiProviders,
      actorUid: authCheck.uid,
    });
    recordServerAuditEvent({
      action: 'multi-provider.extract-post',
      actorUid: authCheck.uid,
      role: authCheck.isAdmin ? 'admin' : 'editor',
      ok: true,
      detail: `${targetNodeId}:${extracted.matches.length}m/${extracted.standings.length}s`,
    });
    return res.json(extracted);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر تحليل النص الملصق.');
    recordServerError('POST /api/multi-provider/extract-post', 500, err);
    return res.status(500).json({ error: msg });
  }
});

const MATCH_ENRICH_TTL_MS = 45_000;
const matchEnrichCache = new Map<string, { payload: unknown; expiresAt: number }>();
const matchEnrichInFlight = new Map<string, Promise<unknown>>();

async function getCachedMatchEnrich(
  cacheKey: string,
  loader: () => Promise<unknown>
): Promise<unknown> {
  const now = Date.now();
  const hit = matchEnrichCache.get(cacheKey);
  if (hit && hit.expiresAt > now) {
    return hit.payload;
  }
  const existingFlight = matchEnrichInFlight.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }
  const promise = loader()
    .then((payload) => {
      if (matchEnrichCache.size > 400) {
        const firstKey = matchEnrichCache.keys().next().value;
        if (firstKey) matchEnrichCache.delete(firstKey);
      }
      matchEnrichCache.set(cacheKey, {
        payload,
        expiresAt: Date.now() + MATCH_ENRICH_TTL_MS,
      });
      return payload;
    })
    .finally(() => {
      matchEnrichInFlight.delete(cacheKey);
    });
  matchEnrichInFlight.set(cacheKey, promise);
  return promise;
}

app.get('/api/football-data/match/:id', async (req, res) => {
  const rawId = String(req.params.id || '').trim();
  if (!/^\d{1,10}$/.test(rawId)) {
    return res.status(400).json({ error: 'معرّف المباراة غير صالح.' });
  }
  const matchId = Number(rawId);
  if (!Number.isSafeInteger(matchId) || matchId <= 0) {
    return res.status(400).json({ error: 'معرّف المباراة غير صالح.' });
  }
  const qCode = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase().slice(0, 8) : undefined;
  const qDate = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
    ? req.query.date.trim()
    : undefined;
  const qHome = typeof req.query.home === 'string' ? req.query.home.trim().slice(0, 80) : undefined;
  const qAway = typeof req.query.away === 'string' ? req.query.away.trim().slice(0, 80) : undefined;
  const qBackground = req.query.background === '1' || req.query.background === 'true';
  const qLineups = req.query.lineups === '1' || req.query.lineups === 'true';

  const cacheKey = `fd:${matchId}:${qBackground ? 'bg' : 'full'}:${qLineups ? '1' : '0'}`;
  try {
    const result = await getCachedMatchEnrich(cacheKey, () =>
      fetchFootballDataMatchDetails(matchId, false, {
        ...(qCode ? { competitionCode: qCode } : {}),
        ...(qDate ? { date: qDate } : {}),
        ...(qHome ? { homeName: qHome } : {}),
        ...(qAway ? { awayName: qAway } : {}),
        backgroundOnly: qBackground,
        includeLineups: qLineups || !qBackground,
      })
    );
    res.setHeader('Cache-Control', 'public, max-age=45, stale-while-revalidate=120');
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر جلب تفاصيل المباراة من football-data.org.');
    const status = /غير مضبوط/.test(msg)
      ? 503
      : /الحد المجاني/.test(msg)
      ? 429
      : 502;
    recordServerError('GET /api/football-data/match/:id', status, err);
    return res.status(status).json({ error: msg });
  }
});

app.get('/api/matches/enrich', footballDataRateLimiter, async (req, res) => {
  const qCode = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase().slice(0, 8) : undefined;
  const qDate = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date.trim())
    ? req.query.date.trim()
    : undefined;
  const qHome = typeof req.query.home === 'string' ? req.query.home.trim().slice(0, 80) : '';
  const qAway = typeof req.query.away === 'string' ? req.query.away.trim().slice(0, 80) : '';
  const qLineups = req.query.lineups === '1' || req.query.lineups === 'true';
  if (!qHome || !qAway) {
    return res.status(400).json({ error: 'أسماء الفريقين مطلوبة.' });
  }
  const cacheKey = `espn:${qCode || ''}:${qDate || ''}:${qHome.toLowerCase()}:${qAway.toLowerCase()}:${qLineups ? '1' : '0'}`;
  try {
    const enriched = await getCachedMatchEnrich(cacheKey, () =>
      findAndEnrichMatchViaEspn({
        competitionCode: qCode,
        date: qDate,
        homeNames: [qHome],
        awayNames: [qAway],
        includeLineups: qLineups,
      })
    );
    res.setHeader('Cache-Control', 'public, max-age=45, stale-while-revalidate=120');
    return res.json({ match: enriched });
  } catch {
    return res.json({ match: null });
  }
});

app.get('/api/football-data/scorers/:code', async (req, res) => {
  const cleanCode = String(req.params.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(cleanCode)) {
    return res.status(400).json({ error: 'رمز البطولة غير صالح.' });
  }
  try {
    const result = await fetchFootballDataCompetitionScorers(cleanCode);
    return res.json(result);
  } catch (err) {
    const msg = toSafeApiError(err, 'تعذر جلب قائمة الهدافين من football-data.org.');
    const status = /غير مضبوط/.test(msg)
      ? 503
      : /الحد المجاني/.test(msg)
      ? 429
      : /غير صالح/.test(msg)
      ? 400
      : 502;
    recordServerError('GET /api/football-data/scorers/:code', status, err);
    return res.status(status).json({ error: msg });
  }
});

// Supabase Runtime Config Binding & Account Deletion
app.get('/api/supabase/runtime-config', (_req, res) => {
  return res.json(getPublicSupabaseConfigStatus());
});

app.post('/api/supabase/runtime-config', async (req, res) => {
  const { url, anonKey } = (req.body || {}) as { url?: string; anonKey?: string };
  const normalized = normalizeServerSupabasePair(url, anonKey);
  if (!normalized) {
    return res.status(400).json({
      error: 'رابط أو مفتاح Supabase غير صالح (يجب أن يكون رابط مشروع *.supabase.co بصيغة HTTPS).',
    });
  }

  const existing = getBoundSupabaseConfig();
  if (existing && existing.source === 'env') {
    return res.json({
      ok: true,
      bound: true,
      url: existing.url,
      source: 'env',
    });
  }

  if (existing && (existing.url !== normalized.url || existing.anonKey !== normalized.anonKey)) {
    const authCheck = await verifyCallerAccess(req, ['all'], true);
    if (!authCheck.ok) {
      return res.status(403).json({
        error: 'الخادم مربوط مسبقاً بمشروع Supabase آخر. تغييره يتطلب صلاحية المدير العام.',
      });
    }
  }

  // Verify the provided Supabase URL + Anon Key respond before binding
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const probe = await fetch(`${normalized.url}/rest/v1/`, {
      signal: controller.signal,
      headers: {
        apikey: normalized.anonKey,
        Authorization: `Bearer ${normalized.anonKey}`,
      },
    });
    if (probe.status === 401 || probe.status === 403) {
      return res.status(400).json({ error: 'مفتاح Anon Key غير مقبول من مشروع Supabase.' });
    }
  } catch {
    return res.status(400).json({ error: 'تعذر الوصول إلى مشروع Supabase المحدد.' });
  } finally {
    clearTimeout(timeout);
  }

  saveRuntimeSupabaseConfig(normalized);
  return res.json({
    ok: true,
    bound: true,
    url: normalized.url,
    source: 'runtime',
  });
});

app.delete('/api/auth/account', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const deleted = await deleteSupabaseAuthUserByAdmin(auth.uid);
  return res.json({ ok: true, authDeleted: deleted });
});

// Admin Diagnostics & Editor UID Resolution
app.get('/api/admin/diagnostics', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['all'], true);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  return res.json({
    ...getServerDiagnostics(),
    providers: getAiProvidersPublicStatus(),
    footballData: getFootballDataPublicStatus(),
  });
});

app.post('/api/admin/editors/resolve-uid', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['all'], true);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { email } = req.body as { email?: string };
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'البريد الإلكتروني مطلوب.' });
  }
  const header = req.headers.authorization || '';
  const callerToken = header.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  const resolved = await resolveSupabaseUidByEmail(email, callerToken);
  return res.json(resolved);
});

const translateResponseCache = new Map<
  string,
  { translations: unknown; providerUsed: string; expiresAt: number }
>();

app.post('/api/ai/translate', translateRateLimiter, async (req, res) => {
  const { texts, dictionary, targetLang, targetLanguage, aiProvider, aiModel } = req.body as {
    texts?: Record<string, string>;
    dictionary?: Record<string, string>;
    targetLang?: string;
    targetLanguage?: string;
    aiProvider?: string;
    aiModel?: string;
  };

  const payloadDict = texts || dictionary;
  const resolvedTarget = (targetLang || targetLanguage || '').trim();

  if (!payloadDict || typeof payloadDict !== 'object' || Array.isArray(payloadDict) || !resolvedTarget) {
    return res.status(400).json({ error: 'dictionary/texts and targetLanguage are required.' });
  }
  if (!/^[a-z]{2,5}(-[A-Za-z0-9]{2,4})?$/.test(resolvedTarget)) {
    return res.status(400).json({ error: 'Invalid targetLanguage code.' });
  }

  const entries = Object.entries(payloadDict);
  if (entries.length === 0 || entries.length > 65) {
    return res.status(400).json({ error: 'Dictionary must contain between 1 and 65 keys.' });
  }
  const sanitizedDict: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (typeof v !== 'string') continue;
    sanitizedDict[k.slice(0, 80)] = v.slice(0, 400);
  }
  if (Object.keys(sanitizedDict).length === 0) {
    return res.status(400).json({ error: 'No valid string entries to translate.' });
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${resolvedTarget}|${aiProvider || ''}|${aiModel || ''}|${JSON.stringify(sanitizedDict)}`)
    .digest('hex');
  const cached = translateResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return res.json({
      translations: cached.translations,
      translated: cached.translations,
      providerUsed: cached.providerUsed,
      cached: true,
    });
  }

  try {
    const { text: rawJsonText, providerUsed } = await generateWithConfiguredAi({
      preferredProvider: aiProvider,
      modelOverride: aiModel,
      operation: 'translate',
      promptText: `Translate the following JSON dictionary values into target language code "${resolvedTarget}". Keep sports club proper nouns in Latin characters if present. Return JSON with identical keys.\n${JSON.stringify(
        sanitizedDict
      )}`,
      expectJson: true,
    });
    const translated = extractJsonFromAiText(rawJsonText);
    if (translateResponseCache.size >= 60) {
      const oldestKey = translateResponseCache.keys().next().value;
      if (oldestKey) translateResponseCache.delete(oldestKey);
    }
    translateResponseCache.set(cacheKey, {
      translations: translated,
      providerUsed,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    });
    return res.json({ translations: translated, translated, providerUsed });
  } catch (err) {
    const msg = toSafeApiError(err, 'Translation failed.');
    recordServerError('POST /api/ai/translate', 500, err);
    return res.status(500).json({ error: msg });
  }
});

// Telegram Login Widget config, Deep-Link Bot Code Verification & HMAC-SHA256 verification
app.get('/api/auth/telegram/config', async (_req, res) => {
  const tg = await resolveTelegramBotCredsAsync();
  const safeBotUsername = isValidTelegramBotUsername(tg.botUsername) ? tg.botUsername : null;
  res.json({
    configured: Boolean(tg.configured && safeBotUsername),
    botUsername: safeBotUsername,
  });
});

app.post('/api/auth/telegram/start-verification', async (_req, res) => {
  const challenge = await createTelegramCodeChallenge();
  res.json(challenge);
});

app.post('/api/auth/telegram/check-verification', async (req, res) => {
  const { pollToken } = req.body as { pollToken?: string };
  if (!pollToken) {
    return res.status(400).json({ error: 'pollToken is required.' });
  }
  try {
    const result = await checkTelegramCodeVerification(pollToken);
    return res.json(result);
  } catch (err) {
    return res.status(422).json({
      error: toSafeApiError(err, 'Telegram verification check failed.'),
    });
  }
});

app.post('/api/auth/telegram/send-otp', async (req, res) => {
  const { identifier } = (req.body || {}) as { identifier?: string };
  try {
    const result = await requestTelegramFourDigitOtp(identifier || '');
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      error: toSafeApiError(err, 'تعذر إرسال كود التحقق عبر بوت تيليغرام.'),
    });
  }
});

app.post('/api/auth/telegram/check-otp-delivery', async (req, res) => {
  const { otpToken } = (req.body || {}) as { otpToken?: string };
  if (!otpToken) {
    return res.status(400).json({ error: 'otpToken is required.' });
  }
  try {
    const result = await checkTelegramOtpDelivery(otpToken);
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      error: toSafeApiError(err, 'تعذر التحقق من وصول الكود عبر البوت.'),
    });
  }
});

app.post('/api/auth/telegram/verify-otp', async (req, res) => {
  const { otpToken, code } = (req.body || {}) as { otpToken?: string; code?: string };
  if (!otpToken || !code) {
    return res.status(400).json({ error: 'يرجى إدخال الكود السري المكون من 4 أرقام.' });
  }
  try {
    const result = await verifyTelegramFourDigitOtp(otpToken, code);
    return res.json(result);
  } catch (err) {
    return res.status(401).json({
      error: toSafeApiError(err, 'فشل التحقق من الكود السري.'),
    });
  }
});

app.post('/api/auth/telegram/webhook', (req, res) => {
  const secret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return res.status(403).json({ ok: false, error: 'Webhook secret not configured.' });
  }
  const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '').trim();
  if (!timingSafeCompare(incomingSecret, secret)) {
    return res.status(403).json({ ok: false });
  }
  const update = (req.body || {}) as { message?: Parameters<typeof recordTelegramBotMessage>[0] };
  recordTelegramBotMessage(update?.message);
  return res.json({ ok: true });
});

app.post('/api/auth/telegram/verify', (req, res) => {
  const { botToken } = getTelegramBotCreds();
  if (!botToken) {
    return res.status(422).json({
      error: 'Telegram login is not configured on the server yet (TELEGRAM_BOT_TOKEN missing).',
    });
  }

  const payload = req.body as Record<string, string | number | undefined>;
  const receivedHash = typeof payload.hash === 'string' ? payload.hash : '';
  const authDate = Number(payload.auth_date || 0);
  if (!receivedHash || !payload.id || !authDate) {
    return res.status(400).json({ error: 'Invalid Telegram auth payload.' });
  }

  // Reject stale payloads older than 24 hours
  if (Math.floor(Date.now() / 1000) - authDate > 86400) {
    return res.status(401).json({ error: 'Telegram session expired.' });
  }

  const dataCheckString = Object.keys(payload)
    .filter((k) => k !== 'hash' && payload[k] !== undefined && payload[k] !== '')
    .sort()
    .map((k) => `${k}=${payload[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(botToken).digest();
  const expectedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (!timingSafeCompare(expectedHash, receivedHash)) {
    return res.status(401).json({ error: 'Telegram signature verification failed.' });
  }

  const firstName = String(payload.first_name || '').trim();
  const lastName = String(payload.last_name || '').trim();
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || String(payload.username || 'Telegram User');

  const tgUser = {
    uid: `tg_${payload.id}`,
    telegramId: Number(payload.id),
    username: String(payload.username || `tg_${payload.id}`).slice(0, 32),
    displayName,
    avatarUrl: typeof payload.photo_url === 'string' ? payload.photo_url : undefined,
  };
  recordVerifiedTelegramUser(tgUser);

  return res.json({
    verified: true,
    sessionToken: createTelegramSessionToken(tgUser.uid),
    user: {
      uid: tgUser.uid,
      username: tgUser.username,
      displayName: tgUser.displayName,
      avatarUrl: tgUser.avatarUrl,
    },
  });
});

app.post('/api/auth/telegram/set-password', (req, res) => {
  const { sessionToken, newPassword } = req.body as {
    sessionToken?: string;
    newPassword?: string;
  };
  const verified = verifyTelegramSessionToken(sessionToken || '');
  if (!verified.valid || !verified.uid) {
    return res.status(401).json({ error: 'جلسة تيليغرام غير صالحة أو منتهية.' });
  }
  const result = setTelegramUserPassword(verified.uid, newPassword || '');
  if (!result.ok) {
    return res.status(400).json({ error: result.error });
  }
  return res.json({ ok: true });
});

app.post('/api/auth/telegram/password-login', (req, res) => {
  const { identifier, password } = req.body as {
    identifier?: string;
    password?: string;
  };
  const result = authenticateTelegramPassword(identifier || '', password || '');
  if (!result.ok || !result.user) {
    return res.status(401).json({ error: result.error || 'بيانات الدخول غير صحيحة.' });
  }
  return res.json({
    verified: true,
    sessionToken: result.sessionToken,
    user: result.user,
  });
});

app.get('/api/admin/telegram-users', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['all', 'moderation'], false);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  return res.json({ users: listTelegramUsersPublic() });
});

app.post('/api/admin/cache/clear', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['all'], true);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  pruneFootballDataCaches();
  pruneEspnCaches();
  pruneModerationCaches();
  pruneAiProviderCaches();
  pruneTelegramBotState();
  recordServerAuditEvent({
    action: 'admin.cache.clear',
    actorUid: authCheck.uid,
    role: 'admin',
    ok: true,
    detail: 'Super Admin manual full server cache purge',
  });
  return res.json({
    ok: true,
    clearedAt: new Date().toISOString(),
  });
});

// =====================================================================
// Chat Platform Security, Moderation, Invite Codes & Retention Routes
// =====================================================================
app.post('/api/chat/moderate', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const body = req.body as {
    groupId?: string;
    authorName?: string;
    text?: string;
    isAdminAuthor?: boolean;
    groupModeration?: {
      strictness?: 'low' | 'medium' | 'high';
      blockLinks?: boolean;
      allowTrustedLinks?: boolean;
      autoMuteMinutes?: number;
    };
  };
  if (!body.groupId || typeof body.groupId !== 'string' || typeof body.text !== 'string') {
    return res.status(400).json({ error: 'معرّف المجموعة ونص الرسالة مطلوبان.' });
  }
  const evaluation = evaluateMessageModeration({
    groupId: body.groupId,
    authorId: auth.uid,
    authorName: body.authorName,
    text: body.text.slice(0, 1200),
    isAdminAuthor: Boolean(body.isAdminAuthor) && auth.email === 'kharroubisidahmed@gmail.com',
    groupModeration: body.groupModeration,
  });
  return res.json(evaluation);
});

app.get('/api/chat/moderation-policy', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['moderation', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : undefined;
  return res.json({
    policy: getServerModerationPolicy(),
    incidents: listModerationIncidents(groupId),
  });
});

app.put('/api/chat/moderation-policy', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['moderation', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const patch = (req.body || {}) as Partial<ServerModerationPolicy>;
  const policy = updateServerModerationPolicy(patch);
  recordServerAuditEvent({
    action: 'chat.moderation.policy.update',
    actorUid: authCheck.uid,
    role: authCheck.isAdmin ? 'admin' : 'editor',
    ok: true,
    detail: `strictness=${policy.strictness}`,
  });
  return res.json({ policy });
});

app.post('/api/chat/moderation/review', async (req, res) => {
  const authCheck = await verifyCallerAccess(req, ['moderation', 'all']);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }
  const { incidentId, decision } = req.body as {
    incidentId?: string;
    decision?: 'republish' | 'confirm_delete' | 'resolve';
  };
  if (!incidentId || !decision) {
    return res.status(400).json({ error: 'بيانات المراجعة ناقصة.' });
  }
  const updated = resolveModerationIncident({
    incidentId,
    decision,
    reviewerUid: authCheck.uid,
  });
  if (!updated) {
    return res.status(404).json({ error: 'السجل غير موجود.' });
  }
  return res.json({ incident: updated });
});

app.post('/api/chat/invite-code/generate', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  return res.json({ code: generateSixDigitInviteCode() });
});

app.post('/api/chat/invite-code/verify', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const { providedCode, state } = req.body as {
    providedCode?: string;
    state?: ServerInviteCodeState;
  };
  if (!providedCode || !state || !state.code) {
    return res.status(400).json({ error: 'رمز الدعوة وإعدادات التحقق مطلوبة.' });
  }
  const result = verifyInviteCodeAttempt({ providedCode, state });
  return res.status(result.valid ? 200 : 403).json(result);
});

app.post('/api/chat/team-invite/plan', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const body = req.body as {
    groupId?: string;
    teamId?: string;
    lastTeamInviteAt?: string;
    cooldownDays?: number;
    maxBatchSize?: number;
    teamFollowers?: Array<{ uid: string; isBanned?: boolean }>;
    existingMemberUids?: string[];
    declinedOrBlockedUids?: string[];
  };
  if (!body.groupId || !body.teamId) {
    return res.status(400).json({ error: 'معرّف المجموعة والفريق مطلوبان.' });
  }
  const plan = buildMonthlyTeamInviteBatch({
    groupId: body.groupId,
    teamId: body.teamId,
    lastTeamInviteAt: body.lastTeamInviteAt,
    cooldownDays: body.cooldownDays,
    maxBatchSize: body.maxBatchSize,
    teamFollowers: Array.isArray(body.teamFollowers) ? body.teamFollowers : [],
    existingMemberUids: Array.isArray(body.existingMemberUids) ? body.existingMemberUids : [],
    declinedOrBlockedUids: Array.isArray(body.declinedOrBlockedUids) ? body.declinedOrBlockedUids : [],
  });
  return res.status(plan.allowed ? 200 : 429).json(plan);
});

app.post('/api/chat/retention/run', async (req, res) => {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const body = req.body as {
    groupId?: string;
    messages?: Array<{ id: string; createdAt: string; isPinned?: boolean; isAd?: boolean }>;
    policy?: {
      maxMessages?: number;
      mode?: 'delete' | 'archive';
      retentionDays?: number;
      exemptPinned?: boolean;
      exemptActiveAds?: boolean;
    };
  };
  if (!body.groupId || !Array.isArray(body.messages)) {
    return res.status(400).json({ error: 'بيانات المجموعة والرسائل مطلوبة.' });
  }
  const result = evaluateMessageRetentionCleanup({
    groupId: body.groupId,
    messages: body.messages,
    policy: body.policy,
  });
  return res.json(result);
});

  // Never let unmatched /api/* routes fall through to Vite SPA HTML (prevents "<!doctype ... is not valid JSON")
  app.all('/api/*', (req, res) => {
    return res.status(404).json({
      error: `نقطة نهاية API غير موجودة: ${req.method} ${req.path}`,
    });
  });

  // Ensure any Express/body-parser error on /api/* returns JSON without leaking stack details
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      recordServerError(`API ${req.method} ${req.path}`, status, err);
      return res.status(status).json({
        error: toSafeApiError(err, 'خطأ داخلي في الخادم.'),
      });
    }
    return next(err);
  });

  return app;
}

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createDzSportApp();

  const isTestEnv =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((a) => a === '--test' || a.endsWith('.test.ts'));

  if (process.env.NODE_ENV !== 'production' && !isTestEnv) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'index.html' || base === 'sw.js' || base === 'registerSW.js') {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|png|svg|webp)$/i.test(base)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(?:png|jpg|jpeg|webp|svg|ico|woff2?)$/i.test(base)) {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/assets/') || req.path.startsWith('/api/')) {
        return res.status(404).end();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Periodic 5-minute memory cache sweep so server RAM never bloats across long runs
  const sweepTimer = setInterval(() => {
    pruneFootballDataCaches();
    pruneOddsApiCaches();
    pruneEspnCaches();
    pruneModerationCaches();
    pruneAiProviderCaches();
    pruneTelegramBotState();
    pruneMultiProviderCaches();
  }, 5 * 60_000);
  sweepTimer.unref?.();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DZ PRO SPORT server listening on http://0.0.0.0:${PORT}`);
  });
}

const isTestProcess =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.argv.some((a) => a === '--test' || a.endsWith('.test.ts'));

if (!isTestProcess) {
  startServer();
}
