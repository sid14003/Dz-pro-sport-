import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoryBreadcrumbMap,
  buildTeamCountBySportMap,
  buildTeamsByNodeIdMap,
  compactChangedMatches,
} from '../src/utils/adminPerformanceHelpers';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { mergeOddsApiMatchesIntoCatalog } from '../src/utils/oddsApiMerge';
import type { CategoryNode, MatchItem, Team } from '../src/types/dzsport';

describe('Phase 4: Admin Performance Helpers & Sync Terminal Status Consistency', () => {
  it('compactChangedMatches compacts only modified or added matches and preserves untouched object references', () => {
    const m1: MatchItem = {
      id: 'm1',
      nodeId: 'dz-ligue-1',
      season: '2026/2027',
      round: '1',
      date: '2026-12-01',
      time: '18:00',
      homeTeamId: 't1',
      awayTeamId: 't2',
      homeScore: 1,
      awayScore: 0,
      status: 'finished',
    };
    const m2: MatchItem = {
      id: 'm2',
      nodeId: 'dz-ligue-1',
      season: '2026/2027',
      round: '1',
      date: '2026-12-02',
      time: '18:00',
      homeTeamId: 't3',
      awayTeamId: 't4',
      homeScore: null,
      awayScore: null,
      status: 'scheduled',
    };
    const m2Edited: MatchItem = {
      ...m2,
      homeScore: 2,
      awayScore: 1,
      status: 'finished',
    };
    const m3New: MatchItem = {
      id: 'm3',
      nodeId: 'dz-ligue-1',
      season: '2026/2027',
      round: '2',
      date: '2026-12-09',
      time: '20:00',
      homeTeamId: 't1',
      awayTeamId: 't3',
      homeScore: null,
      awayScore: null,
      status: 'scheduled',
    };

    const compactedIds: string[] = [];
    const compactFn = (m: MatchItem): MatchItem => {
      compactedIds.push(m.id);
      return { ...m, round: m.round.trim() };
    };

    const next = compactChangedMatches([m1, m2], [m1, m2Edited, m3New], compactFn, m2Edited);
    assert.equal(next.length, 3);
    assert.strictEqual(next[0], m1); // untouched reference preserved
    assert.notStrictEqual(next[1], m2Edited); // compacted
    assert.notStrictEqual(next[2], m3New); // newly added compacted
    assert.deepEqual(compactedIds, ['m2', 'm3']);
  });

  it('precomputes category breadcrumbs, node team buckets, unassigned teams, and sport team counts', () => {
    const categories: CategoryNode[] = [
      {
        id: 'folder-dz',
        parentId: null,
        sportType: 'football',
        kind: 'folder',
        nameAr: 'الجزائر',
        nameLatin: 'Algeria',
        season: '2026/2027',
        order: 1,
      },
      {
        id: 'dz-ligue-1',
        parentId: 'folder-dz',
        sportType: 'football',
        kind: 'league',
        nameAr: 'القسم الأول',
        nameLatin: 'Ligue 1',
        season: '2026/2027',
        order: 2,
      },
      {
        id: 'nba',
        parentId: null,
        sportType: 'basketball',
        kind: 'league',
        nameAr: 'NBA',
        nameLatin: 'NBA',
        season: '2026/2027',
        order: 1,
      },
    ];

    const teams: Team[] = [
      {
        id: 't-crb',
        sportType: 'football',
        nameAr: 'شباب بلوزداد',
        nameLatin: 'CR Belouizdad',
        shortCode: 'CRB',
        colorHex: '#DC2626',
        country: 'Algeria',
        nodeIds: ['dz-ligue-1'],
      },
      {
        id: 't-mca',
        sportType: 'football',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        shortCode: 'MCA',
        colorHex: '#15803D',
        country: 'Algeria',
        nodeIds: ['dz-ligue-1'],
      },
      {
        id: 't-unassigned',
        sportType: 'football',
        nameAr: 'نادي حر',
        nameLatin: 'Free Club',
        shortCode: 'FRC',
        colorHex: '#334155',
        country: 'Algeria',
        nodeIds: [],
      },
      {
        id: 't-lal',
        sportType: 'basketball',
        nameAr: 'لوس أنجلوس ليكرز',
        nameLatin: 'LA Lakers',
        shortCode: 'LAL',
        colorHex: '#7C3AED',
        country: 'United States',
        nodeIds: ['nba'],
      },
    ];

    const breadcrumbMap = buildCategoryBreadcrumbMap(categories, 'ar');
    assert.ok(breadcrumbMap.get('dz-ligue-1')?.includes('الجزائر'));
    assert.ok(breadcrumbMap.get('dz-ligue-1')?.includes('القسم الأول'));

    const footballTeams = teams.filter((t) => t.sportType === 'football');
    const footballPlayable = categories.filter(
      (c) => c.sportType === 'football' && c.kind !== 'folder'
    );
    const { teamsByNodeId, unassignedTeams } = buildTeamsByNodeIdMap(
      footballTeams,
      footballPlayable
    );
    assert.equal(teamsByNodeId.get('dz-ligue-1')?.length, 2);
    assert.deepEqual(
      unassignedTeams.map((t) => t.id),
      ['t-unassigned']
    );

    const sportCounts = buildTeamCountBySportMap(teams);
    assert.equal(sportCounts.get('football'), 3);
    assert.equal(sportCounts.get('basketball'), 1);
  });

  it('mergeFootballDataIntoCatalog preserves finished_pen/finished_aet and clears live clocks on terminal status', () => {
    const existingNode: CategoryNode = {
      id: 'fd-pl',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'الدوري الإنجليزي الممتاز',
      nameLatin: 'Premier League',
      season: '2026/2027',
      order: 1,
      apiLeagueId: 2021,
      externalIds: { 'football-data-code': 'PL' },
    };
    const teamH: Team = {
      id: 't-ars',
      sportType: 'football',
      nameAr: 'أرسنال',
      nameLatin: 'Arsenal',
      shortCode: 'ARS',
      colorHex: '#EF4444',
      country: 'England',
      nodeIds: ['fd-pl'],
      apiTeamId: 57,
    };
    const teamA: Team = {
      id: 't-che',
      sportType: 'football',
      nameAr: 'تشيلسي',
      nameLatin: 'Chelsea',
      shortCode: 'CHE',
      colorHex: '#2563EB',
      country: 'England',
      nodeIds: ['fd-pl'],
      apiTeamId: 61,
    };
    const existingPenMatch: MatchItem = {
      id: 'fd-m-101',
      apiFixtureId: 101,
      externalIds: { 'football-data': '101' },
      nodeId: 'fd-pl',
      season: '2026/2027',
      round: 'الجولة 1',
      date: '2026-12-08',
      time: '20:00',
      homeTeamId: 't-ars',
      awayTeamId: 't-che',
      homeScore: 1,
      awayScore: 1,
      penaltyHomeScore: 4,
      penaltyAwayScore: 3,
      status: 'finished_pen',
      currentMinute: 120,
      addedTime: 2,
      livePeriod: 'PEN',
      clockDisplay: "120+2'",
    };

    const res = mergeFootballDataIntoCatalog(
      {
        categories: [existingNode],
        teams: [teamH, teamA],
        matches: [existingPenMatch],
      },
      {
        matches: [
          {
            id: 101,
            externalId: 'fd-m-101',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2026/2027',
            round: 'الجولة 1',
            date: '2026-12-08',
            time: '20:00',
            status: 'finished',
            currentMinute: 90,
            addedTime: 4,
            livePeriod: 'FT',
            homeTeamId: 57,
            homeNameAr: 'أرسنال',
            homeNameLatin: 'Arsenal',
            homeShortCode: 'ARS',
            awayTeamId: 61,
            awayNameAr: 'تشيلسي',
            awayNameLatin: 'Chelsea',
            awayShortCode: 'CHE',
            homeScore: 1,
            awayScore: 1,
          },
          {
            id: 102,
            externalId: 'fd-m-102',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2026/2027',
            round: 'الجولة 2',
            date: '2026-12-15',
            time: '19:00',
            status: 'postponed',
            currentMinute: 15,
            livePeriod: '1H',
            homeTeamId: 57,
            homeNameAr: 'أرسنال',
            homeNameLatin: 'Arsenal',
            homeShortCode: 'ARS',
            awayTeamId: 61,
            awayNameAr: 'تشيلسي',
            awayNameLatin: 'Chelsea',
            awayShortCode: 'CHE',
            homeScore: null,
            awayScore: null,
          },
        ],
      }
    );

    const updated = res.matches.find((m) => m.id === 'fd-m-101');
    assert.ok(updated);
    assert.equal(updated?.status, 'finished_pen');
    assert.equal(updated?.currentMinute, undefined);
    assert.equal(updated?.addedTime, undefined);
    assert.equal(updated?.livePeriod, undefined);
    assert.equal(updated?.clockDisplay, undefined);

    const postponed = res.matches.find((m) => m.id === 'fd-m-102');
    assert.ok(postponed);
    assert.equal(postponed?.status, 'postponed');
    assert.equal(postponed?.currentMinute, undefined);
    assert.equal(postponed?.livePeriod, undefined);
  });

  it('mergeOddsApiMatchesIntoCatalog preserves finished_aet and clears live clocks when matches finish', () => {
    const existingNode: CategoryNode = {
      id: 'odds-soccer_epl',
      parentId: null,
      sportType: 'football',
      kind: 'league',
      nameAr: 'الدوري الإنجليزي الممتاز',
      nameLatin: 'Premier League',
      season: '2026/2027',
      order: 1,
      externalIds: { 'the-odds-api': 'soccer_epl' },
    };
    const teamH: Team = {
      id: 't-liv',
      sportType: 'football',
      nameAr: 'ليفربول',
      nameLatin: 'Liverpool',
      shortCode: 'LIV',
      colorHex: '#DC2626',
      country: 'England',
      nodeIds: ['odds-soccer_epl'],
    };
    const teamA: Team = {
      id: 't-mci',
      sportType: 'football',
      nameAr: 'مانشستر سيتي',
      nameLatin: 'Manchester City',
      shortCode: 'MCI',
      colorHex: '#0EA5E9',
      country: 'England',
      nodeIds: ['odds-soccer_epl'],
    };
    const existingAetMatch: MatchItem = {
      id: 'odds-m-odds-201',
      externalIds: { 'the-odds-api': 'odds-201' },
      nodeId: 'odds-soccer_epl',
      season: '2026/2027',
      round: 'الجولة 5',
      date: '2026-12-08',
      time: '21:00',
      homeTeamId: 't-liv',
      awayTeamId: 't-mci',
      homeScore: 3,
      awayScore: 2,
      status: 'finished_aet',
      currentMinute: 120,
      addedTime: 1,
      livePeriod: 'AET',
      clockDisplay: "120'",
    };

    const res = mergeOddsApiMatchesIntoCatalog(
      {
        categories: [existingNode],
        teams: [teamH, teamA],
        matches: [existingAetMatch],
      },
      {
        matches: [
          {
            id: 'odds-201',
            sportKey: 'soccer_epl',
            sportTitle: 'EPL',
            sportGroup: 'Soccer',
            sportType: 'football',
            date: '2026-12-08',
            time: '21:00',
            season: '2026/2027',
            status: 'finished',
            currentMinute: 90,
            addedTime: 3,
            livePeriod: 'FT',
            clockDisplay: "90+3'",
            homeNameLatin: 'Liverpool',
            awayNameLatin: 'Manchester City',
            homeScore: 3,
            awayScore: 2,
          },
          {
            id: 'odds-202',
            sportKey: 'soccer_epl',
            sportTitle: 'EPL',
            sportGroup: 'Soccer',
            sportType: 'football',
            date: '2026-12-16',
            time: '18:00',
            season: '2026/2027',
            status: 'finished',
            currentMinute: 90,
            addedTime: 5,
            livePeriod: 'FT',
            clockDisplay: "90+5'",
            homeNameLatin: 'Liverpool',
            awayNameLatin: 'Manchester City',
            homeScore: 2,
            awayScore: 0,
          },
        ],
      }
    );

    const updatedAet = res.matches.find((m) => m.externalIds?.['the-odds-api'] === 'odds-201');
    assert.ok(updatedAet);
    assert.equal(updatedAet?.status, 'finished_aet');
    assert.equal(updatedAet?.currentMinute, undefined);
    assert.equal(updatedAet?.addedTime, undefined);
    assert.equal(updatedAet?.livePeriod, undefined);
    assert.equal(updatedAet?.clockDisplay, undefined);

    const newFinished = res.matches.find((m) => m.externalIds?.['the-odds-api'] === 'odds-202');
    assert.ok(newFinished);
    assert.equal(newFinished?.status, 'finished');
    assert.equal(newFinished?.currentMinute, undefined);
    assert.equal(newFinished?.addedTime, undefined);
    assert.equal(newFinished?.livePeriod, undefined);
    assert.equal(newFinished?.clockDisplay, undefined);
  });
});
