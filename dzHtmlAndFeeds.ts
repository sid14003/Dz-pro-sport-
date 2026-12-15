import type { SportType } from '../../src/types/dzsport.ts';
import type {
  MultiProviderSourceSpec,
  NormalizedProviderClub,
  NormalizedProviderMatch,
  NormalizedProviderStandingRow,
  ProviderBrowseResponse,
  ProviderBulletinsDto,
  ProviderDiagnosticWarning,
  ProviderDivisionSpec,
} from './types.ts';

const ALLOWED_FEED_ORIGINS = new Set<string>([
  'https://live.lnff.dz',
  'https://lv.elheddaftv.com',
  'https://www.lrf-blida.dz',
  'https://www.lrf-oran.com',
  'https://www.lrf-annaba.org',
  'https://fabb.dz',
]);

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CACHE_TTL_MS = 60_000;
const feedCache = new Map<string, { value: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = feedCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  if (hit) feedCache.delete(key);
  return null;
}

function setCached(key: string, value: unknown, ttlMs = CACHE_TTL_MS): void {
  if (feedCache.size > 240) {
    const oldest = feedCache.keys().next().value;
    if (oldest) feedCache.delete(oldest);
  }
  feedCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

export function pruneDzHtmlAndFeedCaches(): void {
  const now = Date.now();
  for (const [k, v] of feedCache.entries()) {
    if (v.expiresAt <= now) feedCache.delete(k);
  }
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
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

function absUrl(origin: string, raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith(`${origin}/`) || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  return `${origin}/${trimmed.replace(/^\.?\//, '')}`;
}

async function fetchAllowlistedText(origin: string, pathAndQuery: string, acceptJson = false): Promise<string> {
  if (!ALLOWED_FEED_ORIGINS.has(origin)) {
    throw new Error('Disallowed provider origin');
  }
  const cacheKey = `${origin}:${pathAndQuery}`;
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
      Accept: acceptJson
        ? 'application/json, text/plain, */*'
        : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,fr;q=0.9,en;q=0.8',
      Connection: 'close',
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${origin}`);
  }
  const text = await res.text();
  setCached(cacheKey, text);
  return text;
}

function normalizeStandingsClubKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function computeStandingsFromMatches(params: {
  matches: readonly NormalizedProviderMatch[];
  clubs: readonly NormalizedProviderClub[];
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
}): NormalizedProviderStandingRow[] {
  const allowDraw = params.sportType !== 'basketball' && params.sportType !== 'volleyball';

  type Acc = {
    externalId?: string;
    externalNamespace?: string;
    nameAr: string;
    nameLatin: string;
    shortCode: string;
    logoUrl?: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
    computedPoints: number;
    pointsDelta: number;
  };

  const rowsByKey = new Map<string, Acc>();
  const keyByNormName = new Map<string, string>();
  const registerAliases = (key: string, info: { nameAr?: string; nameLatin?: string }) => {
    const normAr = normalizeStandingsClubKey(info.nameAr || '');
    const normLat = normalizeStandingsClubKey(info.nameLatin || '');
    if (normAr && !keyByNormName.has(normAr)) keyByNormName.set(normAr, key);
    if (normLat && !keyByNormName.has(normLat)) keyByNormName.set(normLat, key);
  };
  const resolveKey = (extId: string | undefined, nameLatin: string, nameAr: string): string => {
    if (extId && rowsByKey.has(extId)) return extId;
    const normAr = normalizeStandingsClubKey(nameAr);
    const normLat = normalizeStandingsClubKey(nameLatin);
    const aliasHit = (normAr && keyByNormName.get(normAr)) || (normLat && keyByNormName.get(normLat));
    if (aliasHit && rowsByKey.has(aliasHit)) return aliasHit;
    return extId || normLat || normAr || nameLatin || nameAr;
  };
  const ensureAcc = (
    key: string,
    info: Omit<
      Acc,
      'played' | 'won' | 'drawn' | 'lost' | 'scored' | 'conceded' | 'computedPoints' | 'pointsDelta'
    > & { pointsDelta?: number }
  ): Acc => {
    const existing = rowsByKey.get(key);
    if (existing) {
      if (!existing.logoUrl && info.logoUrl) existing.logoUrl = info.logoUrl;
      registerAliases(key, info);
      return existing;
    }
    const created: Acc = {
      ...info,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scored: 0,
      conceded: 0,
      computedPoints: 0,
      pointsDelta: info.pointsDelta ?? 0,
    };
    rowsByKey.set(key, created);
    registerAliases(key, info);
    return created;
  };

  for (const c of params.clubs) {
    const key = c.externalId || normalizeStandingsClubKey(c.nameLatin || c.nameAr) || c.nameLatin || c.nameAr;
    ensureAcc(key, {
      externalId: c.externalId,
      externalNamespace: c.externalNamespace,
      nameAr: c.nameAr,
      nameLatin: c.nameLatin,
      shortCode: c.shortCode,
      logoUrl: c.logoUrl,
      pointsDelta: c.pointsAdjustment ?? 0,
    });
  }

  for (const m of params.matches) {
    if (m.status !== 'finished' || m.homeScore === null || m.awayScore === null) continue;
    const hKey = resolveKey(m.homeExternalId, m.homeNameLatin, m.homeNameAr);
    const aKey = resolveKey(m.awayExternalId, m.awayNameLatin, m.awayNameAr);
    const h = ensureAcc(hKey, {
      externalId: m.homeExternalId,
      nameAr: m.homeNameAr,
      nameLatin: m.homeNameLatin,
      shortCode: m.homeShortCode,
      logoUrl: m.homeLogoUrl,
    });
    const a = ensureAcc(aKey, {
      externalId: m.awayExternalId,
      nameAr: m.awayNameAr,
      nameLatin: m.awayNameLatin,
      shortCode: m.awayShortCode,
      logoUrl: m.awayLogoUrl,
    });

    h.played += 1;
    a.played += 1;
    h.scored += m.homeScore;
    h.conceded += m.awayScore;
    a.scored += m.awayScore;
    a.conceded += m.homeScore;

    if (m.homeScore > m.awayScore) {
      h.won += 1;
      a.lost += 1;
      if (params.sportType === 'basketball') {
        h.computedPoints += 2;
        a.computedPoints += 1;
      } else if (params.sportType === 'handball') {
        h.computedPoints += 2;
      } else if (params.sportType === 'volleyball') {
        const isFiveSet = m.homeScore === 3 && m.awayScore === 2;
        h.computedPoints += isFiveSet ? 2 : 3;
        a.computedPoints += isFiveSet ? 1 : 0;
      } else {
        h.computedPoints += 3;
      }
    } else if (m.homeScore < m.awayScore) {
      a.won += 1;
      h.lost += 1;
      if (params.sportType === 'basketball') {
        a.computedPoints += 2;
        h.computedPoints += 1;
      } else if (params.sportType === 'handball') {
        a.computedPoints += 2;
      } else if (params.sportType === 'volleyball') {
        const isFiveSet = m.awayScore === 3 && m.homeScore === 2;
        a.computedPoints += isFiveSet ? 2 : 3;
        h.computedPoints += isFiveSet ? 1 : 0;
      } else {
        a.computedPoints += 3;
      }
    } else if (allowDraw) {
      h.drawn += 1;
      a.drawn += 1;
      h.computedPoints += 1;
      a.computedPoints += 1;
    }
  }

  const list = Array.from(rowsByKey.values()).map((r) => {
    const diff = r.scored - r.conceded;
    const points = r.computedPoints + r.pointsDelta;
    return {
      ...(r.externalId ? { externalId: r.externalId, externalNamespace: r.externalNamespace } : {}),
      targetNodeId: params.targetNodeId,
      sportType: params.sportType,
      gender: params.gender,
      season: params.season,
      rank: 0,
      nameAr: r.nameAr,
      nameLatin: r.nameLatin,
      shortCode: r.shortCode,
      ...(r.logoUrl ? { logoUrl: r.logoUrl } : {}),
      played: r.played,
      won: r.won,
      drawn: r.drawn,
      lost: r.lost,
      scored: r.scored,
      conceded: r.conceded,
      diff,
      points,
      pointsDelta: r.pointsDelta,
    };
  });

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.scored !== a.scored) return b.scored - a.scored;
    return a.nameAr.localeCompare(b.nameAr);
  });

  return list.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

interface LnffApiPayload {
  clubs?: {
    id?: string;
    division?: string;
    region?: string;
    name?: string;
    fullname?: string;
    logo?: string;
    points_adjustment?: number | string;
  }[];
  matches?: {
    id?: string;
    league?: string;
    matchday?: number | string;
    date?: string;
    time?: string;
    stadium?: string;
    status?: string;
    home?: { id?: string; name?: string; logo?: string; score?: number | string | null };
    away?: { id?: string; name?: string; logo?: string; score?: number | string | null };
  }[];
}

export async function browseLnffDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  const { source, division } = params;
  const raw = await fetchAllowlistedText(source.origin, 'live.php?api_request=1', true);
  const data = JSON.parse(raw) as LnffApiPayload;

  const targetMatchKey = division.divisionKey; // D1, D2_EAST, D2_CENTER, D2_WEST
  const divisionClubs = (data.clubs || []).filter((c) => {
    const divStr = String(c.division || '').trim().toUpperCase();
    const regStr = String(c.region || '').trim().toUpperCase();
    if (targetMatchKey === 'D1') return divStr === '1' || divStr === 'D1';
    if (targetMatchKey === 'D2_EAST') return (divStr === '2' || divStr === 'D2') && regStr.includes('EAST');
    if (targetMatchKey === 'D2_CENTER') return (divStr === '2' || divStr === 'D2') && regStr.includes('CENT');
    if (targetMatchKey === 'D2_WEST') return (divStr === '2' || divStr === 'D2') && regStr.includes('WEST');
    return false;
  });

  const clubById = new Map<string, NormalizedProviderClub>();
  for (const c of divisionClubs) {
    if (!c.id) continue;
    const adjRaw = Number(c.points_adjustment || 0);
    clubById.set(c.id, {
      externalId: c.id,
      externalNamespace: 'lnff-id',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'women',
      nameAr: String(c.fullname || c.name || '').trim(),
      nameLatin: String(c.name || c.fullname || '').trim(),
      shortCode: makeShortCode(c.name, c.fullname),
      logoUrl: absUrl(source.origin, c.logo),
      pointsAdjustment: Number.isFinite(adjRaw) ? adjRaw : 0,
    });
  }

  const allDivMatches: NormalizedProviderMatch[] = (data.matches || [])
    .filter((m) => {
      const lgRaw = String(m.league || '').trim();
      const lgUp = lgRaw.toUpperCase();
      if (targetMatchKey === 'D1') {
        return lgRaw.includes('القسم الوطني الأول') || lgUp === 'D1' || lgUp === 'D1_WOMEN';
      }
      if (targetMatchKey === 'D2_EAST') {
        return (lgRaw.includes('القسم الثاني') && lgRaw.includes('شرق')) || lgUp === 'D2_EAST';
      }
      if (targetMatchKey === 'D2_CENTER') {
        return (lgRaw.includes('القسم الثاني') && lgRaw.includes('وسط')) || lgUp === 'D2_CENTER';
      }
      if (targetMatchKey === 'D2_WEST') {
        return (lgRaw.includes('القسم الثاني') && lgRaw.includes('غرب')) || lgUp === 'D2_WEST';
      }
      return false;
    })
    .filter(
      (m) =>
        Boolean(m.id && m.home?.name && m.away?.name) &&
        m.home?.id !== 'EXEMPT' &&
        m.away?.id !== 'EXEMPT' &&
        String(m.home?.name || '').trim() !== 'معفى' &&
        String(m.away?.name || '').trim() !== 'معفى'
    )
    .map((m) => {
      const mdMatch = String(m.matchday || '').match(/(\d+)/);
      const md = Math.max(1, mdMatch ? Number(mdMatch[1]) : 1);
      const hScore =
        m.home?.score !== null && m.home?.score !== undefined && `${m.home.score}`.trim() !== ''
          ? Number(m.home.score)
          : null;
      const aScore =
        m.away?.score !== null && m.away?.score !== undefined && `${m.away.score}`.trim() !== ''
          ? Number(m.away.score)
          : null;
      const stLower = String(m.status || '').toLowerCase();
      const status: NormalizedProviderMatch['status'] =
        stLower.includes('live') || stLower === '1h' || stLower === '2h'
          ? 'live'
          : stLower.includes('post')
          ? 'postponed'
          : hScore !== null && aScore !== null && Number.isFinite(hScore) && Number.isFinite(aScore)
          ? 'finished'
          : 'scheduled';
      const homeClub = m.home?.id ? clubById.get(m.home.id) : undefined;
      const awayClub = m.away?.id ? clubById.get(m.away.id) : undefined;
      return {
        externalId: `lnff:${m.id}`,
        externalNamespace: 'lnff',
        sourceId: 'lnff',
        targetNodeId: division.targetNodeId,
        sportType: 'football',
        gender: 'women',
        season: division.season,
        roundNumber: md,
        roundLabelAr: `الجولة ${md}`,
        date:
          m.date && /^\d{4}-\d{2}-\d{2}/.test(m.date)
            ? m.date.slice(0, 10)
            : new Date().toISOString().slice(0, 10),
        time: m.time || '14:00',
        status,
        ...(m.home?.id ? { homeExternalId: m.home.id } : {}),
        ...(m.away?.id ? { awayExternalId: m.away.id } : {}),
        homeNameAr: homeClub?.nameAr || String(m.home?.name || '').trim(),
        homeNameLatin: homeClub?.nameLatin || String(m.home?.name || '').trim(),
        homeShortCode: homeClub?.shortCode || makeShortCode(null, m.home?.name),
        homeLogoUrl: homeClub?.logoUrl || absUrl(source.origin, m.home?.logo),
        awayNameAr: awayClub?.nameAr || String(m.away?.name || '').trim(),
        awayNameLatin: awayClub?.nameLatin || String(m.away?.name || '').trim(),
        awayShortCode: awayClub?.shortCode || makeShortCode(null, m.away?.name),
        awayLogoUrl: awayClub?.logoUrl || absUrl(source.origin, m.away?.logo),
        homeScore: hScore !== null && Number.isFinite(hScore) ? hScore : null,
        awayScore: aScore !== null && Number.isFinite(aScore) ? aScore : null,
        ...(m.stadium ? { venueName: m.stadium } : {}),
      };
    });

  const roundSet = new Set(allDivMatches.map((m) => m.roundNumber));
  const sortedRounds = Array.from(roundSet).sort((a, b) => a - b);
  const currentRound =
    allDivMatches.filter((m) => m.status === 'finished').reduce((mx, m) => Math.max(mx, m.roundNumber), 1) ||
    sortedRounds[0] ||
    1;
  const selectedRound =
    params.roundNumber && roundSet.has(params.roundNumber) ? params.roundNumber : currentRound;

  const standings = computeStandingsFromMatches({
    matches: allDivMatches,
    clubs: Array.from(clubById.values()),
    targetNodeId: division.targetNodeId,
    sportType: 'football',
    gender: 'women',
    season: division.season,
  });

  return {
    sourceId: 'lnff',
    sourceNameAr: source.nameAr,
    division,
    rounds: sortedRounds.map((rn) => ({
      roundNumber: rn,
      labelAr: `الجولة ${rn}`,
      isCurrent: rn === currentRound,
    })),
    selectedRound,
    matches: params.roundNumber
      ? allDivMatches.filter((m) => m.roundNumber === selectedRound)
      : allDivMatches,
    standings,
    clubs: Array.from(clubById.values()),
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

interface ElHeddafFixturesResp {
  response?: {
    fixture?: { id?: number; date?: string; venue?: { name?: string }; status?: { short?: string } };
    league?: { round?: string };
    teams?: {
      home?: { id?: number; name?: string; logo?: string };
      away?: { id?: number; name?: string; logo?: string };
    };
    goals?: { home?: number | null; away?: number | null };
  }[];
}

interface ElHeddafStandingsResp {
  response?: {
    league?: {
      standings?: {
        rank?: number;
        team?: { id?: number; name?: string; logo?: string };
        points?: number;
        goalsDiff?: number;
        group?: string;
        all?: {
          played?: number;
          win?: number;
          draw?: number;
          lose?: number;
          goals?: { for?: number; against?: number };
        };
      }[][];
    };
  }[];
}

export async function browseElHeddafDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  const { source, division } = params;
  const leagueId = division.divisionKey;

  let fixturesRaw = JSON.parse(
    await fetchAllowlistedText(source.origin, `api?endpoint=fixtures&league=${leagueId}&season=2026`, true)
  ) as ElHeddafFixturesResp;
  if (!Array.isArray(fixturesRaw.response) || fixturesRaw.response.length === 0) {
    fixturesRaw = JSON.parse(
      await fetchAllowlistedText(source.origin, `api?endpoint=fixtures&league=${leagueId}&season=2025`, true)
    ) as ElHeddafFixturesResp;
  }

  let standingsRaw = JSON.parse(
    await fetchAllowlistedText(source.origin, `api?endpoint=standings&league=${leagueId}&season=2026`, true)
  ) as ElHeddafStandingsResp;
  if (!Array.isArray(standingsRaw.response) || standingsRaw.response.length === 0) {
    standingsRaw = JSON.parse(
      await fetchAllowlistedText(source.origin, `api?endpoint=standings&league=${leagueId}&season=2025`, true)
    ) as ElHeddafStandingsResp;
  }

  const clubsMap = new Map<string, NormalizedProviderClub>();
  const matches: NormalizedProviderMatch[] = [];

  for (const fx of fixturesRaw.response || []) {
    const id = fx.fixture?.id;
    const h = fx.teams?.home;
    const a = fx.teams?.away;
    if (!id || !h?.name || !a?.name) continue;

    const rdMatch = String(fx.league?.round || '').match(/(\d+)/);
    const roundNumber = rdMatch ? Number(rdMatch[1]) : 1;
    const shortSt = String(fx.fixture?.status?.short || '').toUpperCase();
    const status: NormalizedProviderMatch['status'] =
      ['1H', 'HT', '2H', 'ET', 'P', 'LIVE'].includes(shortSt)
        ? 'live'
        : ['PST', 'CANC', 'SUSP'].includes(shortSt)
        ? 'postponed'
        : ['FT', 'AET', 'PEN'].includes(shortSt) ||
          (typeof fx.goals?.home === 'number' && typeof fx.goals?.away === 'number')
        ? 'finished'
        : 'scheduled';

    const isoDt = fx.fixture?.date || new Date().toISOString();
    const hId = h.id ? String(h.id) : h.name;
    const aId = a.id ? String(a.id) : a.name;

    clubsMap.set(hId, {
      externalId: hId,
      externalNamespace: 'elheddaf-id',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: h.name,
      nameLatin: h.name,
      shortCode: makeShortCode(null, h.name),
      ...(h.logo ? { logoUrl: h.logo } : {}),
    });
    clubsMap.set(aId, {
      externalId: aId,
      externalNamespace: 'elheddaf-id',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: a.name,
      nameLatin: a.name,
      shortCode: makeShortCode(null, a.name),
      ...(a.logo ? { logoUrl: a.logo } : {}),
    });

    matches.push({
      externalId: `elheddaf:${id}`,
      externalNamespace: 'elheddaf',
      sourceId: 'elheddaf',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      roundNumber,
      roundLabelAr: `الجولة ${roundNumber}`,
      date: isoDt.slice(0, 10),
      time: isoDt.slice(11, 16) || '15:00',
      status,
      homeExternalId: hId,
      awayExternalId: aId,
      homeNameAr: h.name,
      homeNameLatin: h.name,
      homeShortCode: makeShortCode(null, h.name),
      ...(h.logo ? { homeLogoUrl: h.logo } : {}),
      awayNameAr: a.name,
      awayNameLatin: a.name,
      awayShortCode: makeShortCode(null, a.name),
      ...(a.logo ? { awayLogoUrl: a.logo } : {}),
      homeScore: typeof fx.goals?.home === 'number' ? fx.goals.home : null,
      awayScore: typeof fx.goals?.away === 'number' ? fx.goals.away : null,
      ...(fx.fixture?.venue?.name ? { venueName: fx.fixture.venue.name } : {}),
    });
  }

  const standingTables = standingsRaw.response?.[0]?.league?.standings || [];
  const chosenTable =
    division.targetNodeId === 'dz-ligue-2-centre-west' && standingTables.length > 1
      ? standingTables[1]
      : standingTables[0] || [];

  const standings: NormalizedProviderStandingRow[] = chosenTable
    .filter((r) => Boolean(r?.team?.name))
    .map((r, idx) => ({
      ...(r.team?.id ? { externalId: String(r.team.id), externalNamespace: 'elheddaf-id' } : {}),
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      rank: r.rank || idx + 1,
      nameAr: r.team?.name || '',
      nameLatin: r.team?.name || '',
      shortCode: makeShortCode(null, r.team?.name),
      ...(r.team?.logo ? { logoUrl: r.team.logo } : {}),
      played: r.all?.played || 0,
      won: r.all?.win || 0,
      drawn: r.all?.draw || 0,
      lost: r.all?.lose || 0,
      scored: r.all?.goals?.for || 0,
      conceded: r.all?.goals?.against || 0,
      diff: r.goalsDiff || 0,
      points: r.points || 0,
      pointsDelta: 0,
    }));

  const rounds = Array.from(new Set(matches.map((m) => m.roundNumber)))
    .sort((a, b) => a - b)
    .map((rn) => ({ roundNumber: rn, labelAr: `الجولة ${rn}`, isCurrent: false }));
  const currentRound = matches.filter((m) => m.status === 'finished').reduce((mx, m) => Math.max(mx, m.roundNumber), 1) || 1;
  const selectedRound = params.roundNumber || currentRound;

  return {
    sourceId: 'elheddaf',
    sourceNameAr: source.nameAr,
    division,
    rounds: rounds.map((r) => ({ ...r, isCurrent: r.roundNumber === currentRound })),
    selectedRound,
    matches: params.roundNumber ? matches.filter((m) => m.roundNumber === selectedRound) : matches,
    standings,
    clubs: Array.from(clubsMap.values()),
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

const AR_FR_MONTH_MAP: Record<string, string> = {
  جانفي: '01',
  يناير: '01',
  janvier: '01',
  فيفري: '02',
  فبراير: '02',
  fevrier: '02',
  février: '02',
  مارس: '03',
  mars: '03',
  أفريل: '04',
  افريل: '04',
  إبريل: '04',
  ابريل: '04',
  avril: '04',
  ماي: '05',
  مايو: '05',
  mai: '05',
  جوان: '06',
  يونيو: '06',
  juin: '06',
  جويلية: '07',
  يوليو: '07',
  juillet: '07',
  أوت: '08',
  اوت: '08',
  أغسطس: '08',
  اغسطس: '08',
  aout: '08',
  août: '08',
  سبتمبر: '09',
  septembre: '09',
  أكتوبر: '10',
  اكتوبر: '10',
  octobre: '10',
  نوفمبر: '11',
  novembre: '11',
  ديسمبر: '12',
  decembre: '12',
  décembre: '12',
};

function parseLocaleDateToIso(rawText: string, fallbackIso: string): string {
  const m = rawText.match(/\b(\d{1,2})\s+([\p{L}]+)\s+(20\d{2})\b/u);
  if (m) {
    const day = m[1].padStart(2, '0');
    const mon = AR_FR_MONTH_MAP[m[2].toLowerCase()];
    if (mon) return `${m[3]}-${mon}-${day}`;
  }
  return fallbackIso;
}

export function parseLrfBlidaHtml(
  html: string,
  source: MultiProviderSourceSpec,
  division: ProviderDivisionSpec
): { clubs: NormalizedProviderClub[]; matches: NormalizedProviderMatch[] } {
  const clubsMap = new Map<string, NormalizedProviderClub>();
  const matches: NormalizedProviderMatch[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  const blocks = html.split(/class="[^"]*match-card[^"]*"/gi);
  for (let i = 1; i < blocks.length; i += 1) {
    const prevContext = stripTags(blocks[i - 1].slice(-800));
    const chunk = blocks[i].slice(0, 5600);
    const imgs = [...chunk.matchAll(/<img[^>]+src="([^"]*teams-logos[^"]*)"[^>]*alt="([^"]+)"/gi)];
    if (imgs.length < 2) continue;
    const homeName = stripTags(imgs[0][2]);
    const awayName = stripTags(imgs[1][2]);
    const homeLogo = absUrl(source.origin, imgs[0][1]);
    const awayLogo = absUrl(source.origin, imgs[1][1]);
    const plain = stripTags(chunk);

    // Blida match cards wrap LTR score spans with title="الضيف" (away) before title="المستضيف" (home)
    const homeTitleMatch = chunk.match(/title="المستضيف"[^>]*>\s*(\d{1,2})\s*<\/span>/i);
    const awayTitleMatch = chunk.match(/title="الضيف"[^>]*>\s*(\d{1,2})\s*<\/span>/i);
    let homeScore: number | null = null;
    let awayScore: number | null = null;
    if (homeTitleMatch && awayTitleMatch) {
      homeScore = Number(homeTitleMatch[1]);
      awayScore = Number(awayTitleMatch[1]);
    } else {
      const scoreM = plain.match(/\b(\d{1,2})\s*[-:]\s*(\d{1,2})\b/);
      if (scoreM) {
        homeScore = Number(scoreM[1]);
        awayScore = Number(scoreM[2]);
      }
    }

    const roundMatchesPrev = [...prevContext.matchAll(/(?:الجولة|Journée)\s*(\d+)/gi)];
    const roundM =
      plain.match(/(?:الجولة|Journée)\s*(\d+)/i) ||
      (roundMatchesPrev.length > 0 ? roundMatchesPrev[roundMatchesPrev.length - 1] : null);
    const roundNumber = roundM ? Number(roundM[1]) : 1;
    const timeM = plain.match(/\b(\d{1,2}:\d{2})\b/);
    const dateIso = parseLocaleDateToIso(plain, todayIso);
    const venueM = plain.match(/الملعب\s*:\s*([^\n|•<]{2,60})/);

    clubsMap.set(homeName, {
      externalId: homeName,
      externalNamespace: 'blida-name',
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
      externalNamespace: 'blida-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: awayName,
      nameLatin: awayName,
      shortCode: makeShortCode(null, awayName),
      ...(awayLogo ? { logoUrl: awayLogo } : {}),
    });

    matches.push({
      externalId: `lrf-blida:${division.divisionKey}:r${roundNumber}:${homeName}:${awayName}`,
      externalNamespace: 'lrf_blida',
      sourceId: 'lrf_blida',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      roundNumber,
      roundLabelAr: `الجولة ${roundNumber}`,
      date: dateIso,
      time: timeM ? timeM[1] : '15:00',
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
      ...(venueM ? { venueName: venueM[1].trim() } : {}),
    });
  }

  return { clubs: Array.from(clubsMap.values()), matches };
}

export function parseLrfBlidaHomeStandings(
  homeHtml: string,
  source: MultiProviderSourceSpec,
  division: ProviderDivisionSpec
): { standings: NormalizedProviderStandingRow[]; clubs: NormalizedProviderClub[] } {
  const tables = [...homeHtml.matchAll(/<table[^>]*>[\s\S]*?<\/table>/gi)].map((m) => m[0]);
  const divIdx = division.divisionKey === 'r1' ? 0 : division.divisionKey === 'r2a' ? 1 : 2;
  const targetTable = tables[divIdx];
  if (!targetTable) return { standings: [], clubs: [] };

  const tbodyM = targetTable.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/i);
  const rowsHtml = (tbodyM ? tbodyM[1] : targetTable).split(/<tr[^>]*>/gi).slice(1);
  const standings: NormalizedProviderStandingRow[] = [];
  const clubs: NormalizedProviderClub[] = [];

  for (const row of rowsHtml) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (cells.length < 9) continue;
    const rankNum = Number(stripTags(cells[0]));
    if (!Number.isInteger(rankNum) || rankNum <= 0) continue;

    const nameM = cells[1].match(/<span[^>]*class="[^"]*team-name-text[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const nameAr = stripTags(nameM ? nameM[1] : cells[1]);
    if (!nameAr) continue;

    const logoM = cells[1].match(/<img[^>]+src="([^"]+)"/i);
    const logoUrl = absUrl(source.origin, logoM?.[1]);

    // Blida column order: #, الفريق, ل (played), ف (won), خ (lost!), ت (drawn!), +/- (diff), خصم (deducted), النقاط (points)
    const played = Number(stripTags(cells[2])) || 0;
    const won = Number(stripTags(cells[3])) || 0;
    const lost = Number(stripTags(cells[4])) || 0;
    const drawn = Number(stripTags(cells[5])) || 0;
    const diff = Number(stripTags(cells[6]).replace(/\+/g, '')) || 0;
    const deducted = Number(stripTags(cells[7])) || 0;
    const points = Number(stripTags(cells[8])) || 0;
    const pointsDelta = deducted > 0 ? -deducted : 0;

    const scored = Math.max(0, diff) + played;
    const conceded = Math.max(0, scored - diff);

    clubs.push({
      externalId: nameAr,
      externalNamespace: 'blida-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr,
      nameLatin: nameAr,
      shortCode: makeShortCode(null, nameAr),
      ...(logoUrl ? { logoUrl } : {}),
      pointsAdjustment: pointsDelta,
    });
    standings.push({
      externalId: nameAr,
      externalNamespace: 'blida-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      rank: rankNum,
      nameAr,
      nameLatin: nameAr,
      shortCode: makeShortCode(null, nameAr),
      ...(logoUrl ? { logoUrl } : {}),
      played,
      won,
      drawn,
      lost,
      scored,
      conceded,
      diff,
      points,
      pointsDelta,
    });
  }

  return { standings, clubs };
}

export async function browseLrfBlidaDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
}): Promise<ProviderBrowseResponse> {
  const [calHtml, homeHtml] = await Promise.all([
    fetchAllowlistedText(params.source.origin, `calendar/${params.division.divisionKey}`).catch(() => ''),
    fetchAllowlistedText(params.source.origin, '').catch(() => ''),
  ]);
  const parsed = parseLrfBlidaHtml(calHtml, params.source, params.division);
  const homeParsed = parseLrfBlidaHomeStandings(homeHtml, params.source, params.division);
  const computedStandings = computeStandingsFromMatches({
    matches: parsed.matches,
    clubs: parsed.clubs,
    targetNodeId: params.division.targetNodeId,
    sportType: 'football',
    gender: 'men',
    season: params.division.season,
  });
  const computedByName = new Map(computedStandings.map((r) => [r.nameAr, r]));

  const standings =
    homeParsed.standings.length > 0
      ? homeParsed.standings.map((row) => {
          const comp = computedByName.get(row.nameAr);
          if (comp && comp.played === row.played && comp.scored > 0) {
            return { ...row, scored: comp.scored, conceded: comp.conceded };
          }
          return row;
        })
      : computedStandings;

  const clubsMap = new Map<string, NormalizedProviderClub>();
  for (const c of [...homeParsed.clubs, ...parsed.clubs]) {
    if (!clubsMap.has(c.nameAr)) clubsMap.set(c.nameAr, c);
  }

  const roundSet = Array.from(new Set(parsed.matches.map((m) => m.roundNumber))).sort((a, b) => a - b);
  return {
    sourceId: 'lrf_blida',
    sourceNameAr: params.source.nameAr,
    division: params.division,
    rounds:
      roundSet.length > 0
        ? roundSet.map((r, i) => ({ roundNumber: r, labelAr: `الجولة ${r}`, isCurrent: i === roundSet.length - 1 }))
        : [{ roundNumber: 1, labelAr: 'الجولة 1', isCurrent: true }],
    selectedRound: roundSet[roundSet.length - 1] || 1,
    matches: parsed.matches,
    standings,
    clubs: Array.from(clubsMap.values()),
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

export function parseLrfOranCalHtml(
  html: string,
  division: ProviderDivisionSpec
): { clubs: NormalizedProviderClub[]; matches: NormalizedProviderMatch[] } {
  const clubsMap = new Map<string, NormalizedProviderClub>();
  const matches: NormalizedProviderMatch[] = [];
  let currentRound = 1;
  let currentDate = new Date().toISOString().slice(0, 10);

  const tokens = html.split(/<tr/gi);
  for (const rawRow of tokens) {
    const cleanText = stripTags(rawRow);
    const roundMatch = cleanText.match(/Journ[ée]+e\s*n[°º]?\s*(\d+)/i);
    if (roundMatch) {
      currentRound = Number(roundMatch[1]);
      continue;
    }
    const dateMatch = cleanText.match(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/);
    if (dateMatch && !rawRow.includes('matche.php')) {
      currentDate = `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
      continue;
    }
    const rowMatch = rawRow.match(
      /<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>[\s\S]*?href="[^"]*matche\.php\?id_matche=(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i
    );
    if (!rowMatch) continue;
    const homeName = stripTags(rowMatch[1]);
    const matchId = rowMatch[2];
    const centerText = stripTags(rowMatch[3]);
    const awayName = stripTags(rowMatch[4]);
    if (!homeName || !awayName) continue;

    const scoreM = centerText.match(/^(\d{1,2})\s*[-:]\s*(\d{1,2})$/);
    const homeScore = scoreM ? Number(scoreM[1]) : null;
    const awayScore = scoreM ? Number(scoreM[2]) : null;

    clubsMap.set(homeName, {
      externalId: homeName,
      externalNamespace: 'oran-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: homeName,
      nameLatin: homeName,
      shortCode: makeShortCode(null, homeName),
    });
    clubsMap.set(awayName, {
      externalId: awayName,
      externalNamespace: 'oran-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: awayName,
      nameLatin: awayName,
      shortCode: makeShortCode(null, awayName),
    });

    matches.push({
      externalId: `lrf-oran:${matchId}`,
      externalNamespace: 'lrf_oran',
      sourceId: 'lrf_oran',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      roundNumber: currentRound,
      roundLabelAr: `الجولة ${currentRound}`,
      date: currentDate,
      time: '15:00',
      status: homeScore !== null && awayScore !== null ? 'finished' : 'scheduled',
      homeNameAr: homeName,
      homeNameLatin: homeName,
      homeShortCode: makeShortCode(null, homeName),
      awayNameAr: awayName,
      awayNameLatin: awayName,
      awayShortCode: makeShortCode(null, awayName),
      homeScore,
      awayScore,
    });
  }

  return { clubs: Array.from(clubsMap.values()), matches };
}

export async function browseLrfOranDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  let html = await fetchAllowlistedText(
    params.source.origin,
    `championnat/cal_ajax.php?d=${params.division.divisionKey}&s=11`
  );
  let parsed = parseLrfOranCalHtml(html, params.division);
  if (parsed.matches.length === 0) {
    html = await fetchAllowlistedText(
      params.source.origin,
      `championnat/cal_ajax.php?d=${params.division.divisionKey}&s=10`
    );
    parsed = parseLrfOranCalHtml(html, params.division);
  }
  const standings = computeStandingsFromMatches({
    matches: parsed.matches,
    clubs: parsed.clubs,
    targetNodeId: params.division.targetNodeId,
    sportType: 'football',
    gender: 'men',
    season: params.division.season,
  });
  const roundSet = Array.from(new Set(parsed.matches.map((m) => m.roundNumber))).sort((a, b) => a - b);
  const selectedRound = params.roundNumber && roundSet.includes(params.roundNumber)
    ? params.roundNumber
    : roundSet[roundSet.length - 1] || 1;

  return {
    sourceId: 'lrf_oran',
    sourceNameAr: params.source.nameAr,
    division: params.division,
    rounds: roundSet.map((rn) => ({ roundNumber: rn, labelAr: `الجولة ${rn}`, isCurrent: rn === selectedRound })),
    selectedRound,
    matches: params.roundNumber ? parsed.matches.filter((m) => m.roundNumber === selectedRound) : parsed.matches,
    standings,
    clubs: parsed.clubs,
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

export function parseLrfAnnabaStandingsHtml(
  html: string,
  origin: string,
  division: ProviderDivisionSpec
): { standings: NormalizedProviderStandingRow[]; clubs: NormalizedProviderClub[] } {
  const standings: NormalizedProviderStandingRow[] = [];
  const clubs: NormalizedProviderClub[] = [];

  const tableM = html.match(/<table[^>]*class="[^"]*table[^"]*"[^>]*>([\s\S]*?)<\/table>/i);
  if (!tableM) return { standings, clubs };

  const rows = tableM[1].split(/<tr[^>]*>/gi).slice(1);
  for (const row of rows) {
    const tdEntries = [...row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/gi)].map((m) => ({
      attrs: m[1] || '',
      html: m[2] || '',
    }));
    if (tdEntries.length < 9) continue;
    const rankNum = Number(stripTags(tdEntries[0].html));
    if (!Number.isInteger(rankNum) || rankNum <= 0) continue;

    let teamIdx = tdEntries.findIndex((c) => /rankingrow_teamname|\bteam\b/i.test(c.attrs));
    if (teamIdx < 0) {
      teamIdx = tdEntries.findIndex(
        (c, i) => i >= 1 && i <= 4 && /<span\b|<a\b/i.test(c.html) && stripTags(c.html).length > 1 && !/^\(\d+\)$/.test(stripTags(c.html))
      );
    }
    if (teamIdx < 0) teamIdx = 2;

    const cleanTeamHtml = tdEntries[teamIdx].html.replace(/<div[^>]*style="display:none;"[\s\S]*?<\/div>/gi, '');
    const name = stripTags(cleanTeamHtml);
    if (!name || /^\d+$/.test(name)) continue;
    const logoMatch = row.match(/<img[^>]+src="([^"]*(?:placeholders|clubs|teams)[^"]*)"/i) || row.match(/<img[^>]+src="([^"]+)"/i);
    const logoUrl = absUrl(origin, logoMatch?.[1]);

    const numCells = tdEntries
      .slice(teamIdx + 1)
      .map((c) => Number(stripTags(c.html)))
      .filter((n) => Number.isFinite(n));
    if (numCells.length < 7) continue;

    // JoomLeague Annaba order: Pts, J, G, N, P, BP, BC, +/-
    const [points, played, won, drawn, lost, scored, conceded, diffVal] = numCells;
    clubs.push({
      externalId: name,
      externalNamespace: 'annaba-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: name,
      nameLatin: name,
      shortCode: makeShortCode(null, name),
      ...(logoUrl ? { logoUrl } : {}),
    });
    standings.push({
      externalId: name,
      externalNamespace: 'annaba-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      rank: rankNum,
      nameAr: name,
      nameLatin: name,
      shortCode: makeShortCode(null, name),
      ...(logoUrl ? { logoUrl } : {}),
      played,
      won,
      drawn,
      lost,
      scored,
      conceded,
      diff: Number.isFinite(diffVal) ? diffVal : scored - conceded,
      points,
      pointsDelta: 0,
    });
  }

  return { standings, clubs };
}

export function parseLrfAnnabaFixturesHtml(
  html: string,
  origin: string,
  division: ProviderDivisionSpec,
  fallbackRound = 1
): { matches: NormalizedProviderMatch[]; clubs: NormalizedProviderClub[] } {
  const fixTableM = html.match(/<table[^>]*class=['"]fixtures-results['"][^>]*>([\s\S]*?)<\/table>/i);
  if (!fixTableM) return { matches: [], clubs: [] };

  const clubsMap = new Map<string, NormalizedProviderClub>();
  const matches: NormalizedProviderMatch[] = [];
  let currentRound = fallbackRound;
  let currentDate = new Date().toISOString().slice(0, 10);

  const trs = fixTableM[1].split(/<tr/gi).slice(1);
  for (const rawRow of trs) {
    if (/sectiontableheader/i.test(rawRow)) {
      const hdrText = stripTags(rawRow);
      const rm = hdrText.match(/(\d+)[èe](?:me|re)?\s+Journ[ée]+e/i);
      if (rm) currentRound = Number(rm[1]);
      currentDate = parseLocaleDateToIso(hdrText, currentDate);
      continue;
    }
    if (!/sectiontableentry/i.test(rawRow)) continue;

    const cleanRow = rawRow.replace(/<div[^>]*style="display:none;"[\s\S]*?<\/div>/gi, '');
    const timeM = cleanRow.match(/class=['"]dtstart['"][^>]*>[\s\S]*?(\d{1,2}:\d{2})/i);
    const rightM = cleanRow.match(/<td[^>]*class=['"]right['"][^>]*>([\s\S]*?)<\/td>/i);
    const leftM = cleanRow.match(/<td[^>]*class=['"]left['"][^>]*>([\s\S]*?)<\/td>/i);
    const scoreM = cleanRow.match(/<td[^>]*class=['"]score['"][^>]*>([\s\S]*?)<\/td>/i);
    if (!rightM || !leftM) continue;

    const homeName = stripTags(rightM[1]);
    const awayName = stripTags(leftM[1]);
    if (!homeName || !awayName) continue;

    const imgs = [...cleanRow.matchAll(/<img[^>]+src="([^"]+)"[^>]*class="[^"]*teamlogo[^"]*"/gi)];
    const homeLogo = absUrl(origin, imgs[0]?.[1]);
    const awayLogo = absUrl(origin, imgs[1]?.[1]);

    const scoreText = stripTags(scoreM?.[1] || '');
    const scoreNums = scoreText.match(/(\d{1,2})\s*-\s*(\d{1,2})/);
    const homeScore = scoreNums ? Number(scoreNums[1]) : null;
    const awayScore = scoreNums ? Number(scoreNums[2]) : null;
    const matchLinkId = cleanRow.match(/\/(\d+)-[a-z0-9-]+_[a-z0-9-]+/i)?.[1];

    clubsMap.set(homeName, {
      externalId: homeName,
      externalNamespace: 'annaba-name',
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
      externalNamespace: 'annaba-name',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      nameAr: awayName,
      nameLatin: awayName,
      shortCode: makeShortCode(null, awayName),
      ...(awayLogo ? { logoUrl: awayLogo } : {}),
    });

    matches.push({
      externalId: matchLinkId
        ? `lrf-annaba:${matchLinkId}`
        : `lrf-annaba:${division.divisionKey}:r${currentRound}:${homeName}:${awayName}`,
      externalNamespace: 'lrf_annaba',
      sourceId: 'lrf_annaba',
      targetNodeId: division.targetNodeId,
      sportType: 'football',
      gender: 'men',
      season: division.season,
      roundNumber: currentRound,
      roundLabelAr: `الجولة ${currentRound}`,
      date: currentDate,
      time: timeM ? timeM[1] : '15:00',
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

  return { matches, clubs: Array.from(clubsMap.values()) };
}

export async function browseLrfAnnabaDivision(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
  roundNumber?: number;
}): Promise<ProviderBrowseResponse> {
  const [resHtml, classHtml] = await Promise.all([
    fetchAllowlistedText(params.source.origin, `2016/resultats/${params.division.divisionKey}`).catch(() => ''),
    fetchAllowlistedText(params.source.origin, `2016/classements/${params.division.divisionKey}`).catch(() => ''),
  ]);

  const stParsed = parseLrfAnnabaStandingsHtml(classHtml, params.source.origin, params.division);

  const selectM = resHtml.match(/<select[^>]*id="select-round"[^>]*>([\s\S]*?)<\/select>/i);
  const roundOptions = selectM
    ? [...selectM[1].matchAll(/<option[^>]+value="([^"]+)"[^>]*>([\s\S]*?)<\/option>/gi)].map((m) => {
        const label = stripTags(m[2]);
        const rnM = label.match(/(\d+)/);
        return {
          path: m[1].replace(/^\/+/, ''),
          roundNumber: rnM ? Number(rnM[1]) : 1,
          labelAr: `الجولة ${rnM ? Number(rnM[1]) : 1}`,
        };
      })
    : [];

  const allMatches: NormalizedProviderMatch[] = [];
  const clubsMap = new Map<string, NormalizedProviderClub>();
  for (const c of stParsed.clubs) clubsMap.set(c.nameAr, c);

  const baseParsed = parseLrfAnnabaFixturesHtml(resHtml, params.source.origin, params.division);
  allMatches.push(...baseParsed.matches);
  for (const c of baseParsed.clubs) {
    if (!clubsMap.has(c.nameAr)) clubsMap.set(c.nameAr, c);
  }

  // Also fetch recent played rounds (e.g. last 2 rounds before the final option, or requested roundNumber)
  const targetRoundOpts = params.roundNumber
    ? roundOptions.filter((r) => r.roundNumber === params.roundNumber)
    : roundOptions.slice(-3, -1);

  if (targetRoundOpts.length > 0) {
    const extraPages = await Promise.all(
      targetRoundOpts.map((opt) =>
        fetchAllowlistedText(params.source.origin, opt.path)
          .then((html) => ({ rn: opt.roundNumber, html }))
          .catch(() => null)
      )
    );
    const seenIds = new Set(allMatches.map((m) => m.externalId));
    for (const pg of extraPages) {
      if (!pg) continue;
      const p = parseLrfAnnabaFixturesHtml(pg.html, params.source.origin, params.division, pg.rn);
      for (const c of p.clubs) {
        if (!clubsMap.has(c.nameAr)) clubsMap.set(c.nameAr, c);
      }
      for (const m of p.matches) {
        if (!seenIds.has(m.externalId)) {
          seenIds.add(m.externalId);
          allMatches.push(m);
        }
      }
    }
  }

  const finishedMax = allMatches
    .filter((m) => m.status === 'finished')
    .reduce((mx, m) => Math.max(mx, m.roundNumber), 0);
  const selectedRound =
    params.roundNumber || finishedMax || roundOptions[roundOptions.length - 1]?.roundNumber || 1;

  return {
    sourceId: 'lrf_annaba',
    sourceNameAr: params.source.nameAr,
    division: params.division,
    rounds:
      roundOptions.length > 0
        ? roundOptions.map((r) => ({
            roundNumber: r.roundNumber,
            labelAr: r.labelAr,
            isCurrent: r.roundNumber === selectedRound,
          }))
        : [{ roundNumber: selectedRound, labelAr: `الجولة ${selectedRound}`, isCurrent: true }],
    selectedRound,
    matches: params.roundNumber
      ? allMatches.filter((m) => m.roundNumber === selectedRound)
      : allMatches,
    standings: stParsed.standings,
    clubs: Array.from(clubsMap.values()),
    warnings: [],
    fetchedAt: new Date().toISOString(),
  };
}

export async function browseFabbPosts(params: {
  source: MultiProviderSourceSpec;
  division: ProviderDivisionSpec;
}): Promise<ProviderBrowseResponse> {
  const warnings: ProviderDiagnosticWarning[] = [];
  let bulletins: ProviderBulletinsDto[] = [];
  try {
    const raw = await fetchAllowlistedText(params.source.origin, 'wp-json/wp/v2/posts?per_page=15', true);
    const posts = JSON.parse(raw) as {
      id?: number;
      date?: string;
      link?: string;
      title?: { rendered?: string };
      content?: { rendered?: string };
      excerpt?: { rendered?: string };
    }[];
    bulletins = (posts || []).map((p) => {
      const content = p.content?.rendered || '';
      const pdfs = [...content.matchAll(/href="(https?:\/\/[^"]+\.pdf)"/gi)].map((m) => m[1]);
      return {
        id: String(p.id || ''),
        titleAr: stripTags(p.title?.rendered || 'بلاغ الاتحادية الجزائرية لكرة السلة'),
        url: p.link || 'https://fabb.dz/',
        publishedAt: (p.date || '').slice(0, 10),
        pdfLinks: Array.from(new Set(pdfs)),
        excerpt: stripTags(p.excerpt?.rendered || '').slice(0, 180),
      };
    });
  } catch {
    warnings.push({
      sourceId: 'fabb',
      code: 'upstream_timeout',
      messageAr: 'تعذر الوصول مؤقتاً إلى أخبار fabb.dz؛ الرزنامة الرسمية 2026/2027 (544 مباراة) محمّلة بالفعل في التطبيق.',
    });
  }

  return {
    sourceId: 'fabb',
    sourceNameAr: params.source.nameAr,
    division: params.division,
    rounds: [{ roundNumber: 1, labelAr: 'بلاغات ورزنامة FABB الرسمية 2026/2027', isCurrent: true }],
    selectedRound: 1,
    matches: [],
    standings: [],
    clubs: [],
    bulletins,
    warnings,
    fetchedAt: new Date().toISOString(),
  };
}
