import { MatchEvent, MatchItem } from '../types/dzsport';

export interface PitchPlayerSlot {
  name: string;
  number?: number;
  position?: string;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  subbedOut: boolean;
}

export interface PitchFormationLines {
  formationLabel: string;
  lines: PitchPlayerSlot[][]; // index 0 = GK, index 1.. = defenders, midfielders, forwards
}

export interface MomentumBucket {
  label: string;
  startMin: number;
  endMin: number;
  homePressure: number;
  awayPressure: number;
  homeGoals: number;
  awayGoals: number;
}

export interface PerformerImpact {
  player: string;
  side: 'home' | 'away';
  goals: number;
  points: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  impactScore: number;
}

export const parseFormationCounts = (
  formation: string | undefined,
  totalStarters: number
): number[] => {
  const safeTotal = Math.max(1, totalStarters);
  if (formation) {
    const parts = formation
      .trim()
      .split(/[-–.\s]+/)
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 6);
    const sum = parts.reduce((acc, v) => acc + v, 0);
    if (parts.length >= 2 && sum === safeTotal - 1) {
      return [1, ...parts];
    }
    if (parts.length >= 3 && sum === safeTotal) {
      return parts;
    }
  }
  if (safeTotal === 11) return [1, 4, 3, 3];
  if (safeTotal === 7) return [1, 2, 3, 1];
  if (safeTotal === 5) return [1, 2, 1, 1];
  if (safeTotal <= 4) return [1, safeTotal - 1].filter((x) => x > 0);
  const outfield = safeTotal - 1;
  const def = Math.max(1, Math.round(outfield * 0.4));
  const mid = Math.max(1, Math.round(outfield * 0.35));
  const att = Math.max(1, outfield - def - mid);
  return [1, def, mid, att];
};

const normPlayer = (name?: string): string =>
  (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

export const buildPitchFormationLines = (
  match: MatchItem,
  side: 'home' | 'away'
): PitchFormationLines | null => {
  const details = side === 'home' ? match.lineupHomeDetails : match.lineupAwayDetails;
  const names = side === 'home' ? match.lineupHome : match.lineupAway;
  const formation = side === 'home' ? match.formationHome : match.formationAway;

  const rawList: Array<{ name: string; number?: number; position?: string }> =
    details && details.length > 0
      ? details.map((p) => ({
          name: p.nameAr || p.nameLatin || '',
          number: p.number,
          position: p.position,
        }))
      : (names || []).map((name) => ({ name }));

  if (rawList.length < 7) return null;
  const starters = rawList.slice(0, 11);
  const events = (match.events || []).filter((e) => e.side === side);

  const enriched: PitchPlayerSlot[] = starters.map((p) => {
    const key = normPlayer(p.name);
    let goals = 0;
    let assists = 0;
    let yellowCards = 0;
    let redCards = 0;
    let subbedOut = false;

    for (const ev of events) {
      const pKeys = [normPlayer(ev.playerAr), normPlayer(ev.playerLatin)].filter(Boolean);
      const aKeys = [normPlayer(ev.assistAr), normPlayer(ev.assistLatin)].filter(Boolean);
      if (pKeys.some((pKey) => pKey === key || pKey.includes(key) || key.includes(pKey))) {
        if (ev.type === 'goal' || ev.type === 'penalty_goal') goals++;
        else if (ev.type === 'yellow') yellowCards++;
        else if (ev.type === 'red') redCards++;
        else if (ev.type === 'sub') subbedOut = true;
      }
      if (
        aKeys.some((aKey) => aKey === key || aKey.includes(key) || key.includes(aKey)) &&
        (ev.type === 'goal' || ev.type === 'penalty_goal')
      ) {
        assists++;
      }
    }

    return {
      name: p.name,
      number: p.number,
      position: p.position,
      goals,
      assists,
      yellowCards,
      redCards,
      subbedOut,
    };
  });

  const counts = parseFormationCounts(formation, enriched.length);
  const lines: PitchPlayerSlot[][] = [];
  let cursor = 0;
  for (const count of counts) {
    lines.push(enriched.slice(cursor, cursor + count));
    cursor += count;
  }
  if (cursor < enriched.length && lines.length > 0) {
    lines[lines.length - 1].push(...enriched.slice(cursor));
  }

  return {
    formationLabel: formation || counts.slice(1).join('-'),
    lines,
  };
};

export const computeDeterministicMomentum = (
  events: MatchEvent[] | undefined
): MomentumBucket[] => {
  const buckets: MomentumBucket[] = [
    { label: "1-15'", startMin: 1, endMin: 15, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
    { label: "16-30'", startMin: 16, endMin: 30, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
    { label: "31-45'", startMin: 31, endMin: 45, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
    { label: "46-60'", startMin: 46, endMin: 60, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
    { label: "61-75'", startMin: 61, endMin: 75, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
    { label: "76-90+'", startMin: 76, endMin: 130, homePressure: 0, awayPressure: 0, homeGoals: 0, awayGoals: 0 },
  ];

  for (const ev of events || []) {
    const parsedMin = Number.parseInt(String(ev.minute || '').trim(), 10);
    const min = Math.max(1, Number.isFinite(parsedMin) ? parsedMin : 1);
    const bucket = buckets.find((b) => min >= b.startMin && min <= b.endMin) || buckets[buckets.length - 1];
    const isGoal = ev.type === 'goal' || ev.type === 'penalty_goal';
    const isOwnGoal = ev.type === 'own_goal';

    if (isGoal) {
      if (ev.side === 'home') {
        bucket.homePressure += 3.5;
        bucket.homeGoals += 1;
      } else {
        bucket.awayPressure += 3.5;
        bucket.awayGoals += 1;
      }
    } else if (ev.type === 'point') {
      if (ev.side === 'home') {
        bucket.homePressure += 2;
      } else {
        bucket.awayPressure += 2;
      }
    } else if (isOwnGoal) {
      if (ev.side === 'home') {
        bucket.awayPressure += 2.5;
        bucket.awayGoals += 1;
      } else {
        bucket.homePressure += 2.5;
        bucket.homeGoals += 1;
      }
    } else if (ev.type === 'red') {
      // Opponent gains tactical pressure after red card
      if (ev.side === 'home') bucket.awayPressure += 2;
      else bucket.homePressure += 2;
    } else if (ev.type === 'yellow') {
      if (ev.side === 'home') bucket.awayPressure += 0.8;
      else bucket.homePressure += 0.8;
    } else if (ev.type === 'sub') {
      if (ev.side === 'home') bucket.homePressure += 0.6;
      else bucket.awayPressure += 0.6;
    }
  }

  return buckets;
};

export const computeTopMatchPerformers = (
  events: MatchEvent[] | undefined,
  limitCount = 4
): PerformerImpact[] => {
  const map = new Map<string, PerformerImpact>();
  const ensure = (player: string, side: 'home' | 'away') => {
    const clean = player.trim();
    const key = `${side}::${clean.toLowerCase()}`;
    if (!map.has(key)) {
      map.set(key, {
        player: clean,
        side,
        goals: 0,
        points: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        impactScore: 0,
      });
    }
    return map.get(key)!;
  };

  for (const ev of events || []) {
    const playerName = (ev.playerAr || ev.playerLatin || '').trim();
    if (!playerName) continue;
    const assistName = (ev.assistAr || ev.assistLatin || '').trim();
    if (ev.type === 'goal' || ev.type === 'penalty_goal') {
      const p = ensure(playerName, ev.side);
      p.goals += 1;
      p.impactScore += 3;
      if (assistName) {
        const a = ensure(assistName, ev.side);
        a.assists += 1;
        a.impactScore += 2;
      }
    } else if (ev.type === 'point') {
      const p = ensure(playerName, ev.side);
      p.points += 1;
      p.impactScore += 2;
      if (assistName) {
        const a = ensure(assistName, ev.side);
        a.assists += 1;
        a.impactScore += 1.5;
      }
    } else if (ev.type === 'yellow') {
      const p = ensure(playerName, ev.side);
      p.yellowCards += 1;
      p.impactScore -= 0.4;
    } else if (ev.type === 'red') {
      const p = ensure(playerName, ev.side);
      p.redCards += 1;
      p.impactScore -= 1.5;
    }
  }

  return Array.from(map.values())
    .filter((p) => p.goals > 0 || p.points > 0 || p.assists > 0)
    .sort((a, b) => b.impactScore - a.impactScore || b.goals - a.goals || b.points - a.points || b.assists - a.assists)
    .slice(0, limitCount);
};
