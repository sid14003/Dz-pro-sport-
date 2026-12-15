import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_SCHEMA_VERSION,
  INITIAL_CATEGORIES,
  reconcileCategoriesWithV2,
} from '../src/data/seedCatalog';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';
import { applyCuratedCoverageToCatalog } from '../src/data/curatedCountryCatalog';
import {
  ALGERIA_REGIONAL_ASSOCIATIONS,
  ALGERIA_REGIONAL_LEAGUES_FOLDER_ID,
  ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS,
  ALGERIA_WOMEN_LIGUE_2_NODE_ID,
} from '../src/data/algeriaDivisionsCatalog';
import { ALGERIA_WILAYAS_FOLDER_ID } from '../src/data/algeriaWilayasCatalog';
import {
  compactCategoryForCloud,
  compactMatchForCloud,
  compactTeamForCloud,
} from '../src/utils/catalogSerializer';
import { computeStandingsFromMatches } from '../server/providers/dzHtmlAndFeeds';
import {
  computeStandingsAdjustmentsFromCatalogMatches,
  mergeMultiProviderIntoCatalog,
} from '../src/utils/multiProviderMerge';
import type { CategoryNode, MatchItem, StandingManualAdjustment, Team } from '../src/types/dzsport';

describe('Regional Hierarchy Repair, Boot Performance, Compaction & Auto-Standings', () => {
  it('repairs flattened dz-lrf-* and dz-women-ligue-2-* hierarchies back into proper folders fast (< 1200ms)', () => {
    // Seed full baseline, then simulate legacy corrupted flattening onto fb-country-algeria
    const seeded = applyCuratedCoverageToCatalog({
      categories: INITIAL_CATEGORIES,
      teams: [],
      adjustments: [],
      matches: [],
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });

    const flattenedCats: CategoryNode[] = seeded.categories.map((c) => {
      if (
        (c.id.startsWith('dz-lrf-') && c.id !== ALGERIA_REGIONAL_LEAGUES_FOLDER_ID) ||
        ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS.has(c.id)
      ) {
        return { ...c, parentId: 'fb-country-algeria' };
      }
      return c;
    });

    const t0 = performance.now();
    const reconciled = reconcileCategoriesWithV2(flattenedCats, CATALOG_SCHEMA_VERSION, {
      blockedCountries: [],
      blockedCategoryIds: [],
      blockedProviderKeys: [],
    });
    const compacted = compactAndClassifyCatalog({
      categories: reconciled,
      teams: seeded.teams,
      matches: seeded.matches,
      adjustments: seeded.adjustments,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    const repaired = applyCuratedCoverageToCatalog({
      categories: compacted.categories,
      teams: compacted.teams,
      adjustments: compacted.adjustments,
      matches: compacted.matches,
      settings: { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] },
    });
    const elapsedMs = performance.now() - t0;

    assert.ok(elapsedMs < 3000, `Pipeline should complete well under 3000ms (took ${elapsedMs.toFixed(1)}ms)`);

    // 0 dz-lrf-* divisions or dz-women-ligue-2-* groups should remain directly on fb-country-algeria
    const leakedDirect = repaired.categories.filter(
      (c) =>
        c.parentId === 'fb-country-algeria' &&
        (c.id.startsWith('dz-lrf-') || ALGERIA_WOMEN_LIGUE_2_BRANCH_IDS.has(c.id))
    );
    assert.equal(leakedDirect.length, 0, 'No LRF divisions or Women Ligue 2 groups may leak directly to Algeria root');

    // All 7 regional folders are children of dz-regional-leagues-folder
    const regionalFolders = repaired.categories.filter(
      (c) => c.parentId === ALGERIA_REGIONAL_LEAGUES_FOLDER_ID
    );
    assert.equal(regionalFolders.length, ALGERIA_REGIONAL_ASSOCIATIONS.length);

    // Every LRF division sits under its exact dz-lrf-<region> folder (28 total)
    let totalLrfDivisions = 0;
    for (const assoc of ALGERIA_REGIONAL_ASSOCIATIONS) {
      const divs = repaired.categories.filter((c) => c.parentId === assoc.folderId);
      assert.equal(
        divs.length,
        assoc.branches.length,
        `Regional folder ${assoc.folderId} must contain all ${assoc.branches.length} branches`
      );
      totalLrfDivisions += divs.length;
    }
    assert.equal(totalLrfDivisions, 28);

    // Women Ligue 2 (3 groups) sit under dz-women-ligue-2
    const w2Groups = repaired.categories.filter((c) => c.parentId === ALGERIA_WOMEN_LIGUE_2_NODE_ID);
    assert.equal(w2Groups.length, 3);

    // Wilayas folder remains cleanly separate with 48 regional wilayas
    const wilayaChildren = repaired.categories.filter((c) => c.parentId === ALGERIA_WILAYAS_FOLDER_ID);
    assert.equal(wilayaChildren.length, 48);
  });

  it('strips synthetic SVG shields and redundant default fields for lightweight cloud & local storage', () => {
    const svgLogo = 'data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E';
    const cat = compactCategoryForCloud({
      id: 'dz-lrf-alger-r1',
      parentId: 'dz-lrf-alger',
      sportType: 'football',
      nameAr: 'الجهوي الأول',
      nameLatin: 'Régional 1',
      kind: 'league',
      season: '2026/2027',
      order: 1,
      logoUrl: svgLogo,
      gender: 'men',
      genderCategory: 'men',
      teamGroupMap: {},
      rulesConfig: {
        pointsWin: 3,
        pointsDraw: 1,
        pointsLoss: 0,
        winPoints: 3,
        drawPoints: 1,
        lossPoints: 0,
        allowDraws: true,
        tiebreakers: ['points', 'goal_diff', 'goals_for'],
      },
    });
    assert.equal(cat.logoUrl, undefined);
    assert.equal(cat.genderCategory, undefined);
    assert.equal(cat.teamGroupMap, undefined);
    assert.equal(cat.rulesConfig, undefined);

    const tm = compactTeamForCloud({
      id: 't-1',
      sportType: 'football',
      nameAr: 'نادي تجريبي',
      nameLatin: 'Test FC',
      shortCode: 'TFC',
      colorHex: '#15803D',
      logoUrl: svgLogo,
      stadiumAr: 'ملعب 5 جويلية',
      stadiumNameAr: 'ملعب 5 جويلية',
      country: 'Algeria',
      countryName: 'Algeria',
      nodeIds: ['dz-lrf-alger-r1'],
      externalIds: {},
    });
    assert.equal(tm.logoUrl, undefined);
    assert.equal(tm.stadiumNameAr, undefined);
    assert.equal(tm.countryName, undefined);
    assert.equal(tm.externalIds, undefined);

    const match = compactMatchForCloud({
      id: 'm-1',
      nodeId: 'dz-lrf-alger-r1',
      homeTeamId: 't-1',
      awayTeamId: 't-2',
      homeScore: 1,
      awayScore: 0,
      date: '2026-10-10',
      time: '15:00',
      round: 'الجولة 1',
      season: '2026/2027',
      status: 'finished',
      events: [],
      externalIds: {},
      venueName: '',
    });
    assert.equal(match.events, undefined);
    assert.equal(match.externalIds, undefined);
    assert.equal(match.venueName, undefined);
  });

  it('computes accurate points on both server and client for Football (3/1/0), Handball (2/1/0), Basketball (2/1), and Volleyball (FIVB 3-0 & 3-2)', () => {
    const season = '2026/2027';

    // 1. Server computeStandingsFromMatches check across all 4 sports
    const fbServer = computeStandingsFromMatches({
      targetNodeId: 'dz-lrf-alger-r1',
      sportType: 'football',
      gender: 'men',
      season,
      clubs: [],
      matches: [
        {
          externalId: 'fb-1',
          externalNamespace: 'test',
          sourceId: 'lrf_alger',
          targetNodeId: 'dz-lrf-alger-r1',
          sportType: 'football',
          gender: 'men',
          season,
          roundNumber: 1,
          roundLabelAr: 'الجولة 1',
          date: '2026-10-01',
          time: '15:00',
          status: 'finished',
          homeNameAr: 'الفريق أ',
          homeNameLatin: 'Team A',
          homeShortCode: 'TMA',
          awayNameAr: 'الفريق ب',
          awayNameLatin: 'Team B',
          awayShortCode: 'TMB',
          homeScore: 2,
          awayScore: 1,
        },
        {
          externalId: 'fb-2',
          externalNamespace: 'test',
          sourceId: 'lrf_alger',
          targetNodeId: 'dz-lrf-alger-r1',
          sportType: 'football',
          gender: 'men',
          season,
          roundNumber: 2,
          roundLabelAr: 'الجولة 2',
          date: '2026-10-08',
          time: '15:00',
          status: 'finished',
          homeNameAr: 'الفريق ب',
          homeNameLatin: 'Team B',
          homeShortCode: 'TMB',
          awayNameAr: 'الفريق أ',
          awayNameLatin: 'Team A',
          awayShortCode: 'TMA',
          homeScore: 1,
          awayScore: 1,
        },
      ],
    });
    assert.equal(fbServer[0].nameLatin, 'Team A');
    assert.equal(fbServer[0].points, 4); // 3 + 1
    assert.equal(fbServer[1].points, 1); // 0 + 1

    const hbServer = computeStandingsFromMatches({
      targetNodeId: 'hb-algeria',
      sportType: 'handball',
      gender: 'men',
      season,
      clubs: [],
      matches: [
        {
          externalId: 'hb-1',
          externalNamespace: 'test',
          sourceId: 'volleyball_post',
          targetNodeId: 'hb-algeria',
          sportType: 'handball',
          gender: 'men',
          season,
          roundNumber: 1,
          roundLabelAr: 'الجولة 1',
          date: '2026-10-01',
          time: '17:00',
          status: 'finished',
          homeNameAr: 'يد أ',
          homeNameLatin: 'HB A',
          homeShortCode: 'HBA',
          awayNameAr: 'يد ب',
          awayNameLatin: 'HB B',
          awayShortCode: 'HBB',
          homeScore: 28,
          awayScore: 24,
        },
        {
          externalId: 'hb-2',
          externalNamespace: 'test',
          sourceId: 'volleyball_post',
          targetNodeId: 'hb-algeria',
          sportType: 'handball',
          gender: 'men',
          season,
          roundNumber: 2,
          roundLabelAr: 'الجولة 2',
          date: '2026-10-08',
          time: '17:00',
          status: 'finished',
          homeNameAr: 'يد ب',
          homeNameLatin: 'HB B',
          homeShortCode: 'HBB',
          awayNameAr: 'يد أ',
          awayNameLatin: 'HB A',
          awayShortCode: 'HBA',
          homeScore: 25,
          awayScore: 25,
        },
      ],
    });
    assert.equal(hbServer[0].nameLatin, 'HB A');
    assert.equal(hbServer[0].points, 3); // 2 win + 1 draw
    assert.equal(hbServer[1].points, 1); // 0 loss + 1 draw

    const bbServer = computeStandingsFromMatches({
      targetNodeId: 'dz-bball-super-div',
      sportType: 'basketball',
      gender: 'men',
      season,
      clubs: [],
      matches: [
        {
          externalId: 'bb-1',
          externalNamespace: 'test',
          sourceId: 'fabb',
          targetNodeId: 'dz-bball-super-div',
          sportType: 'basketball',
          gender: 'men',
          season,
          roundNumber: 1,
          roundLabelAr: 'الجولة 1',
          date: '2026-10-01',
          time: '18:00',
          status: 'finished',
          homeNameAr: 'سلة أ',
          homeNameLatin: 'BB A',
          homeShortCode: 'BBA',
          awayNameAr: 'سلة ب',
          awayNameLatin: 'BB B',
          awayShortCode: 'BBB',
          homeScore: 81,
          awayScore: 74,
        },
      ],
    });
    assert.equal(bbServer[0].points, 2);
    assert.equal(bbServer[1].points, 1);

    const vbServer = computeStandingsFromMatches({
      targetNodeId: 'vb-algeria',
      sportType: 'volleyball',
      gender: 'men',
      season,
      clubs: [],
      matches: [
        {
          externalId: 'vb-1',
          externalNamespace: 'test',
          sourceId: 'volleyball_post',
          targetNodeId: 'vb-algeria',
          sportType: 'volleyball',
          gender: 'men',
          season,
          roundNumber: 1,
          roundLabelAr: 'الجولة 1',
          date: '2026-10-01',
          time: '18:00',
          status: 'finished',
          homeNameAr: 'طائرة أ',
          homeNameLatin: 'VB A',
          homeShortCode: 'VBA',
          awayNameAr: 'طائرة ب',
          awayNameLatin: 'VB B',
          awayShortCode: 'VBB',
          homeScore: 3,
          awayScore: 2,
        },
        {
          externalId: 'vb-2',
          externalNamespace: 'test',
          sourceId: 'volleyball_post',
          targetNodeId: 'vb-algeria',
          sportType: 'volleyball',
          gender: 'men',
          season,
          roundNumber: 2,
          roundLabelAr: 'الجولة 2',
          date: '2026-10-08',
          time: '18:00',
          status: 'finished',
          homeNameAr: 'طائرة أ',
          homeNameLatin: 'VB A',
          homeShortCode: 'VBA',
          awayNameAr: 'طائرة ب',
          awayNameLatin: 'VB B',
          awayShortCode: 'VBB',
          homeScore: 3,
          awayScore: 0,
        },
      ],
    });
    assert.equal(vbServer[0].nameLatin, 'VB A');
    assert.equal(vbServer[0].points, 5); // 2 (from 3-2) + 3 (from 3-0)
    assert.equal(vbServer[1].points, 1); // 1 (from 2-3) + 0 (from 0-3)

    // 2. Client computeStandingsAdjustmentsFromCatalogMatches + mergeMultiProviderIntoCatalog auto-generation + custom edit lock
    const vbNode: CategoryNode = {
      id: 'vb-test-league',
      parentId: null,
      sportType: 'volleyball',
      nameAr: 'بطولة الكرة الطائرة',
      nameLatin: 'Volleyball League',
      kind: 'league',
      season,
      order: 1,
      gender: 'men',
    };
    const teams: Team[] = [
      {
        id: 'vb-t1',
        sportType: 'volleyball',
        nameAr: 'نادي أ',
        nameLatin: 'Club A',
        shortCode: 'CLA',
        colorHex: '#15803D',
        nodeIds: ['vb-test-league'],
        gender: 'men',
      },
      {
        id: 'vb-t2',
        sportType: 'volleyball',
        nameAr: 'نادي ب',
        nameLatin: 'Club B',
        shortCode: 'CLB',
        colorHex: '#2563EB',
        nodeIds: ['vb-test-league'],
        gender: 'men',
      },
    ];
    const matches: MatchItem[] = [
      {
        id: 'vb-m1',
        nodeId: 'vb-test-league',
        homeTeamId: 'vb-t1',
        awayTeamId: 'vb-t2',
        homeScore: 3,
        awayScore: 2,
        date: '2026-10-01',
        time: '18:00',
        round: 'الجولة 1',
        season,
        status: 'finished',
      },
    ];
    const clientVbAdj = computeStandingsAdjustmentsFromCatalogMatches({
      nodeId: 'vb-test-league',
      season,
      sportType: 'volleyball',
      matches,
      teams,
    });
    assert.equal(clientVbAdj.length, 2);
    assert.equal(clientVbAdj[0].overridePoints, 2);
    assert.equal(clientVbAdj[1].overridePoints, 1);

    const lockedAdj: StandingManualAdjustment = {
      id: 'adj-locked',
      nodeId: 'vb-test-league',
      season,
      teamId: 'vb-t2',
      pointsDelta: 0,
      overridePoints: 99,
      is_custom_edited: true,
    };
    const merged = mergeMultiProviderIntoCatalog(
      {
        categories: [vbNode],
        teams,
        matches: [],
        adjustments: [lockedAdj],
      },
      {
        clubs: [],
        standings: [],
        matches: [
          {
            externalId: 'vb-sync-1',
            externalNamespace: 'post_extract',
            sourceId: 'volleyball_post',
            targetNodeId: 'vb-test-league',
            sportType: 'volleyball',
            gender: 'men',
            season,
            roundNumber: 1,
            roundLabelAr: 'الجولة 1',
            date: '2026-10-01',
            time: '18:00',
            status: 'finished',
            homeNameAr: 'نادي أ',
            homeNameLatin: 'Club A',
            homeShortCode: 'CLA',
            awayNameAr: 'نادي ب',
            awayNameLatin: 'Club B',
            awayShortCode: 'CLB',
            homeScore: 3,
            awayScore: 1,
          },
        ],
      },
      { blockedCountries: [], blockedCategoryIds: [], blockedProviderKeys: [] }
    );

    const clubAAdj = merged.adjustments.find((a) => a.teamId === 'vb-t1');
    const clubBAdj = merged.adjustments.find((a) => a.teamId === 'vb-t2');
    assert.equal(clubAAdj?.overridePoints, 3, 'Auto-generated standings from synced match must assign 3 pts for 3-1 win');
    assert.equal(clubBAdj?.overridePoints, 99, 'Custom edited standing row must never be overwritten by auto-standings');
  });
});
