import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMatchFormat,
  compactAndClassifyCatalog,
  compactMatchItem,
  deduplicateMatchEvents,
  deduplicateMatchesList,
  deduplicateTeamsList,
} from '../src/utils/catalogOptimizer';
import {
  formatMatchTimeBadgeInfo,
  getMatchTeamEventsBreakdown,
  getMatchWinnerSide,
  getSportMatchProfile,
} from '../src/utils/standingsEngine';
import { computeTopMatchPerformers } from '../src/utils/matchTacticalAnalytics';
import {
  normalizeSupabaseConfig,
  SUPABASE_CHAT_COMMENTS_SQL,
} from '../src/lib/supabase';
import type { CategoryNode, MatchEvent, MatchItem, Team } from '../src/types/dzsport';

describe('Request 10: Match breakdown, ET/Penalties, Catalog Compaction, and Supabase Readiness', () => {
  it('deduplicates match events cleanly while preserving richer fields', () => {
    const events: MatchEvent[] = [
      { minute: "24'", side: 'home', type: 'goal', playerAr: 'محرز', playerLatin: 'Mahrez' },
      {
        minute: '24',
        side: 'home',
        type: 'goal',
        playerAr: 'محرز',
        playerLatin: 'Mahrez',
        assistLatin: 'Bounedjah',
        period: '1H',
      },
      { minute: "67'", side: 'away', type: 'yellow', playerAr: 'عمورة', playerLatin: 'Amoura' },
      { minute: "80'", side: 'home', type: 'goal', playerAr: '', playerLatin: '' },
    ];

    const res = deduplicateMatchEvents(events);
    assert.equal(res.events?.length, 2);
    assert.equal(res.removedCount, 2);
    assert.equal(res.events?.[0]?.assistLatin, 'Bounedjah');
    assert.equal(res.events?.[0]?.period, '1H');
  });

  it('compacts matches and classifies knockout vs league formats while merging duplicates', () => {
    const categories: CategoryNode[] = [
      {
        id: 'fd-cl',
        nameAr: 'دوري أبطال أوروبا',
        nameLatin: 'Champions League',
        kind: 'league',
        competitionFormat: 'league_knockout',
        sportType: 'football',
        season: '2026/2027',
        parentId: 'fb-continental-clubs',
        order: 1,
      },
      {
        id: 'dz-l1',
        nameAr: 'الرابطة الأولى',
        nameLatin: 'Ligue 1',
        kind: 'league',
        competitionFormat: 'league',
        sportType: 'football',
        season: '2026/2027',
        parentId: 'fb-country-algeria',
        order: 2,
      },
    ];

    const teams: Team[] = [
      {
        id: 't-mca-1',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        shortCode: 'MCA',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['dz-l1', 'deleted-node'],
        apiTeamId: 101,
      },
      {
        id: 't-mca-dup',
        nameAr: 'مولودية الجزائر',
        nameLatin: 'MC Alger',
        shortCode: 'MCA',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['fd-cl'],
        apiTeamId: 101,
      },
      {
        id: 't-mca-women',
        nameAr: 'مولودية الجزائر سيدات',
        nameLatin: 'MC Alger Women',
        shortCode: 'MCAW',
        colorHex: '#066839',
        sportType: 'football',
        nodeIds: ['dz-l1'],
        apiTeamId: 101,
      },
      {
        id: 't-crb',
        nameAr: 'شباب بلوزداد',
        nameLatin: 'CR Belouizdad',
        shortCode: 'CRB',
        colorHex: '#DC2626',
        sportType: 'football',
        nodeIds: ['dz-l1'],
      },
    ];

    const rawMatches: MatchItem[] = [
      {
        id: 'm1',
        nodeId: 'fd-cl',
        season: '2026/2027',
        round: 'ربع النهائي',
        date: '2027-04-10',
        time: '20:00',
        homeTeamId: 't-mca-1',
        awayTeamId: 't-crb',
        homeScore: 1,
        awayScore: 1,
        status: 'finished_pen',
        penaltyHomeScore: 5,
        penaltyAwayScore: 4,
        apiFixtureId: 55501,
        venueName: '',
        subsHome: [],
        events: [
          { minute: "15'", side: 'home', type: 'goal', playerAr: 'بلايلي', playerLatin: 'Belaili' },
          { minute: "15'", side: 'home', type: 'goal', playerAr: 'بلايلي', playerLatin: 'Belaili' },
        ],
      },
      {
        id: 'm1-dup',
        nodeId: 'fd-cl',
        season: '2026/2027',
        round: 'ربع النهائي',
        date: '2027-04-10',
        time: '20:00',
        homeTeamId: 't-mca-dup',
        awayTeamId: 't-crb',
        homeScore: 1,
        awayScore: 1,
        status: 'finished_pen',
        apiFixtureId: 55501,
        venueName: 'ملعب 5 جويلية',
      },
    ];

    const classified = classifyMatchFormat(rawMatches[0], categories[0]);
    assert.equal(classified.isCupMatch, true);

    const compactedSingle = compactMatchItem(rawMatches[0]);
    assert.equal(compactedSingle.removedEvents, 1);
    assert.equal('venueName' in compactedSingle.match, false);
    assert.equal('subsHome' in compactedSingle.match, false);

    const teamDedup = deduplicateTeamsList(teams, new Set(categories.map((c) => c.id)));
    assert.equal(teamDedup.mergedCount, 1);
    // Women's team must never merge with men's team even with same apiTeamId
    assert.equal(teamDedup.teams.length, 3);
    const mergedMca = teamDedup.teams.find((t) => t.id === 't-mca-1');
    assert.deepEqual(mergedMca?.nodeIds, ['dz-l1', 'fd-cl']);

    const matchDedup = deduplicateMatchesList(rawMatches, categories);
    assert.equal(matchDedup.matches.length, 1);

    const full = compactAndClassifyCatalog({ categories, teams, matches: rawMatches });
    assert.equal(full.matches.length, 1);
    assert.equal(full.matches[0]?.isCupMatch, true);
    assert.equal(full.matches[0]?.venueName, 'ملعب 5 جويلية');
    assert.equal(full.matches[0]?.homeTeamId, 't-mca-1');
    assert.equal(full.matches[0]?.events?.length, 1);
    assert.ok(full.stats.compactedFields >= 2);
  });

  it('separates Home vs Away goals and cards cleanly via getMatchTeamEventsBreakdown', () => {
    const match: MatchItem = {
      id: 'm-events',
      nodeId: 'dz-l1',
      season: '2026/2027',
      round: 'الجولة 5',
      date: '2026-11-29',
      time: '18:00',
      homeTeamId: 't1',
      awayTeamId: 't2',
      homeScore: 2,
      awayScore: 1,
      status: 'finished',
      events: [
        { minute: "12'", side: 'home', type: 'goal', playerAr: 'اللاعب أ', playerLatin: 'Player A' },
        { minute: "34'", side: 'away', type: 'penalty_goal', playerAr: 'اللاعب ب', playerLatin: 'Player B' },
        { minute: "89'", side: 'home', type: 'et_goal', playerAr: 'اللاعب ج', playerLatin: 'Player C' },
        { minute: "40'", side: 'home', type: 'yellow', playerAr: 'مدافع 1', playerLatin: 'Def 1' },
        { minute: "75'", side: 'away', type: 'red', playerAr: 'مدافع 2', playerLatin: 'Def 2' },
        { minute: "2", side: 'home', type: 'penalty_shootout', playerAr: 'منفذ 1', playerLatin: 'Pen 1', period: 'PEN' },
      ],
    };

    const breakdown = getMatchTeamEventsBreakdown(match);
    assert.equal(breakdown.homeGoals.length, 2);
    assert.equal(breakdown.awayGoals.length, 1);
    assert.equal(breakdown.homeCards.length, 1);
    assert.equal(breakdown.awayCards.length, 1);
    assert.equal(breakdown.shootoutEvents.length, 1);
    assert.equal(breakdown.cardCounts.yellowHome, 1);
    assert.equal(breakdown.cardCounts.redAway, 1);
    assert.equal(breakdown.cardCounts.yellowTotal, 1);
    assert.equal(breakdown.cardCounts.redTotal, 1);
  });

  it('determines winners across regular, extra time, and penalty shootouts and formats badges accurately', () => {
    const penMatch: MatchItem = {
      id: 'm-pen',
      nodeId: 'fd-cl',
      season: '2026/2027',
      round: 'النهائي',
      date: '2027-05-30',
      time: '20:00',
      homeTeamId: 'h1',
      awayTeamId: 'a1',
      homeScore: 2,
      awayScore: 2,
      regularHomeScore: 1,
      regularAwayScore: 1,
      extraTimeHomeScore: 1,
      extraTimeAwayScore: 1,
      penaltyHomeScore: 4,
      penaltyAwayScore: 5,
      status: 'finished_pen',
      isCupMatch: true,
    };

    assert.equal(getMatchWinnerSide(penMatch), 'away');

    const penBadge = formatMatchTimeBadgeInfo(penMatch, 'ar');
    assert.equal(penBadge.kind, 'finished');
    assert.equal(penBadge.statusLabel, 'انتهت · ر.ت');
    assert.equal(penBadge.penaltyScoreLabel, 'ر.ت 4 - 5');
    assert.ok(penBadge.extendedNote?.includes('90د: 1-1'));
    assert.ok(penBadge.extendedNote?.includes('إضافي: 1-1'));

    const liveAddedMatch: MatchItem = {
      id: 'm-live',
      nodeId: 'fd-cl',
      season: '2026/2027',
      round: 'نصف النهائي',
      date: '2027-04-20',
      time: '20:00',
      homeTeamId: 'h1',
      awayTeamId: 'a1',
      homeScore: 2,
      awayScore: 1,
      status: 'extra_time',
      livePeriod: 'ET2',
      currentMinute: 112,
      addedTime: 2,
    };

    const liveBadge = formatMatchTimeBadgeInfo(liveAddedMatch, 'ar');
    assert.equal(liveBadge.kind, 'live');
    assert.equal(liveBadge.minuteLabel, "112+2'");
    assert.equal(liveBadge.periodLabel, 'ش2 إضافي');
    assert.ok(liveBadge.statusLabel.includes('مباشر'));
    assert.ok(liveBadge.statusLabel.includes('ش2 إضافي'));
    assert.ok(liveBadge.statusLabel.includes("112+2'"));
  });

  it('validates Supabase URL/key normalization and SQL schema includes RLS + Realtime', () => {
    assert.equal(normalizeSupabaseConfig('http://insecure.supabase.co', 'key'), null);
    assert.deepEqual(normalizeSupabaseConfig(' https://abc.supabase.co/ ', ' anon-123 '), {
      url: 'https://abc.supabase.co',
      anonKey: 'anon-123',
    });

    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('create table if not exists public.app_store'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('create table if not exists public.categories'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('create table if not exists public.teams'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('create table if not exists public.matches'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('create table if not exists public.chat_groups'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('enable row level security'));
    assert.ok(SUPABASE_CHAT_COMMENTS_SQL.includes('supabase_realtime'));
  });

  it('enforces sport-aware profiles, countdown clocks, non-soccer point events, and no soccer cards on basketball or ice hockey', () => {
    const bballProfile = getSportMatchProfile('basketball');
    assert.equal(bballProfile.clockMode, 'countdown');
    assert.equal(bballProfile.hasCards, false);
    assert.equal(bballProfile.hasPitchLineup, false);
    assert.equal(bballProfile.hasGoalsStat, false);

    const hockeyProfile = getSportMatchProfile('ice_hockey');
    assert.equal(hockeyProfile.clockMode, 'countdown');
    assert.equal(hockeyProfile.hasCards, false);
    assert.equal(hockeyProfile.hasGoalsStat, true);

    const fbProfile = getSportMatchProfile('football');
    assert.equal(fbProfile.clockMode, 'running_up');
    assert.equal(fbProfile.hasCards, true);
    assert.equal(fbProfile.hasPitchLineup, true);

    const bballMatch: MatchItem = {
      id: 'nba-live-1',
      nodeId: 'odds-basketball_nba',
      season: '2025/2026',
      round: 'RS',
      date: '2026-12-05',
      time: '01:00',
      homeTeamId: 'lal',
      awayTeamId: 'bos',
      homeScore: 54,
      awayScore: 51,
      status: 'live',
      apiSport: 'basketball',
      livePeriod: 'Q2',
      clockDisplay: '08:42',
      events: [
        { minute: '09:10', period: 'Q2', side: 'home', type: 'point', playerAr: 'ليبرون', playerLatin: 'LeBron James', assistLatin: 'Austin Reaves' },
        { minute: '08:42', period: 'Q2', side: 'away', type: 'point', playerAr: 'تاتوم', playerLatin: 'Jayson Tatum' },
      ],
    };

    const bballBadge = formatMatchTimeBadgeInfo(bballMatch, 'en', Date.parse('2026-12-05T02:00:00Z'), 'basketball');
    assert.equal(bballBadge.kind, 'live');
    assert.equal(bballBadge.periodLabel, 'Q2');
    assert.equal(bballBadge.minuteLabel, '08:42');
    assert.equal(bballBadge.statusLabel, 'LIVE · Q2 · 08:42');

    // No continuous clock minute estimation on basketball even when clockDisplay is absent
    const bballNoClockBadge = formatMatchTimeBadgeInfo(
      { ...bballMatch, clockDisplay: undefined, livePeriod: 'Q2' },
      'en',
      Date.parse('2026-12-05T02:15:00Z'),
      'basketball'
    );
    assert.equal(bballNoClockBadge.minuteLabel, null);
    assert.equal(bballNoClockBadge.statusLabel, 'LIVE · Q2');

    const bballBreakdown = getMatchTeamEventsBreakdown(bballMatch, 'basketball');
    assert.equal(bballBreakdown.cardCounts.hasCardData, false);
    assert.equal(bballBreakdown.homeCards.length, 0);
    assert.equal(bballBreakdown.homePoints.length, 1);
    assert.equal(bballBreakdown.awayPoints.length, 1);

    const performers = computeTopMatchPerformers(bballMatch.events);
    assert.equal(performers.find((p) => p.player === 'ليبرون')?.points, 1);
    assert.equal(performers.find((p) => p.player === 'Austin Reaves')?.assists, 1);

    const hockeyMatch: MatchItem = {
      id: 'nhl-live-1',
      nodeId: 'odds-icehockey_nhl',
      season: '2025/2026',
      round: 'RS',
      date: '2026-12-05',
      time: '01:00',
      homeTeamId: 'edm',
      awayTeamId: 'tor',
      homeScore: 2,
      awayScore: 1,
      status: 'live',
      apiSport: 'ice_hockey',
      livePeriod: 'P2',
      clockDisplay: '11:15',
    };
    const hockeyBadge = formatMatchTimeBadgeInfo(hockeyMatch, 'en', Date.now(), 'ice_hockey');
    assert.equal(hockeyBadge.periodLabel, 'P2');
    assert.equal(hockeyBadge.minuteLabel, '11:15');
    assert.equal(hockeyBadge.statusLabel, 'LIVE · P2 · 11:15');

    const fbLive: MatchItem = {
      id: 'fb-live-2h',
      nodeId: 'fd-pl',
      season: '2025/2026',
      round: 'R15',
      date: '2026-12-05',
      time: '15:00',
      homeTeamId: 'ars',
      awayTeamId: 'che',
      homeScore: 1,
      awayScore: 0,
      status: 'second_half',
      livePeriod: '2H',
      currentMinute: 67,
    };
    const fbBadge = formatMatchTimeBadgeInfo(fbLive, 'en', Date.now(), 'football');
    assert.equal(fbBadge.minuteLabel, "67'");
    assert.equal(fbBadge.periodLabel, '2H');
  });
});
