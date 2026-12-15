import { NewsArticle, NewsComment } from '../types/dzsport';

export type NewsSortMode = 'smart' | 'latest' | 'trending';

function parseIsoMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Computes a ranking score for non-pinned news posts combining:
 * 1. Comment volume & reply depth + author-liked comment threads
 * 2. Likes & reposts count
 * 3. Publication recency (createdAt)
 * 4. Update freshness (updatedAt or latest comment activity)
 */
export function computeNewsRankScore(
  article: NewsArticle,
  commentsByArticle: Record<string, NewsComment[]>,
  nowMs: number = Date.now()
): number {
  const loadedList = commentsByArticle[article.id] || [];
  const loadedComments = loadedList.length;
  const effectiveComments = Math.max(loadedComments, Number(article.commentsCount || 0));
  const effectiveLikes = Math.max(0, Number(article.likesCount || 0));
  const effectiveReposts = Math.max(0, Number(article.repostsCount || 0));

  const replyThreadsCount = loadedList.filter((c) => Boolean(c.parentId)).length;
  const authorEndorsedCount = loadedList.filter((c) => Boolean(c.likedByAuthor)).length;
  const latestCommentMs = loadedList.reduce(
    (max, c) => Math.max(max, parseIsoMs(c.createdAt)),
    0
  );

  const createdMs = parseIsoMs(article.createdAt);
  const updatedMs = Math.max(createdMs, parseIsoMs(article.updatedAt), latestCommentMs);

  const createdAgeHours = createdMs > 0 ? Math.max(0, (nowMs - createdMs) / 3_600_000) : 9999;
  const updatedAgeHours = updatedMs > 0 ? Math.max(0, (nowMs - updatedMs) / 3_600_000) : createdAgeHours;

  // Blend creation age (35%) and last-activity age (65%)
  const effectiveAgeHours = createdAgeHours * 0.35 + updatedAgeHours * 0.65;

  // Weighted engagement: comments + active replies + likes + reposts + author engagement
  const weightedInteractions =
    effectiveComments * 5 +
    replyThreadsCount * 2.5 +
    authorEndorsedCount * 3 +
    effectiveLikes * 1.5 +
    effectiveReposts * 2;
  const engagementBonus =
    Math.log10(1 + weightedInteractions) * 18 +
    Math.min(34, effectiveComments * 1.6 + effectiveLikes * 0.14 + replyThreadsCount * 0.8);

  // Gravity decay balances fresh breaking news against active trending discussions
  const gravityScore = (12 + engagementBonus) / Math.pow(effectiveAgeHours + 2, 1.3);

  return gravityScore;
}

function computeTrendingScore(
  article: NewsArticle,
  commentsByArticle: Record<string, NewsComment[]>
): number {
  const loadedList = commentsByArticle[article.id] || [];
  const effectiveComments = Math.max(loadedList.length, Number(article.commentsCount || 0));
  const effectiveLikes = Math.max(0, Number(article.likesCount || 0));
  const effectiveReposts = Math.max(0, Number(article.repostsCount || 0));
  const commentLikes = loadedList.reduce((acc, c) => acc + Number(c.likesCount || 0), 0);
  return (
    effectiveComments * 5 +
    effectiveLikes * 2 +
    effectiveReposts * 3 +
    commentLikes * 0.75
  );
}

/**
 * Sorts news posts so Admin-pinned important posts always stay at the very top,
 * while remaining posts follow the chosen mode ('smart' | 'latest' | 'trending').
 */
export function sortNewsArticles(
  articles: NewsArticle[],
  commentsByArticle: Record<string, NewsComment[]> = {},
  nowMs: number = Date.now(),
  mode: NewsSortMode = 'smart'
): NewsArticle[] {
  return [...articles].sort((a, b) => {
    const aPinned = Boolean(a.isPinned);
    const bPinned = Boolean(b.isPinned);

    if (aPinned !== bPinned) {
      return aPinned ? -1 : 1;
    }

    if (aPinned && bPinned) {
      const aPinTime = Math.max(parseIsoMs(a.pinnedAt), parseIsoMs(a.updatedAt), parseIsoMs(a.createdAt));
      const bPinTime = Math.max(parseIsoMs(b.pinnedAt), parseIsoMs(b.updatedAt), parseIsoMs(b.createdAt));
      if (bPinTime !== aPinTime) {
        return bPinTime - aPinTime;
      }
    }

    if (mode === 'latest') {
      const bTime = Math.max(parseIsoMs(b.createdAt), parseIsoMs(b.updatedAt));
      const aTime = Math.max(parseIsoMs(a.createdAt), parseIsoMs(a.updatedAt));
      if (bTime !== aTime) {
        return bTime - aTime;
      }
    } else if (mode === 'trending') {
      const trendDiff =
        computeTrendingScore(b, commentsByArticle) -
        computeTrendingScore(a, commentsByArticle);
      if (Math.abs(trendDiff) > 1e-6) {
        return trendDiff;
      }
    } else {
      const scoreDiff =
        computeNewsRankScore(b, commentsByArticle, nowMs) -
        computeNewsRankScore(a, commentsByArticle, nowMs);
      if (Math.abs(scoreDiff) > 1e-6) {
        return scoreDiff;
      }
    }

    const bUpdate = Math.max(parseIsoMs(b.updatedAt), parseIsoMs(b.createdAt));
    const aUpdate = Math.max(parseIsoMs(a.updatedAt), parseIsoMs(a.createdAt));
    if (bUpdate !== aUpdate) {
      return bUpdate - aUpdate;
    }

    return b.id.localeCompare(a.id);
  });
}
