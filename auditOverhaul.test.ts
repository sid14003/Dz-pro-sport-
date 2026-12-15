import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import { createTelegramSessionToken, verifyTelegramSessionToken } from '../server/telegramBot';
import {
  evaluateMessageModeration,
  resetModerationStateForTests,
  updateServerModerationPolicy,
} from '../server/moderationEngine';
import {
  INITIAL_ATHLETES,
  INITIAL_CATEGORIES,
  INITIAL_MATCHES,
  INITIAL_SPORTS,
  INITIAL_TEAMS,
} from '../src/data/seedCatalog';
import { applyCuratedCoverageToCatalog } from '../src/data/curatedCountryCatalog';
import {
  FIRESTORE_SAFE_CATALOG_BYTES,
  prepareCatalogForCloudStorage,
  utf8ByteLength,
} from '../src/utils/catalogSerializer';

describe('Audit Overhaul — Security, CORS, Body Limits & Storage Compaction', () => {
  let server: http.Server;
  let baseUrl: string;
  const origEnv = { ...process.env };

  before(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    process.env.ALLOWED_ORIGINS = 'https://dzprosport.example';
    const app = createDzSportApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    process.env = origEnv;
    resetModerationStateForTests();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('never signs Telegram session tokens with static "local" secret when env vars are unset', () => {
    const savedSession = process.env.TELEGRAM_SESSION_SECRET;
    const savedBot = process.env.TELEGRAM_BOT_TOKEN;
    const savedAdmin = process.env.ADMIN_ACCESS_CODE;
    delete process.env.TELEGRAM_SESSION_SECRET;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.ADMIN_ACCESS_CODE;

    try {
      const token = createTelegramSessionToken('tg_424242');
      assert.equal(verifyTelegramSessionToken(token).valid, true);
      assert.equal(verifyTelegramSessionToken(token).uid, 'tg_424242');

      const [payloadB64, sig] = token.split('.');
      const staticLocalSig = crypto.createHmac('sha256', 'local').update(payloadB64).digest('hex');
      assert.notEqual(sig, staticLocalSig);
    } finally {
      process.env.TELEGRAM_SESSION_SECRET = savedSession;
      process.env.TELEGRAM_BOT_TOKEN = savedBot;
      process.env.ADMIN_ACCESS_CODE = savedAdmin;
    }
  });

  it('fails closed on /api/auth/telegram/webhook when TELEGRAM_WEBHOOK_SECRET is missing or wrong', async () => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    const resUnset = await fetch(`${baseUrl}/api/auth/telegram/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update_id: 1 }),
    });
    assert.equal(resUnset.status, 403);

    process.env.TELEGRAM_WEBHOOK_SECRET = 'super_secret_hook_token_123';
    const resWrong = await fetch(`${baseUrl}/api/auth/telegram/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-bot-api-secret-token': 'wrong_token',
      },
      body: JSON.stringify({ update_id: 2 }),
    });
    assert.equal(resWrong.status, 403);

    const resOk = await fetch(`${baseUrl}/api/auth/telegram/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-bot-api-secret-token': 'super_secret_hook_token_123',
      },
      body: JSON.stringify({ update_id: 3 }),
    });
    assert.equal(resOk.status, 200);
  });

  it('enforces strict CORS origins without wildcard reflection', async () => {
    const allowedRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://dzprosport.example' },
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers.get('access-control-allow-origin'), 'https://dzprosport.example');
    assert.match(allowedRes.headers.get('vary') || '', /Origin/);

    const evilRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(evilRes.status, 200);
    assert.equal(evilRes.headers.get('access-control-allow-origin'), null);
  });

  it('enforces 1mb JSON limit on standard routes while allowing >1mb on multimodal/import routes', async () => {
    const oversizedPayload = JSON.stringify({ text: 'a'.repeat(1_300_000) });

    const stdRes = await fetch(`${baseUrl}/api/ai/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedPayload,
    });
    assert.equal(stdRes.status, 413);

    // /api/import/parse-file has largeJsonParser (25mb) and auth middleware after body parsing -> 401 (not 413)
    const importRes = await fetch(`${baseUrl}/api/import/parse-file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedPayload,
    });
    assert.equal(importRes.status, 401);
  });

  it('compiles and refreshes cached moderation lexicon when policy updates', () => {
    resetModerationStateForTests();
    updateServerModerationPolicy({
      blockedWordsAr: ['كازينووهمي'],
    });
    const blocked = evaluateMessageModeration(
      {
        authorId: 'u1',
        authorName: 'Fan',
        groupId: 'general',
        text: 'انضم الى كازينووهمي الان',
      },
      Date.now()
    );
    assert.equal(blocked.allowed, false);

    updateServerModerationPolicy({
      blockedWordsAr: ['كلمةمحظورةجديدة'],
    });
    const previouslyBlocked = evaluateMessageModeration(
      {
        authorId: 'u2',
        authorName: 'Fan2',
        groupId: 'general',
        text: 'كازينووهمي',
      },
      Date.now()
    );
    assert.equal(previouslyBlocked.allowed, true);

    const newlyBlocked = evaluateMessageModeration(
      {
        authorId: 'u3',
        authorName: 'Fan3',
        groupId: 'general',
        text: 'هذا يحتوي على كلمةمحظورةجديدة هنا',
      },
      Date.now()
    );
    assert.equal(newlyBlocked.allowed, false);
  });

  it('compacts seed + curated catalog beneath Firestore 1 MiB safe cap while preserving real logos and entities', () => {
    const curated = applyCuratedCoverageToCatalog({
      categories: INITIAL_CATEGORIES,
      teams: INITIAL_TEAMS,
      adjustments: [],
    });

    const rawBytes = utf8ByteLength(
      JSON.stringify({
        catalogVersion: 22,
        sports: INITIAL_SPORTS,
        categories: curated.categories,
        teams: curated.teams,
        matches: INITIAL_MATCHES,
        athletes: INITIAL_ATHLETES,
        adjustments: curated.adjustments,
      })
    );
    assert.ok(rawBytes > 1_048_576, `Expected uncompacted seed+curated catalog >1MiB, got ${rawBytes}`);

    const prepared = prepareCatalogForCloudStorage({
      catalogVersion: 22,
      sports: INITIAL_SPORTS,
      categories: curated.categories,
      teams: curated.teams,
      matches: INITIAL_MATCHES,
      athletes: INITIAL_ATHLETES,
      adjustments: curated.adjustments,
    });

    assert.equal(prepared.withinSafeLimit, true);
    assert.ok(
      prepared.byteLength < FIRESTORE_SAFE_CATALOG_BYTES,
      `Expected compacted catalog < ${FIRESTORE_SAFE_CATALOG_BYTES} bytes, got ${prepared.byteLength}`
    );
    assert.equal(prepared.payload.categories.length, curated.categories.length);

    // Re-hydrating compacted Firestore payload restores 100% of curated teams & external logos
    const rehydrated = applyCuratedCoverageToCatalog({
      categories: prepared.payload.categories,
      teams: prepared.payload.teams,
      matches: prepared.payload.matches,
      adjustments: prepared.payload.adjustments,
    });
    assert.equal(rehydrated.teams.length, curated.teams.length);

    const teamsWithRealLogos = curated.teams.filter(
      (t) => t.logoUrl && !t.logoUrl.startsWith('data:image/svg+xml')
    );
    const restoredRealLogos = rehydrated.teams.filter(
      (t) => t.logoUrl && !t.logoUrl.startsWith('data:image/svg+xml')
    );
    assert.equal(restoredRealLogos.length, teamsWithRealLogos.length);
  });
});
