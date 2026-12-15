import {
  CategoryNode,
  MatchItem,
  MatchPrediction,
  PredictionLeaderboardEntry,
  PredictionOutcome,
  PublicUserProfile,
  SportType,
} from '../types/dzsport';
import { isFinishedMatchStatus } from './standingsEngine';

export const PREDICTION_WIN_POINTS = 2;
export const PREDICTION_LOSS_POINTS = -1;

export function isNoGoalsPredictionSport(sportType?: SportType): boolean {
  return (
    sportType === 'basketball' ||
    sportType === 'handball' ||
    sportType === 'volleyball'
  );
}

export function isNoDrawPredictionSport(sportType?: SportType): boolean {
  return sportType === 'basketball' || sportType === 'volleyball';
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.slice(0, 128) || 'id';
}

export function buildPredictionDocId(userId: string, matchId: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const safeMatch = matchId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${safeUser}__${safeMatch}`.slice(0, 128);
}

/**
 * Predictions are ONLY allowed before kickoff on scheduled matches.
 */
export function isMatchPredictionOpen(match: MatchItem, nowMs = Date.now()): boolean {
  if (match.status !== 'scheduled' && match.status !== 'starting_soon') return false;
  if (!match.date) return true;

  const timePart =
    match.time && /^\d{1,2}:\d{2}$/.test(match.time.trim())
      ? match.time.trim().padStart(5, '0')
      : '23:59';

  const parsedMs = Date.parse(`${match.date}T${timePart}:00`);
  if (!Number.isNaN(parsedMs)) {
    return nowMs < parsedMs;
  }
  return true;
}

export interface PredictionEvaluation {
  settled: boolean;
  totalPoints: number;
  winsCount: number;
  lossesCount: number;
  outcomeCorrect: boolean | null;
  overCorrect: boolean | null;
  homeOverCorrect: boolean | null;
  awayOverCorrect: boolean | null;
  actualOutcome: PredictionOutcome | null;
  totalGoals: number | null;
}

export function evaluateMatchPrediction(
  pred:
    | Pick<MatchPrediction, 'outcome' | 'overGoals' | 'homeOverGoals' | 'awayOverGoals'>
    | undefined,
  match: MatchItem,
  sportType?: SportType
): PredictionEvaluation {
  if (
    !isFinishedMatchStatus(match.status) ||
    match.homeScore === null ||
    match.awayScore === null
  ) {
    return {
      settled: false,
      totalPoints: 0,
      winsCount: 0,
      lossesCount: 0,
      outcomeCorrect: null,
      overCorrect: null,
      homeOverCorrect: null,
      awayOverCorrect: null,
      actualOutcome: null,
      totalGoals: null,
    };
  }

  const actualOutcome: PredictionOutcome =
    match.homeScore > match.awayScore
      ? 'home'
      : match.homeScore === match.awayScore
      ? 'draw'
      : 'away';
  const totalGoals = match.homeScore + match.awayScore;
  const allowGoals = !isNoGoalsPredictionSport(sportType);

  let winsCount = 0;
  let lossesCount = 0;

  let outcomeCorrect: boolean | null = null;
  if (pred?.outcome) {
    outcomeCorrect = pred.outcome === actualOutcome;
    if (outcomeCorrect) winsCount += 1;
    else lossesCount += 1;
  }

  let overCorrect: boolean | null = null;
  if (allowGoals && pred?.overGoals) {
    overCorrect = totalGoals > pred.overGoals;
    if (overCorrect) winsCount += 1;
    else lossesCount += 1;
  }

  let homeOverCorrect: boolean | null = null;
  if (allowGoals && pred?.homeOverGoals) {
    homeOverCorrect = match.homeScore > pred.homeOverGoals;
    if (homeOverCorrect) winsCount += 1;
    else lossesCount += 1;
  }

  let awayOverCorrect: boolean | null = null;
  if (allowGoals && pred?.awayOverGoals) {
    awayOverCorrect = match.awayScore > pred.awayOverGoals;
    if (awayOverCorrect) winsCount += 1;
    else lossesCount += 1;
  }

  const totalPoints =
    winsCount * PREDICTION_WIN_POINTS + lossesCount * PREDICTION_LOSS_POINTS;

  return {
    settled: true,
    totalPoints,
    winsCount,
    lossesCount,
    outcomeCorrect,
    overCorrect,
    homeOverCorrect,
    awayOverCorrect,
    actualOutcome,
    totalGoals,
  };
}

export function buildPredictionLeaderboard(
  users: PublicUserProfile[],
  predictions: MatchPrediction[],
  matches: MatchItem[],
  currentUser: PublicUserProfile | null,
  categories: CategoryNode[] = []
): PredictionLeaderboardEntry[] {
  const matchesMap = new Map(matches.map((m) => [m.id, m]));
  const nodeSportMap = new Map(categories.map((c) => [c.id, c.sportType]));
  const usersMap = new Map<string, PublicUserProfile>();

  users.forEach((u) => {
    if (!u.isBanned) usersMap.set(u.uid, u);
  });
  if (currentUser && !currentUser.isBanned) {
    usersMap.set(currentUser.uid, currentUser);
  }

  const statsByUser = new Map<
    string,
    {
      pointsFromMatches: number;
      winsCount: number;
      lossesCount: number;
      correctOutcomes: number;
      correctOvers: number;
      totalPredictions: number;
      settledPredictions: number;
      timeline: Array<{ ts: number; won: boolean }>;
    }
  >();

  predictions.forEach((p) => {
    const prev = statsByUser.get(p.userId) || {
      pointsFromMatches: 0,
      winsCount: 0,
      lossesCount: 0,
      correctOutcomes: 0,
      correctOvers: 0,
      totalPredictions: 0,
      settledPredictions: 0,
      timeline: [],
    };
    prev.totalPredictions += 1;

    const match = matchesMap.get(p.matchId);
    if (match) {
      const sportType = nodeSportMap.get(match.nodeId);
      const ev = evaluateMatchPrediction(p, match, sportType);
      if (ev.settled) {
        prev.settledPredictions += 1;
        prev.pointsFromMatches += ev.totalPoints;
        prev.winsCount += ev.winsCount;
        prev.lossesCount += ev.lossesCount;
        if (ev.outcomeCorrect) prev.correctOutcomes += 1;
        if (ev.overCorrect) prev.correctOvers += 1;
        if (ev.homeOverCorrect) prev.correctOvers += 1;
        if (ev.awayOverCorrect) prev.correctOvers += 1;
        const ts =
          Date.parse(`${match.date || ''}T${match.time || '00:00'}:00`) ||
          Date.parse(p.updatedAt || p.createdAt || '') ||
          0;
        prev.timeline.push({ ts, won: ev.totalPoints > 0 });
      }
    } else if (p.settled && typeof p.awardedPoints === 'number') {
      prev.settledPredictions += 1;
      prev.pointsFromMatches += p.awardedPoints;
      if (p.awardedPoints > 0) {
        prev.winsCount += Math.round(p.awardedPoints / PREDICTION_WIN_POINTS);
      } else if (p.awardedPoints < 0) {
        prev.lossesCount += Math.round(
          Math.abs(p.awardedPoints) / Math.abs(PREDICTION_LOSS_POINTS)
        );
      }
      const ts = Date.parse(p.updatedAt || p.createdAt || '') || 0;
      prev.timeline.push({ ts, won: p.awardedPoints > 0 });
    }

    statsByUser.set(p.userId, prev);
  });

  const allUserIds = new Set<string>([
    ...usersMap.keys(),
    ...statsByUser.keys(),
  ]);

  const entries: PredictionLeaderboardEntry[] = [];
  allUserIds.forEach((uid) => {
    const profile = usersMap.get(uid);
    if (!profile) return;
    const stats = statsByUser.get(uid) || {
      pointsFromMatches: 0,
      winsCount: 0,
      lossesCount: 0,
      correctOutcomes: 0,
      correctOvers: 0,
      totalPredictions: 0,
      settledPredictions: 0,
      timeline: [],
    };
    const totalPoints =
      stats.totalPredictions > 0
        ? stats.pointsFromMatches
        : profile.scorePoints || 0;
    if (stats.totalPredictions === 0 && totalPoints === 0) {
      return;
    }

    const totalChecks = stats.winsCount + stats.lossesCount;
    const accuracyPct =
      totalChecks > 0 ? Math.round((stats.winsCount / totalChecks) * 100) : 0;

    const sortedTimeline = [...stats.timeline].sort((a, b) => a.ts - b.ts);
    let bestStreak = 0;
    let runningStreak = 0;
    for (const item of sortedTimeline) {
      if (item.won) {
        runningStreak += 1;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
    }
    const currentStreak = runningStreak;

    entries.push({
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      favoriteTeamId: profile.favoriteTeamId || profile.favoriteTeamIds?.[0],
      badge: profile.badge,
      totalPoints,
      winsCount: stats.winsCount,
      lossesCount: stats.lossesCount,
      correctOutcomes: stats.correctOutcomes,
      correctOvers: stats.correctOvers,
      totalPredictions: stats.totalPredictions,
      settledPredictions: stats.settledPredictions,
      accuracyPct,
      currentStreak,
      bestStreak,
    });
  });

  return entries.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.winsCount !== a.winsCount) return b.winsCount - a.winsCount;
    if (a.lossesCount !== b.lossesCount) return a.lossesCount - b.lossesCount;
    if ((b.accuracyPct ?? 0) !== (a.accuracyPct ?? 0)) {
      return (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0);
    }
    if (b.totalPredictions !== a.totalPredictions) {
      return b.totalPredictions - a.totalPredictions;
    }
    return a.username.localeCompare(b.username);
  });
}
