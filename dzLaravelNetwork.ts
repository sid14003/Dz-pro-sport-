import { parseLirfDateTime } from '../lirf.ts';
import type {
  MultiProviderSourceSpec,
  NormalizedProviderClub,
  NormalizedProviderMatch,
  NormalizedProviderStandingRow,
  ProviderBrowseResponse,
  ProviderDivisionSpec,
} from './types.ts';

const ALLOWED_LARAVEL_ORIGINS = new Set<string>([
  'https://www.lrfouargla.com',
  'https://www.lrfalger.dz',
  'https://www.lrf-batna.org',
  'https://www.lrf-saida.dz',
  'https://lnfa.dz',
]);

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CACHE_TTL_MS = 60_000;
const META_TTL_MS = 10 * 60_000;
const cacheStore = new Map<string, { value: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = cacheStore.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  if (hit) cacheStore.delete(key);
  return null;
}

function setCached(key: string, value: unknown, ttlMs = CACHE_TTL_MS): void {
  if (cacheStore.size > 320) {
    const oldest = cacheStore.keys().next().value;
    if (oldest) cacheStore.delete(oldest);
  }
  cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function pruneDzLaravelCaches(): void {
  const now = Date.now();
  for (const [k, entry] of cacheStore.entries()) {
    if (entry.expiresAt <= now) cacheStore.delete(k);
  }
}

function normalizeAbsoluteLogo(origin: string, raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith(`${origin}/`)) return trimmed;
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  return undefined;
}

function makeShortCode(raw?: string | null, fallbackName?: string): string {
  const clean = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  if (clean.length >= 2) return clean;
  const lat = String(fallbackName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 5);
  return lat.length >= 2 ? lat : 'DZ';
}

function parseIntScore(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return Math.trunc(val);
  if (typeof val === 'string' && /^\d{1,3}$/.test(val.trim())) return Number(val.trim());
  return null;
}

async function fetchAllowlistedJson<T>(origin: string, pathAndQuery: string, ttlMs = CACHE_TTL_MS): Promise<T> {
  if (!ALLOWED_LARAVEL_ORIGINS.has(origin)) {
    throw new Error('Disallowed provider origin');
  }
  const cacheKey = `json:${origin}:${pathAndQuery}`;
  const cached = getCached<T>(cacheKey);
  if (cached !== null) return cached;

  const url = new URL(`/${pathAndQuery.replace(/^\/+/, '')}`, origin);
  if (url.origin !== origin) {
    throw new Error('Origin mismatch');
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'User-Agent': CHROME_UA,
      Accept: 'application/json, text/plain, */*',
      Connection: 'close',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${origin}`);
  }
  const data = (await res.json()) as T;
  setCached(cacheKey, data, ttlMs);
  return data;
}

async function fetchAllowlistedHtml(origin: string, pathAndQuery: string, ttlMs = CACHE_TTL_MS): Promise<string> {
  if (!ALLOWED_LARAVEL_ORIGINS.has(origin)) {
    throw new Error('Disallowed provider origin');
  }
  const cacheKey = `html:${origin}:${pathAndQuery}`;
  const cached = getCached<string>(cacheKey);
  if (cached !== null) return cached;

  const url = new URL(`/${pathAndQuery.replace(/^\/+/, '')}`, origin);
  if (url.origin !== origin) {
    throw new Error('Origin mismatch');
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'User-Agent': CHROME_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,fr;q=0.9,en;q=0.8',
      Connection: 'close',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${origin}`);
  }
  const html = await res.text();
  setCached(cacheKey, html, ttlMs);
  return html;
}

interface RawRoundsResp {
  rounds?: { roundNumber?: number; name?: string; isCurrent?: boolean }[];
  selectedRoundNumber?: number;
}

interface RawLaravelMatch {
  id?: number;
  homeClub?: { id?: number; name?: string; surname?: string; imageUrl?: string | null };
  awayClub?: { id?: number; name?: string; surname?: string; imageUrl?: string | null };
  homeScore?: string | number | null;
  awayScore?: string | number | null;
  date?: string | null;
  time?: string | null;
  stade?: string | null;
  decision?: string;
  stopped?: boolean;
  forfieted?: boolean;
  lost?: boolean;
  round?: string;
  roundNumber?: number;
  live?: boolean;
  matchStartTimestamp?: number | null;
}

interface RawLaravelStanding {
  id?: number;
  name?: string;
  surname?: string;
  imageUrl?: string | null;
  points?: number;
  matches_played?: number;
  wins?: number;
  nul?: number;
  defeat?: number;
  goals_plus?: number;
  goals_minus?: number;
  diff?: number;
  obs_points?: string | null;
  isWithdrawn?: boolean;
}

export async function browseDzLaravelDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
  seasonId?: number;
}): Promise<ProviderBrowseResponse> {
  const { source, division } = params;
  const safeSeason = params.seasonId && Number.isInteger(params.seasonId) ? params.seasonId : 6;
  const divNum = Number(division.divisionKey);
  if (!Number.isInteger(divNum) || divNum <= 0) {
    throw new Error('معرف القسم غير صالح.');
  }

  const [calRounds, rankRounds] = await Promise.all([
    fetchAllowlistedJson<RawRoundsResp>(
      source.origin,
      `ar/calendar-rounds-data?season=${safeSeason}&competition=${divNum}`,
      META_TTL_MS
    ).catch(() => ({ rounds: [], selectedRoundNumber: 1 })),
    fetchAllowlistedJson<RawRoundsResp>(
      source.origin,
      `ar/ranking-rounds-data?season=${safeSeason}&competition=${divNum}`,
      META_TTL_MS
    ).catch(() => ({ rounds: [], selectedRoundNumber: 1 })),
  ]);

  const rawRounds = Array.isArray(calRounds?.rounds) ? calRounds.rounds : [];
  const rounds = rawRounds
    .filter((r): r is { roundNumber: number; name?: string; isCurrent?: boolean } =>
      typeof r?.roundNumber === 'number'
    )
    .map((r) => ({
      roundNumber: r.roundNumber,
      labelAr: r.name || `الجولة ${r.roundNumber}`,
      isCurrent: Boolean(r.isCurrent),
    }));

  const parsedRankRoundNum = Number(rankRounds?.selectedRoundNumber);
  const parsedCalRoundNum = Number(calRounds?.selectedRoundNumber);
  const rankRound =
    Number.isInteger(parsedRankRoundNum) && parsedRankRoundNum >= 1
      ? parsedRankRoundNum
      : Number.isInteger(parsedCalRoundNum) && parsedCalRoundNum >= 1
      ? parsedCalRoundNum
      : rounds.find((r) => r.isCurrent)?.roundNumber || 1;

  const currentRound =
    (Number.isInteger(parsedCalRoundNum) && parsedCalRoundNum >= 1 ? parsedCalRoundNum : undefined) ||
    rounds.find((r) => r.isCurrent)?.roundNumber ||
    rankRound;

  const selectedRound =
    params.roundNumber && Number.isInteger(params.roundNumber) && params.roundNumber >= 1
      ? params.roundNumber
      : currentRound;

  const matchdaysToFetch = params.roundNumber
    ? [selectedRound]
    : Array.from(
        new Set(
          [rankRound, rankRound + 1].filter(
            (r) => r >= 1 && (rounds.length === 0 || rounds.some((rd) => rd.roundNumber === r))
          )
        )
      );
  if (matchdaysToFetch.length === 0) matchdaysToFetch.push(selectedRound);

  const [matchPages, rawRankingsPrimary] = await Promise.all([
    Promise.all(
      matchdaysToFetch.map((md) =>
        fetchAllowlistedJson<RawLaravelMatch[]>(
          source.origin,
          `ar/calendar-data?division=${divNum}&season=${safeSeason}&matchday=${md}`
        ).catch(() => [] as RawLaravelMatch[])
      )
    ),
    fetchAllowlistedJson<RawLaravelStanding[]>(
      source.origin,
      `ar/ranking-data?division=${divNum}&season=${safeSeason}&matchday=${rankRound}`
    ).catch(() => [] as RawLaravelStanding[]),
  ]);

  let rawRankings = rawRankingsPrimary;
  if (
    (!Array.isArray(rawRankings) || rawRankings.every((r) => (Number(r.matches_played) || 0) === 0)) &&
    rankRound > 1
  ) {
    const prevRank = await fetchAllowlistedJson<RawLaravelStanding[]>(
      source.origin,
      `ar/ranking-data?division=${divNum}&season=${safeSeason}&matchday=${rankRound - 1}`
    ).catch(() => [] as RawLaravelStanding[]);
    if (Array.isArray(prevRank) && prevRank.some((r) => (Number(r.matches_played) || 0) > 0)) {
      rawRankings = prevRank;
    }
  }

  const arMatches = matchPages.flat();

  const clubsMap = new Map<string, NormalizedProviderClub>();
  const matches: NormalizedProviderMatch[] = [];

  for (const m of Array.isArray(arMatches) ? arMatches : []) {
    if (typeof m?.id !== 'number') continue;
    const homeScore = parseIntScore(m.homeScore);
    const awayScore = parseIntScore(m.awayScore);
    const dt = parseLirfDateTime(m.matchStartTimestamp, m.date, m.time);
    const decision = String(m.decision || '').toUpperCase();
    const status: NormalizedProviderMatch['status'] = m.live
      ? 'live'
      : m.stopped
      ? 'postponed'
      : decision === 'PLAYED' || m.forfieted || m.lost || (homeScore !== null && awayScore !== null)
      ? 'finished'
      : 'scheduled';

    const homeIdStr = m.homeClub?.id ? String(m.homeClub.id) : '';
    const awayIdStr = m.awayClub?.id ? String(m.awayClub.id) : '';
    const homeNameAr = String(m.homeClub?.name || m.homeClub?.surname || 'فريق محلي').trim();
    const awayNameAr = String(m.awayClub?.name || m.awayClub?.surname || 'فريق زائر').trim();
    const homeLogo = normalizeAbsoluteLogo(source.origin, m.homeClub?.imageUrl);
    const awayLogo = normalizeAbsoluteLogo(source.origin, m.awayClub?.imageUrl);

    if (homeIdStr) {
      clubsMap.set(homeIdStr, {
        externalId: homeIdStr,
        externalNamespace: `${source.sourceId}-id`,
        targetNodeId: division.targetNodeId,
        sportType: division.sportType,
        gender: division.gender,
        nameAr: homeNameAr,
        nameLatin: homeNameAr,
        shortCode: makeShortCode(null, homeNameAr),
        ...(homeLogo ? { logoUrl: homeLogo } : {}),
        ...(m.stade ? { stadiumName: m.stade } : {}),
      });
    }
    if (awayIdStr) {
      clubsMap.set(awayIdStr, {
        externalId: awayIdStr,
        externalNamespace: `${source.sourceId}-id`,
        targetNodeId: division.targetNodeId,
        sportType: division.sportType,
        gender: division.gender,
        nameAr: awayNameAr,
        nameLatin: awayNameAr,
        shortCode: makeShortCode(null, awayNameAr),
        ...(awayLogo ? { logoUrl: awayLogo } : {}),
      });
    }

    matches.push({
      externalId: `${source.sourceId}:${m.id}`,
      externalNamespace: source.sourceId,
      sourceId: source.sourceId,
      targetNodeId: division.targetNodeId,
      sportType: division.sportType,
      gender: division.gender,
      season: division.season,
      roundNumber: m.roundNumber || selectedRound,
      roundLabelAr: m.round || `الجولة ${m.roundNumber || selectedRound}`,
      date: dt.date,
      time: dt.time,
      status,
      ...(homeIdStr ? { homeExternalId: homeIdStr } : {}),
      ...(awayIdStr ? { awayExternalId: awayIdStr } : {}),
      homeNameAr,
      homeNameLatin: homeNameAr,
      homeShortCode: makeShortCode(null, homeNameAr),
      ...(homeLogo ? { homeLogoUrl: homeLogo } : {}),
      awayNameAr,
      awayNameLatin: awayNameAr,
      awayShortCode: makeShortCode(null, awayNameAr),
      ...(awayLogo ? { awayLogoUrl: awayLogo } : {}),
      homeScore,
      awayScore,
      ...(m.stade ? { venueName: m.stade } : {}),
    });
  }

  const standings: NormalizedProviderStandingRow[] = (Array.isArray(rawRankings) ? rawRankings : [])
    .filter((r) => Boolean(r && (r.name || r.surname)))
    .map((r, idx) => {
      const nameAr = String(r.name || r.surname || '').trim();
      const logoUrl = normalizeAbsoluteLogo(source.origin, r.imageUrl);
      const idStr = r.id ? String(r.id) : undefined;
      if (idStr) {
        clubsMap.set(idStr, {
          externalId: idStr,
          externalNamespace: `${source.sourceId}-id`,
          targetNodeId: division.targetNodeId,
          sportType: division.sportType,
          gender: division.gender,
          nameAr,
          nameLatin: nameAr,
          shortCode: makeShortCode(null, nameAr),
          ...(logoUrl ? { logoUrl } : {}),
        });
      }
      const ptsDeltaMatch = String(r.obs_points || '').match(/-\d+/);
      const pointsDelta = ptsDeltaMatch ? Number(ptsDeltaMatch[0]) : 0;
      const scored = Number(r.goals_plus) || 0;
      const conceded = Number(r.goals_minus) || 0;
      return {
        ...(idStr ? { externalId: idStr, externalNamespace: `${source.sourceId}-id` } : {}),
        targetNodeId: division.targetNodeId,
        sportType: division.sportType,
        gender: division.gender,
        season: division.season,
        rank: idx + 1,
        nameAr,
        nameLatin: nameAr,
        shortCode: makeShortCode(null, nameAr),
        ...(logoUrl ? { logoUrl } : {}),
        played: Number(r.matches_played) || 0,
        won: Number(r.wins) || 0,
        drawn: Number(r.nul) || 0,
        lost: Number(r.defeat) || 0,
        scored,
        conceded,
        diff: typeof r.diff === 'number' ? r.diff : scored - conceded,
        points: Number(r.points) || 0,
        pointsDelta,
        ...(r.obs_points ? { noteAr: r.obs_points } : {}),
      };
    });

  return {
    sourceId: source.sourceId,
    sourceNameAr: source.nameAr,
    division,
    rounds: rounds.length > 0 ? rounds : [{ roundNumber: 1, labelAr: 'الجولة 1', isCurrent: true }],
    selectedRound,
    matches,
    standings,
    clubs: Array.from(clubsMap.values()),
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function browseLnfaDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  const { source, division } = params;
  const html = await fetchAllowlistedHtml(source.origin, 'ar/calendar');
  const todayIso = new Date().toISOString().slice(0, 10);
  const matches: NormalizedProviderMatch[] = [];
  const clubsMap = new Map<string, NormalizedProviderClub>();

  const tileBlocks = html.split(/<a[^>]+href="([^"]*\/match\/(\d+))"[^>]*class="[^"]*calendar-details-tile/gi);
  for (let i = 1; i + 2 < tileBlocks.length; i += 3) {
    const matchId = tileBlocks[i + 1];
    const block = tileBlocks[i + 2].slice(0, 2200);
    const clubImgs = [...block.matchAll(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]+)"/gi)];
    const homeLogo = normalizeAbsoluteLogo(source.origin, clubImgs[0]?.[1]);
    const awayLogo = normalizeAbsoluteLogo(source.origin, clubImgs[1]?.[1]);
    const homeName = stripTags(clubImgs[0]?.[2] || '') || 'فريق 1';
    const awayName = stripTags(clubImgs[1]?.[2] || '') || 'فريق 2';
    const scoreNums = [...block.matchAll(/class="[^"]*(?:tile-score|score)[^"]*"[^>]*>\s*(\d+)\s*</gi)].map((m) =>
      Number(m[1])
    );
    const textSnippet = stripTags(block);
    const inlineScore = textSnippet.match(/\b(\d{1,2})\s*[-:]\s*(\d{1,2})\b/);
    const homeScore =
      scoreNums.length >= 2 ? scoreNums[0] : inlineScore ? Number(inlineScore[1]) : null;
    const awayScore =
      scoreNums.length >= 2 ? scoreNums[1] : inlineScore ? Number(inlineScore[2]) : null;
    const timeMatch = textSnippet.match(/\b(\d{1,2}:\d{2})\b/);

    clubsMap.set(homeName, {
      externalId: homeName,
      externalNamespace: 'lnfa-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: homeName,
      nameLatin: homeName,
      shortCode: makeShortCode(null, homeName),
      ...(homeLogo ? { logoUrl: homeLogo } : {}),
    });
    clubsMap.set(awayName, {
      externalId: awayName,
      externalNamespace: 'lnfa-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: awayName,
      nameLatin: awayName,
      shortCode: makeShortCode(null, awayName),
      ...(awayLogo ? { logoUrl: awayLogo } : {}),
    });

    matches.push({
      externalId: `lnfa:${matchId}`,
      externalNamespace: 'lnfa',
      sourceId: 'lnfa',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      roundNumber: params.roundNumber || 1,
      roundLabelAr: `الجولة ${params.roundNumber || 1}`,
      date: todayIso,
      time: timeMatch ? timeMatch[1] : '15:00',
      status: homeScore !== null && awayScore !== null ? 'finished' : 'scheduled',
      homeNameAr: homeName,
      homeNameLatin: homeName,
      homeShortCode: makeShortCode(null, homeName),
      ...(homeLogo ? { homeLogoUrl: homeLogo } : {}),
      awayNameAr: awayName,
      awayNameLatin: awayName,
      awayShortCode: makeShortCode(null, awayName),
      ...(awayLogo ? { awayLogoUrl: awayLogo } : {}),
      homeScore,
      awayScore,
    });
  }

  return {
    sourceId: 'lnfa',
    sourceNameAr: source.nameAr,
    division,
    rounds: [{ roundNumber: 1, labelAr: 'البرنامج الحالي', isCurrent: true }],
    selectedRound: 1,
    matches,
    standings: [],
    clubs: Array.from(clubsMap.values()),
    warnings:
      matches.length === 0
        ? [
            {
              sourceId: 'lnfa',
              code: 'empty_feed',
              messageAr: 'لم تُعرض مباريات إضافية في واجهة lnfa.dz الحالية؛ يمكن الاعتماد على مزود الهداف للقسم الثاني.',
            },
          ]
        : [],
    fetchedAt: new Date().toISOString(),
  };
}
