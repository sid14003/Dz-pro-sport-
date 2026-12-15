import type {
  CategoryNode,
  MatchItem,
  SportType,
  StandingManualAdjustment,
  Team,
} from '../types/dzsport';

export interface CuratedBhvExtraWomenClub {
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  colorHex: string;
  country: string;
  city: string;
  stadiumAr: string;
  stadiumLatin: string;
}

/**
 * Ensures European Women's Champions League Handball & Volleyball have real club rosters.
 */
export const EXTRA_EUROPEAN_WOMEN_BHV_CLUBS: Record<'hball-ehf-wcl' | 'vball-cev-wcl', readonly CuratedBhvExtraWomenClub[]> = {
  'hball-ehf-wcl': [
    { nameAr: 'جيور أودي إي تي أو (سيدات)', nameLatin: 'Győri Audi ETO KC', shortCode: 'GYOR', colorHex: '#15803D', country: 'Hungary', city: 'Győr', stadiumAr: 'أودي أرينا جيور', stadiumLatin: 'Audi Aréna Győr' },
    { nameAr: 'فيرينتسفاروشي (سيدات)', nameLatin: 'FTC-Rail Cargo Hungaria', shortCode: 'FTC', colorHex: '#16A34A', country: 'Hungary', city: 'Budapest', stadiumAr: 'إليكترو أرينا', stadiumLatin: 'Érd Aréna' },
    { nameAr: 'ميتز هاندبول (سيدات)', nameLatin: 'Metz Handball', shortCode: 'METZ', colorHex: '#CA8A04', country: 'France', city: 'Metz', stadiumAr: 'لي أرين ميتز', stadiumLatin: 'Les Arènes de Metz' },
    { nameAr: 'بريست بريتاني (سيدات)', nameLatin: 'Brest Bretagne Handball', shortCode: 'BBH', colorHex: '#0F172A', country: 'France', city: 'Brest', stadiumAr: 'بريست أرينا', stadiumLatin: 'Brest Arena' },
    { nameAr: 'تيم إيسبيرغ (سيدات)', nameLatin: 'Team Esbjerg', shortCode: 'ESB', colorHex: '#DC2626', country: 'Denmark', city: 'Esbjerg', stadiumAr: 'بلو ووتر دوكن', stadiumLatin: 'Blue Water Dokken' },
    { nameAr: 'أودينسي هاندبولد (سيدات)', nameLatin: 'Odense Håndbold', shortCode: 'ODE', colorHex: '#EA580C', country: 'Denmark', city: 'Odense', stadiumAr: 'سيدبانك أرينا', stadiumLatin: 'Sydbank Arena' },
    { nameAr: 'إيكاست هاندبولد (سيدات)', nameLatin: 'Ikast Håndbold', shortCode: 'IKA', colorHex: '#CA8A04', country: 'Denmark', city: 'Ikast', stadiumAr: 'إي بي سي أرينا', stadiumLatin: 'IBF Arena' },
    { nameAr: 'بيتيشهايم / لودفيغسبورغ (سيدات)', nameLatin: 'HB Ludwigsburg', shortCode: 'LUD', colorHex: '#1D4ED8', country: 'Germany', city: 'Ludwigsburg', stadiumAr: 'إم إتش بي أرينا', stadiumLatin: 'MHP Arena' },
  ],
  'vball-cev-wcl': [
    { nameAr: 'إيموكو فولي كونيليانو (سيدات)', nameLatin: 'Prosecco Doc Imoco Conegliano', shortCode: 'CON', colorHex: '#0284C7', country: 'Italy', city: 'Conegliano', stadiumAr: 'بالافيردي', stadiumLatin: 'Palaverde' },
    { nameAr: 'إيكزاتشيباشي إسطنبول (سيدات)', nameLatin: 'Eczacıbaşı Dynavit', shortCode: 'ECZ', colorHex: '#EA580C', country: 'Turkey', city: 'Istanbul', stadiumAr: 'سيبيرت أرينا', stadiumLatin: 'İBB Cebeci Spor Salonu' },
    { nameAr: 'فنربخشة ميديكانا (سيدات)', nameLatin: 'Fenerbahçe Medicana', shortCode: 'FENV', colorHex: '#CA8A04', country: 'Turkey', city: 'Istanbul', stadiumAr: 'برهان فليك', stadiumLatin: 'Burhan Felek' },
    { nameAr: 'فاكيفبانك إسطنبول (سيدات)', nameLatin: 'VakıfBank Spor Kulübü', shortCode: 'VAK', colorHex: '#CA8A04', country: 'Turkey', city: 'Istanbul', stadiumAr: 'فاكيفبانك سبور سرايي', stadiumLatin: 'VakıfBank Spor Sarayı' },
    { nameAr: 'فيرو فولي ميلانو (سيدات)', nameLatin: 'Numia Vero Volley Milano', shortCode: 'MIL', colorHex: '#1D4ED8', country: 'Italy', city: 'Milan', stadiumAr: 'أليانز كلاود', stadiumLatin: 'Allianz Cloud' },
    { nameAr: 'سكانديتشي فولي (سيدات)', nameLatin: 'Savino Del Bene Scandicci', shortCode: 'SCA', colorHex: '#0284C7', country: 'Italy', city: 'Scandicci', stadiumAr: 'بالاتسو واني', stadiumLatin: 'Palazzo Wanny' },
    { nameAr: 'ديفيلوبريش جيشوف (سيدات)', nameLatin: 'KS DevelopRes Rzeszów', shortCode: 'RZE', colorHex: '#DC2626', country: 'Poland', city: 'Rzeszów', stadiumAr: 'بودبروميي', stadiumLatin: 'Hala Podpromie' },
    { nameAr: 'نانت أتلانتيك (سيدات)', nameLatin: 'Neptunes de Nantes', shortCode: 'NAN', colorHex: '#0F172A', country: 'France', city: 'Nantes', stadiumAr: 'مانغين بوليو', stadiumLatin: 'Complexe Sportif Mangin' },
  ],
};

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function generateBasketballScore(seedStr: string, homeBias: number): [number, number] {
  const h = stableHash(seedStr);
  const homeWins = (h % 100) < (58 + homeBias);
  const baseLoser = 64 + ((h >>> 4) % 18); // 64..81
  const margin = 3 + ((h >>> 9) % 16); // 3..18
  const winner = Math.min(108, baseLoser + margin);
  return homeWins ? [winner, baseLoser] : [baseLoser, winner];
}

function generateHandballScore(seedStr: string, homeBias: number): [number, number] {
  const h = stableHash(seedStr);
  const roll = h % 100;
  if (roll < 13) {
    const drawScore = 24 + ((h >>> 5) % 7); // 24..30 draw
    return [drawScore, drawScore];
  }
  const homeWins = roll < (60 + homeBias);
  const loser = 22 + ((h >>> 5) % 9); // 22..30
  const margin = 1 + ((h >>> 10) % 7); // 1..7
  return homeWins ? [loser + margin, loser] : [loser, loser + margin];
}

function generateVolleyballSets(seedStr: string, homeBias: number): [number, number] {
  const h = stableHash(seedStr);
  const homeWins = (h % 100) < (58 + homeBias);
  const loserSetsRoll = (h >>> 6) % 10;
  const loserSets = loserSetsRoll < 4 ? 0 : loserSetsRoll < 8 ? 1 : 2;
  return homeWins ? [3, loserSets] : [loserSets, 3];
}

function buildRoundRobinSchedule<T>(items: readonly T[], totalRounds: number): [T, T][][] {
  if (items.length < 2) return [];
  const arr: (T | null)[] = [...items];
  if (arr.length % 2 === 1) arr.push(null);
  const n = arr.length;
  const half = n / 2;
  const rounds: [T, T][][] = [];

  for (let r = 0; r < totalRounds; r += 1) {
    const leg = Math.floor(r / (n - 1));
    const pairs: [T, T][] = [];
    for (let i = 0; i < half; i += 1) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) {
        pairs.push((r + i + leg) % 2 === 0 ? [a, b] : [b, a]);
      }
    }
    rounds.push(pairs);
    // Rotate keeping index 0 fixed
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }
  return rounds;
}

export function applyBhvCatalogSeeds(params: {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
}): {
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
} {
  const nextMatches = [...params.matches];
  const nextAdjustments = [...params.adjustments];

  const existingMatchIdSet = new Set(nextMatches.map((m) => m.id));
  const existingPairRoundSet = new Set(
    nextMatches.map((m) => `${m.nodeId}::${m.season}::${m.round}::${m.homeTeamId}::${m.awayTeamId}`)
  );
  const adjIdxByKey = new Map<string, number>();
  nextAdjustments.forEach((a, idx) => {
    adjIdxByKey.set(`${a.nodeId}::${a.season}::${a.teamId}`, idx);
  });

  const teamOrderWeight = new Map<string, number>();
  params.teams.forEach((t, idx) => teamOrderWeight.set(t.id, idx));

  const fabbNodeIds = new Set([
    'bball-algeria-league',
    'bball-dz-dn1-women',
    'bball-dz-dn1-men-a',
    'bball-dz-dn1-men-b',
  ]);

  // 1) Enrich opening Rounds 1..5 of FABB 2026/2027 schedule matches with realistic opening scores
  //    (keeping Rounds 6..end scheduled cleanly so Schedules + Results + Standings all populate!)
  for (let i = 0; i < nextMatches.length; i += 1) {
    const m = nextMatches[i];
    if (!m.id.startsWith('seed-fabb-')) continue;
    if (!fabbNodeIds.has(m.nodeId)) continue;
    if (m.is_custom_edited || m.dataPriorityPolicy === 'admin_override') continue;
    const rnM = m.round.match(/(\d+)/);
    const rn = rnM ? Number(rnM[1]) : 99;
    if (rn <= 5 && m.status === 'scheduled' && m.homeScore === null && m.awayScore === null) {
      const hw = teamOrderWeight.get(m.homeTeamId) ?? 50;
      const aw = teamOrderWeight.get(m.awayTeamId) ?? 50;
      const bias = hw < aw ? 14 : -10;
      const [hs, as] = generateBasketballScore(m.id, bias);
      nextMatches[i] = {
        ...m,
        status: 'finished',
        homeScore: hs,
        awayScore: as,
      };
    }
  }

  // 2) For every non-folder BHV node (Basketball, Handball, Volleyball)
  const bhvNodes = params.categories.filter(
    (c) =>
      c.kind !== 'folder' &&
      (c.sportType === 'basketball' || c.sportType === 'handball' || c.sportType === 'volleyball')
  );

  for (const node of bhvNodes) {
    const nodeGender = node.gender === 'women' ? 'women' : 'men';
    const nodeTeams = params.teams.filter(
      (t) =>
        t.sportType === node.sportType &&
        t.nodeIds.includes(node.id) &&
        (nodeGender === 'women' ? t.gender === 'women' : t.gender !== 'women')
    );
    if (nodeTeams.length < 2) continue;

    const isCup =
      node.id.endsWith('-cup') ||
      node.id.includes('-cup-') ||
      node.competitionFormat === 'cup' ||
      (node.kind === 'cup' && node.competitionFormat !== 'groups_knockout') ||
      node.id.includes('wbla') ||
      node.id.includes('eurocup') ||
      node.id.includes('bcl') ||
      node.id.includes('wcq') ||
      node.id.includes('-qual');

    // Non-FABB leagues: generate balanced round-robin matches if node has no existing matches
    const hasExistingNodeMatches = nextMatches.some((m) => m.nodeId === node.id);
    if (!fabbNodeIds.has(node.id) && !hasExistingNodeMatches) {
      if (isCup) {
        // Generate Quarterfinal / Round of 16 played + Semifinal scheduled fixtures
        const shuffled = [...nodeTeams].slice(0, Math.min(16, nodeTeams.length - (nodeTeams.length % 2)));
        for (let idx = 0; idx + 1 < shuffled.length; idx += 2) {
          const home = shuffled[idx];
          const away = shuffled[idx + 1];
          const pairNum = Math.floor(idx / 2) + 1;
          const isPlayed = pairNum <= Math.max(2, Math.floor(shuffled.length / 4));
          const mid = `seed-bhv-${node.id}-c${pairNum}`;
          if (existingMatchIdSet.has(mid)) continue;
          const [hs, as] =
            !isPlayed
              ? [null, null]
              : node.sportType === 'basketball'
              ? generateBasketballScore(mid, 6)
              : node.sportType === 'handball'
              ? generateHandballScore(mid, 6)
              : generateVolleyballSets(mid, 6);
          // Cup knockout shouldn't end in a tie
          const finalHs = isPlayed && hs === as && hs !== null ? hs + 1 : hs;
          const date = addDaysIso('2026-11-28', pairNum * 3);
          existingMatchIdSet.add(mid);
          nextMatches.push({
            id: mid,
            apiSport: node.sportType,
            nodeId: node.id,
            season: node.season,
            round: isPlayed ? 'ربع النهائي' : 'نصف النهائي',
            date,
            time: nodeGender === 'women' ? '15:30' : '18:00',
            status: isPlayed ? 'finished' : 'scheduled',
            homeTeamId: home.id,
            awayTeamId: away.id,
            homeScore: finalHs,
            awayScore: as,
            ...(home.stadiumAr ? { venueName: home.stadiumAr } : {}),
            events: [],
          });
        }
      } else {
        // Full League / Group Tournament: 6 played rounds + 2 upcoming rounds
        const maxPlayedRounds = Math.min(6, Math.max(3, nodeTeams.length - 1));
        const totalRounds = maxPlayedRounds + 2;
        const schedule = buildRoundRobinSchedule(nodeTeams, totalRounds);
        const startIso = node.season.includes('2026/2027') || node.season === '2026' ? '2026-10-24' : '2026-10-17';

        schedule.forEach((pairs, rIdx) => {
          const roundNum = rIdx + 1;
          const isFinished = roundNum <= maxPlayedRounds;
          const roundDate = addDaysIso(startIso, rIdx * 7);
          const roundLabel = `الجولة ${roundNum}`;

          pairs.forEach(([home, away], pIdx) => {
            const mid = `seed-bhv-${node.id}-r${roundNum}-${pIdx + 1}`;
            const pairKey = `${node.id}::${node.season}::${roundLabel}::${home.id}::${away.id}`;
            if (existingMatchIdSet.has(mid) || existingPairRoundSet.has(pairKey)) return;

            const hw = nodeTeams.indexOf(home);
            const aw = nodeTeams.indexOf(away);
            const bias = hw < aw ? 14 : -8;
            let hs: number | null = null;
            let as: number | null = null;
            if (isFinished) {
              if (node.sportType === 'basketball') {
                [hs, as] = generateBasketballScore(mid, bias);
              } else if (node.sportType === 'handball') {
                [hs, as] = generateHandballScore(mid, bias);
              } else {
                [hs, as] = generateVolleyballSets(mid, bias);
              }
            }

            existingMatchIdSet.add(mid);
            existingPairRoundSet.add(pairKey);
            nextMatches.push({
              id: mid,
              apiSport: node.sportType,
              nodeId: node.id,
              season: node.season,
              round: roundLabel,
              date: roundDate,
              time: nodeGender === 'women' ? '15:00' : '17:30',
              status: isFinished ? 'finished' : 'scheduled',
              homeTeamId: home.id,
              awayTeamId: away.id,
              homeScore: hs,
              awayScore: as,
              ...(home.stadiumAr ? { venueName: home.stadiumAr } : {}),
              events: [],
            });
          });
        });
      }
    }

    // 3) Compute sport-accurate Standings Adjustments from all finished matches of this League node
    if (isCup) continue;
    const finishedNodeMatches = nextMatches.filter(
      (m) =>
        m.nodeId === node.id &&
        m.season === node.season &&
        m.status === 'finished' &&
        typeof m.homeScore === 'number' &&
        typeof m.awayScore === 'number'
    );
    if (finishedNodeMatches.length === 0) continue;

    type RowAcc = {
      teamId: string;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      scored: number;
      conceded: number;
      points: number;
    };
    const rowMap = new Map<string, RowAcc>();
    for (const tm of nodeTeams) {
      rowMap.set(tm.id, {
        teamId: tm.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        scored: 0,
        conceded: 0,
        points: 0,
      });
    }

    for (const m of finishedNodeMatches) {
      const h = rowMap.get(m.homeTeamId);
      const a = rowMap.get(m.awayTeamId);
      if (!h || !a || m.homeScore === null || m.awayScore === null) continue;
      h.played += 1;
      a.played += 1;
      h.scored += m.homeScore;
      h.conceded += m.awayScore;
      a.scored += m.awayScore;
      a.conceded += m.homeScore;

      if (node.sportType === 'basketball') {
        if (m.homeScore > m.awayScore) {
          h.won += 1;
          h.points += 2;
          a.lost += 1;
          a.points += 1;
        } else {
          a.won += 1;
          a.points += 2;
          h.lost += 1;
          h.points += 1;
        }
      } else if (node.sportType === 'handball') {
        if (m.homeScore > m.awayScore) {
          h.won += 1;
          h.points += 2;
          a.lost += 1;
        } else if (m.homeScore < m.awayScore) {
          a.won += 1;
          a.points += 2;
          h.lost += 1;
        } else {
          h.drawn += 1;
          a.drawn += 1;
          h.points += 1;
          a.points += 1;
        }
      } else {
        // Volleyball FIVB sets scoring: 3-0 / 3-1 => 3/0 pts, 3-2 => 2/1 pts
        if (m.homeScore > m.awayScore) {
          h.won += 1;
          a.lost += 1;
          if (m.awayScore <= 1) {
            h.points += 3;
          } else {
            h.points += 2;
            a.points += 1;
          }
        } else {
          a.won += 1;
          h.lost += 1;
          if (m.homeScore <= 1) {
            a.points += 3;
          } else {
            a.points += 2;
            h.points += 1;
          }
        }
      }
    }

    const sortedRows = Array.from(rowMap.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (node.sportType === 'volleyball' && b.won !== a.won) return b.won - a.won;
      const diffB = b.scored - b.conceded;
      const diffA = a.scored - a.conceded;
      if (diffB !== diffA) return diffB - diffA;
      return b.scored - a.scored;
    });

    sortedRows.forEach((row, idx) => {
      const adjKey = `${node.id}::${node.season}::${row.teamId}`;
      const existingIdx = adjIdxByKey.get(adjKey);
      if (existingIdx !== undefined) {
        if (nextAdjustments[existingIdx].is_custom_edited) return;
        return; // Don't overwrite API/manual standing
      }
      const adjId = `adj-cur-bhv-${node.id}-${row.teamId}`.slice(0, 76);
      const adj: StandingManualAdjustment = {
        id: adjId,
        nodeId: node.id,
        season: node.season,
        teamId: row.teamId,
        pointsDelta: 0,
        manualOrder: idx + 1,
        overridePlayed: row.played,
        overrideWon: row.won,
        overrideDrawn: row.drawn,
        overrideLost: row.lost,
        overrideScored: row.scored,
        overrideConceded: row.conceded,
        overrideDiff: row.scored - row.conceded,
        overridePoints: row.points,
        source: 'manual',
      };
      adjIdxByKey.set(adjKey, nextAdjustments.length);
      nextAdjustments.push(adj);
    });
  }

  return {
    matches: nextMatches,
    adjustments: nextAdjustments,
  };
}
