import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import { INITIAL_CATEGORIES } from '../src/data/seedCatalog';
import {
  applyOddsApiTournamentVisibility,
  evaluateOddsScheduleDue,
  matchOddsSportToExistingNode,
  mergeOddsApiMatchesIntoCatalog,
} from '../src/utils/oddsApiMerge';
import {
  buildGroupsStandings,
  calculateStandings,
  getCanonicalClubKey,
} from '../src/utils/standingsEngine';
import { compactAndClassifyCatalog } from '../src/utils/catalogOptimizer';
import { organizeHierarchiesByCountriesAndContinents } from '../src/utils/sportHierarchy';
import type {
  CategoryNode,
  MatchItem,
  OddsApiDiscoveredSport,
  StandingManualAdjustment,
  Team,
} from '../src/types/dzsport';

describe('The Odds API Integration, Anti-Duplication & Quota Scheduler', () => {
  let server: http.Server;
  let baseUrl: string;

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
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('requires authenticated admin/editor token on /api/odds-api/* routes and never leaks secrets on /api/providers/status', async () => {
    const sportsRes = await fetch(`${baseUrl}/api/odds-api/sports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(sportsRes.status, 401);

    const scoresRes = await fetch(`${baseUrl}/api/odds-api/sync-scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sportKeys: ['soccer_epl'] }),
    });
    assert.equal(scoresRes.status, 401);

    const statusRes = await fetch(`${baseUrl}/api/providers/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(typeof statusJson?.oddsApi?.configured, 'boolean');
    assert.equal(statusJson?.oddsApi?.quota?.monthlyLimit, 500);
    const rawBody = JSON.stringify(statusJson);
    if (process.env.ODDS_API_KEY) {
      assert.ok(!rawBody.includes(process.env.ODDS_API_KEY));
    }
  });

  it('links primary-importer competitions without creating duplicates and honors admin visibility controls', () => {
    const discovered: OddsApiDiscoveredSport[] = [
      {
        key: 'soccer_epl',
        group: 'Soccer',
        title: 'EPL',
        active: true,
        sportType: 'football',
        suggestedFdCode: 'PL',
        inferredCountry: 'England',
        competitionScope: 'club',
        kind: 'league',
      },
      {
        key: 'soccer_spain_la_liga',
        group: 'Soccer',
        title: 'La Liga - Spain',
        active: true,
        sportType: 'football',
        suggestedFdCode: 'PD',
        inferredCountry: 'Spain',
        competitionScope: 'club',
        kind: 'league',
      },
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
        key: 'soccer_turkey_super_league',
        group: 'Soccer',
        title: 'Super Lig - Turkey',
        active: true,
        sportType: 'football',
        inferredCountry: 'Turkey',
        competitionScope: 'club',
        kind: 'league',
      },
    ];

    const matchedEpl = matchOddsSportToExistingNode(discovered[0], INITIAL_CATEGORIES);
    assert.equal(matchedEpl?.id, 'fd-pl');

    const matchedLiga = matchOddsSportToExistingNode(discovered[1], INITIAL_CATEGORIES);
    assert.equal(matchedLiga?.id, 'fd-pd');

    // Admin enables NBA (visible) + Turkey (synced but hidden from users) + EPL (already exists)
    const applied = applyOddsApiTournamentVisibility({
      categories: INITIAL_CATEGORIES,
      discoveredSports: discovered,
      enabledKeys: ['soccer_epl', 'soccer_spain_la_liga', 'basketball_nba', 'soccer_turkey_super_league'],
      visibleKeys: ['soccer_epl', 'soccer_spain_la_liga', 'basketball_nba'],
    });

    // No duplicate PL or PD nodes should be created
    const plNodes = applied.categories.filter(
      (c) => c.externalIds?.['football-data-code'] === 'PL' || c.id.includes('soccer_epl')
    );
    assert.equal(plNodes.length, 1);
    assert.equal(plNodes[0].id, 'fd-pl');
    assert.equal(plNodes[0].externalIds?.['the-odds-api'], 'soccer_epl');

    // NBA should be visible; Turkey Super Lig should be created but hidden from users
    const nbaNode = applied.categories.find((c) => c.id === 'odds-basketball_nba');
    assert.ok(nbaNode);
    assert.equal(Boolean(nbaNode?.isHidden), false);

    const turkeyNode = applied.categories.find((c) => c.id === 'odds-soccer_turkey_super_league');
    assert.ok(turkeyNode);
    assert.equal(turkeyNode?.isHidden, true);
  });

  it('deduplicates teams and matches against existing catalog and respects admin_override', () => {
    const existingTeams: Team[] = [
      {
        id: 'fd-t-57',
        nameAr: 'أرسنال',
        nameLatin: 'Arsenal FC',
        shortCode: 'ARS',
        logoUrl: '',
        colorHex: '#EF0107',
        sportType: 'football',
        nodeIds: ['fd-pl'],
        country: 'England',
      },
      {
        id: 'fd-t-61',
        nameAr: 'تشيلسي',
        nameLatin: 'Chelsea FC',
        shortCode: 'CHE',
        logoUrl: '',
        colorHex: '#034694',
        sportType: 'football',
        nodeIds: ['fd-pl'],
        country: 'England',
      },
    ];
    const existingMatches: MatchItem[] = [
      {
        id: 'fd-m-101',
        nodeId: 'fd-pl',
        season: '2025/2026',
        round: 'الجولة 12',
        date: '2026-12-03',
        time: '20:00',
        homeTeamId: 'fd-t-57',
        awayTeamId: 'fd-t-61',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        dataSourceName: 'football-data.org',
      },
      {
        id: 'fd-m-locked',
        nodeId: 'fd-pl',
        season: '2025/2026',
        round: 'الجولة 12',
        date: '2026-12-03',
        time: '18:00',
        homeTeamId: 'fd-t-61',
        awayTeamId: 'fd-t-57',
        homeScore: 3,
        awayScore: 3,
        status: 'finished',
        dataPriorityPolicy: 'admin_override',
      },
    ];

    const merged = mergeOddsApiMatchesIntoCatalog(
      {
        categories: INITIAL_CATEGORIES as CategoryNode[],
        teams: existingTeams,
        matches: existingMatches,
      },
      {
        visibleKeys: ['basketball_nba'],
        matches: [
          {
            id: 'odds-epl-1',
            sportKey: 'soccer_epl',
            sportTitle: 'EPL',
            sportGroup: 'Soccer',
            sportType: 'football',
            date: '2026-12-03',
            time: '20:00',
            season: '2025/2026',
            status: 'finished',
            homeNameLatin: 'Arsenal',
            awayNameLatin: 'Chelsea',
            homeScore: 2,
            awayScore: 1,
            inferredCountry: 'England',
          },
          {
            id: 'odds-epl-locked',
            sportKey: 'soccer_epl',
            sportTitle: 'EPL',
            sportGroup: 'Soccer',
            sportType: 'football',
            date: '2026-12-03',
            time: '18:00',
            season: '2025/2026',
            status: 'finished',
            homeNameLatin: 'Chelsea FC',
            awayNameLatin: 'Arsenal FC',
            homeScore: 0,
            awayScore: 1,
            inferredCountry: 'England',
          },
          {
            id: 'odds-nba-1',
            sportKey: 'basketball_nba',
            sportTitle: 'NBA',
            sportGroup: 'Basketball',
            sportType: 'basketball',
            date: '2026-12-03',
            time: '02:00',
            season: '2025/2026',
            status: 'finished',
            homeNameLatin: 'Los Angeles Lakers',
            awayNameLatin: 'Boston Celtics',
            homeScore: 112,
            awayScore: 108,
            inferredCountry: 'USA',
          },
        ],
      }
    );

    // Must not duplicate Arsenal/Chelsea or fd-m-101
    const eplMatches = merged.matches.filter((m) => m.nodeId === 'fd-pl');
    assert.equal(eplMatches.length, 2);
    const updatedArsenalMatch = eplMatches.find((m) => m.id === 'fd-m-101');
    assert.equal(updatedArsenalMatch?.status, 'finished');
    assert.equal(updatedArsenalMatch?.homeScore, 2);
    assert.equal(updatedArsenalMatch?.awayScore, 1);

    // Admin override remains untouched
    const lockedMatch = eplMatches.find((m) => m.id === 'fd-m-locked');
    assert.equal(lockedMatch?.homeScore, 3);
    assert.equal(lockedMatch?.awayScore, 3);

    // NBA game created cleanly in visible basketball node
    const nbaMatch = merged.matches.find((m) => m.id === 'odds-m-odds-nba-1');
    assert.ok(nbaMatch);
    assert.equal(nbaMatch?.homeScore, 112);
    assert.equal(nbaMatch?.awayScore, 108);
  });

  it('evaluates scheduled imports by start date/time, repeat interval, max runs, and 500/month quota guard', () => {
    const baseMs = Date.parse('2026-12-03T12:00:00Z');
    const currentMonthKey = new Date(baseMs).toISOString().slice(0, 7);

    // Before start time
    const beforeStart = evaluateOddsScheduleDue({
      nowMs: baseMs,
      config: {
        scheduleEnabled: true,
        selectedSportKeys: ['soccer_epl'],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 3,
        scheduleRunsDone: 0,
        quotaRemaining: 400,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(beforeStart.isDue, false);
    assert.equal(beforeStart.reason, 'before_start');

    // At start time
    const atStart = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T13:00:00Z'),
      config: {
        scheduleEnabled: true,
        selectedSportKeys: ['soccer_epl'],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 3,
        scheduleRunsDone: 0,
        quotaRemaining: 400,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(atStart.isDue, true);

    // Waiting interval after 1st run
    const waiting = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T13:30:00Z'),
      config: {
        scheduleEnabled: true,
        selectedSportKeys: ['soccer_epl'],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 3,
        scheduleRunsDone: 1,
        lastSyncedAt: '2026-12-03T13:00:00Z',
        quotaRemaining: 398,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(waiting.isDue, false);
    assert.equal(waiting.reason, 'waiting_interval');

    // Max runs reached -> stops automatically
    const maxReached = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T16:00:00Z'),
      config: {
        scheduleEnabled: true,
        selectedSportKeys: ['soccer_epl'],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 3,
        scheduleRunsDone: 3,
        lastSyncedAt: '2026-12-03T15:00:00Z',
        quotaRemaining: 394,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(maxReached.isDue, false);
    assert.equal(maxReached.exhausted, true);
    assert.equal(maxReached.reason, 'max_runs_reached');

    // Quota 0 -> stops automatically
    const quotaOut = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T14:00:00Z'),
      config: {
        scheduleEnabled: true,
        selectedSportKeys: ['soccer_epl'],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 3,
        scheduleRunsDone: 1,
        quotaRemaining: 0,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(quotaOut.isDue, false);
    assert.equal(quotaOut.exhausted, true);
    assert.equal(quotaOut.reason, 'quota_exhausted');

    // Eco single-credit mode runs without requiring manual selectedSportKeys
    const ecoDue = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T13:05:00Z'),
      config: {
        scheduleEnabled: true,
        syncMode: 'eco_single_credit',
        selectedSportKeys: [],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 2,
        scheduleRunsDone: 0,
        quotaRemaining: 420,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(ecoDue.isDue, true);

    // Selected-scores mode blocks when selectedSportKeys is empty
    const selectedNoSports = evaluateOddsScheduleDue({
      nowMs: Date.parse('2026-12-03T13:05:00Z'),
      config: {
        scheduleEnabled: true,
        syncMode: 'selected_scores',
        selectedSportKeys: [],
        scheduleStartAt: '2026-12-03T13:00:00Z',
        scheduleIntervalMinutes: 60,
        scheduleMaxRuns: 2,
        scheduleRunsDone: 0,
        quotaRemaining: 420,
        quotaMonthKey: currentMonthKey,
      },
    });
    assert.equal(selectedNoSports.isDue, false);
    assert.equal(selectedNoSports.reason, 'no_sports');
  });

  it('imports bulk teams, logos, stadiums, and league logos cleanly without duplicating existing clubs', () => {
    const existingTeams: Team[] = [
      {
        id: 'fd-t-57',
        nameAr: 'أرسنال',
        nameLatin: 'Arsenal FC',
        shortCode: 'ARS',
        logoUrl: '',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['fd-pl'],
        country: 'England',
      },
    ];

    const merged = mergeOddsApiMatchesIntoCatalog(
      {
        categories: INITIAL_CATEGORIES as CategoryNode[],
        teams: existingTeams,
        matches: [],
      },
      {
        visibleKeys: ['soccer_epl', 'soccer_fifa_world_cup'],
        leagueLogos: {
          soccer_epl: 'https://cdn.example.com/leagues/epl.png',
          soccer_fifa_world_cup: 'https://cdn.example.com/leagues/wc.png',
        },
        discoveredSports: [
          {
            key: 'soccer_epl',
            group: 'Soccer',
            title: 'EPL',
            active: true,
            sportType: 'football',
            suggestedFdCode: 'PL',
            inferredCountry: 'England',
            competitionScope: 'club',
            kind: 'league',
          },
          {
            key: 'soccer_fifa_world_cup',
            group: 'Soccer',
            title: 'FIFA World Cup',
            active: true,
            sportType: 'football',
            suggestedFdCode: 'WC',
            competitionScope: 'national',
            kind: 'cup',
          },
        ],
        teams: [
          {
            sportKey: 'soccer_epl',
            sportType: 'football',
            nameLatin: 'Arsenal',
            shortCode: 'ARS',
            logoUrl: 'https://cdn.example.com/teams/arsenal.png',
            colorHex: '#EF0107',
            country: 'England',
            stadiumLatin: 'Emirates Stadium',
            stadiumCity: 'London',
          },
          {
            sportKey: 'soccer_fifa_world_cup',
            sportType: 'football',
            nameLatin: 'Algeria',
            shortCode: 'ALG',
            logoUrl: 'https://cdn.example.com/teams/algeria.png',
            colorHex: '#006233',
            country: 'Algeria',
            stadiumLatin: 'Nelson Mandela Stadium',
            stadiumCity: 'Algiers',
          },
        ],
        matches: [
          {
            id: 'espn-epl-900',
            sportKey: 'soccer_epl',
            sportTitle: 'EPL',
            sportGroup: 'Soccer',
            sportType: 'football',
            date: '2026-12-04',
            time: '19:30',
            season: '2025/2026',
            status: 'live',
            homeNameLatin: 'Arsenal',
            awayNameLatin: 'Aston Villa',
            homeScore: 1,
            awayScore: 0,
            venueName: 'Emirates Stadium',
            venueCity: 'London',
            inferredCountry: 'England',
            sourceName: 'espn',
          },
        ],
      }
    );

    // Existing Arsenal team updated in-place with logo + stadium without duplication
    const arsenalTeams = merged.teams.filter((t) =>
      t.nameLatin.toLowerCase().includes('arsenal')
    );
    assert.equal(arsenalTeams.length, 1);
    assert.equal(arsenalTeams[0].id, 'fd-t-57');
    assert.equal(arsenalTeams[0].logoUrl, 'https://cdn.example.com/teams/arsenal.png');
    assert.equal(arsenalTeams[0].stadiumLatin, 'Emirates Stadium');
    assert.equal(arsenalTeams[0].stadiumCity, 'London');

    // National team imported cleanly with stadium & logo
    const algeriaTeam = merged.teams.find((t) => t.nameLatin === 'Algeria');
    assert.ok(algeriaTeam);
    assert.equal(algeriaTeam?.logoUrl, 'https://cdn.example.com/teams/algeria.png');
    assert.equal(algeriaTeam?.stadiumLatin, 'Nelson Mandela Stadium');

    // Match inherits venueName & venueCity
    const liveMatch = merged.matches.find((m) => m.id === 'odds-m-espn-epl-900');
    assert.ok(liveMatch);
    assert.equal(liveMatch?.venueName, 'Emirates Stadium');
    assert.equal(liveMatch?.venueCity, 'London');

    // League logo upgrades auto-generated SVG if present
    const plNode = merged.categories.find((c) => c.id === 'fd-pl');
    assert.equal(plNode?.logoUrl, 'https://cdn.example.com/leagues/epl.png');
  });

  it('self-heals domestic superleagues from cup to league while keeping actual cups untouched', () => {
    const misclassifiedNodes: CategoryNode[] = [
      {
        id: 'odds-soccer_switzerland_superleague',
        parentId: 'fb-countries',
        nameAr: 'الدوري السويسري الممتاز',
        nameLatin: 'Swiss Superleague',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'Switzerland',
        order: 1,
        externalIds: { 'the-odds-api': 'soccer_switzerland_superleague' },
      },
      {
        id: 'odds-soccer_turkey_super_league',
        parentId: 'fb-countries',
        nameAr: 'الدوري التركي الممتاز',
        nameLatin: 'Turkish Super Lig',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'Turkey',
        order: 2,
        externalIds: { 'the-odds-api': 'soccer_turkey_super_league' },
      },
      {
        id: 'odds-soccer_greece_super_league',
        parentId: 'fb-countries',
        nameAr: 'الدوري اليوناني الممتاز',
        nameLatin: 'Super League Greece',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'Greece',
        order: 3,
      },
      {
        id: 'odds-soccer_china_superleague',
        parentId: 'fb-countries',
        nameAr: 'الدوري الصيني الممتاز',
        nameLatin: 'Super League - China',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'China',
        order: 4,
      },
      {
        id: 'real-super-cup',
        parentId: 'fb-countries',
        nameAr: 'كأس السوبر',
        nameLatin: 'Super Cup',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'Spain',
        order: 5,
      },
      {
        id: 'real-copa-del-rey',
        parentId: 'fb-countries',
        nameAr: 'كأس الملك',
        nameLatin: 'Copa del Rey',
        kind: 'cup',
        sportType: 'football',
        season: '2025/2026',
        country: 'Spain',
        order: 6,
      },
    ];

    const organized = organizeHierarchiesByCountriesAndContinents(misclassifiedNodes);
    assert.equal(organized.find((c) => c.id === 'odds-soccer_switzerland_superleague')?.kind, 'league');
    assert.equal(organized.find((c) => c.id === 'odds-soccer_turkey_super_league')?.kind, 'league');
    assert.equal(organized.find((c) => c.id === 'odds-soccer_greece_super_league')?.kind, 'league');
    assert.equal(organized.find((c) => c.id === 'odds-soccer_china_superleague')?.kind, 'league');
    assert.equal(organized.find((c) => c.id === 'real-super-cup')?.kind, 'cup');
    assert.equal(organized.find((c) => c.id === 'real-copa-del-rey')?.kind, 'cup');

    const vis = applyOddsApiTournamentVisibility({
      categories: misclassifiedNodes,
      discoveredSports: [
        {
          key: 'soccer_switzerland_superleague',
          group: 'Soccer',
          title: 'Swiss Superleague',
          active: true,
          sportType: 'football',
          inferredCountry: 'Switzerland',
          competitionScope: 'club',
          kind: 'league',
        },
      ],
      enabledKeys: ['soccer_switzerland_superleague'],
      visibleKeys: ['soccer_switzerland_superleague'],
    });
    assert.equal(vis.categories.find((c) => c.id === 'odds-soccer_switzerland_superleague')?.kind, 'league');
  });

  it('deduplicates Austrian/Saudi/Swiss clubs keeping PNG logos, merges API standings into adjustments, and hands over standings when local matches catch up', () => {
    assert.equal(getCanonicalClubKey({ nameLatin: 'Austria Wien' }), 'austria vienna');
    assert.equal(getCanonicalClubKey({ nameLatin: 'Austria Vienna' }), 'austria vienna');
    assert.equal(getCanonicalClubKey({ nameLatin: 'TSV Hartberg' }), 'hartberg');
    assert.equal(getCanonicalClubKey({ nameLatin: 'Hartberg' }), 'hartberg');
    assert.equal(getCanonicalClubKey({ nameLatin: 'Al Faisaly' }), 'al faisaly');
    assert.equal(getCanonicalClubKey({ nameLatin: 'Al-Faisaly KSA FC' }), 'al faisaly');
    assert.equal(getCanonicalClubKey({ nameLatin: 'BSC Young Boys' }), 'young boys');
    assert.equal(getCanonicalClubKey({ nameLatin: 'Young Boys Bern' }), 'young boys');

    const existingTeams: Team[] = [
      {
        id: 'tm-hartberg',
        nameAr: 'هارتبيرغ',
        nameLatin: 'TSV Hartberg',
        shortCode: 'HAR',
        logoUrl: 'https://cdn.example.com/teams/hartberg.png',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['odds-soccer_austria_bundesliga'],
        country: 'Austria',
      },
      {
        id: 'tm-austria-wien',
        nameAr: 'أوستريا فيينا',
        nameLatin: 'Austria Wien',
        shortCode: 'FAK',
        logoUrl: 'https://cdn.example.com/teams/austria-wien.png',
        colorHex: '#6B21A8',
        sportType: 'football',
        nodeIds: ['odds-soccer_austria_bundesliga'],
        country: 'Austria',
      },
      {
        id: 'tm-al-faisaly',
        nameAr: 'الفيصلي',
        nameLatin: 'Al Faisaly',
        shortCode: 'FAI',
        logoUrl: 'https://cdn.example.com/teams/al-faisaly.png',
        colorHex: '#800020',
        sportType: 'football',
        nodeIds: ['odds-soccer_spl'],
        country: 'Saudi Arabia',
      },
    ];

    const existingCats: CategoryNode[] = [
      {
        id: 'odds-soccer_austria_bundesliga',
        parentId: 'fb-countries',
        nameAr: 'الدوري النمساوي',
        nameLatin: 'Austrian Football Bundesliga',
        kind: 'league',
        sportType: 'football',
        season: '2025/2026',
        country: 'Austria',
        order: 1,
        externalIds: { 'the-odds-api': 'soccer_austria_bundesliga' },
      },
    ];

    const merged = mergeOddsApiMatchesIntoCatalog(
      {
        categories: existingCats,
        teams: existingTeams,
        matches: [],
        adjustments: [],
      },
      {
        visibleKeys: ['soccer_austria_bundesliga'],
        teams: [
          {
            sportKey: 'soccer_austria_bundesliga',
            sportType: 'football',
            nameLatin: 'Hartberg',
            shortCode: 'HAR',
            logoUrl: '',
            country: 'Austria',
          },
          {
            sportKey: 'soccer_austria_bundesliga',
            sportType: 'football',
            nameLatin: 'Austria Vienna',
            shortCode: 'AWI',
            logoUrl: '',
            country: 'Austria',
          },
        ],
        standings: [
          {
            sportKey: 'soccer_austria_bundesliga',
            sportType: 'football',
            season: '2025/2026',
            rank: 1,
            teamNameLatin: 'Austria Vienna',
            played: 16,
            won: 10,
            drawn: 3,
            lost: 3,
            scored: 29,
            conceded: 16,
            diff: 13,
            points: 33,
          },
          {
            sportKey: 'soccer_austria_bundesliga',
            sportType: 'football',
            season: '2025/2026',
            rank: 2,
            teamNameLatin: 'Hartberg',
            played: 16,
            won: 6,
            drawn: 4,
            lost: 6,
            scored: 20,
            conceded: 21,
            diff: -1,
            points: 22,
          },
        ],
        matches: [],
      }
    );

    assert.equal(merged.teams.filter((t) => t.country === 'Austria').length, 2);
    assert.equal(
      merged.teams.find((t) => t.id === 'tm-hartberg')?.logoUrl,
      'https://cdn.example.com/teams/hartberg.png'
    );
    assert.equal(
      merged.teams.find((t) => t.id === 'tm-austria-wien')?.logoUrl,
      'https://cdn.example.com/teams/austria-wien.png'
    );

    const apiAdjs = merged.adjustments.filter((a) => a.source === 'api_import');
    assert.equal(apiAdjs.length, 2);
    const austriaAdj = apiAdjs.find((a) => a.teamId === 'tm-austria-wien');
    assert.equal(austriaAdj?.overridePlayed, 16);
    assert.equal(austriaAdj?.overridePoints, 33);

    // 1 local match (< 16 played) uses the api_import baseline
    const singleLocalMatch: MatchItem[] = [
      {
        id: 'm-aut-1',
        nodeId: 'odds-soccer_austria_bundesliga',
        season: '2025/2026',
        round: 'R1',
        date: '2026-08-01',
        time: '17:00',
        homeTeamId: 'tm-austria-wien',
        awayTeamId: 'tm-hartberg',
        homeScore: 2,
        awayScore: 0,
        status: 'finished',
      },
    ];
    const baselineStandings = calculateStandings(
      'football',
      existingTeams.slice(0, 2),
      singleLocalMatch,
      apiAdjs as StandingManualAdjustment[]
    );
    assert.equal(baselineStandings[0]?.team.id, 'tm-austria-wien');
    assert.equal(baselineStandings[0]?.played, 16);
    assert.equal(baselineStandings[0]?.won, 10);
    assert.equal(baselineStandings[0]?.points, 33);
    assert.equal(baselineStandings[1]?.played, 16);
    assert.equal(baselineStandings[1]?.points, 22);

    // Once local played matches reach/exceed overridePlayed (2 matches vs overridePlayed: 2), handover to local matches cleanly
    const twoLocalMatches: MatchItem[] = [
      singleLocalMatch[0],
      {
        id: 'm-aut-2',
        nodeId: 'odds-soccer_austria_bundesliga',
        season: '2025/2026',
        round: 'R2',
        date: '2026-08-08',
        time: '17:00',
        homeTeamId: 'tm-hartberg',
        awayTeamId: 'tm-austria-wien',
        homeScore: 1,
        awayScore: 1,
        status: 'finished',
      },
    ];
    const smallBaselineAdjs: StandingManualAdjustment[] = [
      {
        id: 'api-st-test-1',
        nodeId: 'odds-soccer_austria_bundesliga',
        season: '2025/2026',
        teamId: 'tm-austria-wien',
        pointsDelta: 0,
        source: 'api_import',
        overridePlayed: 2,
        overrideWon: 0,
        overrideDrawn: 0,
        overrideLost: 2,
        overrideScored: 0,
        overrideConceded: 5,
        overridePoints: 0,
      },
    ];
    const handedOverStandings = calculateStandings(
      'football',
      existingTeams.slice(0, 2),
      twoLocalMatches,
      smallBaselineAdjs
    );
    const austriaHandedOver = handedOverStandings.find((r) => r.team.id === 'tm-austria-wien');
    assert.equal(austriaHandedOver?.played, 2);
    assert.equal(austriaHandedOver?.won, 1);
    assert.equal(austriaHandedOver?.drawn, 1);
    assert.equal(austriaHandedOver?.points, 4);
  });

  it('deduplicates Brazil cross-provider aliases, prunes stale clubs to 20/20, splits Argentina 2x15 groups, and promotes active Saudi season', () => {
    const baseCats = (INITIAL_CATEGORIES as CategoryNode[]).map((c) =>
      c.id === 'fd-bsa' ? { ...c, season: '2025/2026', teamCount: 20 } : c
    );

    const brazilExistingTeams: Team[] = [
      {
        id: 'fd-t-remo',
        nameAr: 'نادي ريمو',
        nameLatin: 'Clube do Remo',
        shortCode: 'REM',
        logoUrl: '',
        colorHex: '#0F172A',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
        externalIds: { 'football-data': '9001' },
      },
      {
        id: 'odds-t-remo-dup',
        nameAr: 'Remo',
        nameLatin: 'Remo',
        shortCode: 'REM',
        logoUrl: '',
        colorHex: '#0F172A',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
      },
      {
        id: 'fd-t-cap',
        nameAr: 'أتلتيكو باراناينسي',
        nameLatin: 'CA Paranaense',
        shortCode: 'CAP',
        logoUrl: '',
        colorHex: '#B91C1C',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
        externalIds: { 'football-data': '1768' },
      },
      {
        id: 'odds-t-cap-dup',
        nameAr: 'Athletico-PR',
        nameLatin: 'Athletico-PR',
        shortCode: 'ATH',
        logoUrl: '',
        colorHex: '#B91C1C',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
      },
      {
        id: 'fd-t-relegated-old',
        nameAr: 'فريق هابط قديم',
        nameLatin: 'Juventude',
        shortCode: 'JUV',
        logoUrl: '',
        colorHex: '#15803D',
        sportType: 'football',
        nodeIds: ['fd-bsa'],
        country: 'Brazil',
        externalIds: { 'football-data': '4245' },
      },
    ];

    // Confirm Football-Data teams share canonical club keys with ESPN/Odds names
    assert.equal(
      getCanonicalClubKey({ nameLatin: 'Clube do Remo' }),
      getCanonicalClubKey({ nameLatin: 'Remo' })
    );
    assert.equal(
      getCanonicalClubKey({ nameLatin: 'CA Paranaense' }),
      getCanonicalClubKey({ nameLatin: 'Athletico-PR' })
    );
    assert.equal(
      getCanonicalClubKey({ nameLatin: 'CA Mineiro' }),
      getCanonicalClubKey({ nameLatin: 'Atlético-MG' })
    );
    assert.equal(
      getCanonicalClubKey({ nameLatin: 'RB Bragantino' }),
      getCanonicalClubKey({ nameLatin: 'Red Bull Bragantino' })
    );

    const brazilClubNames20 = [
      'Flamengo',
      'Palmeiras',
      'Bahia',
      'Botafogo',
      'Fluminense',
      'Sao Paulo',
      'Internacional',
      'Corinthians',
      'Gremio',
      'Cruzeiro',
      'Vasco da Gama',
      'Santos',
      'Vitoria',
      'Mirassol',
      'Chapecoense',
      'Coritiba',
      'Remo',
      'Athletico Paranaense',
      'Atletico Mineiro',
      'Red Bull Bragantino',
    ];

    const argentinaGroupA15 = Array.from({ length: 15 }, (_, idx) => ({
      sportKey: 'soccer_argentina_primera_division',
      sportType: 'football' as const,
      season: '2026',
      teamNameLatin: idx === 0 ? 'Estudiantes LP' : `Argentina Club A${idx + 1}`,
      groupLabel: 'A',
      rank: idx + 1,
      played: 16,
      won: Math.max(0, 10 - idx),
      drawn: 3,
      lost: Math.min(16, 3 + idx),
      scored: 22,
      conceded: 14,
      diff: 8,
      points: 33 - idx * 2,
    }));
    const argentinaGroupB15 = Array.from({ length: 15 }, (_, idx) => ({
      sportKey: 'soccer_argentina_primera_division',
      sportType: 'football' as const,
      season: '2026',
      teamNameLatin: idx === 0 ? 'Central Cordoba SDE' : `Argentina Club B${idx + 1}`,
      groupLabel: 'B',
      rank: idx + 1,
      played: 16,
      won: Math.max(0, 9 - idx),
      drawn: 4,
      lost: Math.min(16, 3 + idx),
      scored: 20,
      conceded: 13,
      diff: 7,
      points: 31 - idx * 2,
    }));

    const saudiOldAdj: StandingManualAdjustment = {
      id: 'api-st-ksa-old-hilal',
      nodeId: 'odds-soccer_saudi_arabia_pro_league',
      season: '2025/2026',
      teamId: 'ksa-hilal',
      pointsDelta: 0,
      overridePlayed: 1,
      overrideWon: 1,
      overrideDrawn: 0,
      overrideLost: 0,
      overrideScored: 2,
      overrideConceded: 0,
      overridePoints: 3,
      source: 'api_import',
    };

    const saudiCat: CategoryNode = {
      id: 'odds-soccer_saudi_arabia_pro_league',
      parentId: null,
      sportType: 'football',
      nameAr: 'دوري روشن السعودي',
      nameLatin: 'Saudi Pro League',
      kind: 'league',
      competitionFormat: 'league',
      competitionScope: 'club',
      country: 'Saudi Arabia',
      season: '2025/2026',
      teamCount: 18,
      order: 50,
      externalIds: { 'the-odds-api': 'soccer_saudi_arabia_pro_league' },
    };

    const ksaHilalTeam: Team = {
      id: 'ksa-hilal',
      nameAr: 'الهلال',
      nameLatin: 'Al Hilal',
      shortCode: 'HIL',
      logoUrl: '',
      colorHex: '#1D4ED8',
      sportType: 'football',
      nodeIds: ['odds-soccer_saudi_arabia_pro_league'],
      country: 'Saudi Arabia',
    };

    const ksaStandings18 = Array.from({ length: 18 }, (_, idx) => ({
      sportKey: 'soccer_saudi_arabia_pro_league',
      sportType: 'football' as const,
      season: '2026/2027',
      teamNameLatin: idx === 0 ? 'Al Hilal' : `Saudi Club ${idx + 1}`,
      rank: idx + 1,
      played: 13,
      won: idx === 0 ? 12 : Math.max(1, 10 - idx),
      drawn: idx === 0 ? 0 : 2,
      lost: idx === 0 ? 1 : idx,
      scored: idx === 0 ? 35 : 18,
      conceded: idx === 0 ? 9 : 16,
      diff: idx === 0 ? 26 : 2,
      points: idx === 0 ? 36 : Math.max(4, 32 - idx * 2),
    }));

    const merged = mergeOddsApiMatchesIntoCatalog(
      {
        categories: [...baseCats, saudiCat],
        teams: [...brazilExistingTeams, ksaHilalTeam],
        matches: [],
        adjustments: [saudiOldAdj],
      },
      {
        visibleKeys: [
          'soccer_brazil_campeonato',
          'soccer_argentina_primera_division',
          'soccer_saudi_arabia_pro_league',
        ],
        discoveredSports: [
          {
            key: 'soccer_brazil_campeonato',
            group: 'Soccer',
            title: 'Brazil Serie A',
            active: true,
            sportType: 'football',
            suggestedFdCode: 'BSA',
            inferredCountry: 'Brazil',
            competitionScope: 'club',
            kind: 'league',
          },
          {
            key: 'soccer_argentina_primera_division',
            group: 'Soccer',
            title: 'Argentine Liga Profesional',
            active: true,
            sportType: 'football',
            inferredCountry: 'Argentina',
            competitionScope: 'club',
            kind: 'league',
          },
          {
            key: 'soccer_saudi_arabia_pro_league',
            group: 'Soccer',
            title: 'Saudi Pro League',
            active: true,
            sportType: 'football',
            inferredCountry: 'Saudi Arabia',
            competitionScope: 'club',
            kind: 'league',
          },
        ],
        standings: [
          ...brazilClubNames20.map((name, idx) => ({
            sportKey: 'soccer_brazil_campeonato',
            sportType: 'football' as const,
            season: '2026',
            teamNameLatin: name,
            rank: idx + 1,
            played: 38,
            won: Math.max(5, 25 - idx),
            drawn: 7,
            lost: idx + 6,
            scored: 55 - idx,
            conceded: 25 + idx,
            diff: 30 - idx * 2,
            points: 82 - idx * 3,
          })),
          ...argentinaGroupA15,
          ...argentinaGroupB15,
          ...ksaStandings18,
        ],
        matches: [],
      }
    );

    // 1. Brazil must have season promoted to '2026' and exact 20 active clubs (no stale 21st..25th ghost rows)
    const brazilNode = merged.categories.find((c) => c.id === 'fd-bsa');
    assert.equal(brazilNode?.season, '2026');
    assert.equal(brazilNode?.teamCount, 20);
    const brazilActiveTeams = merged.teams.filter((t) => t.nodeIds.includes('fd-bsa'));
    assert.equal(brazilActiveTeams.length, 20);
    const brazilAdjs2026 = merged.adjustments.filter(
      (a) => a.nodeId === 'fd-bsa' && a.season === '2026'
    );
    const brazilTable = calculateStandings('football', brazilActiveTeams, [], brazilAdjs2026);
    assert.equal(brazilTable.length, 20);
    assert.equal(brazilTable.every((r) => r.played === 38), true);

    // 2. Argentina must auto-configure groups_knockout with 2 groups (A & B), 15 teams each
    const argNode = merged.categories.find(
      (c) => c.externalIds?.['the-odds-api'] === 'soccer_argentina_primera_division'
    );
    assert.ok(argNode);
    assert.equal(argNode?.competitionFormat, 'groups_knockout');
    assert.equal(argNode?.teamCount, 15);
    assert.equal(argNode?.season, '2026');
    const argTeams = merged.teams.filter((t) => t.nodeIds.includes(argNode!.id));
    const argAdjs = merged.adjustments.filter((a) => a.nodeId === argNode!.id);
    const argBlocks = buildGroupsStandings(
      argNode!,
      'football',
      argTeams,
      [],
      argAdjs,
      undefined,
      '2026'
    );
    assert.equal(argBlocks.length, 2);
    assert.equal(argBlocks[0]?.groupLabel, 'A');
    assert.equal(argBlocks[0]?.rows.length, 15);
    assert.equal(argBlocks[1]?.groupLabel, 'B');
    assert.equal(argBlocks[1]?.rows.length, 15);

    // 3. Saudi Pro League promotes to '2026/2027' and shows live 13 GP / 36 pts instead of 1 GP / 3 pts
    const ksaNode = merged.categories.find(
      (c) => c.id === 'odds-soccer_saudi_arabia_pro_league'
    );
    assert.equal(ksaNode?.season, '2026/2027');
    assert.equal(ksaNode?.teamCount, 18);
    const ksaTeams = merged.teams.filter((t) => t.nodeIds.includes(ksaNode!.id));
    assert.equal(ksaTeams.length, 18);
    const ksaStandings = calculateStandings(
      'football',
      ksaTeams,
      [],
      merged.adjustments.filter((a) => a.nodeId === ksaNode!.id && a.season === ksaNode!.season)
    );
    assert.equal(ksaStandings[0]?.team.nameLatin, 'Al Hilal');
    assert.equal(ksaStandings[0]?.played, 13);
    assert.equal(ksaStandings[0]?.points, 36);

    // 4. compactAndClassifyCatalog redirects duplicate IDs inside adjustments & teamGroupMap cleanly
    const compacted = compactAndClassifyCatalog({
      categories: [
        {
          id: 'test-grp',
          parentId: null,
          sportType: 'football',
          nameAr: 'دوري اختبار',
          nameLatin: 'Test Group League',
          kind: 'league',
          competitionFormat: 'groups_knockout',
          country: 'Brazil',
          season: '2026',
          order: 1,
          teamGroupMap: {
            'dup-athletico': 'B',
          },
        },
      ],
      teams: [
        {
          id: 'fd-t-1768',
          nameAr: 'أتلتيكو باراناينسي',
          nameLatin: 'CA Paranaense',
          shortCode: 'CAP',
          logoUrl: '',
          colorHex: '#B91C1C',
          sportType: 'football',
          nodeIds: ['test-grp'],
          country: 'Brazil',
          externalIds: { 'football-data': '1768' },
        },
        {
          id: 'dup-athletico',
          nameAr: 'Athletico-PR',
          nameLatin: 'Athletico-PR',
          shortCode: 'CAP',
          logoUrl: '',
          colorHex: '#B91C1C',
          sportType: 'football',
          nodeIds: ['test-grp'],
          country: 'Brazil',
        },
      ],
      matches: [],
      adjustments: [
        {
          id: 'adj-dup',
          nodeId: 'test-grp',
          teamId: 'dup-athletico',
          season: '2026',
          pointsDelta: 0,
          overridePlayed: 10,
          overridePoints: 20,
          source: 'api_import',
        },
      ],
    });
    assert.equal(compacted.teams.length, 1);
    assert.equal(compacted.categories[0]?.teamGroupMap?.['fd-t-1768'], 'B');
    assert.equal(compacted.categories[0]?.teamGroupMap?.['dup-athletico'], undefined);
    assert.equal(compacted.adjustments[0]?.teamId, 'fd-t-1768');
  });
});
