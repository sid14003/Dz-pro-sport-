import { extractJsonFromAiText, generateWithConfiguredAi } from '../aiProviders.ts';
import type { SportType } from '../../src/types/dzsport.ts';
import type {
  ExtractedPostResult,
  NormalizedProviderClub,
  NormalizedProviderMatch,
  NormalizedProviderStandingRow,
} from './types.ts';

function makeShortCode(name: string): string {
  const lat = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 5);
  return lat.length >= 2 ? lat : 'DZ';
}

/**
 * Deterministic Arabic/French/English sports fixture, result & standings parser
 * tailored for pasted Facebook volleyball/handball/basketball/football posts and league tables.
 */
export function parseSportsPostDeterministic(params: {
  text: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
}): ExtractedPostResult {
  const lines = params.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const matches: NormalizedProviderMatch[] = [];
  const standings: NormalizedProviderStandingRow[] = [];
  const clubsMap = new Map<string, NormalizedProviderClub>();
  const warnings: string[] = [];

  let activeRound = 1;
  let activeDate = new Date().toISOString().slice(0, 10);

  const ensureClub = (rawName: string): NormalizedProviderClub => {
    const clean = rawName.replace(/^[-–—•*\d.)\s]+/, '').trim();
    const existing = clubsMap.get(clean);
    if (existing) return existing;
    const club: NormalizedProviderClub = {
      externalId: clean,
      externalNamespace: 'post-extract',
      targetNodeId: params.targetNodeId,
      sportType: params.sportType,
      gender: params.gender,
      nameAr: clean,
      nameLatin: clean,
      shortCode: makeShortCode(clean),
    };
    clubsMap.set(clean, club);
    return club;
  };

  for (const line of lines) {
    const roundM = line.match(/(?:الجولة|الدورة|الاسبوع|الأسبوع|Journ[ée]+e|Round|Week)\s*(?:n[°º]?\s*)?(\d{1,2})/i);
    if (roundM) {
      activeRound = Number(roundM[1]);
    }
    const isoDateM = line.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (isoDateM) activeDate = isoDateM[1];
    const slashDateM = line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
    if (slashDateM) {
      activeDate = `${slashDateM[3]}-${slashDateM[2].padStart(2, '0')}-${slashDateM[1].padStart(2, '0')}`;
    }

    // 1) Try tabular standings line: Rank | Team | P | W | (D) | L | (GF | GA |) Pts
    const tabCols = line.split(/\t|\s*\|\s*|\s{2,}/).map((c) => c.trim()).filter(Boolean);
    if (tabCols.length >= 4 && /^\d{1,2}\.?$/.test(tabCols[0])) {
      const rank = Number(tabCols[0].replace('.', ''));
      const nameRaw = tabCols[1];
      const nums = tabCols.slice(2).map((c) => Number(c.replace(/[^0-9-]/g, ''))).filter((n) => Number.isFinite(n));
      if (nameRaw && nums.length >= 2 && /[a-zA-Z\u0600-\u06FF]/.test(nameRaw)) {
        const club = ensureClub(nameRaw);
        let played = 0;
        let won = 0;
        let drawn = 0;
        let lost = 0;
        let scored = 0;
        let conceded = 0;
        let points = 0;

        if (nums.length >= 7) {
          [played, won, drawn, lost, scored, conceded] = nums;
          points = nums[nums.length - 1];
        } else if (nums.length === 6) {
          [played, won, drawn, lost] = nums;
          points = nums[5];
        } else if (nums.length === 4) {
          [played, won, lost, points] = nums;
        } else {
          played = nums[0];
          points = nums[nums.length - 1];
        }

        standings.push({
          externalId: club.externalId,
          externalNamespace: 'post-extract',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          season: params.season,
          rank,
          nameAr: club.nameAr,
          nameLatin: club.nameLatin,
          shortCode: club.shortCode,
          played,
          won,
          drawn,
          lost,
          scored,
          conceded,
          diff: scored - conceded,
          points,
          pointsDelta: 0,
        });
        continue;
      }
    }

    // Strip optional set details like "(25-21, 22-25, 25-18)" before matching main score
    const strippedSets = line.replace(/\([^)]*\d+\s*[-:]\s*\d+[^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

    // 2) Match line with scores: "Team A 3 - 1 Team B" or "Team A 84 : 79 Team B"
    const scoreLineM = strippedSets.match(
      /^(.+?)\s+(\d{1,3})\s*[-–:]\s*(\d{1,3})\s+(.+?)(?:\s+(\d{1,2}:\d{2}))?$/
    );
    if (scoreLineM) {
      const home = ensureClub(scoreLineM[1]);
      const scoreA = Number(scoreLineM[2]);
      const scoreB = Number(scoreLineM[3]);
      const away = ensureClub(scoreLineM[4]);
      if (home.nameAr && away.nameAr && home.nameAr !== away.nameAr) {
        matches.push({
          externalId: `post:${params.targetNodeId}:r${activeRound}:${home.nameAr}:${away.nameAr}`,
          externalNamespace: 'post_extract',
          sourceId: 'volleyball_post',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          season: params.season,
          roundNumber: activeRound,
          roundLabelAr: `الجولة ${activeRound}`,
          date: activeDate,
          time: scoreLineM[5] || '16:00',
          status: 'finished',
          homeNameAr: home.nameAr,
          homeNameLatin: home.nameLatin,
          homeShortCode: home.shortCode,
          awayNameAr: away.nameAr,
          awayNameLatin: away.nameLatin,
          awayShortCode: away.shortCode,
          homeScore: scoreA,
          awayScore: scoreB,
        });
        continue;
      }
    }

    // 3) Scheduled fixture line: "Team A - Team B" / "Team A vs Team B" / "Team A ضد Team B"
    const vsM = strippedSets.match(/^(.+?)\s+(?:vs\.?|ضد|×|[-–—])\s+(.+?)(?:\s+(\d{1,2}:\d{2}))?$/i);
    if (vsM && !/^\d+$/.test(vsM[1].trim()) && !/^\d+$/.test(vsM[2].trim())) {
      const left = vsM[1].trim();
      const right = vsM[2].trim();
      if (left.length >= 3 && right.length >= 3 && left.length < 55 && right.length < 55) {
        const home = ensureClub(left);
        const away = ensureClub(right);
        matches.push({
          externalId: `post:${params.targetNodeId}:r${activeRound}:${home.nameAr}:${away.nameAr}`,
          externalNamespace: 'post_extract',
          sourceId: 'volleyball_post',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          season: params.season,
          roundNumber: activeRound,
          roundLabelAr: `الجولة ${activeRound}`,
          date: activeDate,
          time: vsM[3] || '16:00',
          status: 'scheduled',
          homeNameAr: home.nameAr,
          homeNameLatin: home.nameLatin,
          homeShortCode: home.shortCode,
          awayNameAr: away.nameAr,
          awayNameLatin: away.nameLatin,
          awayShortCode: away.shortCode,
          homeScore: null,
          awayScore: null,
        });
      }
    }
  }

  return {
    matches,
    standings,
    clubs: Array.from(clubsMap.values()),
    warnings,
  };
}

export async function extractSportsPostWithOptionalAi(params: {
  text: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
  useAiFallback?: boolean;
  allowedProviders?: string[];
  actorUid?: string;
}): Promise<ExtractedPostResult> {
  const deterministic = parseSportsPostDeterministic(params);
  if (deterministic.matches.length > 0 || deterministic.standings.length > 0 || !params.useAiFallback) {
    return deterministic;
  }

  try {
    const aiOut = await generateWithConfiguredAi({
      allowedProviders: params.allowedProviders,
      actorUid: params.actorUid,
      operation: 'multi-provider-post-extract',
      systemInstruction:
        'You extract Algerian and international sports fixtures, results, and standings from Arabic/French social posts into strict JSON { "matches": [{ "roundNumber": 1, "date": "YYYY-MM-DD", "time": "16:00", "home": "...", "away": "...", "homeScore": 3, "awayScore": 1 }], "standings": [{ "rank": 1, "team": "...", "played": 0, "won": 0, "drawn": 0, "lost": 0, "scored": 0, "conceded": 0, "points": 0 }] }.',
      promptText: `Sport: ${params.sportType} (${params.gender}). Extract all matches and standings from:\n${params.text.slice(0, 12000)}`,
      expectJson: true,
    });
    const parsed = extractJsonFromAiText(aiOut.text) as {
      matches?: Array<{
        roundNumber?: number;
        date?: string;
        time?: string;
        home?: string;
        away?: string;
        homeScore?: number | null;
        awayScore?: number | null;
      }>;
      standings?: Array<{
        rank?: number;
        team?: string;
        played?: number;
        won?: number;
        drawn?: number;
        lost?: number;
        scored?: number;
        conceded?: number;
        points?: number;
      }>;
    };

    const clubsMap = new Map<string, NormalizedProviderClub>();
    const matches: NormalizedProviderMatch[] = (parsed.matches || [])
      .filter((m) => m.home && m.away)
      .map((m, idx) => {
        const homeName = String(m.home).trim();
        const awayName = String(m.away).trim();
        const rd = Number(m.roundNumber) || 1;
        clubsMap.set(homeName, {
          externalId: homeName,
          externalNamespace: 'post-extract',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          nameAr: homeName,
          nameLatin: homeName,
          shortCode: makeShortCode(homeName),
        });
        clubsMap.set(awayName, {
          externalId: awayName,
          externalNamespace: 'post-extract',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          nameAr: awayName,
          nameLatin: awayName,
          shortCode: makeShortCode(awayName),
        });
        const hSc = typeof m.homeScore === 'number' ? m.homeScore : null;
        const aSc = typeof m.awayScore === 'number' ? m.awayScore : null;
        return {
          externalId: `post-ai:${params.targetNodeId}:r${rd}:${idx}:${homeName}`,
          externalNamespace: 'post_extract',
          sourceId: 'volleyball_post',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          season: params.season,
          roundNumber: rd,
          roundLabelAr: `الجولة ${rd}`,
          date: m.date || new Date().toISOString().slice(0, 10),
          time: m.time || '16:00',
          status: hSc !== null && aSc !== null ? 'finished' : 'scheduled',
          homeNameAr: homeName,
          homeNameLatin: homeName,
          homeShortCode: makeShortCode(homeName),
          awayNameAr: awayName,
          awayNameLatin: awayName,
          awayShortCode: makeShortCode(awayName),
          homeScore: hSc,
          awayScore: aSc,
        };
      });

    const standings: NormalizedProviderStandingRow[] = (parsed.standings || [])
      .filter((s) => s.team)
      .map((s, idx) => {
        const tName = String(s.team).trim();
        const scored = Number(s.scored) || 0;
        const conceded = Number(s.conceded) || 0;
        return {
          externalId: tName,
          externalNamespace: 'post-extract',
          targetNodeId: params.targetNodeId,
          sportType: params.sportType,
          gender: params.gender,
          season: params.season,
          rank: Number(s.rank) || idx + 1,
          nameAr: tName,
          nameLatin: tName,
          shortCode: makeShortCode(tName),
          played: Number(s.played) || 0,
          won: Number(s.won) || 0,
          drawn: Number(s.drawn) || 0,
          lost: Number(s.lost) || 0,
          scored,
          conceded,
          diff: scored - conceded,
          points: Number(s.points) || 0,
          pointsDelta: 0,
        };
      });

    return {
      matches,
      standings,
      clubs: Array.from(clubsMap.values()),
      warnings: [],
      aiUsed: aiOut.providerUsed,
    };
  } catch (err) {
    return {
      ...deterministic,
      warnings: [
        err instanceof Error ? err.message : 'تعذر التحليل الآلي الإضافي للنص الملصق.',
      ],
    };
  }
}
