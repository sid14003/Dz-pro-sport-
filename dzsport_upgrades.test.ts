import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRulesConfigFromPreset,
  buildStarterCatalogForCustomSport,
  organizeHierarchiesByCountriesAndContinents,
} from '../src/utils/sportHierarchy';
import {
  calculateDetailedLeagueStats,
  calculateStandings,
  resolveEffectiveTournamentRules,
  sportHasDraws,
} from '../src/utils/standingsEngine';
import { updateTeamManually } from '../src/utils/clubVaultHelpers';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { mergeOddsApiMatchesIntoCatalog } from '../src/utils/oddsApiMerge';
import { mapEspnEventToEnrichedData, type RawEspnEvent, type RawEspnSummaryResponse } from '../server/espnEnrichment';
import type { CategoryNode, CustomSportConfig, MatchItem, Team } from '../src/types/dzsport';

test('manual sport starter catalog builds continents/countries folders, logos, league + cup & scoring law', () => {
  const rugbyRules = buildRulesConfigFromPreset('custom', {
    pointsWin: 4,
    pointsDraw: 2,
    pointsLoss: 0,
    allowDraws: true,
    customNotesAr: 'قانون الرجبي 4/2/0',
  });

  const rugbySport: CustomSportConfig = {
    id: 'rugby_union',
    nameAr: 'الرجبي',
    nameLatin: 'Rugby Union',
    emoji: '🏉',
    mode: 'team',
    scoringPreset: 'custom',
    defaultRules: rugbyRules,
  };

  const { categories, starterLeagueId } = buildStarterCatalogForCustomSport({
    sport: rugbySport,
    initialCountry: 'Algeria',
    initialLeagueNameAr: 'البطولة الوطنية للرجبي',
    initialLeagueNameLatin: 'Algerian Rugby Championship',
  });

  const starterLeague = categories.find((c) => c.id === starterLeagueId);
  const starterCup = categories.find((c) => c.kind === 'cup' && c.sportType === 'rugby_union');
  const countriesFolder = categories.find((c) => c.id === 'rugby_union-countries');
  const continentalFolder = categories.find((c) => c.id === 'rugby_union-continental');
  const africaFolder = categories.find((c) => c.id === 'rugby_union-continent-africa');
  const europeFolder = categories.find((c) => c.id === 'rugby_union-continent-europe');

  assert.ok(countriesFolder && countriesFolder.kind === 'folder');
  assert.ok(continentalFolder && continentalFolder.kind === 'folder');
  assert.ok(africaFolder && africaFolder.parentId === continentalFolder.id);
  assert.ok(europeFolder && europeFolder.parentId === continentalFolder.id);
  assert.ok(starterLeague && starterLeague.kind === 'league');
  assert.ok(starterCup && starterCup.kind === 'cup');
  assert.ok(starterLeague.logoUrl && starterLeague.logoUrl.startsWith('data:image/'));
  assert.equal(starterLeague.country, 'Algeria');
  assert.equal(starterLeague.rulesConfig?.pointsWin, 4);
  assert.equal(starterLeague.rulesConfig?.pointsDraw, 2);

  // Verify custom scoring law (4/2/0) drives standings & detailed stats
  const tA: Team = {
    id: 'r-a',
    nameAr: 'نادي أ',
    nameLatin: 'Club A',
    shortCode: 'CLA',
    colorHex: '#066839',
    sportType: 'rugby_union',
    nodeIds: [starterLeagueId],
  };
  const tB: Team = {
    id: 'r-b',
    nameAr: 'نادي ب',
    nameLatin: 'Club B',
    shortCode: 'CLB',
    colorHex: '#1D4ED8',
    sportType: 'rugby_union',
    nodeIds: [starterLeagueId],
  };

  const matches: MatchItem[] = [
    {
      id: 'm-rug-1',
      nodeId: starterLeagueId,
      season: starterLeague.season,
      round: '1',
      date: '2026-03-01',
      time: '16:00',
      homeTeamId: 'r-a',
      awayTeamId: 'r-b',
      homeScore: 24,
      awayScore: 10,
      status: 'finished',
    },
    {
      id: 'm-rug-2',
      nodeId: starterLeagueId,
      season: starterLeague.season,
      round: '2',
      date: '2026-03-08',
      time: '16:00',
      homeTeamId: 'r-b',
      awayTeamId: 'r-a',
      homeScore: 15,
      awayScore: 15,
      status: 'finished',
    },
  ];

  const effectiveRules = resolveEffectiveTournamentRules(starterLeague, rugbySport);
  const standings = calculateStandings(
    'rugby_union',
    [tA, tB],
    matches,
    [],
    effectiveRules
  );
  assert.equal(standings[0].team.id, 'r-a');
  assert.equal(standings[0].points, 6); // 4 (win) + 2 (draw)
  assert.equal(standings[1].points, 2); // 0 (loss) + 2 (draw)

  const detailed = calculateDetailedLeagueStats(
    'rugby_union',
    [tA, tB],
    matches,
    effectiveRules
  );
  assert.equal(detailed[0].overall.points, 6);

  // Verify basketball 2/1 no-draw + volleyball sets rules
  const bballRules = buildRulesConfigFromPreset('basketball_2_1_no_draw');
  assert.equal(sportHasDraws('basketball', bballRules), false);
  const volleyRules = buildRulesConfigFromPreset('volleyball_sets');
  const volleyRows = calculateStandings(
    'volleyball',
    [tA, tB],
    [
      {
        id: 'm-vol-1',
        nodeId: starterLeagueId,
        season: starterLeague.season,
        round: '1',
        date: '2026-03-02',
        time: '18:00',
        homeTeamId: 'r-a',
        awayTeamId: 'r-b',
        homeScore: 3,
        awayScore: 2,
        status: 'finished',
      },
    ],
    [],
    volleyRules
  );
  assert.equal(volleyRows[0].points, 2); // 3-2 win -> 2 pts
  assert.equal(volleyRows[1].points, 1); // 3-2 loss -> 1 pt
});

test('organizeHierarchiesByCountriesAndContinents nests continental clubs while respecting is_custom_edited', () => {
  const input: CategoryNode[] = [
    {
      id: 'fb-countries',
      parentId: null,
      sportType: 'football',
      nameAr: 'الدول',
      nameLatin: 'Countries',
      kind: 'folder',
      season: '2025/2026',
      order: 1,
    },
    {
      id: 'fb-continental-clubs',
      parentId: null,
      sportType: 'football',
      nameAr: 'الأندية القارية',
      nameLatin: 'Continental Clubs',
      kind: 'folder',
      season: '2025/2026',
      order: 2,
    },
    {
      id: 'caf-cl',
      parentId: 'fb-continental-clubs',
      sportType: 'football',
      nameAr: 'دوري أبطال أفريقيا',
      nameLatin: 'CAF Champions League',
      kind: 'cup',
      federation: 'caf',
      season: '2025/2026',
      order: 1,
    },
    {
      id: 'custom-placed-league',
      parentId: 'fb-continental-clubs',
      sportType: 'football',
      nameAr: 'دوري مخصص',
      nameLatin: 'Custom Placed League',
      kind: 'league',
      federation: 'uefa',
      season: '2025/2026',
      order: 2,
      is_custom_edited: true,
    },
    {
      id: 'hb-france-1',
      parentId: null,
      sportType: 'handball',
      nameAr: 'الدوري الفرنسي لكرة اليد',
      nameLatin: 'Starligue',
      kind: 'league',
      country: 'France',
      season: '2025/2026',
      order: 1,
    },
  ];

  const organized = organizeHierarchiesByCountriesAndContinents(input);
  const cafCl = organized.find((c) => c.id === 'caf-cl');
  const africaSub = organized.find((c) => c.id === 'fb-continent-africa');
  const customPlaced = organized.find((c) => c.id === 'custom-placed-league');
  const hbFrance = organized.find((c) => c.id === 'hb-france-1');

  assert.ok(africaSub && africaSub.parentId === 'fb-continental-clubs');
  assert.equal(cafCl?.parentId, 'fb-continent-africa');
  assert.equal(customPlaced?.parentId, 'fb-continental-clubs');
  assert.equal(hbFrance?.parentId, 'handball-country-france');
});

test('updateTeamManually persists country, stadium Ar/Latin/City, and logo to Club Bank', () => {
  const initialTeams: Team[] = [
    {
      id: 'mca',
      nameAr: 'مولودية الجزائر',
      nameLatin: 'MC Alger',
      shortCode: 'MCA',
      colorHex: '#066839',
      sportType: 'football',
      nodeIds: ['dz-l1'],
    },
  ];

  const { teams, updatedTeam } = updateTeamManually(initialTeams, 'mca', {
    country: 'Algeria',
    stadiumAr: 'ملعب علي عمار بالدويرة',
    stadiumLatin: 'Ali Ammar Stadium',
    stadiumCity: 'الجزائر العاصمة',
    logoUrl: 'https://example.com/mca.png',
  });

  assert.ok(updatedTeam);
  assert.equal(teams[0].country, 'Algeria');
  assert.equal(teams[0].stadiumAr, 'ملعب علي عمار بالدويرة');
  assert.equal(teams[0].stadiumLatin, 'Ali Ammar Stadium');
  assert.equal(teams[0].stadiumCity, 'الجزائر العاصمة');
  assert.equal(teams[0].logoUrl, 'https://example.com/mca.png');
  assert.equal(teams[0].is_custom_edited, true);
});

test('daily ESPN/FootballData & Odds merges attach lineups, goals, cards & stadium into manual dedicated match and backfill Club Bank stadium', () => {
  const espnEvent: RawEspnEvent = {
    id: '900123',
    date: '2026-04-04T19:00:00Z',
    status: {
      clock: 5400,
      displayClock: "90'",
      period: 2,
      type: { state: 'post', completed: true, name: 'STATUS_FULL_TIME' },
    },
    competitions: [
      {
        venue: { fullName: 'Stade Nelson Mandela', address: { city: 'Algiers' } },
        competitors: [
          {
            homeAway: 'home',
            score: '2',
            team: { id: '1', displayName: 'MC Alger', shortDisplayName: 'MCA', abbreviation: 'MCA' },
          },
          {
            homeAway: 'away',
            score: '1',
            team: { id: '2', displayName: 'CR Belouizdad', shortDisplayName: 'CRB', abbreviation: 'CRB' },
          },
        ],
        details: [
          {
            clock: { displayValue: "23'" },
            team: { id: '1' },
            scoringPlay: true,
            athletesInvolved: [{ displayName: 'Youcef Belaili' }],
          },
          {
            clock: { displayValue: "61'" },
            team: { id: '2' },
            yellowCard: true,
            athletesInvolved: [{ displayName: 'Abderrahmane Meziane' }],
          },
        ],
      },
    ],
  };

  const summary: RawEspnSummaryResponse = {
    gameInfo: {
      venue: { fullName: 'Stade Nelson Mandela', address: { city: 'Algiers' } },
    },
    rosters: [
      {
        homeAway: 'home',
        formation: '4-2-3-1',
        headCoach: { fullName: 'Khaled Ben Yahia' },
        roster: [
          { starter: true, jersey: '1', athlete: { displayName: 'Ramdaoui' }, position: { abbreviation: 'GK' } },
          { starter: false, jersey: '19', athlete: { displayName: 'Sub Home' }, position: { abbreviation: 'FW' } },
        ],
      },
      {
        homeAway: 'away',
        formation: '4-3-3',
        headCoach: { fullName: 'Sead Ramovic' },
        roster: [
          { starter: true, jersey: '16', athlete: { displayName: 'Zeghba' }, position: { abbreviation: 'GK' } },
        ],
      },
    ],
  };

  const enriched = mapEspnEventToEnrichedData(espnEvent, 'soccer/dz.1', summary);
  assert.ok(enriched);
  assert.equal(enriched.venueName, 'Stade Nelson Mandela');
  assert.equal(enriched.coachHome, 'Khaled Ben Yahia');
  assert.equal(enriched.formationHome, '4-2-3-1');
  assert.deepEqual(enriched.lineupHome, ['Ramdaoui']);
  assert.equal(enriched.subsHome?.length, 1);

  // Manual catalog with an existing dedicated fixture in a manual league and home club without stadium
  const manualCategories: CategoryNode[] = [
    {
      id: 'manual-dz-1',
      parentId: null,
      sportType: 'football',
      nameAr: 'الدوري المحترف',
      nameLatin: 'Manual DZ League',
      kind: 'league',
      season: '2025/2026',
      country: 'Algeria',
      order: 1,
    },
  ];
  const manualTeams: Team[] = [
    {
      id: 't-mca',
      nameAr: 'مولودية الجزائر',
      nameLatin: 'MC Alger',
      shortCode: 'MCA',
      colorHex: '#066839',
      sportType: 'football',
      country: 'Algeria',
      nodeIds: ['manual-dz-1'],
    },
    {
      id: 't-crb',
      nameAr: 'شباب بلوزداد',
      nameLatin: 'CR Belouizdad',
      shortCode: 'CRB',
      colorHex: '#B91C1C',
      sportType: 'football',
      country: 'Algeria',
      nodeIds: ['manual-dz-1'],
    },
  ];
  const manualMatch: MatchItem = {
    id: 'manual-m-derby',
    nodeId: 'manual-dz-1',
    season: '2025/2026',
    round: '21',
    date: '2026-04-04',
    time: '19:00',
    homeTeamId: 't-mca',
    awayTeamId: 't-crb',
    homeScore: null,
    awayScore: null,
    status: 'scheduled',
    isManual: true,
  };

  // Test Odds/ESPN bulk merge auto-populates manual dedicated match & home team stadium
  const oddsMerged = mergeOddsApiMatchesIntoCatalog(
    { categories: manualCategories, teams: manualTeams, matches: [manualMatch] },
    {
      matches: [
        {
          id: 'espn-900123',
          sportKey: 'soccer_algeria_l1',
          sportTitle: 'Ligue 1 Algeria',
          sportGroup: 'Soccer',
          sportType: 'football',
          date: '2026-04-04',
          time: '19:00',
          season: '2025/2026',
          status: 'finished',
          homeNameLatin: 'MC Alger',
          awayNameLatin: 'CR Belouizdad',
          homeScore: 2,
          awayScore: 1,
          venueName: enriched.venueName,
          venueCity: enriched.venueCity,
          events: enriched.events,
          stats: enriched.stats,
          lineupStatus: enriched.lineupStatus,
          lineupHome: enriched.lineupHome,
          lineupAway: enriched.lineupAway,
          lineupHomeDetails: enriched.lineupHomeDetails,
          lineupAwayDetails: enriched.lineupAwayDetails,
          subsHome: enriched.subsHome,
          subsAway: enriched.subsAway,
          coachHome: enriched.coachHome,
          coachAway: enriched.coachAway,
          formationHome: enriched.formationHome,
          formationAway: enriched.formationAway,
          inferredCountry: 'Algeria',
          sourceName: 'espn',
        },
      ],
    }
  );

  const updatedManualOdds = oddsMerged.matches.find((m) => m.id === 'manual-m-derby');
  assert.ok(updatedManualOdds);
  assert.equal(updatedManualOdds.nodeId, 'manual-dz-1');
  assert.equal(updatedManualOdds.homeScore, 2);
  assert.equal(updatedManualOdds.venueName, 'Stade Nelson Mandela');
  assert.equal(updatedManualOdds.formationHome, '4-2-3-1');
  assert.deepEqual(updatedManualOdds.lineupHome, ['Ramdaoui']);
  assert.equal(updatedManualOdds.events?.length, 2);
  const backfilledMcaOdds = oddsMerged.teams.find((t) => t.id === 't-mca');
  assert.equal(backfilledMcaOdds?.stadiumLatin, 'Stade Nelson Mandela');
  assert.equal(backfilledMcaOdds?.stadiumCity, 'Algiers');

  // Test Football-Data merge also preserves manual nodeId, attaches lineups & backfills stadium
  const fdMerged = mergeFootballDataIntoCatalog(
    { categories: manualCategories, teams: manualTeams, matches: [manualMatch] },
    {
      matches: [
        {
          id: 55501,
          externalId: 'fd-m-55501',
          competitionCode: 'PL',
          nodeId: 'fd-pl',
          season: '2025/2026',
          round: '21',
          date: '2026-04-04',
          time: '19:00',
          status: 'finished',
          homeTeamId: 101,
          homeNameAr: 'مولودية الجزائر',
          homeNameLatin: 'MC Alger',
          homeShortCode: 'MCA',
          homeCountry: 'Algeria',
          awayTeamId: 102,
          awayNameAr: 'شباب بلوزداد',
          awayNameLatin: 'CR Belouizdad',
          awayShortCode: 'CRB',
          awayCountry: 'Algeria',
          homeScore: 2,
          awayScore: 1,
          venueName: enriched.venueName,
          venueCity: enriched.venueCity,
          events: enriched.events,
          stats: enriched.stats,
          lineupStatus: enriched.lineupStatus,
          lineupHome: enriched.lineupHome,
          lineupAway: enriched.lineupAway,
          lineupHomeDetails: enriched.lineupHomeDetails,
          lineupAwayDetails: enriched.lineupAwayDetails,
          subsHome: enriched.subsHome,
          subsAway: enriched.subsAway,
          coachHome: enriched.coachHome,
          coachAway: enriched.coachAway,
          formationHome: enriched.formationHome,
          formationAway: enriched.formationAway,
        },
      ],
    }
  );

  const updatedManualFd = fdMerged.matches.find((m) => m.id === 'manual-m-derby');
  assert.ok(updatedManualFd);
  assert.equal(updatedManualFd.nodeId, 'manual-dz-1');
  assert.equal(updatedManualFd.venueName, 'Stade Nelson Mandela');
  assert.equal(updatedManualFd.coachHome, 'Khaled Ben Yahia');
  assert.deepEqual(updatedManualFd.lineupHome, ['Ramdaoui']);
  const backfilledMcaFd = fdMerged.teams.find((t) => t.id === 't-mca');
  assert.equal(backfilledMcaFd?.stadiumLatin, 'Stade Nelson Mandela');
});
