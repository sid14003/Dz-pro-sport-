import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import {
  LIRF_BY_BRANCH_ID,
  LIRF_BY_DIVISION_ID,
  LIRF_GROUP_MAPPINGS,
  normalizeLirfLogoUrl,
  parseLirfDateTime,
} from '../server/lirf';
import {
  ALGERIA_INTER_REGIONS_BRANCH_IDS,
  ALGERIA_INTER_REGIONS_CLUBS,
  ALGERIA_INTER_REGIONS_SEASON,
} from '../src/data/algeriaInterRegionsCatalog';
import { ALGERIA_INTER_REGIONS_SEED_MATCHES } from '../src/data/algeriaInterRegionsSeedMatches';
import { applyCuratedCoverageToCatalog } from '../src/data/curatedCountryCatalog';
import {
  INITIAL_ATHLETES,
  INITIAL_CATEGORIES,
  INITIAL_MATCHES,
  INITIAL_SPORTS,
  INITIAL_TEAMS,
} from '../src/data/seedCatalog';
import {
  FIRESTORE_SAFE_CATALOG_BYTES,
  prepareCatalogForCloudStorage,
} from '../src/utils/catalogSerializer';
import { findDuplicateTeamClusters } from '../src/utils/clubVaultHelpers';
import { LirfSyncPayload, mergeLirfIntoCatalog } from '../src/utils/lirfMerge';
import { calculateStandings } from '../src/utils/standingsEngine';

describe('LIRF.dz Algeria Inter-Régions Integration & Security', () => {
  let server: http.Server;
  let baseUrl: string;
  const origEnv = { ...process.env };

  before(async () => {
    process.env.NODE_ENV = 'test';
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
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('locks LIRF logo URLs to lirf.dz origin and parses Algiers timestamps cleanly', () => {
    assert.equal(LIRF_GROUP_MAPPINGS.length, 7);
    assert.ok(LIRF_BY_BRANCH_ID.has('dz-inter-regions-sud-west-a'));
    assert.ok(LIRF_BY_DIVISION_ID.has(4280));

    assert.equal(
      normalizeLirfLogoUrl('/clubs-logos/123.png'),
      'https://www.lirf.dz/clubs-logos/123.png'
    );
    assert.equal(
      normalizeLirfLogoUrl('https://www.lirf.dz/clubs-logos/99.png'),
      'https://www.lirf.dz/clubs-logos/99.png'
    );
    assert.equal(normalizeLirfLogoUrl('https://evil.example/x.png'), undefined);
    assert.equal(normalizeLirfLogoUrl('javascript:alert(1)'), undefined);

    const parsedTs = parseLirfDateTime(1796565600, null, '15:00');
    assert.match(parsedTs.date, /^20\d{2}-\d{2}-\d{2}$/);
    assert.match(parsedTs.time, /^\d{2}:\d{2}$/);

    const parsedAr = parseLirfDateTime(null, '05 ديسمبر 2026', '14:30');
    assert.equal(parsedAr.date, '2026-12-05');
    assert.equal(parsedAr.time, '14:30');
  });

  it('requires authentication for POST /api/lirf/sync', async () => {
    const res = await fetch(`${baseUrl}/api/lirf/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'latest' }),
    });
    assert.equal(res.status, 401);
  });

  it('seeds all 96 clubs with lirf.dz crests, 112 live matches, and fits beneath Firestore 1 MiB safe cap', () => {
    assert.equal(ALGERIA_INTER_REGIONS_CLUBS.length, 96);
    assert.ok(
      ALGERIA_INTER_REGIONS_SEED_MATCHES.length >= 100,
      `Expected >= 100 seeded LIRF matches, got ${ALGERIA_INTER_REGIONS_SEED_MATCHES.length}`
    );

    for (const c of ALGERIA_INTER_REGIONS_CLUBS) {
      assert.ok(typeof c.lirfId === 'number' && c.lirfId > 0, `Missing lirfId on ${c.nameLatin}`);
      assert.ok(
        c.logoUrl?.startsWith('https://www.lirf.dz/clubs-logos/'),
        `Missing lirf.dz logo on ${c.nameLatin}`
      );
    }

    const curated = applyCuratedCoverageToCatalog({
      categories: INITIAL_CATEGORIES,
      teams: INITIAL_TEAMS,
      matches: INITIAL_MATCHES,
      adjustments: [],
    });

    const prepared = prepareCatalogForCloudStorage({
      catalogVersion: 22,
      sports: INITIAL_SPORTS,
      categories: curated.categories,
      teams: curated.teams,
      matches: curated.matches,
      athletes: INITIAL_ATHLETES,
      adjustments: curated.adjustments,
    });

    assert.equal(prepared.withinSafeLimit, true);
    assert.ok(
      prepared.byteLength < FIRESTORE_SAFE_CATALOG_BYTES,
      `Expected compacted catalog < ${FIRESTORE_SAFE_CATALOG_BYTES}, got ${prepared.byteLength}`
    );

    const irRealLogos = curated.teams.filter(
      (t) =>
        t.nodeIds.some((nid) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(nid)) &&
        t.logoUrl?.startsWith('https://www.lirf.dz/clubs-logos/')
    );
    assert.equal(irRealLogos.length, 96);
  });

  it('merges LIRF sync updates 1-to-1 without duplicates and avoids double-deduction on official points', () => {
    const base = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      matches: [],
      adjustments: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const nrbSbaaSeed = ALGERIA_INTER_REGIONS_CLUBS.find((c) => c.shortCode === 'NRBS')!;
    const nrcAdrarSeed = ALGERIA_INTER_REGIONS_CLUBS.find((c) => c.shortCode === 'NRCHA')!;
    assert.ok(nrbSbaaSeed && nrcAdrarSeed);

    const syncPayload: LirfSyncPayload = {
      seasonId: 6,
      seasonLabel: ALGERIA_INTER_REGIONS_SEASON,
      divisions: [
        {
          lirfDivisionId: 4279,
          branchId: 'dz-inter-regions-sud-west-a',
          labelAr: 'الجنوب غرب أ',
          labelLatin: 'Sud West A',
          totalRounds: 14,
          currentCalendarRound: 6,
          currentRankingRound: 5,
        },
      ],
      clubs: [
        {
          lirfId: nrcAdrarSeed.lirfId!,
          branchId: 'dz-inter-regions-sud-west-a',
          nameAr: nrcAdrarSeed.nameAr,
          nameLatin: nrcAdrarSeed.nameLatin,
          shortCode: nrcAdrarSeed.shortCode,
          logoUrl: nrcAdrarSeed.logoUrl,
        },
        {
          lirfId: nrbSbaaSeed.lirfId!,
          branchId: 'dz-inter-regions-sud-west-a',
          nameAr: nrbSbaaSeed.nameAr,
          nameLatin: nrbSbaaSeed.nameLatin,
          shortCode: nrbSbaaSeed.shortCode,
          logoUrl: nrbSbaaSeed.logoUrl,
        },
      ],
      matches: [
        {
          lirfMatchId: 999888,
          lirfDivisionId: 4279,
          branchId: 'dz-inter-regions-sud-west-a',
          season: ALGERIA_INTER_REGIONS_SEASON,
          roundNumber: 6,
          roundLabelAr: 'الجولة 6',
          date: '2026-12-12',
          time: '15:00',
          timestamp: Date.now(),
          status: 'finished',
          homeLirfId: nrcAdrarSeed.lirfId!,
          homeNameAr: nrcAdrarSeed.nameAr,
          homeNameLatin: nrcAdrarSeed.nameLatin,
          homeShortCode: nrcAdrarSeed.shortCode,
          homeLogoUrl: nrcAdrarSeed.logoUrl,
          awayLirfId: nrbSbaaSeed.lirfId!,
          awayNameAr: nrbSbaaSeed.nameAr,
          awayNameLatin: nrbSbaaSeed.nameLatin,
          awayShortCode: nrbSbaaSeed.shortCode,
          awayLogoUrl: nrbSbaaSeed.logoUrl,
          homeScore: 2,
          awayScore: 0,
          venueName: 'ملعب أدرار',
          decision: 'PLAYED',
        },
      ],
      standings: [
        {
          lirfId: nrbSbaaSeed.lirfId!,
          branchId: 'dz-inter-regions-sud-west-a',
          rank: 8,
          nameAr: nrbSbaaSeed.nameAr,
          nameLatin: nrbSbaaSeed.nameLatin,
          shortCode: nrbSbaaSeed.shortCode,
          logoUrl: nrbSbaaSeed.logoUrl,
          played: 6,
          won: 0,
          drawn: 1,
          lost: 5,
          scored: 2,
          conceded: 13,
          diff: -11,
          points: 0,
          pointsDelta: -1,
          isWithdrawn: false,
        },
      ],
      syncedRoundsByBranch: { 'dz-inter-regions-sud-west-a': [6] },
      fetchedAt: new Date().toISOString(),
    };

    const merged = mergeLirfIntoCatalog(
      {
        categories: base.categories,
        teams: base.teams,
        matches: base.matches,
        adjustments: base.adjustments,
      },
      syncPayload
    );

    assert.equal(merged.addedTeams, 0, 'Must match existing clubs 1-to-1 without creating duplicates');
    assert.equal(merged.upsertedMatches, 1);
    assert.equal(merged.updatedStandings, 1);

    const irTeams = merged.teams.filter((t) =>
      t.nodeIds.some((nid) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(nid))
    );
    assert.equal(irTeams.length, 96);

    const clusters = findDuplicateTeamClusters(merged.teams, merged.categories);
    assert.equal(clusters.length, 0);

    const branchNode = merged.categories.find((c) => c.id === 'dz-inter-regions-sud-west-a')!;
    const branchTeams = merged.teams.filter((t) => t.nodeIds.includes(branchNode.id));
    const branchAdjs = merged.adjustments.filter(
      (a) => a.nodeId === branchNode.id && a.season === ALGERIA_INTER_REGIONS_SEASON
    );
    const rows = calculateStandings('football', branchTeams, [], branchAdjs, branchNode.rulesConfig);
    const nrbRow = rows.find((r) => r.team.shortCode === 'NRBS')!;
    assert.ok(nrbRow);
    // 0W + 1D + (-1 penalty) = 0 exact (never -1 double deducted!)
    assert.equal(nrbRow.points, 0);
    assert.equal(nrbRow.played, 6);
  });
});
