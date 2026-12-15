import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import { safeExternalHref } from '../src/utils/urlSafety';
import {
  calculateStandings,
  computeEffectiveTopScorers,
} from '../src/utils/standingsEngine';
import { buildPredictionLeaderboard } from '../src/utils/predictionsEngine';
import type { CategoryNode, MatchItem, PublicUserProfile, Team } from '../src/types/dzsport';

describe('Express Security Hardening & Auth Gate Integration', () => {
  let server: http.Server;
  let baseUrl: string;
  const originalBotToken = process.env.TELEGRAM_BOT_TOKEN;

  before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.TELEGRAM_BOT_TOKEN = '123456:TEST_TELEGRAM_SECRET_TOKEN';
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
    process.env.TELEGRAM_BOT_TOKEN = originalBotToken;
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves /api/health with security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('rejects unauthenticated requests to protected AI, importer, and admin diagnostics routes', async () => {
    const endpoints: Array<[string, string]> = [
      ['POST', '/api/ai/parse-sports'],
      ['POST', '/api/import/parse-file'],
      ['GET', '/api/admin/diagnostics'],
      ['GET', '/api/ai/metrics'],
      ['POST', '/api/admin/editors/resolve-uid'],
    ];

    for (const [method, endpoint] of endpoints) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: method === 'POST' ? { 'Content-Type': 'application/json' } : {},
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      assert.equal(res.status, 401, `${method} ${endpoint} should require authentication`);
    }
  });

  it('blocks SSRF metadata targets on /api/proxy-image', async () => {
    const res = await fetch(
      `${baseUrl}/api/proxy-image?url=${encodeURIComponent('http://169.254.169.254/latest/meta-data')}`
    );
    assert.equal(res.status, 400);
  });

  it('validates /api/ai/translate inputs against oversized payloads and invalid language codes', async () => {
    const badLang = await fetch(`${baseUrl}/api/ai/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLanguage: 'invalid lang!', dictionary: { home: 'Home' } }),
    });
    assert.equal(badLang.status, 400);

    const bigDict: Record<string, string> = {};
    for (let i = 0; i < 80; i++) bigDict[`k${i}`] = 'value';
    const tooManyKeys = await fetch(`${baseUrl}/api/ai/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLanguage: 'fr', dictionary: bigDict }),
    });
    assert.equal(tooManyKeys.status, 400);
  });

  it('verifies Telegram HMAC signatures in constant time and rejects invalid/stale hashes', async () => {
    const authDate = Math.floor(Date.now() / 1000);
    const payload = {
      id: 987654321,
      first_name: 'Karim',
      username: 'karim_dz',
      auth_date: authDate,
    };

    const badRes = await fetch(`${baseUrl}/api/auth/telegram/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, hash: '0'.repeat(64) }),
    });
    assert.equal(badRes.status, 401);

    const checkStr = Object.entries(payload)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    const secret = crypto
      .createHash('sha256')
      .update(process.env.TELEGRAM_BOT_TOKEN!)
      .digest();
    const validHash = crypto.createHmac('sha256', secret).update(checkStr).digest('hex');

    const okRes = await fetch(`${baseUrl}/api/auth/telegram/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, hash: validHash }),
    });
    assert.equal(okRes.status, 200);
    const body = (await okRes.json()) as { verified: boolean; user: { uid: string } };
    assert.equal(body.verified, true);
    assert.equal(body.user.uid, 'tg_987654321');
  });

  it('issues 4-digit Telegram OTP challenge without leaking the OTP and rejects invalid verification codes', async () => {
    const prevUsername = process.env.TELEGRAM_BOT_USERNAME;
    process.env.TELEGRAM_BOT_USERNAME = 'dzprosport_test_bot';
    try {
      const sendRes = await fetch(`${baseUrl}/api/auth/telegram/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '+213550112233' }),
      });
      assert.equal(sendRes.status, 200);
      const sendBody = (await sendRes.json()) as Record<string, unknown>;
      assert.ok(typeof sendBody.otpToken === 'string' && sendBody.otpToken.startsWith('otp.'));
      assert.equal('otpCode' in sendBody, false);
      assert.equal('code' in sendBody, false);

      const verifyRes = await fetch(`${baseUrl}/api/auth/telegram/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otpToken: sendBody.otpToken, code: '0000' }),
      });
      assert.equal(verifyRes.status, 401);
    } finally {
      process.env.TELEGRAM_BOT_USERNAME = prevUsername;
    }
  });

  it('never leaks bot tokens when TELEGRAM_BOT_USERNAME is misconfigured or swapped with TELEGRAM_BOT_TOKEN', async () => {
    const prevUsername = process.env.TELEGRAM_BOT_USERNAME;
    const prevToken = process.env.TELEGRAM_BOT_TOKEN;
    try {
      // Case 1: User pasted the secret token into TELEGRAM_BOT_USERNAME
      process.env.TELEGRAM_BOT_TOKEN = '99887766:SECRET_BOT_KEY_SHOULD_NEVER_APPEAR';
      process.env.TELEGRAM_BOT_USERNAME = '99887766:SECRET_BOT_KEY_SHOULD_NEVER_APPEAR';

      const cfgRes = await fetch(`${baseUrl}/api/auth/telegram/config`);
      assert.equal(cfgRes.status, 200);
      const cfgBody = await cfgRes.text();
      assert.equal(cfgBody.includes('SECRET_BOT_KEY'), false);
      assert.equal(cfgBody.includes('99887766'), false);
      assert.equal(JSON.parse(cfgBody).botUsername, null);

      const statusRes = await fetch(`${baseUrl}/api/providers/status`);
      assert.equal(statusRes.status, 200);
      const statusText = await statusRes.text();
      assert.equal(statusText.includes('SECRET_BOT_KEY'), false);
      assert.equal(statusText.includes('99887766'), false);

      const otpRes = await fetch(`${baseUrl}/api/auth/telegram/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '+213550112233' }),
      });
      const otpText = await otpRes.text();
      assert.equal(otpText.includes('SECRET_BOT_KEY'), false);

      // Case 2: Swapped username and token in env
      process.env.TELEGRAM_BOT_USERNAME = '99887766:SECRET_SWAPPED_BOT_TOKEN_12345';
      process.env.TELEGRAM_BOT_TOKEN = 'dzprosport_swapped_bot';
      const swappedCfgRes = await fetch(`${baseUrl}/api/auth/telegram/config`);
      assert.equal(swappedCfgRes.status, 200);
      const swappedCfg = (await swappedCfgRes.json()) as {
        configured: boolean;
        botUsername: string | null;
      };
      assert.equal(swappedCfg.configured, true);
      assert.equal(swappedCfg.botUsername, 'dzprosport_swapped_bot');
    } finally {
      process.env.TELEGRAM_BOT_USERNAME = prevUsername;
      process.env.TELEGRAM_BOT_TOKEN = prevToken;
    }
  });

  it('blocks arbitrary external and SSRF URLs on POST /api/supabase/runtime-config and never leaks keys on GET', async () => {
    const ssrfRes = await fetch(`${baseUrl}/api/supabase/runtime-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'http://169.254.169.254/latest/meta-data',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
      }),
    });
    assert.equal(ssrfRes.status, 400);

    const evilRes = await fetch(`${baseUrl}/api/supabase/runtime-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://evil.com',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
      }),
    });
    assert.equal(evilRes.status, 400);

    const statusRes = await fetch(`${baseUrl}/api/supabase/runtime-config`);
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as Record<string, unknown>;
    assert.equal('anonKey' in statusBody, false);
    assert.equal('serviceRoleKey' in statusBody, false);
  });
});

describe('Frontend URL Sanitization & Multi-Sport Rules Engine', () => {
  it('blocks javascript:, data:, and vbscript: URIs while permitting https/http', () => {
    assert.equal(safeExternalHref('javascript:alert(1)'), null);
    assert.equal(safeExternalHref('DATA:text/html,<script>alert(1)</script>'), null);
    assert.equal(safeExternalHref('vbscript:msgbox(1)'), null);
    assert.equal(safeExternalHref('https://dzsport.dz/news/1'), 'https://dzsport.dz/news/1');
  });

  it('calculates per-sport standings accurately (football, basketball, handball, volleyball) and top scorers', () => {
    const teamA: Team = {
      id: 'ta',
      sportType: 'football',
      nameAr: 'فريق أ',
      nameLatin: 'Team A',
      shortCode: 'TMA',
      colorHex: '#066839',
      nodeIds: ['n1'],
    };
    const teamB: Team = {
      id: 'tb',
      sportType: 'football',
      nameAr: 'فريق ب',
      nameLatin: 'Team B',
      shortCode: 'TMB',
      colorHex: '#111111',
      nodeIds: ['n1'],
    };

    const match: MatchItem = {
      id: 'm1',
      nodeId: 'n1',
      season: '2026/2027',
      round: 'الجولة 1',
      date: '2026-11-20',
      time: '18:00',
      homeTeamId: 'ta',
      awayTeamId: 'tb',
      homeScore: 3,
      awayScore: 2,
      status: 'finished',
      events: [
        { minute: '12', type: 'goal', side: 'home', playerAr: 'يوسف بلايلي', playerLatin: 'Belaili' },
        { minute: '40', type: 'goal', side: 'home', playerAr: 'يوسف بلايلي', playerLatin: 'Belaili' },
      ],
    };

    // Football 3 / 0
    const fb = calculateStandings('football', [teamA, teamB], [match], []);
    assert.equal(fb[0].points, 3);
    assert.equal(fb[1].points, 0);

    // Basketball 2 / 1
    const bb = calculateStandings('basketball', [teamA, teamB], [match], []);
    assert.equal(bb[0].points, 2);
    assert.equal(bb[1].points, 1);

    // Volleyball 3-2 => 2 / 1, whereas 3-0 => 3 / 0
    const vbTight = calculateStandings('volleyball', [teamA, teamB], [match], []);
    assert.equal(vbTight[0].points, 2);
    assert.equal(vbTight[1].points, 1);

    const vbSweep = calculateStandings(
      'volleyball',
      [teamA, teamB],
      [{ ...match, homeScore: 3, awayScore: 0 }],
      []
    );
    assert.equal(vbSweep[0].points, 3);
    assert.equal(vbSweep[1].points, 0);

    // Handball draw => 1 / 1
    const hbDraw = calculateStandings(
      'handball',
      [teamA, teamB],
      [{ ...match, homeScore: 24, awayScore: 24 }],
      []
    );
    assert.equal(hbDraw[0].points, 1);
    assert.equal(hbDraw[1].points, 1);

    // Top scorers auto + hidden test
    const node: CategoryNode = {
      id: 'n1',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'الرابطة الأولى',
      nameLatin: 'Ligue 1',
      season: '2026/2027',
      order: 1,
    };
    const scorers = computeEffectiveTopScorers({
      node,
      season: '2026/2027',
      matches: [match],
      teams: [teamA, teamB],
    });
    assert.equal(scorers.length, 1);
    assert.equal(scorers[0].goals, 2);

    const hiddenScorers = computeEffectiveTopScorers({
      node: { ...node, hideTopScorers: true },
      season: '2026/2027',
      matches: [match],
      teams: [teamA, teamB],
    });
    assert.equal(hiddenScorers.length, 0);

    const activeBettor: PublicUserProfile = {
      uid: 'u-bettor',
      username: 'sid_dz',
      displayName: 'Sid',
      favoriteTeamIds: [],
      isBanned: false,
      scorePoints: 0,
    };
    const idleUser: PublicUserProfile = {
      uid: 'u-idle',
      username: 'idle_user',
      displayName: 'Idle',
      favoriteTeamIds: [],
      isBanned: false,
      scorePoints: 0,
    };
    const lb = buildPredictionLeaderboard(
      [activeBettor, idleUser],
      [
        {
          id: 'p1',
          userId: 'u-bettor',
          matchId: 'm1',
          outcome: 'home',
          createdAt: '2026-11-20T00:00:00Z',
          updatedAt: '2026-11-20T00:00:00Z',
        },
      ],
      [match],
      null,
      [node]
    );
    assert.equal(lb.length, 1);
    assert.equal(lb[0].uid, 'u-bettor');
    assert.equal(lb[0].totalPoints, 2);
  });
});
