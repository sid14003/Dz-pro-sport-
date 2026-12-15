import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';
import {
  buildSuppressionPatchForCategories,
  isCategoryNodeBlocked,
} from '../src/utils/catalogSuppression';
import {
  CURATED_BHV_COUNTRIES,
  CURATED_FOOTBALL_COUNTRIES,
  applyCuratedCoverageToCatalog,
} from '../src/data/curatedCountryCatalog';
import { mergeOddsApiMatchesIntoCatalog } from '../src/utils/oddsApiMerge';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { resolveCompetitionIntelligence } from '../src/utils/competitionIntelligence';
import {
  buildGroupsStandings,
  calculateStandings,
  deduplicateTeamsByClub,
} from '../src/utils/standingsEngine';
import type {
  AppSettings,
  CategoryNode,
  MatchItem,
  StandingManualAdjustment,
  Team,
} from '../src/types/dzsport';

describe('Request 11: Country Deduplication, Admin Suppression, Curated Coverage & Standings Fixes', () => {
  it('merges duplicate sibling country folders (e.g. two USA folders) without losing child leagues', () => {
    const categories: CategoryNode[] = [
      {
        id: 'fb-countries',
        parentId: null,
        sportType: 'football',
        nameAr: 'دوريات دول وكؤوسها',
        nameLatin: 'Countries & Leagues',
        kind: 'folder',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'fb-country-usa',
        parentId: 'fb-countries',
        sportType: 'football',
        nameAr: 'الولايات المتحدة',
        nameLatin: 'USA',
        country: 'USA',
        kind: 'folder',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'fb-country-united-states',
        parentId: 'fb-countries',
        sportType: 'football',
        nameAr: 'الولايات المتحدة',
        nameLatin: 'United States',
        country: 'United States',
        kind: 'folder',
        season: '2025/2026',
        order: 2,
      },
      {
        id: 'odds-soccer_usa_mls',
        parentId: 'fb-country-usa',
        sportType: 'football',
        nameAr: 'الدوري الأمريكي للمحترفين',
        nameLatin: 'MLS',
        country: 'United States',
        kind: 'league',
        competitionFormat: 'groups_knockout',
        season: '2026',
        order: 1,
      },
    ];

    const compacted = compactAndClassifyCatalog({
      categories,
      teams: [],
      matches: [],
    });

    const usaFolders = compacted.categories.filter(
      (c) =>
        c.parentId === 'fb-countries' &&
        c.kind === 'folder' &&
        (c.nameAr === 'الولايات المتحدة' || c.country === 'United States')
    );
    assert.equal(usaFolders.length, 1);
    const mls = compacted.categories.find((c) => c.id === 'odds-soccer_usa_mls');
    assert.ok(mls);
    assert.equal(mls.parentId, usaFolders[0].id);
  });

  it('persists admin deletions via suppression blocklist across curated seeding and provider syncs', () => {
    const categories: CategoryNode[] = [
      {
        id: 'fb-countries',
        parentId: null,
        sportType: 'football',
        nameAr: 'دوريات دول وكؤوسها',
        nameLatin: 'Countries & Leagues',
        kind: 'folder',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'fb-country-england',
        parentId: 'fb-countries',
        sportType: 'football',
        nameAr: 'إنجلترا',
        nameLatin: 'England',
        country: 'England',
        kind: 'folder',
        season: '2025/2026',
        order: 2,
      },
      {
        id: 'fd-pl',
        parentId: 'fb-country-england',
        sportType: 'football',
        nameAr: 'الدوري الإنجليزي الممتاز',
        nameLatin: 'Premier League',
        country: 'England',
        kind: 'league',
        season: '2025/2026',
        order: 1,
        externalIds: { 'football-data-code': 'PL', 'the-odds-api': 'soccer_epl' },
      },
    ];

    const patch = buildSuppressionPatchForCategories(['fb-country-england'], categories, {});
    const settings: Partial<AppSettings> = {
      blockedCategoryIds: patch.blockedCategoryIds,
      blockedCountries: patch.blockedCountries,
      blockedProviderKeys: patch.blockedProviderKeys,
    };

    assert.equal(isCategoryNodeBlocked(categories[2], settings, categories), true);

    const curatedAfterDelete = applyCuratedCoverageToCatalog({
      categories: [categories[0]],
      teams: [],
      settings,
      pruneNonCuratedFootballCountries: true,
    });
    assert.equal(
      curatedAfterDelete.categories.some(
        (c) => c.id === 'fb-country-england' || c.id === 'fd-pl'
      ),
      false
    );

    const fdAfterDelete = mergeFootballDataIntoCatalog(
      { categories: curatedAfterDelete.categories, teams: curatedAfterDelete.teams, matches: [] },
      {
        competitions: [
          {
            id: 2021,
            code: 'PL',
            nodeId: 'fd-pl',
            nameAr: 'الدوري الإنجليزي الممتاز',
            nameLatin: 'Premier League',
            kind: 'league',
            competitionFormat: 'league',
            competitionScope: 'club',
            country: 'England',
            season: '2025/2026',
          },
        ],
        suppressionSettings: settings,
      }
    );
    assert.equal(fdAfterDelete.categories.some((c) => c.id === 'fd-pl'), false);

    const oddsAfterDelete = mergeOddsApiMatchesIntoCatalog(
      { categories: fdAfterDelete.categories, teams: fdAfterDelete.teams, matches: [] },
      {
        standings: [
          {
            sportKey: 'soccer_epl',
            sportType: 'football',
            season: '2025/2026',
            teamNameLatin: 'Arsenal',
            rank: 1,
            played: 10,
            won: 8,
            drawn: 2,
            lost: 0,
            scored: 25,
            conceded: 5,
            diff: 20,
            points: 26,
          },
        ],
        suppressionSettings: settings,
      }
    );
    assert.equal(
      oddsAfterDelete.categories.some((c) => c.externalIds?.['the-odds-api'] === 'soccer_epl'),
      false
    );
  });

  it('builds exact 29 Football + 12 BHV curated countries and fills Algeria Ligue 1 Mobilis (16 clubs)', () => {
    assert.equal(CURATED_FOOTBALL_COUNTRIES.length, 29);
    assert.equal(CURATED_BHV_COUNTRIES.length, 12);

    const algeriaIntel = resolveCompetitionIntelligence({
      id: 'dz-ligue-1',
      sportType: 'football',
      kind: 'league',
      nameAr: 'القسم الأول موبيليس',
      nameLatin: 'Ligue 1 Mobilis',
      country: 'Algeria',
    });
    assert.equal(algeriaIntel.teamCount, 16);
    assert.equal(algeriaIntel.relegationCount, 3);

    const initialWithUnlisted: CategoryNode[] = [
      {
        id: 'fb-countries',
        parentId: null,
        sportType: 'football',
        nameAr: 'دوريات دول وكؤوسها',
        nameLatin: 'Countries & Leagues',
        kind: 'folder',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'fb-country-finland',
        parentId: 'fb-countries',
        sportType: 'football',
        nameAr: 'فنلندا',
        nameLatin: 'Finland',
        country: 'Finland',
        kind: 'folder',
        season: '2025/2026',
        order: 99,
      },
    ];

    const res = applyCuratedCoverageToCatalog({
      categories: initialWithUnlisted,
      teams: [],
      pruneNonCuratedFootballCountries: true,
    });

    assert.equal(res.prunedNonCuratedCountries, 1);
    assert.equal(res.categories.some((c) => c.id === 'fb-country-finland'), false);

    const algTeams = res.teams.filter(
      (t) => t.sportType === 'football' && t.nodeIds.includes('dz-ligue-1')
    );
    assert.equal(algTeams.length, 16);
    assert.ok(algTeams.every((t) => Boolean(t.stadiumAr || t.stadiumLatin)));
  });

  it('merges Brazil cross-provider aliases, normalizes BSA calendar season, and prunes to 20 clubs', () => {
    const fdAndEspnDuplicates: Team[] = [
      {
        id: 'fd-t-remo',
        nameAr: 'ريمو',
        nameLatin: 'Clube do Remo',
        shortCode: 'REM',
        colorHex: '#001122',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
        externalIds: { 'football-data': '9991' },
      },
      {
        id: 'odds-t-remo',
        nameAr: 'Remo',
        nameLatin: 'Remo',
        shortCode: 'REM',
        colorHex: '#001122',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
      },
      {
        id: 'fd-t-cap',
        nameAr: 'أتلتيكو باراناينسي',
        nameLatin: 'Athletico-PR',
        shortCode: 'CAP',
        colorHex: '#990011',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
        externalIds: { 'football-data': '1768' },
      },
      {
        id: 'odds-t-cap',
        nameAr: 'أتلتيكو باراناينسي',
        nameLatin: 'Clube Athletico Paranaense',
        shortCode: 'CAP',
        colorHex: '#990011',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
      },
    ];

    const deduped = deduplicateTeamsByClub(fdAndEspnDuplicates, [], []);
    assert.equal(deduped.length, 2);

    const baseNode: CategoryNode = {
      id: 'fd-bsa',
      parentId: null,
      sportType: 'football',
      nameAr: 'الدوري البرازيلي الدرجة الأولى',
      nameLatin: 'Campeonato Brasileiro Série A',
      country: 'Brazil',
      kind: 'league',
      competitionFormat: 'league',
      competitionScope: 'club',
      teamCount: 20,
      season: '2026',
      order: 1,
      externalIds: { 'football-data-code': 'BSA', 'the-odds-api': 'soccer_brazil_campeonato' },
    };

    const fdNormalized = mergeFootballDataIntoCatalog(
      { categories: [baseNode], teams: [], matches: [] },
      {
        competitions: [
          {
            id: 2013,
            code: 'BSA',
            nodeId: 'fd-bsa',
            nameAr: 'الدوري البرازيلي الدرجة الأولى',
            nameLatin: 'Campeonato Brasileiro Série A',
            kind: 'league',
            competitionFormat: 'league',
            competitionScope: 'club',
            country: 'Brazil',
            season: '2026/2027',
          },
        ],
      }
    );
    assert.equal(fdNormalized.categories.find((c) => c.id === 'fd-bsa')?.season, '2026');

    // Bimodal stale 38-match guard inside calculateStandings
    const t20 = Array.from({ length: 20 }, (_, i) => ({
      id: `br-${i + 1}`,
      nameAr: `Team ${i + 1}`,
      nameLatin: `Brazil Club ${i + 1}`,
      shortCode: `B${i + 1}`,
      colorHex: '#066839',
      sportType: 'football' as const,
      nodeIds: ['fd-bsa'],
      country: 'Brazil',
    }));
    const bimodalAdjs: StandingManualAdjustment[] = [
      ...t20.slice(0, 15).map((tm) => ({
        id: `stale-${tm.id}`,
        nodeId: 'fd-bsa',
        teamId: tm.id,
        season: '2026',
        pointsDelta: 0,
        overridePlayed: 38,
        overridePoints: 50,
        source: 'api_import' as const,
      })),
      ...t20.slice(15, 20).map((tm) => ({
        id: `fresh-${tm.id}`,
        nodeId: 'fd-bsa',
        teamId: tm.id,
        season: '2026',
        pointsDelta: 0,
        overridePlayed: 1,
        overridePoints: 3,
        source: 'api_import' as const,
      })),
    ];
    const rows = calculateStandings('football', t20, [], bimodalAdjs);
    assert.ok(rows.every((r) => r.played <= 1));
  });

  it('splits Argentina 30-team Primera División into 2x15 zones even when API omits group labels', () => {
    const argNode: CategoryNode = {
      id: 'odds-soccer_argentina_primera_division',
      parentId: null,
      sportType: 'football',
      nameAr: 'الدوري الأرجنتيني الممتاز',
      nameLatin: 'Liga Profesional Argentina',
      country: 'Argentina',
      kind: 'league',
      competitionFormat: 'groups_knockout',
      competitionScope: 'club',
      teamCount: 15,
      season: '2026',
      order: 1,
      externalIds: { 'the-odds-api': 'soccer_argentina_primera_division' },
    };

    const incomingRows = Array.from({ length: 30 }, (_, i) => ({
      sportKey: 'soccer_argentina_primera_division',
      sportType: 'football' as const,
      season: '2026',
      teamNameLatin: `Argentina Club ${i + 1}`,
      rank: i + 1,
      played: 16,
      won: 8,
      drawn: 4,
      lost: 4,
      scored: 20,
      conceded: 12,
      diff: 8,
      points: 28,
    }));

    const merged = mergeOddsApiMatchesIntoCatalog(
      { categories: [argNode], teams: [], matches: [] },
      { standings: incomingRows }
    );

    const updatedArg = merged.categories.find(
      (c) => c.id === 'odds-soccer_argentina_primera_division'
    )!;
    assert.equal(updatedArg.competitionFormat, 'groups_knockout');
    assert.equal(updatedArg.teamCount, 15);

    const argTeams = merged.teams.filter((t) => t.nodeIds.includes(updatedArg.id));
    assert.equal(argTeams.length, 30);

    const blocks = buildGroupsStandings(
      updatedArg,
      'football',
      argTeams,
      [],
      merged.adjustments.filter((a) => a.nodeId === updatedArg.id)
    );
    assert.equal(blocks.length, 2);
    assert.equal(blocks[0].rows.length, 15);
    assert.equal(blocks[1].rows.length, 15);
  });

  it('honors manual standings overrides with manualOrder and pointsDelta cleanly', () => {
    const teams: Team[] = [
      {
        id: 't1',
        nameAr: 'نادي أ',
        nameLatin: 'Club A',
        shortCode: 'CA',
        colorHex: '#111111',
        sportType: 'football',
        nodeIds: ['l1'],
      },
      {
        id: 't2',
        nameAr: 'نادي ب',
        nameLatin: 'Club B',
        shortCode: 'CB',
        colorHex: '#222222',
        sportType: 'football',
        nodeIds: ['l1'],
      },
    ];
    const matches: MatchItem[] = [];
    const adjustments: StandingManualAdjustment[] = [
      {
        id: 'man-t1',
        nodeId: 'l1',
        teamId: 't1',
        season: '2026',
        pointsDelta: -3,
        overridePlayed: 10,
        overrideWon: 6,
        overrideDrawn: 2,
        overrideLost: 2,
        overrideScored: 18,
        overrideConceded: 8,
        overrideDiff: 10,
        overridePoints: 17,
        manualOrder: 2,
        source: 'manual',
      },
      {
        id: 'man-t2',
        nodeId: 'l1',
        teamId: 't2',
        season: '2026',
        pointsDelta: 0,
        overridePlayed: 10,
        overrideWon: 5,
        overrideDrawn: 3,
        overrideLost: 2,
        overrideScored: 15,
        overrideConceded: 10,
        overrideDiff: 5,
        overridePoints: 18,
        manualOrder: 1,
        source: 'manual',
      },
    ];

    const rows = calculateStandings('football', teams, matches, adjustments);
    assert.equal(rows[0].team.id, 't2');
    assert.equal(rows[0].points, 18);
    assert.equal(rows[1].team.id, 't1');
    assert.equal(rows[1].points, 17);
    assert.equal(rows[1].pointsDelta, -3);
  });
});
