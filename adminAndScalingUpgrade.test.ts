import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShortCode,
  generateSeasonRoundRobinMatches,
  parseBatchMatchLines,
  pickDiverseTeamColor,
  shiftRoundMatchDates,
} from '../src/utils/adminScheduleHelpers';
import {
  buildPitchFormationLines,
  computeDeterministicMomentum,
  computeTopMatchPerformers,
  parseFormationCounts,
} from '../src/utils/matchTacticalAnalytics';
import type { CategoryNode, MatchEvent, MatchItem, Team } from '../src/types/dzsport';

const makeTeams = (count: number): Team[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `t-${idx + 1}`,
    nameAr: `فريق ${idx + 1}`,
    nameLatin: `Club ${idx + 1}`,
    shortCode: `C${String(idx + 1).padStart(2, '0')}`,
    colorHex: pickDiverseTeamColor(idx),
    sportType: 'football',
    nodeIds: ['cat-1'],
  }));

describe('Manual Admin Studio & Schedule Helpers', () => {
  it('generates balanced double-leg Berger schedules with weekend split and duplicate guard', () => {
    const node: CategoryNode = {
      id: 'cat-1',
      nameAr: 'الرابطة المحترفة',
      nameLatin: 'Ligue 1',
      kind: 'league',
      competitionFormat: 'league',
      sportType: 'football',
      season: '2026/2027',
      parentId: 'root',
      order: 1,
    };
    const teams = makeTeams(4);
    const res = generateSeasonRoundRobinMatches({
      node,
      teams,
      season: '2026/2027',
      doubleLeg: true,
      startDate: '2026-10-02',
      intervalDays: 7,
      defaultTime: '17:00',
      startRoundNumber: 1,
      splitWeekendDays: true,
    });

    // 4 teams double-leg = 6 rounds * 2 matches = 12 matches
    assert.equal(res.totalRounds, 6);
    assert.equal(res.created.length, 12);
    assert.equal(res.skippedRoundsCount, 0);

    // Weekend split shifts half of matches in round 1 by +1 day
    const round1Dates = res.created
      .filter((m) => m.round === 'الجولة 1')
      .map((m) => m.date);
    assert.deepEqual(round1Dates, ['2026-10-02', '2026-10-03']);

    // Re-running with existingMatches skips duplicate rounds cleanly
    const rerun = generateSeasonRoundRobinMatches({
      node,
      teams,
      season: '2026/2027',
      doubleLeg: true,
      startDate: '2026-10-02',
      intervalDays: 7,
      defaultTime: '17:00',
      existingMatches: res.created,
      skipDuplicateRounds: true,
    });
    assert.equal(rerun.created.length, 0);
    assert.equal(rerun.skippedRoundsCount, 6);
  });

  it('partitions groups_knockout round-robin schedules cleanly by teamGroupMap', () => {
    const teams = makeTeams(6);
    const node: CategoryNode = {
      id: 'cat-grp',
      nameAr: 'دوري المجموعات',
      nameLatin: 'Group Cup',
      kind: 'cup',
      competitionFormat: 'groups_knockout',
      sportType: 'football',
      season: '2026/2027',
      parentId: 'root',
      order: 2,
      teamGroupMap: {
        't-1': 'A',
        't-2': 'A',
        't-3': 'A',
        't-4': 'B',
        't-5': 'B',
        't-6': 'B',
      },
    };

    const res = generateSeasonRoundRobinMatches({
      node,
      teams,
      season: '2026/2027',
      doubleLeg: false,
      startDate: '2026-11-01',
      intervalDays: 5,
      defaultTime: '18:00',
    });

    // 3 teams per group single-leg = 3 rounds * 1 match per round = 3 matches per group = 6 total
    assert.equal(res.created.length, 6);
    assert.equal(res.groupBreakdown.length, 2);
    assert.deepEqual(
      res.groupBreakdown.map((g) => g.groupLabel),
      ['A', 'B']
    );
    assert.ok(res.created.every((m) => m.groupLabel === 'A' || m.groupLabel === 'B'));
  });

  it('parses batch fixture and result lines accurately without AI', () => {
    const teams: Team[] = [
      {
        id: 'mca',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        shortCode: 'MCA',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['l1'],
      },
      {
        id: 'crb',
        nameAr: 'شباب بلوزداد',
        nameLatin: 'CR Belouizdad',
        shortCode: 'CRB',
        colorHex: '#B91C1C',
        sportType: 'football',
        nodeIds: ['l1'],
      },
      {
        id: 'usma',
        nameAr: 'اتحاد الجزائر',
        nameLatin: 'USM Alger',
        shortCode: 'USMA',
        colorHex: '#111827',
        sportType: 'football',
        nodeIds: ['l1'],
      },
      {
        id: 'jsk',
        nameAr: 'شبيبة القبائل',
        nameLatin: 'JS Kabylie',
        shortCode: 'JSK',
        colorHex: '#F59E0B',
        sportType: 'football',
        nodeIds: ['l1'],
      },
    ];

    const input = [
      '1. مولودية الجزائر 2-1 شباب بلوزداد | 19:00 | 2026-10-15 | الجولة 4',
      'USMA vs JSK | 17:30',
      'فريق غير معروف 1-0 شباب بلوزداد',
    ].join('\n');

    const parsed = parseBatchMatchLines(input, teams, {
      date: '2026-10-14',
      time: '16:00',
      round: 'الجولة 4',
    });

    assert.equal(parsed.matched.length, 2);
    assert.equal(parsed.unmatchedLines.length, 1);

    assert.equal(parsed.matched[0].homeTeam.id, 'mca');
    assert.equal(parsed.matched[0].awayTeam.id, 'crb');
    assert.equal(parsed.matched[0].homeScore, 2);
    assert.equal(parsed.matched[0].awayScore, 1);
    assert.equal(parsed.matched[0].status, 'finished');
    assert.equal(parsed.matched[0].time, '19:00');
    assert.equal(parsed.matched[0].date, '2026-10-15');

    assert.equal(parsed.matched[1].homeTeam.id, 'usma');
    assert.equal(parsed.matched[1].awayTeam.id, 'jsk');
    assert.equal(parsed.matched[1].status, 'scheduled');
    assert.equal(parsed.matched[1].time, '17:30');
  });

  it('shifts scheduled/postponed round dates while preserving finished matches', () => {
    const matches: MatchItem[] = [
      {
        id: 'm1',
        nodeId: 'l1',
        season: '2026/2027',
        round: 'الجولة 2',
        date: '2026-10-10',
        time: '16:00',
        homeTeamId: 'a',
        awayTeamId: 'b',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
      {
        id: 'm2',
        nodeId: 'l1',
        season: '2026/2027',
        round: 'الجولة 2',
        date: '2026-10-10',
        time: '18:00',
        homeTeamId: 'c',
        awayTeamId: 'd',
        homeScore: 2,
        awayScore: 0,
        status: 'finished',
      },
    ];

    const res = shiftRoundMatchDates(matches, 'l1', '2026/2027', 'الجولة 2', 7);
    assert.equal(res.updatedBatch.length, 1);
    assert.equal(res.nextMatches[0].date, '2026-10-17');
    assert.equal(res.nextMatches[1].date, '2026-10-10');
  });

  it('builds deterministic short codes and diverse club colors', () => {
    assert.equal(buildShortCode('MC Alger', 0), 'MCA');
    assert.equal(buildShortCode('شباب بلوزداد', 4), 'T05');
    assert.notEqual(pickDiverseTeamColor(0), pickDiverseTeamColor(1));
  });
});

describe('Match Tactical Pitch & Deterministic Analytics', () => {
  it('parses formation counts accurately and splits starters across GK and outfield lines', () => {
    assert.deepEqual(parseFormationCounts('4-2-3-1', 11), [1, 4, 2, 3, 1]);
    assert.deepEqual(parseFormationCounts('3-5-2', 11), [1, 3, 5, 2]);
    assert.deepEqual(parseFormationCounts(undefined, 11), [1, 4, 3, 3]);

    const match: MatchItem = {
      id: 'm-tact',
      nodeId: 'l1',
      season: '2026/2027',
      round: 'الجولة 1',
      date: '2026-10-01',
      time: '19:00',
      homeTeamId: 'h',
      awayTeamId: 'a',
      homeScore: 2,
      awayScore: 1,
      status: 'finished',
      formationHome: '4-3-3',
      lineupHome: [
        'Keeper',
        'RB',
        'RCB',
        'LCB',
        'LB',
        'CDM',
        'CM',
        'CAM',
        'RW',
        'Mahrez',
        'Bounedjah',
      ],
      events: [
        {
          minute: "22'",
          side: 'home',
          type: 'goal',
          playerAr: 'Mahrez',
          playerLatin: 'Mahrez',
          assistAr: 'Bounedjah',
          assistLatin: 'Bounedjah',
        },
        {
          minute: "65'",
          side: 'home',
          type: 'yellow',
          playerAr: 'CDM',
          playerLatin: 'CDM',
        },
      ],
    };

    const pitch = buildPitchFormationLines(match, 'home');
    assert.ok(pitch);
    assert.equal(pitch?.formationLabel, '4-3-3');
    assert.equal(pitch?.lines.length, 4);
    assert.deepEqual(
      pitch?.lines.map((l) => l.length),
      [1, 4, 3, 3]
    );
    const attackers = pitch!.lines[3];
    assert.equal(attackers[1].goals, 1); // Mahrez
    assert.equal(attackers[2].assists, 1); // Bounedjah
    assert.equal(pitch!.lines[2][0].yellowCards, 1); // CDM
  });

  it('computes deterministic momentum buckets and top contributors strictly from recorded events', () => {
    const events: MatchEvent[] = [
      {
        minute: "12'",
        side: 'home',
        type: 'goal',
        playerAr: 'Amoura',
        playerLatin: 'Amoura',
        assistAr: 'Mahrez',
        assistLatin: 'Mahrez',
      },
      {
        minute: "28'",
        side: 'away',
        type: 'red',
        playerAr: 'Defender',
        playerLatin: 'Defender',
      },
      {
        minute: "90+2'",
        side: 'home',
        type: 'penalty_goal',
        playerAr: 'Mahrez',
        playerLatin: 'Mahrez',
      },
    ];

    const buckets = computeDeterministicMomentum(events);
    assert.equal(buckets.length, 6);
    assert.equal(buckets[0].homeGoals, 1);
    assert.ok(buckets[0].homePressure > 0);
    // Red card on away at 28' raises home tactical pressure in 16-30' bucket
    assert.ok(buckets[1].homePressure > 0);
    assert.equal(buckets[5].homeGoals, 1);

    const performers = computeTopMatchPerformers(events);
    assert.equal(performers.length, 2);
    assert.equal(performers[0].player, 'Mahrez');
    assert.equal(performers[0].goals, 1);
    assert.equal(performers[0].assists, 1);
    assert.equal(performers[1].player, 'Amoura');
    assert.equal(performers[1].goals, 1);
  });
});
