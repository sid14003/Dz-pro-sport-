import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getWorldNationsCatalog } from '../src/data/worldNationsCatalog';
import {
  isNationalTeamEntity,
  isPlaceholderTeamEntity,
  resolveCountryMeta,
} from '../src/utils/countryFlags';
import {
  findDuplicateTeamClusters,
  mergeAllSafeDuplicateClusters,
} from '../src/utils/clubVaultHelpers';
import {
  resolveAutoSeasonForCompetition,
  SMART_COMPETITION_PRESETS,
} from '../src/utils/standingsEngine';
import {
  computeRoundByeTeams,
  computeScheduleCompletionStats,
  reorderScheduleSlot,
} from '../src/utils/adminScheduleHelpers';
import { mergeFootballDataIntoCatalog } from '../src/utils/footballDataMerge';
import { mergeOddsApiMatchesIntoCatalog } from '../src/utils/oddsApiMerge';
import type { CategoryNode, MatchItem, Team } from '../src/types/dzsport';

function makeTeam(overrides: Partial<Team> & { id: string; nameAr: string }): Team {
  return {
    id: overrides.id,
    sportType: overrides.sportType || 'football',
    nodeIds: overrides.nodeIds || ['dz-l1'],
    nameAr: overrides.nameAr,
    nameLatin: overrides.nameLatin || overrides.nameAr,
    shortCode: overrides.shortCode || 'CLB',
    colorHex: overrides.colorHex || '#066839',
    logoUrl: overrides.logoUrl,
    country: overrides.country,
    countryName: overrides.countryName,
    apiTeamId: overrides.apiTeamId,
  };
}

function makeNode(overrides: Partial<CategoryNode> & { id: string; nameAr: string }): CategoryNode {
  return {
    id: overrides.id,
    parentId: overrides.parentId ?? null,
    sportType: overrides.sportType || 'football',
    nameAr: overrides.nameAr,
    nameLatin: overrides.nameLatin || overrides.nameAr,
    kind: overrides.kind || 'league',
    season: overrides.season || '2026/2027',
    order: overrides.order ?? 1,
    teamCount: overrides.teamCount,
    competitionScope: overrides.competitionScope,
    scheduleLockedSeasons: overrides.scheduleLockedSeasons,
  };
}

describe('Phase 2: World Nations Hub, Deduplication, Auto Seasons & Schedule Locking', () => {
  it('provides recognized world nations across 5 separated sports and applies admin overrides', () => {
    const catalog = getWorldNationsCatalog();
    assert.ok(catalog.length >= 160, `Expected >= 160 world nations, got ${catalog.length}`);

    const algeria = catalog.find((n) => n.canonical === 'Algeria');
    assert.ok(algeria);
    assert.equal(algeria.nameAr, 'الجزائر');
    assert.ok(algeria.bySport.football.stadiums.length >= 1);
    assert.ok(algeria.bySport.handball.trophies.some((t) => t.titleLatin.includes('Africa')));
    assert.notEqual(
      algeria.bySport.football.federationNameAr,
      algeria.bySport.basketball.federationNameAr
    );

    const withOverride = getWorldNationsCatalog({
      Algeria: {
        countryCanonical: 'Algeria',
        bySport: {
          football: {
            stadiums: [
              {
                nameAr: 'ملعب حسين آيت أحمد',
                nameLatin: 'Hocine Ait Ahmed Stadium',
                cityAr: 'تيزي وزو',
                capacity: 50766,
              },
            ],
            trophies: [
              {
                competitionKey: 'afcon',
                titleAr: 'كأس أمم إفريقيا',
                titleLatin: 'AFCON',
                scope: 'continental',
                count: 3,
                years: ['1990', '2019', '2027'],
              },
            ],
          },
        },
      },
    });
    const dzEdited = withOverride.find((n) => n.canonical === 'Algeria')!;
    assert.equal(dzEdited.bySport.football.stadiums[0].nameAr, 'ملعب حسين آيت أحمد');
    assert.equal(dzEdited.bySport.football.trophies.find((t) => t.competitionKey === 'afcon')?.count, 3);
  });

  it('strictly excludes national teams and TBD placeholders from Club Bank country buckets', () => {
    const ghana = makeTeam({
      id: 'nat-gh',
      nameAr: 'غانا',
      nameLatin: 'Ghana',
      country: 'Ghana',
      nodeIds: [],
    });
    const tbd = makeTeam({
      id: 'ph-tbd',
      nameAr: 'TBD 1',
      nameLatin: 'TBD',
      nodeIds: [],
    });
    const mca = makeTeam({
      id: 'clb-mca',
      nameAr: 'مولودية الجزائر',
      nameLatin: 'MC Alger',
      country: 'DZ',
      nodeIds: ['dz-l1'],
    });

    assert.equal(isNationalTeamEntity(ghana), true);
    assert.equal(isPlaceholderTeamEntity(tbd), true);
    assert.equal(isNationalTeamEntity(mca), false);
    assert.equal(isPlaceholderTeamEntity(mca), false);
    assert.equal(resolveCountryMeta('USA')?.canonical, 'United States');
  });

  it('detects and safely merges dotted-initial duplicates and country aliases without cross-country collisions', () => {
    const teams: Team[] = [
      makeTeam({
        id: 'pt-nac-1',
        nameAr: 'ناسيونال',
        nameLatin: 'CD Nacional',
        country: 'Portugal',
        logoUrl: 'https://cdn.example.com/nacional.png',
        nodeIds: ['pt-liga'],
      }),
      makeTeam({
        id: 'pt-nac-2',
        nameAr: 'ناسيونال ماديرا',
        nameLatin: 'C.D. Nacional',
        country: 'PT',
        nodeIds: ['pt-cup'],
      }),
      makeTeam({
        id: 'nat-usa-1',
        nameAr: 'الولايات المتحدة',
        nameLatin: 'United States',
        country: 'United States',
        nodeIds: ['wc-2026'],
      }),
      makeTeam({
        id: 'nat-usa-2',
        nameAr: 'أمريكا',
        nameLatin: 'USA',
        country: 'USA',
        nodeIds: ['concacaf'],
      }),
      makeTeam({
        id: 'eng-liv',
        nameAr: 'ليفربول',
        nameLatin: 'Liverpool FC',
        country: 'England',
        nodeIds: ['epl'],
      }),
      makeTeam({
        id: 'uru-liv',
        nameAr: 'ليفربول مونتيفيديو',
        nameLatin: 'Liverpool FC',
        country: 'Uruguay',
        nodeIds: ['uy-l1'],
      }),
    ];

    const clusters = findDuplicateTeamClusters(teams);
    assert.ok(clusters.some((c) => c.teams.some((t) => t.id === 'pt-nac-1') && c.teams.some((t) => t.id === 'pt-nac-2')));
    assert.ok(clusters.some((c) => c.teams.some((t) => t.id === 'nat-usa-1') && c.teams.some((t) => t.id === 'nat-usa-2')));
    assert.equal(
      clusters.some((c) => c.teams.some((t) => t.id === 'eng-liv') && c.teams.some((t) => t.id === 'uru-liv')),
      false
    );

    const merged = mergeAllSafeDuplicateClusters(
      teams,
      [],
      [],
      [
        {
          id: 'adj-1',
          nodeId: 'pt-cup',
          teamId: 'pt-nac-2',
          season: '2026/2027',
          pointsDelta: 0,
          overridePoints: 12,
        },
      ],
      [
        {
          id: 'sc-1',
          nodeId: 'pt-cup',
          season: '2026/2027',
          rank: 1,
          playerNameAr: 'لاعب',
          playerNameLatin: 'Player',
          teamId: 'pt-nac-2',
          teamNameAr: 'ناسيونال',
          teamNameLatin: 'C.D. Nacional',
          goals: 5,
        },
      ]
    );

    assert.equal(merged.mergedClusterCount, 2);
    assert.equal(merged.teams.length, 4);
    const ptSurvivor = merged.teams.find((t) => t.id === 'pt-nac-1')!;
    assert.ok(ptSurvivor.nodeIds.includes('pt-liga') && ptSurvivor.nodeIds.includes('pt-cup'));
    assert.equal(merged.adjustments[0].teamId, 'pt-nac-1');
    assert.equal(merged.topScorers[0].teamId, 'pt-nac-1');
  });

  it('auto-detects canonical single-year vs split-year seasons accurately', () => {
    const ref = new Date('2026-10-01T12:00:00Z');
    assert.equal(
      resolveAutoSeasonForCompetition({
        sportType: 'football',
        country: 'Brazil',
        scope: 'club',
        kind: 'league',
        referenceDate: ref,
      }),
      '2026'
    );
    assert.equal(
      resolveAutoSeasonForCompetition({
        sportType: 'football',
        country: 'Algeria',
        scope: 'club',
        kind: 'league',
        referenceDate: ref,
      }),
      '2026/2027'
    );
    assert.equal(
      resolveAutoSeasonForCompetition({
        sportType: 'basketball',
        country: 'Spain',
        scope: 'national',
        kind: 'cup',
        referenceDate: ref,
      }),
      '2026'
    );
    assert.ok(SMART_COMPETITION_PRESETS.length >= 5);
  });

  it('computes odd-team BYE rounds, slot reordering, completion %, and protects locked schedules during API sync', () => {
    assert.deepEqual(
      computeRoundByeTeams(['t1', 't2', 't3'], [{ homeTeamId: 't1', awayTeamId: 't2' }]),
      ['t3']
    );
    assert.deepEqual(
      computeRoundByeTeams(['t1', 't2'], [{ homeTeamId: 't1', awayTeamId: 't2' }]),
      []
    );
    assert.deepEqual(reorderScheduleSlot(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);

    const lockedNode = makeNode({
      id: 'dz-l1',
      nameAr: 'الرابطة الأولى',
      nameLatin: 'Ligue 1',
      teamCount: 4,
      season: '2026/2027',
      scheduleLockedSeasons: ['2026/2027'],
      externalIds: { 'the-odds-api': 'soccer_algeria_l1' },
    });

    const teams: Team[] = [
      makeTeam({ id: 't1', nameAr: 'مولودية الجزائر', nameLatin: 'MC Alger', country: 'DZ', nodeIds: ['dz-l1'] }),
      makeTeam({ id: 't2', nameAr: 'شباب بلوزداد', nameLatin: 'CR Belouizdad', country: 'DZ', nodeIds: ['dz-l1'] }),
      makeTeam({ id: 't3', nameAr: 'شبيبة القبائل', nameLatin: 'JS Kabylie', country: 'DZ', nodeIds: ['dz-l1'] }),
      makeTeam({ id: 't4', nameAr: 'وفاق سطيف', nameLatin: 'ES Setif', country: 'DZ', nodeIds: ['dz-l1'] }),
    ];

    const matches: MatchItem[] = [
      {
        id: 'm-1',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'الجولة 1 (معتمدة)',
        date: '2026-10-10',
        time: '16:00',
        homeTeamId: 't1',
        awayTeamId: 't2',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
      {
        id: 'm-2',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'الجولة 1 (معتمدة)',
        date: '2026-10-10',
        time: '18:00',
        homeTeamId: 't3',
        awayTeamId: 't4',
        homeScore: 2,
        awayScore: 1,
        status: 'finished',
      },
    ];

    const stats = computeScheduleCompletionStats(lockedNode, '2026/2027', teams, matches);
    assert.equal(stats.completionPct, 50);
    assert.equal(stats.isLocked, true);

    // Odds-API merge on locked node+season: updates score/date on matched fixture WITHOUT changing round, and skips unscheduled new fixture
    const oddsMerged = mergeOddsApiMatchesIntoCatalog(
      { categories: [lockedNode], teams, matches },
      {
        matches: [
          {
            id: 'odds-1',
            sportKey: 'soccer_algeria_l1',
            sportGroup: 'Soccer',
            sportTitle: 'Ligue 1',
            sportType: 'football',
            season: '2026/2027',
            date: '2026-10-11',
            time: '20:00',
            homeNameLatin: 'MC Alger',
            awayNameLatin: 'CR Belouizdad',
            homeScore: 3,
            awayScore: 1,
            status: 'finished',
          },
          {
            id: 'odds-unscheduled',
            sportKey: 'soccer_algeria_l1',
            sportGroup: 'Soccer',
            sportTitle: 'Ligue 1',
            sportType: 'football',
            season: '2026/2027',
            date: '2026-10-25',
            time: '16:00',
            homeNameLatin: 'MC Alger',
            awayNameLatin: 'ES Setif',
            homeScore: null,
            awayScore: null,
            status: 'scheduled',
          },
        ],
      }
    );

    const updatedM1 = oddsMerged.matches.find((m) => m.id === 'm-1')!;
    assert.equal(updatedM1.round, 'الجولة 1 (معتمدة)');
    assert.equal(updatedM1.homeScore, 3);
    assert.equal(updatedM1.date, '2026-10-11');
    assert.equal(oddsMerged.matches.some((m) => m.id === 'odds-m-odds-unscheduled'), false);

    // Football-Data merge on locked node+season: preserves round & blocks unscheduled inserts
    const fdLockedNode = { ...lockedNode, id: 'fd-pl', nameLatin: 'Premier League', season: '2026/2027' };
    const fdTeams = teams.map((t) => ({ ...t, nodeIds: ['fd-pl'] }));
    const fdMatches = matches.map((m) => ({ ...m, nodeId: 'fd-pl' }));
    const fdMerged = mergeFootballDataIntoCatalog(
      { categories: [fdLockedNode], teams: fdTeams, matches: fdMatches },
      {
        competitions: [
          {
            id: 2021,
            code: 'PL',
            nodeId: 'fd-pl',
            nameAr: 'الدوري',
            nameLatin: 'Premier League',
            season: '2026/2027',
            kind: 'league',
            competitionFormat: 'league',
            competitionScope: 'club',
          },
        ],
        matches: [
          {
            id: 9001,
            externalId: 'fd-m-9001',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2026/2027',
            round: 'Round 99 API',
            date: '2026-10-10',
            time: '19:00',
            homeTeamId: 101,
            homeNameAr: 'مولودية الجزائر',
            homeNameLatin: 'MC Alger',
            homeShortCode: 'MCA',
            awayTeamId: 102,
            awayNameAr: 'شباب بلوزداد',
            awayNameLatin: 'CR Belouizdad',
            awayShortCode: 'CRB',
            homeScore: 1,
            awayScore: 0,
            status: 'finished',
          },
          {
            id: 9002,
            externalId: 'fd-m-9002',
            competitionCode: 'PL',
            nodeId: 'fd-pl',
            season: '2026/2027',
            round: 'Round 2',
            date: '2026-10-17',
            time: '19:00',
            homeTeamId: 101,
            homeNameAr: 'مولودية الجزائر',
            homeNameLatin: 'MC Alger',
            homeShortCode: 'MCA',
            awayTeamId: 103,
            awayNameAr: 'شبيبة القبائل',
            awayNameLatin: 'JS Kabylie',
            awayShortCode: 'JSK',
            homeScore: null,
            awayScore: null,
            status: 'scheduled',
          },
        ],
      }
    );

    const fdM1 = fdMerged.matches.find((m) => m.id === 'm-1')!;
    assert.equal(fdM1.round, 'الجولة 1 (معتمدة)');
    assert.equal(fdM1.homeScore, 1);
    assert.equal(fdMerged.matches.some((m) => m.id === 'fd-m-9002'), false);
  });
});
