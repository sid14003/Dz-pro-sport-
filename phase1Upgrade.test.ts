import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sortNewsArticles } from '../src/utils/newsRanking';
import { buildPredictionLeaderboard } from '../src/utils/predictionsEngine';
import type {
  CategoryNode,
  MatchItem,
  MatchPrediction,
  NewsArticle,
  NewsComment,
  PublicUserProfile,
} from '../src/types/dzsport';

describe('Phase 1 Upgrade: News Ranking Modes & Predictions Leaderboard Analytics', () => {
  it('sorts news articles accurately across smart, latest, and trending modes while keeping pinned posts on top', () => {
    const nowMs = Date.parse('2026-12-14T12:00:00Z');
    const articles: NewsArticle[] = [
      {
        id: 'old-viral',
        titleAr: 'منشور متفاعل جداً',
        titleLatin: 'Viral post',
        bodyAr: 'تفاصيل',
        bodyLatin: 'Details',
        authorName: 'Admin',
        likesCount: 45,
        commentsCount: 18,
        repostsCount: 10,
        createdAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 'fresh-quiet',
        titleAr: 'خبر عاجل الآن',
        titleLatin: 'Breaking post',
        bodyAr: 'تفاصيل',
        bodyLatin: 'Details',
        authorName: 'Admin',
        likesCount: 2,
        commentsCount: 0,
        repostsCount: 0,
        createdAt: '2026-12-14T11:30:00Z',
      },
      {
        id: 'active-discussion',
        titleAr: 'نقاش ساخن بالردود',
        titleLatin: 'Active replies',
        bodyAr: 'تفاصيل',
        bodyLatin: 'Details',
        authorName: 'Admin',
        likesCount: 15,
        commentsCount: 5,
        repostsCount: 2,
        createdAt: '2026-12-14T08:00:00Z',
      },
      {
        id: 'pinned-post',
        titleAr: 'بلاغ هام مثبت',
        titleLatin: 'Pinned notice',
        bodyAr: 'تفاصيل',
        bodyLatin: 'Details',
        authorName: 'Admin',
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        createdAt: '2026-12-01T08:00:00Z',
        isPinned: true,
        pinnedAt: '2026-12-12T08:00:00Z',
      },
    ];

    const commentsByArticle: Record<string, NewsComment[]> = {
      'active-discussion': [
        {
          id: 'c1',
          authorId: 'u1',
          authorName: 'Supporter 1',
          text: 'رأي مهم',
          likedByAuthor: true,
          likesCount: 4,
          createdAt: '2026-12-14T11:45:00Z',
        },
        {
          id: 'c2',
          authorId: 'u2',
          authorName: 'Supporter 2',
          parentId: 'c1',
          text: 'أتفق معك تماماً',
          likesCount: 2,
          createdAt: '2026-12-14T11:50:00Z',
        },
      ],
    };

    const latestSorted = sortNewsArticles(articles, commentsByArticle, nowMs, 'latest');
    assert.equal(latestSorted[0].id, 'pinned-post');
    assert.equal(latestSorted[1].id, 'fresh-quiet');

    const trendingSorted = sortNewsArticles(articles, commentsByArticle, nowMs, 'trending');
    assert.equal(trendingSorted[0].id, 'pinned-post');
    assert.equal(trendingSorted[1].id, 'old-viral');

    const smartSorted = sortNewsArticles(articles, commentsByArticle, nowMs, 'smart');
    assert.equal(smartSorted[0].id, 'pinned-post');
    assert.equal(smartSorted[1].id, 'active-discussion');
  });

  it('computes settledPredictions, accuracyPct, currentStreak, and bestStreak in predictions leaderboard', () => {
    const categories: CategoryNode[] = [
      {
        id: 'dz-l1',
        nameAr: 'الرابطة المحترفة الأولى',
        nameLatin: 'Ligue 1',
        kind: 'league',
        sportType: 'football',
        season: '2026/2027',
        parentId: null,
        order: 1,
      },
    ];

    const matches: MatchItem[] = [
      {
        id: 'm1',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'J1',
        date: '2026-12-01',
        time: '16:00',
        homeTeamId: 'mca',
        awayTeamId: 'usma',
        homeScore: 2,
        awayScore: 1,
        status: 'finished',
      },
      {
        id: 'm2',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'J2',
        date: '2026-12-05',
        time: '16:00',
        homeTeamId: 'crb',
        awayTeamId: 'jsk',
        homeScore: 0,
        awayScore: 0,
        status: 'finished',
      },
      {
        id: 'm3',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'J3',
        date: '2026-12-09',
        time: '16:00',
        homeTeamId: 'ess',
        awayTeamId: 'csc',
        homeScore: 1,
        awayScore: 3,
        status: 'finished',
      },
      {
        id: 'm4',
        nodeId: 'dz-l1',
        season: '2026/2027',
        round: 'J4',
        date: '2026-12-20',
        time: '18:00',
        homeTeamId: 'mco',
        awayTeamId: 'pac',
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      },
    ];

    const users: PublicUserProfile[] = [
      {
        uid: 'u1',
        username: 'king_dz',
        displayName: 'ملك التوقعات',
        favoriteTeamId: 'mca',
        favoriteTeamIds: ['mca'],
        isBanned: false,
      },
      {
        uid: 'u2',
        username: 'challenger',
        displayName: 'المتحدي',
        favoriteTeamIds: ['jsk'],
        isBanned: false,
      },
      {
        uid: 'u3',
        username: 'banned_user',
        displayName: 'محظور',
        favoriteTeamIds: [],
        isBanned: true,
      },
    ];

    const predictions: MatchPrediction[] = [
      // u1: m1 win (+2), m2 win (+2), m3 win (+2), m4 unsettled => 3/3 = 100%, streak 3
      { id: 'u1__m1', userId: 'u1', matchId: 'm1', outcome: 'home', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
      { id: 'u1__m2', userId: 'u1', matchId: 'm2', outcome: 'draw', createdAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z' },
      { id: 'u1__m3', userId: 'u1', matchId: 'm3', outcome: 'away', createdAt: '2026-12-09T10:00:00Z', updatedAt: '2026-12-09T10:00:00Z' },
      { id: 'u1__m4', userId: 'u1', matchId: 'm4', outcome: 'home', createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T10:00:00Z' },
      // u2: m1 win (+2), m2 loss (-1), m3 win (+2) => 2/3 = 67%, total 3 pts, currentStreak 1, bestStreak 1
      { id: 'u2__m1', userId: 'u2', matchId: 'm1', outcome: 'home', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
      { id: 'u2__m2', userId: 'u2', matchId: 'm2', outcome: 'home', createdAt: '2026-12-05T10:00:00Z', updatedAt: '2026-12-05T10:00:00Z' },
      { id: 'u2__m3', userId: 'u2', matchId: 'm3', outcome: 'away', createdAt: '2026-12-09T10:00:00Z', updatedAt: '2026-12-09T10:00:00Z' },
      // banned user ignored
      { id: 'u3__m1', userId: 'u3', matchId: 'm1', outcome: 'home', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
    ];

    const board = buildPredictionLeaderboard(users, predictions, matches, null, categories);
    assert.equal(board.length, 2);

    assert.equal(board[0].uid, 'u1');
    assert.equal(board[0].totalPoints, 6);
    assert.equal(board[0].winsCount, 3);
    assert.equal(board[0].lossesCount, 0);
    assert.equal(board[0].settledPredictions, 3);
    assert.equal(board[0].totalPredictions, 4);
    assert.equal(board[0].accuracyPct, 100);
    assert.equal(board[0].currentStreak, 3);
    assert.equal(board[0].bestStreak, 3);

    assert.equal(board[1].uid, 'u2');
    assert.equal(board[1].totalPoints, 3);
    assert.equal(board[1].winsCount, 2);
    assert.equal(board[1].lossesCount, 1);
    assert.equal(board[1].accuracyPct, 67);
    assert.equal(board[1].currentStreak, 1);
    assert.equal(board[1].bestStreak, 1);
  });
});
