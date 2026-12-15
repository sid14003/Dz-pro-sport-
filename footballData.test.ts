import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type http from 'node:http';
import { createDzSportApp } from '../server';
import { normalizeMatchAndExtractTeams } from '../server/footballData';
import { INITIAL_CATEGORIES } from '../src/data/seedCatalog';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import {
  buildTeamSeasonSchedule,
  calculateStandings,
  deduplicateTeamsByClub,
  getCanonicalClubKey,
  getCompetitionDisplayMeta,
  getEffectiveZoneCounts,
  getTeamClubAliasIds,
} from '../src/utils/standingsEngine';
import type { MatchItem, Team } from '../src/types/dzsport';

describe('football-data.org Integration & Catalog Merge', () => {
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

  it('seeds the 12 football-data.org competitions nested inside country, continental club, and international national folders', () => {
    const expectedCodes = ['WC', 'CL', 'BL1', 'DED', 'BSA', 'PD', 'FL1', 'ELC', 'PPL', 'EC', 'SA', 'PL'];
    const footballCategories = INITIAL_CATEGORIES.filter((c) => c.sportType !== 'individual');
    const footballCompetitions = footballCategories.filter((c) => c.kind !== 'folder');
    assert.equal(footballCompetitions.length, expectedCodes.length);

    const byId = new Map(footballCategories.map((c) => [c.id, c]));
    assert.ok(byId.get('fb-countries')?.kind === 'folder');
    assert.ok(byId.get('fb-continental-clubs')?.kind === 'folder');
    assert.ok(byId.get('fb-international-national')?.kind === 'folder');

    for (const cat of footballCompetitions) {
      assert.equal(cat.sportType, 'football');
      const code = cat.externalIds?.['football-data-code'] || '';
      assert.ok(expectedCodes.includes(code));
      const parent = cat.parentId ? byId.get(cat.parentId) : undefined;
      assert.ok(parent?.kind === 'folder');
      if (code === 'CL') {
        assert.equal(parent?.id, 'fb-continental-clubs');
      } else if (code === 'WC' || code === 'EC') {
        assert.equal(parent?.id, 'fb-international-national');
      } else {
        assert.equal(parent?.parentId, 'fb-countries');
      }
    }
  });

  it('rejects unauthenticated requests to /api/football-data/* routes', async () => {
    const syncRes = await fetch(`${baseUrl}/api/football-data/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(syncRes.status, 401);

    const todayRes = await fetch(`${baseUrl}/api/football-data/today-results`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(todayRes.status, 401);

    const compRes = await fetch(`${baseUrl}/api/football-data/competition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'PL' }),
    });
    assert.equal(compRes.status, 401);
  });

  it('merges new and existing competitions, teams, matches, and honors admin overrides', () => {
    const baseMatch: MatchItem = {
      id: 'fd-m-999',
      nodeId: 'fd-pl',
      season: '2025/2026',
      round: 'الجولة 10',
      date: '2026-02-01',
      time: '16:00',
      homeTeamId: 'fd-t-57',
      awayTeamId: 'fd-t-61',
      homeScore: 2,
      awayScore: 1,
      status: 'finished',
      dataPriorityPolicy: 'admin_override',
    };

    const seededWithOverride = mergeFootballDataIntoCatalog(
      {
        categories: [
          {
            ...INITIAL_CATEGORIES.find((c) => c.id === 'fd-pl')!,
            is_custom_edited: true,
            logoUrl: 'https://example.com/custom-pl.png',
          },
        ],
        teams: [],
        matches: [baseMatch],
      },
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
            season: '2025/2026',
            logoUrl: 'https://crests.football-data.org/PL.png',
          },
          {
            id: 2199,
            code: 'CLI',
            nodeId: 'fd-cli',
            nameAr: 'كوبا ليبرتادوريس',
            nameLatin: 'Copa Libertadores',
            kind: 'cup',
            competitionFormat: 'groups_knockout',
            competitionScope: 'club',
            season: '2026',
            logoUrl: 'https://crests.football-data.org/CLI.png',
          },
        ],
        teams: [
          {
            id: 57,
            nameAr: 'Arsenal',
            nameLatin: 'Arsenal FC',
            shortCode: 'ARS',
            logoUrl: 'https://crests.football-data.org/57.png',
            colorHex: '#EF0107',
            nodeId: 'fd-pl',
          },
          {
            id: 61,
            nameAr: 'Chelsea',
            nameLatin: 'Chelsea FC',
            shortCode: 'CHE',
            logoUrl: 'https://crests.football-data.org/61.png',
            colorHex: '#034694',
            nodeId: 'fd-pl',
          },
        ],
        matches: [
          {
            id: 999,
            externalId: 'fd-m-999',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2025/2026',
            round: 'الجولة 10',
            date: '2026-02-01',
            time: '16:00',
            status: 'live',
            homeTeamId: 57,
            homeNameAr: 'Arsenal',
            homeNameLatin: 'Arsenal FC',
            homeShortCode: 'ARS',
            awayTeamId: 61,
            awayNameAr: 'Chelsea',
            awayNameLatin: 'Chelsea FC',
            awayShortCode: 'CHE',
            homeScore: 0,
            awayScore: 0,
          },
          {
            id: 1000,
            externalId: 'fd-m-1000',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2025/2026',
            round: 'الجولة 11',
            date: '2026-02-08',
            time: '17:30',
            status: 'scheduled',
            homeTeamId: 61,
            homeNameAr: 'Chelsea',
            homeNameLatin: 'Chelsea FC',
            homeShortCode: 'CHE',
            awayTeamId: 57,
            awayNameAr: 'Arsenal',
            awayNameLatin: 'Arsenal FC',
            awayShortCode: 'ARS',
            homeScore: null,
            awayScore: null,
          },
        ],
      }
    );

    assert.equal(seededWithOverride.addedCompetitions, 1);
    const mergedCompetitions = seededWithOverride.categories.filter((c) => c.kind !== 'folder');
    assert.equal(mergedCompetitions.length, 2);
    const plCat = seededWithOverride.categories.find((c) => c.id === 'fd-pl');
    assert.equal(plCat?.logoUrl, 'https://example.com/custom-pl.png');
    assert.equal(plCat?.parentId, 'fb-country-england');
    const cliCat = seededWithOverride.categories.find((c) => c.id === 'fd-cli');
    assert.equal(cliCat?.parentId, 'fb-continent-south_america');
    const southAmericaFolder = seededWithOverride.categories.find(
      (c) => c.id === 'fb-continent-south_america'
    );
    assert.equal(southAmericaFolder?.parentId, 'fb-continental-clubs');
    assert.equal(seededWithOverride.addedTeams, 2);
    assert.equal(seededWithOverride.matches.length, 2);
    const protectedMatch = seededWithOverride.matches.find((m) => m.id === 'fd-m-999');
    assert.equal(protectedMatch?.homeScore, 2);
    assert.equal(protectedMatch?.status, 'finished');
  });

  it('configures CL league_knockout (8+16+12) and WC/EC national groups_knockout qualification rules and merges knockout flags', () => {
    const cl = INITIAL_CATEGORIES.find((c) => c.id === 'fd-cl');
    const wc = INITIAL_CATEGORIES.find((c) => c.id === 'fd-wc');
    const ec = INITIAL_CATEGORIES.find((c) => c.id === 'fd-ec');
    assert.ok(cl && wc && ec);

    assert.equal(cl.competitionFormat, 'league_knockout');
    const clZones = getEffectiveZoneCounts(cl, 36, cl.season, INITIAL_CATEGORIES);
    assert.equal(clZones.africanCount, 8);
    assert.equal(clZones.secondaryContinentalCount, 16);
    assert.equal(clZones.relegationCount, 12);
    assert.equal(clZones.continentalLabelAr, 'تأهل مباشر لثمن النهائي');
    assert.equal(clZones.secondaryContinentalLabelAr, 'ملحق دور الـ 16');

    assert.equal(wc.competitionFormat, 'groups_knockout');
    assert.equal(ec.competitionFormat, 'groups_knockout');
    const wcZones = getEffectiveZoneCounts(wc, 4, wc.season, INITIAL_CATEGORIES);
    assert.equal(wcZones.scope, 'national');
    assert.equal(wcZones.promotionCount, 2);

    const clMerged = mergeFootballDataIntoCatalog(
      {
        categories: [
          {
            ...cl,
            is_custom_edited: true,
            logoUrl: 'data:image/png;base64,CUSTOM_CL_ICON',
          },
        ],
        teams: [],
        matches: [],
      },
      {
        competitions: [
          {
            id: 2001,
            code: 'CL',
            nodeId: 'fd-cl',
            nameAr: 'دوري أبطال أوروبا',
            nameLatin: 'UEFA Champions League',
            kind: 'league',
            competitionFormat: 'league_knockout',
            competitionScope: 'club',
            season: '2025/2026',
            logoUrl: 'https://crests.football-data.org/CL.png',
          },
        ],
        teams: [
          {
            id: 86,
            nameAr: 'Real Madrid',
            nameLatin: 'Real Madrid CF',
            shortCode: 'RMA',
            colorHex: '#FEBE10',
            nodeId: 'fd-cl',
          },
          {
            id: 81,
            nameAr: 'Barcelona',
            nameLatin: 'FC Barcelona',
            shortCode: 'FCB',
            colorHex: '#A50044',
            nodeId: 'fd-cl',
          },
        ],
        matches: [
          {
            id: 5001,
            externalId: 'fd-m-5001',
            competitionCode: 'CL',
            nodeId: 'fd-cl',
            season: '2025/2026',
            round: 'نصف النهائي',
            stage: 'SEMI_FINALS',
            isCupMatch: true,
            cupStageIndex: 5,
            date: '2026-04-28',
            time: '20:00',
            status: 'scheduled',
            homeTeamId: 86,
            homeNameAr: 'Real Madrid',
            homeNameLatin: 'Real Madrid CF',
            homeShortCode: 'RMA',
            awayTeamId: 81,
            awayNameAr: 'Barcelona',
            awayNameLatin: 'FC Barcelona',
            awayShortCode: 'FCB',
            homeScore: null,
            awayScore: null,
          },
        ],
      }
    );

    const mergedClCat = clMerged.categories.find((c) => c.id === 'fd-cl');
    assert.equal(mergedClCat?.logoUrl, 'data:image/png;base64,CUSTOM_CL_ICON');
    assert.equal(clMerged.matches[0]?.isCupMatch, true);
    assert.equal(clMerged.matches[0]?.cupStageIndex, 5);
  });

  it('resolves domestic country flags vs continental/international metadata for match headers', () => {
    const pl = INITIAL_CATEGORIES.find((c) => c.id === 'fd-pl')!;
    const pd = INITIAL_CATEGORIES.find((c) => c.id === 'fd-pd')!;
    const cl = INITIAL_CATEGORIES.find((c) => c.id === 'fd-cl')!;
    const wc = INITIAL_CATEGORIES.find((c) => c.id === 'fd-wc')!;

    const plMeta = getCompetitionDisplayMeta(pl, INITIAL_CATEGORIES);
    assert.equal(plMeta.isContinentalOrIntl, false);
    assert.equal(plMeta.countryFlag, '🏴󠁧󠁢󠁥󠁮󠁧󠁿');

    const pdMeta = getCompetitionDisplayMeta(pd, INITIAL_CATEGORIES);
    assert.equal(pdMeta.isContinentalOrIntl, false);
    assert.equal(pdMeta.countryFlag, '🇪🇸');

    const clMeta = getCompetitionDisplayMeta(cl, INITIAL_CATEGORIES);
    assert.equal(clMeta.isContinentalOrIntl, true);
    assert.equal(clMeta.countryFlag, '');

    const wcMeta = getCompetitionDisplayMeta(wc, INITIAL_CATEGORIES);
    assert.equal(wcMeta.isContinentalOrIntl, true);
    assert.equal(wcMeta.countryFlag, '');
  });

  it('unifies clubs across domestic and continental competitions while preserving women/youth separation', () => {
    const arsenalPl: Team = {
      id: 't-ars-pl',
      nameAr: 'أرسنال',
      nameLatin: 'Arsenal',
      shortCode: 'ARS',
      colorHex: '#EF0107',
      sportType: 'football',
      nodeIds: ['fd-pl'],
    };
    const arsenalCl: Team = {
      id: 't-ars-cl',
      nameAr: 'أرسنال',
      nameLatin: 'Arsenal FC',
      shortCode: 'ARS',
      colorHex: '#EF0107',
      sportType: 'football',
      nodeIds: ['fd-cl'],
    };
    const arsenalWomen: Team = {
      id: 't-ars-w',
      nameAr: 'أرسنال سيدات',
      nameLatin: 'Arsenal Women',
      shortCode: 'ARSW',
      colorHex: '#EF0107',
      sportType: 'football',
      nodeIds: ['fb-women'],
    };

    assert.equal(getCanonicalClubKey(arsenalPl), getCanonicalClubKey(arsenalCl));
    assert.notEqual(getCanonicalClubKey(arsenalPl), getCanonicalClubKey(arsenalWomen));

    const aliases = getTeamClubAliasIds(arsenalPl, [arsenalPl, arsenalCl, arsenalWomen]);
    assert.equal(aliases.has('t-ars-pl'), true);
    assert.equal(aliases.has('t-ars-cl'), true);
    assert.equal(aliases.has('t-ars-w'), false);

    const deduped = deduplicateTeamsByClub([arsenalPl, arsenalCl, arsenalWomen], ['t-ars-pl']);
    assert.equal(deduped.length, 2);
    const unifiedArsenal = deduped.find((t) => t.id === 't-ars-pl')!;
    assert.deepEqual(unifiedArsenal.nodeIds, ['fd-pl', 'fd-cl']);

    // Merging incoming football-data team should merge into existing domestic club instead of duplicating
    const merged = mergeFootballDataIntoCatalog(
      {
        categories: INITIAL_CATEGORIES,
        teams: [arsenalPl],
        matches: [],
      },
      {
        teams: [
          {
            id: 57,
            nameAr: 'أرسنال',
            nameLatin: 'Arsenal FC',
            shortCode: 'ARS',
            colorHex: '#EF0107',
            nodeId: 'fd-cl',
          },
        ],
      }
    );
    assert.equal(merged.addedTeams, 0);
    assert.equal(merged.teams.length, 1);
    assert.deepEqual(merged.teams[0].nodeIds, ['fd-pl', 'fd-cl']);
  });

  it('rejects invalid non-numeric match IDs on GET /api/football-data/match/:id', async () => {
    const res = await fetch(`${baseUrl}/api/football-data/match/not-a-number`);
    assert.equal(res.status, 400);
  });

  it('partitions 20-team league schedules cleanly into 19 aller + 19 retour and avoids synthetic double round-robin in league_knockout', () => {
    const pdNode = INITIAL_CATEGORIES.find((c) => c.id === 'fd-pd')!;
    const clNode = INITIAL_CATEGORIES.find((c) => c.id === 'fd-cl')!;
    const leagueTeams: Team[] = Array.from({ length: 20 }, (_, i) => ({
      id: `pd-t-${i + 1}`,
      nameAr: `فريق ${i + 1}`,
      nameLatin: `Team ${i + 1}`,
      shortCode: `T${i + 1}`,
      colorHex: '#066839',
      sportType: 'football',
      nodeIds: ['fd-pd', 'fd-cl'],
    }));
    const teamsMap = new Map(leagueTeams.map((t) => [t.id, t]));
    const focus = leagueTeams[0];

    // Simulate all 38 league matches of focus team across Rounds 1..38 (in arbitrary arrival order)
    const fullLeagueMatches: MatchItem[] = [];
    for (let r = 1; r <= 38; r++) {
      const oppIdx = ((r - 1) % 19) + 1;
      const opp = leagueTeams[oppIdx];
      const isSecondLeg = r > 19;
      fullLeagueMatches.push({
        id: `pd-m-${r}`,
        nodeId: 'fd-pd',
        season: pdNode.season,
        round: `الجولة ${r}`,
        date: `2026-01-${String(((r - 1) % 28) + 1).padStart(2, '0')}`,
        time: '20:00',
        homeTeamId: isSecondLeg ? opp.id : focus.id,
        awayTeamId: isSecondLeg ? focus.id : opp.id,
        homeScore: r <= 12 ? 2 : null,
        awayScore: r <= 12 ? 0 : null,
        status: r <= 12 ? 'finished' : 'scheduled',
      });
    }

    const fullSchedule = buildTeamSeasonSchedule(
      focus,
      pdNode,
      pdNode.season,
      leagueTeams,
      fullLeagueMatches,
      teamsMap
    );
    assert.equal(fullSchedule.entries.length, 38);
    assert.equal(fullSchedule.allerCount, 19);
    assert.equal(fullSchedule.retourCount, 19);
    assert.ok(
      fullSchedule.entries
        .filter((e) => e.roundNumber <= 19)
        .every((e) => e.leg === 'aller')
    );
    assert.ok(
      fullSchedule.entries
        .filter((e) => e.roundNumber >= 20)
        .every((e) => e.leg === 'retour')
    );

    // Partial 16-team division: 5 entered matches still fills cleanly to 15 aller + 15 retour = 30
    const teams16 = leagueTeams.slice(0, 16);
    const map16 = new Map(teams16.map((t) => [t.id, t]));
    const partialMatches: MatchItem[] = [
      {
        id: 'p-r1',
        nodeId: 'fd-pd',
        season: pdNode.season,
        round: 'الجولة 1',
        date: '2026-08-20',
        time: '19:00',
        homeTeamId: focus.id,
        awayTeamId: teams16[5].id,
        homeScore: 1,
        awayScore: 0,
        status: 'finished',
      },
      {
        id: 'p-r20',
        nodeId: 'fd-pd',
        season: pdNode.season,
        round: 'الجولة 20',
        date: '2027-01-15',
        time: '21:00',
        homeTeamId: teams16[8].id,
        awayTeamId: focus.id,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
    ];
    const partialSchedule = buildTeamSeasonSchedule(
      focus,
      { ...pdNode, teamCount: 16 },
      pdNode.season,
      teams16,
      partialMatches,
      map16
    );
    assert.equal(partialSchedule.entries.length, 30);
    assert.equal(partialSchedule.allerCount, 15);
    assert.equal(partialSchedule.retourCount, 15);
    assert.equal(
      partialSchedule.entries.find((e) => e.id === 'p-r1')?.leg,
      'aller'
    );
    assert.equal(
      partialSchedule.entries.find((e) => e.id === 'p-r20')?.leg,
      'retour'
    );

    // league_knockout (CL 36-team Swiss phase): returns only real matches without 70 synthetic slots
    const clMatches: MatchItem[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `cl-m-${idx + 1}`,
      nodeId: 'fd-cl',
      season: clNode.season,
      round: `الجولة ${idx + 1}`,
      date: '2026-10-01',
      time: '21:00',
      homeTeamId: focus.id,
      awayTeamId: leagueTeams[idx + 1].id,
      homeScore: idx < 4 ? 3 : null,
      awayScore: idx < 4 ? 1 : null,
      status: idx < 4 ? 'finished' : 'scheduled',
    }));
    const clSchedule = buildTeamSeasonSchedule(
      focus,
      clNode,
      clNode.season,
      leagueTeams,
      clMatches,
      teamsMap
    );
    assert.equal(clSchedule.entries.length, 8);
    assert.equal(clSchedule.retourCount, 0);
  });

  it('normalizes and merges live minute, stadium, referees, scorers, lineups, coaches, formations, and stats', () => {
    const { match: normMatch, teams: normTeams } = normalizeMatchAndExtractTeams({
      id: 778899,
      utcDate: '2026-11-28T19:00:00Z',
      status: 'IN_PLAY',
      minute: 68,
      injuryTime: 2,
      matchday: 14,
      venue: 'Estadio Santiago Bernabéu',
      competition: { id: 2014, code: 'PD', name: 'Primera Division' },
      season: { startDate: '2026-08-15', endDate: '2027-05-25' },
      referees: [{ name: 'Jesús Gil Manzano', type: 'REFEREE' }],
      homeTeam: {
        id: 86,
        name: 'Real Madrid CF',
        shortName: 'Real Madrid',
        tla: 'RMA',
        formation: '4-3-3',
        coach: { name: 'Carlo Ancelotti' },
        lineup: [{ id: 1, name: 'Thibaut Courtois', shirtNumber: 1, position: 'Goalkeeper' }],
        bench: [{ id: 11, name: 'Arda Güler', shirtNumber: 15, position: 'Midfield' }],
        statistics: { ball_possession: 58, shots: 14, shots_on_goal: 6, corner_kicks: 5 },
      },
      awayTeam: {
        id: 81,
        name: 'FC Barcelona',
        shortName: 'Barcelona',
        tla: 'FCB',
        formation: '4-2-3-1',
        coach: { name: 'Hansi Flick' },
        lineup: [{ id: 2, name: 'Lamine Yamal', shirtNumber: 19, position: 'Offence' }],
        bench: [{ id: 21, name: 'Ferran Torres', shirtNumber: 7, position: 'Offence' }],
        statistics: { ball_possession: 42, shots: 9, shots_on_goal: 4, corner_kicks: 3 },
      },
      score: {
        fullTime: { home: 2, away: 1 },
      },
      goals: [
        {
          minute: 24,
          type: 'REGULAR',
          team: { id: 86 },
          scorer: { name: 'Kylian Mbappé' },
          assist: { name: 'Jude Bellingham' },
        },
        {
          minute: 55,
          injuryTime: 1,
          type: 'PENALTY',
          team: { id: 81 },
          scorer: { name: 'Robert Lewandowski' },
        },
      ],
      bookings: [
        { minute: 41, card: 'YELLOW', team: { id: 86 }, player: { name: 'Federico Valverde' } },
      ],
      substitutions: [
        {
          minute: 62,
          team: { id: 86 },
          playerOut: { name: 'Rodrygo' },
          playerIn: { name: 'Brahim Díaz' },
        },
      ],
    });

    assert.equal(normMatch.currentMinute, 68);
    assert.equal(normMatch.addedTime, 2);
    assert.equal(normMatch.venueName, 'Estadio Santiago Bernabéu');
    assert.equal(normMatch.referee, 'Jesús Gil Manzano');
    assert.equal(normMatch.coachHome, 'Carlo Ancelotti');
    assert.equal(normMatch.formationHome, '4-3-3');
    assert.equal(normMatch.lineupHomeDetails?.[0]?.number, 1);
    assert.equal(normMatch.subsHome?.[0]?.nameLatin, 'Arda Güler');
    assert.equal(normMatch.stats?.possessionHome, 58);
    assert.equal(normMatch.events?.length, 4);
    assert.equal(normMatch.events?.[0]?.assistLatin, 'Jude Bellingham');

    const merged = mergeFootballDataIntoCatalog(
      {
        categories: INITIAL_CATEGORIES,
        teams: [],
        matches: [],
      },
      {
        teams: normTeams,
        matches: [normMatch],
      }
    );

    const saved = merged.matches.find((m) => m.id === 'fd-m-778899')!;
    assert.ok(saved);
    assert.equal(saved.status, 'live');
    assert.equal(saved.currentMinute, 68);
    assert.equal(saved.addedTime, 2);
    assert.equal(saved.venueName, 'Estadio Santiago Bernabéu');
    assert.equal(saved.coachHome, 'Carlo Ancelotti');
    assert.equal(saved.formationAway, '4-2-3-1');
    assert.equal(saved.subsAway?.[0]?.nameLatin, 'Ferran Torres');
    assert.equal(saved.stats?.shotsOnTargetHome, 6);
    assert.equal(saved.events?.length, 4);
  });

  it('rejects invalid competition codes on GET /api/football-data/scorers/:code', async () => {
    const res = await fetch(`${baseUrl}/api/football-data/scorers/bad-code-123`);
    assert.equal(res.status, 400);
  });

  it('distributes single-batch today results across multiple competitions and updates standings immediately', () => {
    const bulkMerged = mergeFootballDataIntoCatalog(
      {
        categories: INITIAL_CATEGORIES,
        teams: [],
        matches: [],
      },
      {
        matches: [
          {
            id: 90101,
            externalId: 'fd-m-90101',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2026/2027',
            round: 'الجولة 14',
            date: '2026-11-30',
            time: '16:00',
            status: 'finished',
            homeTeamId: 57,
            homeNameAr: 'أرسنال',
            homeNameLatin: 'Arsenal FC',
            homeShortCode: 'ARS',
            awayTeamId: 61,
            awayNameAr: 'تشيلسي',
            awayNameLatin: 'Chelsea FC',
            awayShortCode: 'CHE',
            homeScore: 3,
            awayScore: 1,
          },
          {
            id: 90102,
            externalId: 'fd-m-90102',
            competitionCode: 'PD',
            nodeId: 'fd-pd',
            season: '2026/2027',
            round: 'الجولة 14',
            date: '2026-11-30',
            time: '20:00',
            status: 'finished',
            homeTeamId: 86,
            homeNameAr: 'ريال مدريد',
            homeNameLatin: 'Real Madrid CF',
            homeShortCode: 'RMA',
            awayTeamId: 81,
            awayNameAr: 'برشلونة',
            awayNameLatin: 'FC Barcelona',
            awayShortCode: 'FCB',
            homeScore: 2,
            awayScore: 2,
          },
        ],
      }
    );

    const plMatches = bulkMerged.matches.filter((m) => m.nodeId === 'fd-pl');
    const pdMatches = bulkMerged.matches.filter((m) => m.nodeId === 'fd-pd');
    assert.equal(plMatches.length, 1);
    assert.equal(pdMatches.length, 1);

    const plTeams = bulkMerged.teams.filter((t) => t.nodeIds.includes('fd-pl'));
    const pdTeams = bulkMerged.teams.filter((t) => t.nodeIds.includes('fd-pd'));
    const plTable = calculateStandings('football', plTeams, plMatches, []);
    const pdTable = calculateStandings('football', pdTeams, pdMatches, []);

    assert.equal(plTable[0]?.team.shortCode, 'ARS');
    assert.equal(plTable[0]?.points, 3);
    assert.equal(plTable[1]?.points, 0);
    assert.equal(pdTable[0]?.points, 1);
    assert.equal(pdTable[1]?.points, 1);
  });
});

