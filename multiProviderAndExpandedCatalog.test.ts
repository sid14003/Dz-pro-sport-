import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import {
  MULTI_PROVIDER_BY_ID,
  MULTI_PROVIDER_CATALOG,
} from '../server/providers/types';
import {
  computeStandingsFromMatches,
  parseLrfAnnabaStandingsHtml,
  parseLrfBlidaHtml,
  parseLrfOranCalHtml,
} from '../server/providers/dzHtmlAndFeeds';
import { parseSportsPostDeterministic } from '../server/providers/multiSportAndPosts';
import { applyCuratedCoverageToCatalog } from '../src/data/curatedCountryCatalog';
import {
  ALGERIA_REGIONAL_ASSOCIATIONS,
  ALGERIA_REGIONAL_BRANCH_IDS,
  ALGERIA_REGIONAL_LEAGUES_FOLDER_ID,
  ALGERIA_WOMEN_LIGUE_1_NODE_ID,
  ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS,
  ALGERIA_WOMEN_LIGUE_2_CLUBS,
  ALGERIA_WOMEN_LIGUE_2_NODE_ID,
} from '../src/data/algeriaDivisionsCatalog';
import { ALGERIA_WILAYAS_FOLDER_ID } from '../src/data/algeriaWilayasCatalog';
import {
  ALGERIA_BBALL_DN1_MEN_A_ID,
  ALGERIA_BBALL_DN1_MEN_B_ID,
  ALGERIA_BBALL_DN1_MEN_FOLDER_ID,
  ALGERIA_BBALL_DN1_WOMEN_ID,
  ALGERIA_BBALL_SEASON,
  ALGERIA_BBALL_SUPER_DIV_ID,
} from '../src/data/algeriaBasketballCatalog';
import {
  FIRESTORE_SAFE_CATALOG_BYTES,
  prepareCatalogForCloudStorage,
} from '../src/utils/catalogSerializer';
import { mergeMultiProviderIntoCatalog } from '../src/utils/multiProviderMerge';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';

describe('Expanded Algerian Catalog, FABB Schedules, Multi-Provider Routes & Post Extractor', () => {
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

  it('seeds Women Ligue 2 (3 branches, 27 clubs), 7 LRF Regionals (35 nodes), FABB 4 divisions (544 matches) & stays < 920 KB for Firestore', () => {
    const res = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      matches: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    // 1. Women's Ligue 1 & Ligue 2 (strict gender='women', clubs + standings + matches)
    const w1Teams = res.teams.filter((t) => t.nodeIds.includes(ALGERIA_WOMEN_LIGUE_1_NODE_ID));
    assert.equal(w1Teams.length, 14, 'Women Ligue 1 must have 14 clubs');
    assert.equal(
      res.adjustments.filter((a) => a.nodeId === ALGERIA_WOMEN_LIGUE_1_NODE_ID).length,
      14,
      'Women Ligue 1 must have 14 standings rows'
    );
    assert.ok(
      res.matches.filter((m) => m.nodeId === ALGERIA_WOMEN_LIGUE_1_NODE_ID).length >= 20,
      'Women Ligue 1 must have fixtures & results'
    );

    const w2Folder = res.categories.find((c) => c.id === ALGERIA_WOMEN_LIGUE_2_NODE_ID);
    assert.ok(w2Folder, 'dz-women-ligue-2 parent folder must exist');
    assert.equal(w2Folder?.kind, 'folder');
    assert.equal(w2Folder?.gender, 'women');

    const w2Branches = res.categories.filter((c) => c.parentId === ALGERIA_WOMEN_LIGUE_2_NODE_ID);
    assert.equal(w2Branches.length, 3);
    for (const br of w2Branches) {
      assert.equal(br.gender, 'women');
      const count = res.teams.filter((t) => t.nodeIds.includes(br.id)).length;
      assert.equal(count, 9, `Women Ligue 2 branch ${br.id} must have 9 clubs`);
      assert.equal(
        res.adjustments.filter((a) => a.nodeId === br.id).length,
        9,
        `Women Ligue 2 branch ${br.id} must have 9 standings rows`
      );
      assert.ok(
        res.matches.filter((m) => m.nodeId === br.id).length >= 20,
        `Women Ligue 2 branch ${br.id} must have fixtures & results`
      );
    }
    const w2Teams = res.teams.filter((t) =>
      t.nodeIds.some((nid) => ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS.has(nid))
    );
    assert.equal(w2Teams.length, ALGERIA_WOMEN_LIGUE_2_CLUBS.length);
    for (const wt of w2Teams) {
      assert.equal(wt.gender, 'women');
      assert.equal(wt.sportType, 'football');
    }

    // 2. 7 Regional Football Associations + 28 branches populated + Wilayas separation
    const lrfRoot = res.categories.find((c) => c.id === ALGERIA_REGIONAL_LEAGUES_FOLDER_ID);
    const wilayasRoot = res.categories.find((c) => c.id === ALGERIA_WILAYAS_FOLDER_ID);
    assert.ok(lrfRoot && wilayasRoot);
    assert.notEqual(lrfRoot?.order, wilayasRoot?.order);

    const lrfAssocFolders = res.categories.filter(
      (c) => c.parentId === ALGERIA_REGIONAL_LEAGUES_FOLDER_ID
    );
    assert.equal(lrfAssocFolders.length, ALGERIA_REGIONAL_ASSOCIATIONS.length);
    const lrfBranches = res.categories.filter((c) => ALGERIA_REGIONAL_BRANCH_IDS.has(c.id));
    assert.equal(lrfBranches.length, 28, 'All 7 regional associations must total 28 R1/R2 branches');
    for (const rBr of lrfBranches) {
      const rTeams = res.teams.filter((t) => t.nodeIds.includes(rBr.id));
      const rAdjs = res.adjustments.filter((a) => a.nodeId === rBr.id);
      const rMatches = res.matches.filter((m) => m.nodeId === rBr.id);
      assert.ok(rTeams.length >= 8, `Regional branch ${rBr.id} must have clubs`);
      assert.ok(rAdjs.length >= 8, `Regional branch ${rBr.id} must have standings`);
      assert.ok(rMatches.length >= 6, `Regional branch ${rBr.id} must have matches`);
    }

    // 3. FABB 2026/2027 Basketball Divisions & 544 seeded schedule matches
    const dn1Folder = res.categories.find((c) => c.id === ALGERIA_BBALL_DN1_MEN_FOLDER_ID);
    const dn1Women = res.categories.find((c) => c.id === ALGERIA_BBALL_DN1_WOMEN_ID);
    assert.equal(dn1Folder?.kind, 'folder');
    assert.equal(dn1Women?.gender, 'women');

    const superDivMatches = res.matches.filter((m) => m.nodeId === ALGERIA_BBALL_SUPER_DIV_ID);
    const dn1WomenMatches = res.matches.filter((m) => m.nodeId === ALGERIA_BBALL_DN1_WOMEN_ID);
    const dn1MenAMatches = res.matches.filter((m) => m.nodeId === ALGERIA_BBALL_DN1_MEN_A_ID);
    const dn1MenBMatches = res.matches.filter((m) => m.nodeId === ALGERIA_BBALL_DN1_MEN_B_ID);

    assert.equal(superDivMatches.length, 182, 'Super Division Men must have 26 rounds * 7 = 182 matches');
    assert.equal(dn1WomenMatches.length, 182, 'DN1 Women must have 26 rounds * 7 = 182 matches');
    assert.equal(dn1MenAMatches.length, 90, 'DN1 Men Gr A must have 18 rounds * 5 = 90 matches');
    assert.equal(dn1MenBMatches.length, 90, 'DN1 Men Gr B must have 18 rounds * 5 = 90 matches');

    const allFabbMatches = [...superDivMatches, ...dn1WomenMatches, ...dn1MenAMatches, ...dn1MenBMatches];
    assert.equal(allFabbMatches.length, 544);
    for (const fm of allFabbMatches) {
      assert.notEqual(fm.homeTeamId, fm.awayTeamId, `Self-play detected in ${fm.id}`);
      assert.equal(fm.season, ALGERIA_BBALL_SEASON);
    }

    // Strict men/women basketball isolation
    const bballWomenTeams = res.teams.filter((t) => t.nodeIds.includes(ALGERIA_BBALL_DN1_WOMEN_ID));
    assert.equal(bballWomenTeams.length, 14);
    for (const wt of bballWomenTeams) {
      assert.equal(wt.gender, 'women');
      assert.equal(wt.sportType, 'basketball');
      assert.ok(!wt.nodeIds.includes(ALGERIA_BBALL_SUPER_DIV_ID));
    }

    // 3b. Every BHV (Basketball, Handball, Volleyball) league & cup is populated
    const bhvNodes = res.categories.filter(
      (c) =>
        c.kind !== 'folder' &&
        (c.sportType === 'basketball' || c.sportType === 'handball' || c.sportType === 'volleyball')
    );
    assert.ok(bhvNodes.length >= 120);
    for (const bn of bhvNodes) {
      const bnGender = bn.gender === 'women' ? 'women' : 'men';
      const bnTeams = res.teams.filter(
        (t) =>
          t.sportType === bn.sportType &&
          t.nodeIds.includes(bn.id) &&
          (bnGender === 'women' ? t.gender === 'women' : t.gender !== 'women')
      );
      const bnMatches = res.matches.filter((m) => m.nodeId === bn.id);
      assert.ok(bnTeams.length >= 2, `BHV node ${bn.id} must have teams`);
      assert.ok(bnMatches.length >= 2, `BHV node ${bn.id} must have matches`);
      const isCup =
        bn.id.endsWith('-cup') ||
        bn.id.includes('-cup-') ||
        bn.competitionFormat === 'cup' ||
        (bn.kind === 'cup' && bn.competitionFormat !== 'groups_knockout') ||
        bn.id.includes('wbla') ||
        bn.id.includes('eurocup') ||
        bn.id.includes('bcl') ||
        bn.id.includes('wcq') ||
        bn.id.includes('-qual');
      if (!isCup) {
        const bnAdj = res.adjustments.filter((a) => a.nodeId === bn.id);
        assert.ok(bnAdj.length >= 2, `BHV league ${bn.id} must have standings adjustments`);
        if (bn.sportType === 'basketball') {
          const sample = bnAdj[0];
          assert.equal(
            sample.overridePoints,
            (sample.overrideWon || 0) * 2 + (sample.overrideLost || 0) * 1,
            `Basketball 2/1 points math check on ${bn.id}`
          );
        }
        if (bn.sportType === 'handball') {
          const sample = bnAdj[0];
          assert.equal(
            sample.overridePoints,
            (sample.overrideWon || 0) * 2 + (sample.overrideDrawn || 0) * 1,
            `Handball 2/1/0 points math check on ${bn.id}`
          );
        }
      }
    }

    // 4. Firestore Cloud Storage Compaction stays strictly < 920 KB & round-trip re-hydrates
    const compacted = compactAndClassifyCatalog({
      categories: res.categories,
      teams: res.teams,
      matches: res.matches,
      adjustments: res.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    const packed = prepareCatalogForCloudStorage({
      catalogVersion: 9,
      sports: [],
      categories: compacted.categories,
      teams: compacted.teams,
      matches: compacted.matches,
      athletes: [],
      adjustments: compacted.adjustments,
      topScorers: [],
    });
    assert.equal(packed.withinSafeLimit, true, `Cloud catalog byte size ${packed.byteLength} exceeded limit`);
    assert.ok(
      packed.byteLength < FIRESTORE_SAFE_CATALOG_BYTES,
      `Expected < ${FIRESTORE_SAFE_CATALOG_BYTES}, got ${packed.byteLength}`
    );

    const rehydrated = applyCuratedCoverageToCatalog({
      categories: packed.payload.categories,
      teams: packed.payload.teams,
      matches: packed.payload.matches,
      adjustments: packed.payload.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    assert.equal(rehydrated.teams.length, res.teams.length);
    assert.equal(rehydrated.adjustments.length, res.adjustments.length);
    assert.equal(rehydrated.matches.length, res.matches.length);
  });

  it('enforces SSRF allowlist, removes blocked sites, & checks auth on /api/multi-provider/* routes', async () => {
    assert.equal(
      MULTI_PROVIDER_CATALOG.some((s) => (s.adapterKind as string) === 'blocked_diagnostic'),
      false,
      'Blocked diagnostic sources must be completely removed'
    );

    const catRes = await fetch(`${baseUrl}/api/multi-provider/catalog`);
    assert.equal(catRes.status, 200);
    const catJson = (await catRes.json()) as { sources: { sourceId: string; adapterKind: string }[] };
    assert.equal(catJson.sources.length, 12);
    const sourceIds = new Set(catJson.sources.map((s) => s.sourceId));
    assert.equal(sourceIds.has('fabb_geniussports'), false);
    assert.equal(sourceIds.has('sofascore_ro'), false);
    assert.equal(sourceIds.has('volleybox'), false);

    // Invalid / arbitrary / deleted blocked sourceIds rejected
    for (const removedId of ['fabb_geniussports', 'sofascore_ro', 'volleybox', 'http://169.254.169.254/latest']) {
      const badSourceRes = await fetch(
        `${baseUrl}/api/multi-provider/browse?sourceId=${encodeURIComponent(removedId)}`
      );
      assert.equal(badSourceRes.status, 400);
    }

    // Invalid divisionKey rejected
    const badDivRes = await fetch(
      `${baseUrl}/api/multi-provider/browse?sourceId=lnff&divisionKey=../../etc/passwd`
    );
    assert.equal(badDivRes.status, 400);

    const fbRes = await fetch(`${baseUrl}/api/multi-provider/browse?sourceId=volleyball_post`);
    assert.equal(fbRes.status, 200);
    const fbJson = (await fbRes.json()) as { warnings: { code: string }[] };
    assert.equal(fbJson.warnings[0]?.code, 'login_wall');

    // Protected POST sync & extract-post fail closed when unauthenticated
    const syncUnauth = await fetch(`${baseUrl}/api/multi-provider/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceIds: ['lnff'] }),
    });
    assert.equal(syncUnauth.status, 401);

    const extractUnauth = await fetch(`${baseUrl}/api/multi-provider/extract-post`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'NRBBA 3 - 1 MCA',
        targetNodeId: 'vball-algeria-league',
        sportType: 'volleyball',
      }),
    });
    assert.equal(extractUnauth.status, 401);
  });

  it('accurately parses Blida, Oran, Annaba HTML, Facebook volleyball posts, and computes standings', () => {
    const blidaSpec = MULTI_PROVIDER_BY_ID.get('lrf_blida')!;
    const blidaParsed = parseLrfBlidaHtml(
      `<div class="match-card">الجولة 12 <img src="/assets/teams-logos/1.png" alt="USM Blida B" /> 2 - 1 <img src="/assets/teams-logos/2.png" alt="WA Boufarik B" /></div>`,
      blidaSpec,
      blidaSpec.divisions[0]
    );
    assert.equal(blidaParsed.matches.length, 1);
    assert.equal(blidaParsed.matches[0].homeScore, 2);
    assert.equal(blidaParsed.matches[0].awayScore, 1);
    assert.equal(blidaParsed.matches[0].roundNumber, 12);
    assert.equal(blidaParsed.clubs[0].logoUrl, 'https://www.lrf-blida.dz/assets/teams-logos/1.png');

    const oranSpec = MULTI_PROVIDER_BY_ID.get('lrf_oran')!;
    const oranParsed = parseLrfOranCalHtml(
      `<table><tr><td colspan="3">Journée n° 8</td></tr><tr><td colspan="3">14/11/2026</td></tr><tr><td>SCM Oran</td><td><a href="matche.php?id_matche=7788">3 - 0</a></td><td>IRB Kerma</td></tr></table>`,
      oranSpec.divisions[0]
    );
    assert.equal(oranParsed.matches.length, 1);
    assert.equal(oranParsed.matches[0].roundNumber, 8);
    assert.equal(oranParsed.matches[0].date, '2026-11-14');
    assert.equal(oranParsed.matches[0].homeScore, 3);
    assert.equal(oranParsed.matches[0].awayScore, 0);

    const annabaSpec = MULTI_PROVIDER_BY_ID.get('lrf_annaba')!;
    const annabaParsed = parseLrfAnnabaStandingsHtml(
      `<table class="table"><tr><th>#</th><th>Club</th><th>Pts</th></tr>
      <tr><td>1</td><td><img src="/images/esg.png" /></td><td><a>ES Guelma</a></td><td>24</td><td>10</td><td>7</td><td>3</td><td>0</td><td>18</td><td>5</td><td>+13</td></tr></table>`,
      annabaSpec.origin,
      annabaSpec.divisions[0]
    );
    assert.equal(annabaParsed.standings.length, 1);
    assert.equal(annabaParsed.standings[0].nameAr, 'ES Guelma');
    assert.equal(annabaParsed.standings[0].points, 24);
    assert.equal(annabaParsed.standings[0].won, 7);

    const computed = computeStandingsFromMatches({
      matches: [...blidaParsed.matches, ...oranParsed.matches],
      clubs: blidaParsed.clubs,
      targetNodeId: 'dz-lrf-blida-r1',
      sportType: 'football',
      gender: 'men',
      season: '2026/2027',
    });
    assert.ok(computed.length >= 2);
    assert.equal(computed[0].won, 1);
    assert.equal(computed[0].points, 3);

    const vballPost = parseSportsPostDeterministic({
      text: `الجولة 6
14/11/2026
برج بوعريريج 3 - 1 مولودية الجزائر (25-21, 22-25, 25-19, 25-18)
أولمبي الميلية vs وداد تلمسان 17:00
1 | برج بوعريريج | 6 | 6 | 0 | 0 | 18 | 3 | 18`,
      targetNodeId: 'vball-algeria-league',
      sportType: 'volleyball',
      gender: 'men',
      season: '2025/2026',
    });
    assert.equal(vballPost.matches.length, 2);
    assert.equal(vballPost.matches[0].status, 'finished');
    assert.equal(vballPost.matches[0].homeScore, 3);
    assert.equal(vballPost.matches[0].awayScore, 1);
    assert.equal(vballPost.matches[1].status, 'scheduled');
    assert.equal(vballPost.matches[1].time, '17:00');
    assert.equal(vballPost.standings.length, 1);
    assert.equal(vballPost.standings[0].points, 18);
  });

  it('merges multi-provider payloads while strictly preserving gender isolation, custom edits, and upgrading FABB seed schedules', () => {
    const base = applyCuratedCoverageToCatalog({
      categories: [],
      teams: [],
      adjustments: [],
      matches: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const firstSeedMatch = base.matches.find((m) => m.nodeId === ALGERIA_BBALL_SUPER_DIV_ID)!;
    const homeTeam = base.teams.find((t) => t.id === firstSeedMatch.homeTeamId)!;
    const awayTeam = base.teams.find((t) => t.id === firstSeedMatch.awayTeamId)!;

    // Mark one standings adjustment as custom edited
    const editedAdjTarget = base.adjustments.find((a) => a.nodeId === 'dz-women-ligue-1');
    const modifiedAdjustments = editedAdjTarget
      ? base.adjustments.map((a) =>
          a.id === editedAdjTarget.id ? { ...a, overridePoints: 77, is_custom_edited: true } : a
        )
      : base.adjustments;

    const merged = mergeMultiProviderIntoCatalog(
      {
        categories: base.categories,
        teams: base.teams,
        matches: base.matches,
        adjustments: modifiedAdjustments,
      },
      {
        clubs: [
          {
            externalId: 'w-new-test',
            externalNamespace: 'lnff-id',
            targetNodeId: 'dz-women-ligue-2-east',
            sportType: 'football',
            gender: 'women',
            nameAr: 'نادي بارادو (سيدات)',
            nameLatin: 'Paradou AC Women',
            shortCode: 'PAC',
          },
        ],
        matches: [
          {
            externalId: 'fabb-live-r1-1',
            externalNamespace: 'post_extract',
            sourceId: 'volleyball_post',
            targetNodeId: ALGERIA_BBALL_SUPER_DIV_ID,
            sportType: 'basketball',
            gender: 'men',
            season: ALGERIA_BBALL_SEASON,
            roundNumber: 1,
            roundLabelAr: firstSeedMatch.round,
            date: firstSeedMatch.date,
            time: firstSeedMatch.time,
            status: 'finished',
            homeNameAr: homeTeam.nameAr,
            homeNameLatin: homeTeam.nameLatin,
            homeShortCode: homeTeam.shortCode,
            awayNameAr: awayTeam.nameAr,
            awayNameLatin: awayTeam.nameLatin,
            awayShortCode: awayTeam.shortCode,
            homeScore: 84,
            awayScore: 76,
          },
        ],
        standings: editedAdjTarget
          ? [
              {
                externalId: editedAdjTarget.teamId,
                targetNodeId: 'dz-women-ligue-1',
                sportType: 'football',
                gender: 'women',
                season: editedAdjTarget.season,
                rank: 1,
                nameAr: base.teams.find((t) => t.id === editedAdjTarget.teamId)!.nameAr,
                nameLatin: base.teams.find((t) => t.id === editedAdjTarget.teamId)!.nameLatin,
                shortCode: 'W1',
                played: 10,
                won: 10,
                drawn: 0,
                lost: 0,
                scored: 30,
                conceded: 2,
                diff: 28,
                points: 30,
                pointsDelta: 0,
              },
            ]
          : [],
      },
      { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] }
    );

    // Scheduled FABB seed match upgraded in-place rather than duplicated
    const upgraded = merged.matches.find((m) => m.id === firstSeedMatch.id);
    assert.equal(upgraded?.status, 'finished');
    assert.equal(upgraded?.homeScore, 84);
    assert.equal(upgraded?.awayScore, 76);
    assert.equal(
      merged.matches.filter((m) => m.nodeId === ALGERIA_BBALL_SUPER_DIV_ID).length,
      182,
      'Upgrading FABB seed schedule must not create duplicate matches'
    );

    // Custom edited standing row was preserved
    if (editedAdjTarget) {
      const preserved = merged.adjustments.find((a) => a.id === editedAdjTarget.id);
      assert.equal(preserved?.overridePoints, 77);
    }

    // Women's club with shared shortCode ('PAC') never merged into men's Paradou AC
    const menPac = merged.teams.find((t) => t.gender !== 'women' && t.nameLatin === 'Paradou AC');
    const womenPac = merged.teams.find((t) => t.gender === 'women' && t.nameLatin === 'Paradou AC Women');
    assert.ok(menPac && womenPac);
    assert.notEqual(menPac?.id, womenPac?.id);
  });
});
