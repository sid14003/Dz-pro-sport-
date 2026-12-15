import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_CATEGORIES,
  INITIAL_SPORTS,
  reconcileCategoriesWithV2,
  resolveCategoryLogoUrl,
} from '../src/data/seedCatalog';
import {
  isCountryFlagDataUrl,
  makeCountryFlagDataUrl,
} from '../src/utils/countryFlags';
import {
  buildGroupsStandings,
  buildTeamSeasonSchedule,
  getCompetitionDisplayMeta,
  getDefaultSeasonForScope,
  getEffectiveZoneCounts,
} from '../src/utils/standingsEngine';
import {
  applyOddsApiTournamentVisibility,
  mergeOddsApiMatchesIntoCatalog,
} from '../src/utils/oddsApiMerge';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';
import { ensureDiscoveredSportsInConfig } from '../src/utils/sportHierarchy';
import { isDynamicImportError } from '../src/utils/lazyWithRetry';
import type {
  CategoryNode,
  MatchItem,
  OddsApiDiscoveredSport,
  Team,
} from '../src/types/dzsport';

describe('Sports Overhaul: National Flags, Individual Sports, Season Isolation & Multi-Sport Merge', () => {
  it('renders crisp SVG national flags inside country folders and domestic competition metadata', () => {
    const algeriaFlag = makeCountryFlagDataUrl('DZA', 'Algeria');
    const germanyFlag = makeCountryFlagDataUrl('GER', 'Germany');
    const usaFlag = makeCountryFlagDataUrl('USA', 'USA');

    assert.equal(isCountryFlagDataUrl(algeriaFlag), true);
    assert.equal(isCountryFlagDataUrl(germanyFlag), true);
    assert.equal(isCountryFlagDataUrl(usaFlag), true);

    const englandFolder = INITIAL_CATEGORIES.find((c) => c.id === 'fb-country-england');
    assert.ok(englandFolder);
    const resolvedEnglandLogo = resolveCategoryLogoUrl(englandFolder, INITIAL_CATEGORIES);
    assert.equal(isCountryFlagDataUrl(resolvedEnglandLogo), true);

    const reconciled = reconcileCategoriesWithV2(INITIAL_CATEGORIES, 99);
    const spainFolder = reconciled.find((c) => c.id === 'fb-country-spain');
    assert.ok(spainFolder);
    assert.equal(isCountryFlagDataUrl(resolveCategoryLogoUrl(spainFolder, reconciled)), true);

    const eplNode = INITIAL_CATEGORIES.find((c) => c.id === 'fd-pl');
    assert.ok(eplNode);
    const eplMeta = getCompetitionDisplayMeta(eplNode, INITIAL_CATEGORIES);
    assert.equal(eplMeta.isContinentalOrIntl, false);
    assert.equal(isCountryFlagDataUrl(eplMeta.countryLogoUrl), true);

    const customCategories: CategoryNode[] = [
      ...INITIAL_CATEGORIES,
      {
        id: 'basketball-countries',
        parentId: null,
        sportType: 'basketball',
        kind: 'folder',
        nameAr: 'الدول',
        nameLatin: 'Countries',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'basketball-country-france',
        parentId: 'basketball-countries',
        sportType: 'basketball',
        kind: 'folder',
        nameAr: 'فرنسا',
        nameLatin: 'France',
        country: 'France',
        season: '2025/2026',
        order: 1,
      },
      {
        id: 'bb-lnb-proa',
        parentId: 'basketball-country-france',
        sportType: 'basketball',
        kind: 'league',
        nameAr: 'الدوري الفرنسي للسلة',
        nameLatin: 'LNB Pro A',
        country: 'France',
        season: '2025/2026',
        order: 1,
      },
    ];
    const bbNode = customCategories.find((c) => c.id === 'bb-lnb-proa');
    assert.ok(bbNode);
    const bbMeta = getCompetitionDisplayMeta(bbNode, customCategories);
    assert.equal(bbMeta.isContinentalOrIntl, false);
    assert.equal(isCountryFlagDataUrl(bbMeta.countryLogoUrl), true);
  });

  it('enforces zero promotion, relegation, and continental zones on all individual sports and knockout cups', () => {
    const individualIds = ['ind-tennis', 'ind-golf', 'ind-mma', 'ind-formula1', 'ind-boxing', 'ind-running'];
    for (const id of individualIds) {
      const node = INITIAL_CATEGORIES.find((c) => c.id === id);
      assert.ok(node, `Expected seed individual node ${id}`);
      const zones = getEffectiveZoneCounts(node, 16, '2026', INITIAL_CATEGORIES);
      assert.equal(zones.promotionCount, 0);
      assert.equal(zones.relegationCount, 0);
      assert.equal(zones.africanCount, 0);
      assert.equal(zones.secondaryContinentalCount, 0);
    }

    const pollutedCustomInd: CategoryNode = {
      id: 'ind-custom-atp',
      parentId: 'ind-tennis',
      sportType: 'individual',
      kind: 'individual',
      nameAr: 'بطولة التنس التجريبية',
      nameLatin: 'Custom ATP Tour',
      season: '2026',
      promotionCount: 3,
      relegationCount: 2,
      africanCompCount: 4,
      secondaryContinentalCount: 2,
      order: 1,
    };
    const safeZones = getEffectiveZoneCounts(pollutedCustomInd, 12, '2026', INITIAL_CATEGORIES);
    assert.equal(safeZones.promotionCount, 0);
    assert.equal(safeZones.relegationCount, 0);
    assert.equal(safeZones.africanCount, 0);

    const reconciled = reconcileCategoriesWithV2([...INITIAL_CATEGORIES, pollutedCustomInd], 99);
    const cleanedInd = reconciled.find((c) => c.id === 'ind-custom-atp');
    assert.equal(cleanedInd?.promotionCount, 0);
    assert.equal(cleanedInd?.relegationCount, 0);
    assert.equal(cleanedInd?.africanCompCount, 0);
    assert.equal(cleanedInd?.entity_mode, 'individual');

    const knockoutCup: CategoryNode = {
      id: 'cup-knockout-test',
      parentId: 'fb-country-algeria',
      sportType: 'football',
      kind: 'cup',
      competitionFormat: 'cup',
      nameAr: 'كأس إقصائية',
      nameLatin: 'Knockout Cup',
      season: '2025/2026',
      promotionCount: 2,
      relegationCount: 2,
      order: 5,
    };
    const cupZones = getEffectiveZoneCounts(knockoutCup, 16, '2025/2026', INITIAL_CATEGORIES);
    assert.equal(cupZones.promotionCount, 0);
    assert.equal(cupZones.relegationCount, 0);
    assert.equal(cupZones.africanCount, 0);
  });

  it('strictly isolates seasons per tournament without cross-season schedule or group bleed', () => {
    assert.equal(
      getDefaultSeasonForScope('football', 'club'),
      (() => {
        const d = new Date();
        const y = d.getFullYear();
        return d.getMonth() + 1 >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
      })()
    );
    assert.equal(getDefaultSeasonForScope('individual', 'national'), String(new Date().getFullYear()));

    const teams: Team[] = [
      { id: 't1', nameAr: 'فريق 1', nameLatin: 'Team 1', shortCode: 'T1', logoUrl: '', colorHex: '#066839', sportType: 'football', nodeIds: ['grp-test'] },
      { id: 't2', nameAr: 'فريق 2', nameLatin: 'Team 2', shortCode: 'T2', logoUrl: '', colorHex: '#1D4ED8', sportType: 'football', nodeIds: ['grp-test'] },
      { id: 't3', nameAr: 'فريق 3', nameLatin: 'Team 3', shortCode: 'T3', logoUrl: '', colorHex: '#B91C1C', sportType: 'football', nodeIds: ['grp-test'] },
      { id: 't4', nameAr: 'فريق 4', nameLatin: 'Team 4', shortCode: 'T4', logoUrl: '', colorHex: '#D97706', sportType: 'football', nodeIds: ['grp-test'] },
    ];

    const grpNode: CategoryNode = {
      id: 'grp-test',
      parentId: 'fb-continental-clubs',
      sportType: 'football',
      kind: 'cup',
      competitionFormat: 'groups_knockout',
      nameAr: 'دوري المجموعات',
      nameLatin: 'Group Cup',
      season: '2025/2026',
      seasonTeamGroupMap: {
        '2024/2025': { t1: 'A', t2: 'A', t3: 'B', t4: 'B' },
        '2025/2026': { t1: 'A', t3: 'A', t2: 'B', t4: 'B' },
      },
      order: 1,
    };

    const matches: MatchItem[] = [
      {
        id: 'm-2425',
        nodeId: 'grp-test',
        season: '2024/2025',
        round: 'الجولة 1',
        groupLabel: 'A',
        date: '2024-11-10',
        time: '20:00',
        homeTeamId: 't1',
        awayTeamId: 't2',
        homeScore: 3,
        awayScore: 0,
        status: 'finished',
      },
      {
        id: 'm-2526',
        nodeId: 'grp-test',
        season: '2025/2026',
        round: 'الجولة 1',
        groupLabel: 'A',
        date: '2025-11-10',
        time: '20:00',
        homeTeamId: 't1',
        awayTeamId: 't3',
        homeScore: 1,
        awayScore: 1,
        status: 'finished',
      },
    ];

    const blocks2425 = buildGroupsStandings(grpNode, 'football', teams, matches, [], undefined, '2024/2025');
    const groupA2425 = blocks2425.find((b) => b.groupLabel === 'A');
    assert.ok(groupA2425);
    assert.deepEqual(groupA2425.teams.map((t) => t.id).sort(), ['t1', 't2']);
    assert.equal(groupA2425.rows.find((r) => r.team.id === 't1')?.points, 3);

    const blocks2526 = buildGroupsStandings(grpNode, 'football', teams, matches, [], undefined, '2025/2026');
    const groupA2526 = blocks2526.find((b) => b.groupLabel === 'A');
    assert.ok(groupA2526);
    assert.deepEqual(groupA2526.teams.map((t) => t.id).sort(), ['t1', 't3']);
    assert.equal(groupA2526.rows.find((r) => r.team.id === 't1')?.points, 1);
    assert.equal(groupA2526.rows.find((r) => r.team.id === 't3')?.points, 1);

    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const sched2425 = buildTeamSeasonSchedule(teams[0], grpNode, '2024/2025', teams, matches, teamMap);
    const played2425 = sched2425.entries.filter((e) => !e.isPlaceholder);
    assert.equal(played2425.length, 1);
    assert.equal(played2425[0].match?.id, 'm-2425');

    const sched2526 = buildTeamSeasonSchedule(teams[0], grpNode, '2025/2026', teams, matches, teamMap);
    const played2526 = sched2526.entries.filter((e) => !e.isPlaceholder);
    assert.equal(played2526.length, 1);
    assert.equal(played2526[0].match?.id, 'm-2526');
  });

  it('organizes basketball, handball, tennis & golf under country/discipline folders with accurate rules and non-duplicated athletes', () => {
    const discovered: OddsApiDiscoveredSport[] = [
      {
        key: 'basketball_nba',
        group: 'Basketball',
        title: 'NBA',
        active: true,
        sportType: 'basketball',
        inferredCountry: 'USA',
        competitionScope: 'club',
        kind: 'league',
      },
      {
        key: 'handball_germany_bundesliga',
        group: 'Handball',
        title: 'Handball Bundesliga',
        active: true,
        sportType: 'handball',
        inferredCountry: 'Germany',
        competitionScope: 'club',
        kind: 'league',
      },
      {
        key: 'tennis_atp',
        group: 'Tennis',
        title: 'ATP Tour',
        active: true,
        sportType: 'individual',
        competitionScope: 'national',
        kind: 'individual',
      },
      {
        key: 'golf_pga',
        group: 'Golf',
        title: 'PGA Tour',
        active: true,
        sportType: 'individual',
        competitionScope: 'national',
        kind: 'individual',
      },
    ];

    const visibilityApplied = applyOddsApiTournamentVisibility({
      categories: INITIAL_CATEGORIES,
      discoveredSports: discovered,
      enabledKeys: discovered.map((d) => d.key),
      visibleKeys: discovered.map((d) => d.key),
    });

    const atpNodeVis = visibilityApplied.categories.find((c) => c.id === 'odds-tennis_atp');
    assert.ok(atpNodeVis);
    assert.equal(atpNodeVis.parentId, 'ind-tennis');
    assert.equal(atpNodeVis.promotionCount, 0);
    assert.equal(atpNodeVis.relegationCount, 0);

    const pgaNodeVis = visibilityApplied.categories.find((c) => c.id === 'odds-golf_pga');
    assert.ok(pgaNodeVis);
    assert.equal(pgaNodeVis.parentId, 'ind-golf');
    assert.equal(pgaNodeVis.promotionCount, 0);

    const mergePayload = {
      visibleKeys: discovered.map((d) => d.key),
      discoveredSports: discovered,
      matches: [
        {
          id: 'nba-1',
          sportKey: 'basketball_nba',
          sportTitle: 'NBA',
          sportGroup: 'Basketball',
          sportType: 'basketball' as const,
          date: '2026-12-03',
          time: '02:00',
          season: '2026/2027',
          status: 'finished' as const,
          homeNameLatin: 'Los Angeles Lakers',
          awayNameLatin: 'Boston Celtics',
          homeScore: 114,
          awayScore: 109,
          inferredCountry: 'USA',
        },
        {
          id: 'hb-1',
          sportKey: 'handball_germany_bundesliga',
          sportTitle: 'Handball Bundesliga',
          sportGroup: 'Handball',
          sportType: 'handball' as const,
          date: '2026-12-03',
          time: '19:00',
          season: '2026/2027',
          status: 'finished' as const,
          homeNameLatin: 'THW Kiel',
          awayNameLatin: 'SG Flensburg',
          homeScore: 31,
          awayScore: 29,
          inferredCountry: 'Germany',
        },
        {
          id: 'atp-1',
          sportKey: 'tennis_atp',
          sportTitle: 'ATP Tour',
          sportGroup: 'Tennis',
          sportType: 'individual' as const,
          date: '2026-12-03',
          time: '15:00',
          season: '2026',
          status: 'finished' as const,
          homeNameLatin: 'Carlos Alcaraz',
          awayNameLatin: 'Jannik Sinner',
          homeScore: 2,
          awayScore: 1,
        },
        {
          id: 'pga-1',
          sportKey: 'golf_pga',
          sportTitle: 'PGA Tour',
          sportGroup: 'Golf',
          sportType: 'individual' as const,
          date: '2026-12-03',
          time: '14:00',
          season: '2026',
          status: 'finished' as const,
          homeNameLatin: 'Scottie Scheffler',
          awayNameLatin: 'Rory McIlroy',
          homeScore: 271,
          awayScore: 273,
        },
      ],
    };

    const firstMerge = mergeOddsApiMatchesIntoCatalog(
      {
        categories: visibilityApplied.categories,
        teams: [],
        matches: [],
        athletes: [],
      },
      mergePayload
    );

    const usaFolder = firstMerge.categories.find(
      (c) => c.id === 'basketball-country-united-states'
    );
    assert.ok(usaFolder);
    assert.equal(usaFolder.parentId, 'basketball-countries');
    assert.equal(isCountryFlagDataUrl(resolveCategoryLogoUrl(usaFolder, firstMerge.categories)), true);

    const nbaNode = firstMerge.categories.find((c) => c.id === 'odds-basketball_nba');
    assert.ok(nbaNode);
    assert.equal(nbaNode.parentId, 'basketball-country-united-states');
    assert.equal(nbaNode.rulesConfig?.allowDraws, false);
    assert.equal(nbaNode.rulesConfig?.winPoints, 2);
    assert.equal(nbaNode.rulesConfig?.lossPoints, 1);

    const gerFolder = firstMerge.categories.find((c) => c.id === 'handball-country-germany');
    assert.ok(gerFolder);
    assert.equal(gerFolder.parentId, 'handball-countries');
    assert.equal(isCountryFlagDataUrl(resolveCategoryLogoUrl(gerFolder, firstMerge.categories)), true);

    const hbNode = firstMerge.categories.find((c) => c.id === 'odds-handball_germany_bundesliga');
    assert.ok(hbNode);
    assert.equal(hbNode.parentId, 'handball-country-germany');
    assert.equal(hbNode.rulesConfig?.winPoints, 2);
    assert.equal(hbNode.rulesConfig?.drawPoints, 1);
    assert.equal(hbNode.rulesConfig?.lossPoints, 0);

    const alcaraz = firstMerge.athletes.find((a) => a.fullNameLatin === 'Carlos Alcaraz');
    assert.ok(alcaraz);
    assert.equal(alcaraz.nodeId, 'odds-tennis_atp');
    assert.equal(alcaraz.wins, 1);
    assert.equal(alcaraz.losses, 0);

    const scheffler = firstMerge.athletes.find((a) => a.fullNameLatin === 'Scottie Scheffler');
    assert.ok(scheffler);
    assert.equal(scheffler.nodeId, 'odds-golf_pga');

    const secondMerge = mergeOddsApiMatchesIntoCatalog(
      {
        categories: firstMerge.categories,
        teams: firstMerge.teams,
        matches: firstMerge.matches,
        athletes: firstMerge.athletes,
      },
      mergePayload
    );

    assert.equal(
      secondMerge.athletes.filter((a) => a.fullNameLatin === 'Carlos Alcaraz').length,
      1
    );
    assert.equal(
      secondMerge.athletes.filter((a) => a.fullNameLatin === 'Carlos Alcaraz')[0].wins,
      1
    );
  });

  it('detects dynamic module fetch and chunk load errors for retry and recovery', () => {
    assert.equal(
      isDynamicImportError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://example.com/src/components/AdminPanel.tsx'
        )
      ),
      true
    );
    assert.equal(
      isDynamicImportError(new Error('Importing a module script failed.')),
      true
    );
    assert.equal(
      isDynamicImportError(new Error('ChunkLoadError: Loading chunk 12 failed')),
      true
    );
    assert.equal(
      isDynamicImportError(new Error('Cannot read properties of undefined')),
      false
    );
  });

  it('reclassifies stale Firestore odds competitions and teams into proper sports, continents, countries, and individual hubs', () => {
    const staleNodes: CategoryNode[] = [
      {
        id: 'odds-golf_masters_tournament_winner',
        parentId: null,
        sportType: 'individual',
        kind: 'individual',
        nameAr: 'Masters Tournament Winner',
        nameLatin: 'Masters Tournament Winner',
        season: '2026',
        promotionCount: 3,
        order: 1,
      },
      {
        id: 'odds-rugbyleague_nrl',
        parentId: 'fb-continental-clubs',
        sportType: 'football',
        kind: 'league',
        competitionScope: 'club',
        nameAr: 'NRL',
        nameLatin: 'NRL',
        season: '2026/2027',
        order: 2,
      },
      {
        id: 'odds-rugbyunion_six_nations',
        parentId: 'fb-continental-clubs',
        sportType: 'football',
        kind: 'league',
        competitionScope: 'club',
        nameAr: 'Six Nations',
        nameLatin: 'Six Nations',
        season: '2026/2027',
        order: 3,
      },
      {
        id: 'odds-icehockey_liiga',
        parentId: 'fb-continental-clubs',
        sportType: 'football',
        kind: 'league',
        competitionScope: 'club',
        nameAr: 'Liiga - Finland',
        nameLatin: 'Liiga - Finland',
        season: '2026/2027',
        order: 4,
      },
      {
        id: 'odds-soccer_finland_veikkausliiga',
        parentId: 'fb-continental-clubs',
        sportType: 'football',
        kind: 'league',
        competitionScope: 'club',
        nameAr: 'Veikkausliiga - Finland',
        nameLatin: 'Veikkausliiga - Finland',
        season: '2026/2027',
        order: 5,
      },
      {
        id: 'odds-basketball_euroleague',
        parentId: null,
        sportType: 'basketball',
        kind: 'league',
        competitionScope: 'club',
        nameAr: 'Basketball Euroleague',
        nameLatin: 'Basketball Euroleague',
        season: '2026/2027',
        order: 6,
      },
      {
        id: 'odds-soccer_fifa_club_world_cup',
        parentId: 'fb-international-national',
        sportType: 'football',
        kind: 'cup',
        competitionScope: 'national',
        nameAr: 'FIFA Club World Cup',
        nameLatin: 'FIFA Club World Cup',
        season: '2026',
        order: 7,
      },
    ];

    const staleTeams: Team[] = [
      {
        id: 'team-lukko',
        nameAr: 'Lukko',
        nameLatin: 'Lukko',
        shortCode: 'LUK',
        logoUrl: '',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['odds-icehockey_liiga'],
      },
      {
        id: 'team-karpat',
        nameAr: 'Kärpät',
        nameLatin: 'Kärpät',
        shortCode: 'KAR',
        logoUrl: '',
        colorHex: '#111827',
        sportType: 'football',
        nodeIds: ['odds-icehockey_liiga'],
      },
    ];

    const reconciledCats = reconcileCategoriesWithV2([...INITIAL_CATEGORIES, ...staleNodes], 99);
    const repaired = compactAndClassifyCatalog({
      categories: reconciledCats,
      teams: staleTeams,
      matches: [],
    });

    const golfMasters = reconciledCats.find((c) => c.id === 'odds-golf_masters_tournament_winner');
    assert.ok(golfMasters);
    assert.equal(golfMasters.sportType, 'individual');
    assert.equal(golfMasters.parentId, 'ind-golf');
    assert.equal(golfMasters.promotionCount, 0);

    const nrl = reconciledCats.find((c) => c.id === 'odds-rugbyleague_nrl');
    assert.ok(nrl);
    assert.equal(nrl.sportType, 'rugby');

    const sixNations = reconciledCats.find((c) => c.id === 'odds-rugbyunion_six_nations');
    assert.ok(sixNations);
    assert.equal(sixNations.sportType, 'rugby');
    assert.equal(sixNations.parentId, 'rugby-international');
    assert.equal(sixNations.competitionScope, 'national');

    const liiga = reconciledCats.find((c) => c.id === 'odds-icehockey_liiga');
    assert.ok(liiga);
    assert.equal(liiga.sportType, 'ice_hockey');
    assert.equal(liiga.parentId, 'ice_hockey-country-finland');

    const finlandFlagFolder = reconciledCats.find((c) => c.id === 'fb-country-finland');
    assert.ok(finlandFlagFolder);
    assert.equal(
      isCountryFlagDataUrl(resolveCategoryLogoUrl(finlandFlagFolder, reconciledCats)),
      true
    );

    const veikkausliiga = reconciledCats.find((c) => c.id === 'odds-soccer_finland_veikkausliiga');
    assert.ok(veikkausliiga);
    assert.equal(veikkausliiga.sportType, 'football');
    assert.equal(veikkausliiga.parentId, 'fb-country-finland');

    const euroleague = reconciledCats.find((c) => c.id === 'odds-basketball_euroleague');
    assert.ok(euroleague);
    assert.equal(euroleague.sportType, 'basketball');
    assert.equal(euroleague.parentId, 'basketball-continent-europe');

    const clubWc = reconciledCats.find((c) => c.id === 'odds-soccer_fifa_club_world_cup');
    assert.ok(clubWc);
    assert.equal(clubWc.sportType, 'football');
    assert.equal(clubWc.parentId, 'fb-continental-clubs');
    assert.equal(clubWc.competitionScope, 'club');

    const lukko = repaired.teams.find((t) => t.id === 'team-lukko');
    const karpat = repaired.teams.find((t) => t.id === 'team-karpat');
    assert.equal(lukko?.sportType, 'ice_hockey');
    assert.equal(karpat?.sportType, 'ice_hockey');

    const expandedSports = ensureDiscoveredSportsInConfig(INITIAL_SPORTS, reconciledCats);
    assert.ok(expandedSports.some((s) => s.id === 'rugby'));
    assert.ok(expandedSports.some((s) => s.id === 'ice_hockey'));
  });

  it('merges 200 incoming Odds matches into a 1000-team / 1500-match catalog well under 500ms', () => {
    const existingTeams: Team[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `bench-team-${i}`,
      nameAr: `فريق اختبار ${i}`,
      nameLatin: `Benchmark Club ${i}`,
      shortCode: `B${String(i).padStart(2, '0')}`.slice(0, 3),
      logoUrl: '',
      colorHex: '#066839',
      sportType: 'football',
      country: i % 2 === 0 ? 'England' : 'Spain',
      nodeIds: [i % 2 === 0 ? 'fd-pl' : 'fd-pd'],
    }));

    const existingMatches: MatchItem[] = Array.from({ length: 1500 }, (_, i) => {
      const isPl = i % 2 === 0;
      const homeIdx = isPl ? (i * 2) % 1000 : ((i * 2) + 1) % 1000;
      const awayIdx = isPl ? ((i * 2) + 2) % 1000 : ((i * 2) + 3) % 1000;
      return {
        id: `bench-match-${i}`,
        externalId: `odds-bench-${i}`,
        nodeId: isPl ? 'fd-pl' : 'fd-pd',
        season: '2026/2027',
        round: `J${(i % 38) + 1}`,
        date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
        time: '20:00',
        homeTeamId: `bench-team-${homeIdx}`,
        awayTeamId: `bench-team-${awayIdx}`,
        homeScore: i % 4,
        awayScore: (i + 1) % 3,
        status: 'finished',
      };
    });

    const incomingMatches = Array.from({ length: 200 }, (_, i) => {
      const isPl = i % 2 === 0;
      const homeIdx = isPl ? (i * 2) % 1000 : ((i * 2) + 1) % 1000;
      const awayIdx = isPl ? ((i * 2) + 2) % 1000 : ((i * 2) + 3) % 1000;
      return {
        id: `odds-inc-${i}`,
        sportKey: isPl ? 'soccer_epl' : 'soccer_spain_la_liga',
        sportTitle: isPl ? 'EPL' : 'La Liga',
        sportGroup: 'Soccer',
        sportType: 'football' as const,
        date: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
        time: '20:00',
        season: '2026/2027',
        status: 'live' as const,
        homeNameLatin: `Benchmark Club ${homeIdx}`,
        awayNameLatin: `Benchmark Club ${awayIdx}`,
        homeScore: 1,
        awayScore: 0,
        inferredCountry: isPl ? 'England' : 'Spain',
      };
    });

    const startedAt = performance.now();
    const res = mergeOddsApiMatchesIntoCatalog(
      {
        categories: INITIAL_CATEGORIES,
        teams: existingTeams,
        matches: existingMatches,
        athletes: [],
      },
      {
        matches: incomingMatches,
        teams: [],
        visibleKeys: ['soccer_epl', 'soccer_spain_la_liga'],
      }
    );
    const elapsedMs = performance.now() - startedAt;

    assert.equal(res.upsertedMatches, 200);
    assert.ok(elapsedMs < 500, `Expected <500ms merge, got ${elapsedMs.toFixed(1)}ms`);
  });
});

