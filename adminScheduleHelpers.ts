import {
  CategoryNode,
  MatchItem,
  MatchStatus,
  Team,
} from '../types/dzsport';
import {
  isFinishedMatchStatus,
  isLiveMatchStatus,
  normalizeArabicText,
} from './standingsEngine';

export interface RoundRobinGeneratorConfig {
  node: CategoryNode;
  teams: Team[];
  season: string;
  doubleLeg: boolean;
  startDate: string;
  intervalDays: number;
  defaultTime: string;
  startRoundNumber?: number;
  splitWeekendDays?: boolean;
  existingMatches?: MatchItem[];
  skipDuplicateRounds?: boolean;
}

export interface RoundRobinGenerationResult {
  created: MatchItem[];
  totalRounds: number;
  skippedRoundsCount: number;
  groupBreakdown: Array<{ groupLabel: string; rounds: number; matches: number }>;
}

const formatIsoDateOffset = (baseIso: string, offsetDays: number): string => {
  const clean = (baseIso || '').trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(clean)
    ? new Date(`${clean}T12:00:00Z`)
    : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  parsed.setUTCDate(parsed.getUTCDate() + offsetDays);
  return parsed.toISOString().slice(0, 10);
};

const buildBergerLegPairs = (teamIds: string[]): [string, string][][] => {
  const list = [...teamIds];
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push('__BYE__');
  const n = list.length;
  const half = n / 2;
  const roundsPerLeg = n - 1;
  const rotating = list.slice(1);
  const fixed = list[0];

  const firstLeg: [string, string][][] = [];
  for (let r = 0; r < roundsPerLeg; r++) {
    const arr = [fixed, ...rotating];
    const pairs: [string, string][] = [];
    for (let i = 0; i < half; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      if (t1 === '__BYE__' || t2 === '__BYE__') continue;
      pairs.push(r % 2 === 0 && i === 0 ? [t1, t2] : i % 2 === 0 ? [t1, t2] : [t2, t1]);
    }
    firstLeg.push(pairs);
    rotating.unshift(rotating.pop()!);
  }
  return firstLeg;
};

export const generateSeasonRoundRobinMatches = (
  cfg: RoundRobinGeneratorConfig
): RoundRobinGenerationResult => {
  const {
    node,
    teams,
    season,
    doubleLeg,
    startDate,
    intervalDays,
    defaultTime,
    startRoundNumber = 1,
    splitWeekendDays = false,
    existingMatches = [],
    skipDuplicateRounds = true,
  } = cfg;

  if (teams.length < 2) {
    return { created: [], totalRounds: 0, skippedRoundsCount: 0, groupBreakdown: [] };
  }

  const safeStartRound = Math.max(1, Math.floor(startRoundNumber || 1));
  const stepDays = Math.max(1, Math.min(30, Math.floor(intervalDays || 7)));

  // Partition teams by group if groups_knockout has teamGroupMap entries
  const groupedBuckets = new Map<string, string[]>();
  if (node.competitionFormat === 'groups_knockout' && node.teamGroupMap) {
    teams.forEach((t) => {
      const lbl = (node.teamGroupMap?.[t.id] || 'A').trim().toUpperCase() || 'A';
      if (!groupedBuckets.has(lbl)) groupedBuckets.set(lbl, []);
      groupedBuckets.get(lbl)!.push(t.id);
    });
  }

  const buckets: Array<{ groupLabel?: string; teamIds: string[] }> =
    groupedBuckets.size >= 2
      ? Array.from(groupedBuckets.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([groupLabel, teamIds]) => ({ groupLabel, teamIds }))
      : [
          {
            groupLabel: node.competitionFormat === 'groups_knockout' ? 'A' : undefined,
            teamIds: teams.map((t) => t.id),
          },
        ];

  const existingRoundKeys = new Set(
    existingMatches
      .filter((m) => m.nodeId === node.id && m.season === season)
      .map((m) => `${m.round}::${m.homeTeamId}::${m.awayTeamId}`)
  );

  const created: MatchItem[] = [];
  let maxRounds = 0;
  let skippedRoundsCount = 0;
  const groupBreakdown: Array<{ groupLabel: string; rounds: number; matches: number }> = [];
  const safeSeasonKey = season.replace(/[^a-zA-Z0-9]/g, '') || 'season';
  const stamp = Date.now();

  buckets.forEach((bucket) => {
    const leg1 = buildBergerLegPairs(bucket.teamIds);
    const allLegRounds = doubleLeg
      ? [...leg1, ...leg1.map((pairs) => pairs.map(([h, a]): [string, string] => [a, h]))]
      : leg1;

    maxRounds = Math.max(maxRounds, allLegRounds.length);
    let bucketMatchCount = 0;

    allLegRounds.forEach((pairs, rIdx) => {
      const roundNum = safeStartRound + rIdx;
      const rLabel = `الجولة ${roundNum}`;
      const baseOffset = rIdx * stepDays;

      let roundSkipped = false;
      pairs.forEach(([homeTeamId, awayTeamId], mIdx) => {
        if (
          skipDuplicateRounds &&
          existingRoundKeys.has(`${rLabel}::${homeTeamId}::${awayTeamId}`)
        ) {
          roundSkipped = true;
          return;
        }
        const dayShift = splitWeekendDays && mIdx >= Math.ceil(pairs.length / 2) ? 1 : 0;
        const isoDate = formatIsoDateOffset(startDate, baseOffset + dayShift);
        created.push({
          id: `m-rr-${node.id}-${safeSeasonKey}-${bucket.groupLabel || 'g'}-${roundNum}-${mIdx}-${stamp}`,
          nodeId: node.id,
          season,
          round: rLabel,
          date: isoDate,
          time: defaultTime || '16:00',
          homeTeamId,
          awayTeamId,
          homeScore: null,
          awayScore: null,
          status: 'scheduled',
          isCupMatch: node.kind === 'cup',
          ...(bucket.groupLabel ? { groupLabel: bucket.groupLabel } : {}),
        });
        bucketMatchCount++;
      });
      if (roundSkipped) skippedRoundsCount++;
    });

    if (bucket.groupLabel) {
      groupBreakdown.push({
        groupLabel: bucket.groupLabel,
        rounds: allLegRounds.length,
        matches: bucketMatchCount,
      });
    }
  });

  return {
    created,
    totalRounds: maxRounds,
    skippedRoundsCount,
    groupBreakdown,
  };
};

export interface ParsedBatchMatchLine {
  rawLine: string;
  homeTeam: Team;
  awayTeam: Team;
  homeScore: number | null;
  awayScore: number | null;
  status: MatchStatus;
  date: string;
  time: string;
  round: string;
}

export interface BatchMatchParseOutput {
  matched: ParsedBatchMatchLine[];
  unmatchedLines: string[];
}

const findTeamByText = (query: string, pool: Team[]): Team | undefined => {
  const clean = query.trim();
  if (!clean) return undefined;
  const norm = normalizeArabicText(clean);
  const low = clean.toLowerCase();

  // Exact match on Arabic, Latin, or shortCode
  const exact = pool.find(
    (t) =>
      normalizeArabicText(t.nameAr) === norm ||
      t.nameLatin.trim().toLowerCase() === low ||
      t.shortCode.trim().toLowerCase() === low
  );
  if (exact) return exact;

  // Contains fallback (longest matching name wins)
  const candidates = pool
    .filter((t) => {
      const tAr = normalizeArabicText(t.nameAr);
      const tLat = t.nameLatin.trim().toLowerCase();
      return (
        (tAr.length >= 3 && (norm.includes(tAr) || tAr.includes(norm))) ||
        (tLat.length >= 3 && (low.includes(tLat) || tLat.includes(low)))
      );
    })
    .sort((a, b) => b.nameAr.length - a.nameAr.length);

  return candidates[0];
};

export const parseBatchMatchLines = (
  text: string,
  divisionTeams: Team[],
  defaults: { date: string; time: string; round: string }
): BatchMatchParseOutput => {
  const lines = text
    .split('\n')
    .map((l) => l.trim().replace(/^\s*\d+\s*[-.)\]]*\s+/, '').trim())
    .filter(Boolean);

  const matched: ParsedBatchMatchLine[] = [];
  const unmatchedLines: string[] = [];

  for (const rawLine of lines) {
    // Extract optional pipe metadata: "TeamA 2-1 TeamB | 17:00 | 2026-10-15 | الجولة 3"
    const segments = rawLine.split('|').map((s) => s.trim());
    const mainPart = segments[0] || '';
    let lineTime = defaults.time || '16:00';
    let lineDate = defaults.date || new Date().toISOString().slice(0, 10);
    let lineRound = defaults.round || 'الجولة 1';

    for (const seg of segments.slice(1)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(seg)) lineDate = seg;
      else if (/^\d{1,2}:\d{2}$/.test(seg)) lineTime = seg.padStart(5, '0');
      else if (seg.length > 0) lineRound = seg;
    }

    // Check score-embedded format: "TeamA 2 - 1 TeamB" or "TeamA 2:1 TeamB"
    const scoreEmbedded = mainPart.match(/^(.+?)\s+(\d+)\s*[-:]\s*(\d+)\s+(.+)$/);
    if (scoreEmbedded) {
      const left = findTeamByText(scoreEmbedded[1], divisionTeams);
      const right = findTeamByText(scoreEmbedded[4], divisionTeams);
      if (left && right && left.id !== right.id) {
        matched.push({
          rawLine,
          homeTeam: left,
          awayTeam: right,
          homeScore: Number(scoreEmbedded[2]),
          awayScore: Number(scoreEmbedded[3]),
          status: 'finished',
          date: lineDate,
          time: lineTime,
          round: lineRound,
        });
        continue;
      }
    }

    // Check separator format without score or trailing score: "TeamA vs TeamB" / "TeamA - TeamB" / "TeamA ضد TeamB"
    const sepMatch = mainPart.match(/^(.+?)\s+(?:vs\.?|ضد|×|—|–|-|:)\s+(.+?)$/i);
    if (sepMatch) {
      let leftText = sepMatch[1].trim();
      let rightText = sepMatch[2].trim();
      let parsedHomeScore: number | null = null;
      let parsedAwayScore: number | null = null;

      // Trailing score: "TeamA - TeamB 2-0" or "TeamA - TeamB 2:0"
      const trailingScore = rightText.match(/^(.+?)\s+(\d+)\s*[-:]\s*(\d+)$/);
      if (trailingScore) {
        rightText = trailingScore[1].trim();
        parsedHomeScore = Number(trailingScore[2]);
        parsedAwayScore = Number(trailingScore[3]);
      }

      const left = findTeamByText(leftText, divisionTeams);
      const right = findTeamByText(rightText, divisionTeams);
      if (left && right && left.id !== right.id) {
        matched.push({
          rawLine,
          homeTeam: left,
          awayTeam: right,
          homeScore: parsedHomeScore,
          awayScore: parsedAwayScore,
          status: parsedHomeScore !== null && parsedAwayScore !== null ? 'finished' : 'scheduled',
          date: lineDate,
          time: lineTime,
          round: lineRound,
        });
        continue;
      }
    }

    unmatchedLines.push(rawLine);
  }

  return { matched, unmatchedLines };
};

export const shiftRoundMatchDates = (
  matches: MatchItem[],
  nodeId: string,
  season: string,
  roundName: string,
  deltaDays: number
): { nextMatches: MatchItem[]; updatedBatch: MatchItem[] } => {
  const updatedBatch: MatchItem[] = [];
  const nextMatches = matches.map((m) => {
    if (
      m.nodeId !== nodeId ||
      (season && m.season !== season) ||
      (roundName && roundName !== 'ALL' && m.round !== roundName) ||
      m.status === 'finished'
    ) {
      return m;
    }
    const nextDate = formatIsoDateOffset(m.date, deltaDays);
    if (nextDate === m.date) return m;
    const updated = { ...m, date: nextDate };
    updatedBatch.push(updated);
    return updated;
  });
  return { nextMatches, updatedBatch };
};

const TEAM_PALETTE = [
  '#066839',
  '#B91C1C',
  '#1D4ED8',
  '#B45309',
  '#6D28D9',
  '#0F766E',
  '#BE123C',
  '#0369A1',
  '#374151',
  '#047857',
];

export const pickDiverseTeamColor = (index: number): string =>
  TEAM_PALETTE[Math.abs(index) % TEAM_PALETTE.length];

export const buildShortCode = (latinOrAr: string, index = 0): string => {
  const clean = latinOrAr
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase();
  if (clean.length >= 2) return clean;
  return `T${String(index + 1).padStart(2, '0')}`;
};

export const computeRoundByeTeams = (
  allTeamIds: string[],
  pairedPairs: Array<{ homeTeamId?: string; awayTeamId?: string }>
): string[] => {
  if (allTeamIds.length < 3 || allTeamIds.length % 2 === 0) return [];
  const playing = new Set<string>();
  for (const p of pairedPairs) {
    if (p.homeTeamId) playing.add(p.homeTeamId);
    if (p.awayTeamId) playing.add(p.awayTeamId);
  }
  if (playing.size === 0) return [];
  return allTeamIds.filter((id) => !playing.has(id));
};

export const reorderScheduleSlot = <T,>(
  items: T[],
  fromIndex: number,
  toIndex: number
): T[] => {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
};

export interface ScheduleCompletionStats {
  totalScheduled: number;
  finished: number;
  live: number;
  postponed: number;
  pending: number;
  expectedTotalMatches: number;
  completionPct: number;
  scheduleCoveragePct: number;
  isLocked: boolean;
}

export const computeScheduleCompletionStats = (
  node: CategoryNode | undefined | null,
  season: string,
  teams: Team[],
  matches: MatchItem[]
): ScheduleCompletionStats => {
  if (!node) {
    return {
      totalScheduled: 0,
      finished: 0,
      live: 0,
      postponed: 0,
      pending: 0,
      expectedTotalMatches: 0,
      completionPct: 0,
      scheduleCoveragePct: 0,
      isLocked: false,
    };
  }

  const seasonMatches = matches.filter(
    (m) =>
      m.nodeId === node.id &&
      (m.season === season || (!m.season && season === node.season))
  );
  const finished = seasonMatches.filter((m) => isFinishedMatchStatus(m.status)).length;
  const live = seasonMatches.filter((m) => isLiveMatchStatus(m.status)).length;
  const postponed = seasonMatches.filter((m) => m.status === 'postponed').length;
  const totalScheduled = seasonMatches.length;
  const pending = Math.max(0, totalScheduled - finished);

  const nodeTeamsCount = Math.max(
    node.teamCount || 0,
    teams.filter((t) => t.nodeIds.includes(node.id)).length
  );
  const expectedTotalMatches =
    node.kind === 'league' &&
    node.competitionFormat !== 'groups_knockout' &&
    nodeTeamsCount >= 2
      ? nodeTeamsCount * (nodeTeamsCount - 1)
      : totalScheduled;

  const completionPct =
    totalScheduled > 0 ? Math.min(100, Math.round((finished / totalScheduled) * 100)) : 0;
  const scheduleCoveragePct =
    expectedTotalMatches > 0
      ? Math.min(100, Math.round((totalScheduled / expectedTotalMatches) * 100))
      : totalScheduled > 0
      ? 100
      : 0;
  const isLocked = Boolean(node.scheduleLockedSeasons?.includes(season));

  return {
    totalScheduled,
    finished,
    live,
    postponed,
    pending,
    expectedTotalMatches,
    completionPct,
    scheduleCoveragePct,
    isLocked,
  };
};
