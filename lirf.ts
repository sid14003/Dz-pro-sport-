export const LIRF_ORIGIN = 'https://www.lirf.dz';
export const DEFAULT_LIRF_SEASON_ID = 6; // 2026/2027
export const DEFAULT_LIRF_SEASON_LABEL = '2026/2027';

export interface LirfGroupMapping {
  lirfDivisionId: number;
  branchId: string;
  labelAr: string;
  labelLatin: string;
  order: number;
}

export const LIRF_GROUP_MAPPINGS: readonly LirfGroupMapping[] = [
  {
    lirfDivisionId: 4276,
    branchId: 'dz-inter-regions-centre-west',
    labelAr: 'الوسط غرب',
    labelLatin: 'Centre West',
    order: 1,
  },
  {
    lirfDivisionId: 4274,
    branchId: 'dz-inter-regions-centre-east',
    labelAr: 'الوسط شرق',
    labelLatin: 'Centre East',
    order: 2,
  },
  {
    lirfDivisionId: 4275,
    branchId: 'dz-inter-regions-east',
    labelAr: 'الشرق',
    labelLatin: 'East',
    order: 3,
  },
  {
    lirfDivisionId: 4277,
    branchId: 'dz-inter-regions-west',
    labelAr: 'الغرب',
    labelLatin: 'West',
    order: 4,
  },
  {
    lirfDivisionId: 4278,
    branchId: 'dz-inter-regions-sud-east',
    labelAr: 'الجنوب شرق',
    labelLatin: 'Sud East',
    order: 5,
  },
  {
    lirfDivisionId: 4279,
    branchId: 'dz-inter-regions-sud-west-a',
    labelAr: 'الجنوب غرب أ',
    labelLatin: 'Sud West A',
    order: 6,
  },
  {
    lirfDivisionId: 4280,
    branchId: 'dz-inter-regions-sud-west-b',
    labelAr: 'الجنوب غرب ب',
    labelLatin: 'Sud West B',
    order: 7,
  },
];

export const LIRF_BY_DIVISION_ID = new Map<number, LirfGroupMapping>(
  LIRF_GROUP_MAPPINGS.map((g) => [g.lirfDivisionId, g])
);

export const LIRF_BY_BRANCH_ID = new Map<string, LirfGroupMapping>(
  LIRF_GROUP_MAPPINGS.map((g) => [g.branchId, g])
);

export interface LirfDivisionMeta {
  lirfDivisionId: number;
  branchId: string;
  labelAr: string;
  labelLatin: string;
  totalRounds: number;
  currentCalendarRound: number;
  currentRankingRound: number;
}

export interface LirfClubDto {
  lirfId: number;
  branchId: string;
  nameAr: string;
  shortAr?: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  stadiumName?: string;
}

export interface LirfMatchDto {
  lirfMatchId: number;
  lirfDivisionId: number;
  branchId: string;
  season: string;
  roundNumber: number;
  roundLabelAr: string;
  date: string;
  dateDisplayAr?: string;
  time: string;
  timestamp: number;
  status: 'scheduled' | 'live' | 'finished' | 'postponed';
  liveTime?: string | null;
  homeLirfId: number;
  homeNameAr: string;
  homeNameLatin: string;
  homeShortCode: string;
  homeLogoUrl?: string;
  awayLirfId: number;
  awayNameAr: string;
  awayNameLatin: string;
  awayShortCode: string;
  awayLogoUrl?: string;
  homeScore: number | null;
  awayScore: number | null;
  venueName?: string;
  decision: string;
  forfeited?: boolean;
  noAudience?: boolean;
}

export interface LirfStandingDto {
  lirfId: number;
  branchId: string;
  rank: number;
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
  diff: number;
  points: number;
  pointsDelta: number;
  isWithdrawn: boolean;
  noteAr?: string;
}

export interface LirfCalendarBrowseResult {
  seasonId: number;
  seasonLabel: string;
  division: LirfDivisionMeta;
  selectedMatchday: number;
  rounds: { roundNumber: number; nameAr: string; isCurrent: boolean }[];
  matches: LirfMatchDto[];
  rankings: LirfStandingDto[];
  rankingMatchday: number;
  fetchedAt: string;
}

export interface LirfSyncResult {
  seasonId: number;
  seasonLabel: string;
  divisions: LirfDivisionMeta[];
  clubs: LirfClubDto[];
  matches: LirfMatchDto[];
  standings: LirfStandingDto[];
  syncedRoundsByBranch: Record<string, number[]>;
  fetchedAt: string;
}

interface RawLirfClub {
  id?: number;
  surname?: string;
  name?: string;
  imageUrl?: string | null;
}

interface RawLirfMatch {
  id?: number;
  homeClub?: RawLirfClub;
  awayClub?: RawLirfClub;
  group?: { id?: number; name?: string };
  homeScore?: string | number | null;
  awayScore?: string | number | null;
  date?: string | null;
  time?: string | null;
  stade?: string | null;
  noAudience?: boolean;
  decision?: string;
  stopped?: boolean;
  forfieted?: boolean;
  generalWhithDrawAl?: boolean;
  penalized?: boolean;
  lost?: boolean;
  round?: string;
  live?: boolean;
  liveTime?: string | null;
  matchStartTimestamp?: number | null;
}

interface RawLirfRankRow {
  id?: number;
  imageUrl?: string | null;
  name?: string;
  surname?: string;
  points?: number;
  matches_played?: number;
  defeat?: number;
  diff?: number;
  wins?: number;
  nul?: number;
  goals_plus?: number;
  goals_minus?: number;
  obs_points?: string | null;
  isWithdrawn?: boolean;
}

interface RawRoundsResponse {
  rounds?: { roundNumber?: number; name?: string; isCurrent?: boolean }[];
  selectedRoundNumber?: number;
}

const ARABIC_MONTHS: Record<string, string> = {
  'يناير': '01',
  'جانفي': '01',
  'فبراير': '02',
  'فيفري': '02',
  'مارس': '03',
  'أفريل': '04',
  'ابريل': '04',
  'أبريل': '04',
  'ماي': '05',
  'مايو': '05',
  'يونيو': '06',
  'جوان': '06',
  'يوليو': '07',
  'جويلية': '07',
  'أغسطس': '08',
  'أوت': '08',
  'سبتمبر': '09',
  'أكتوبر': '10',
  'نوفمبر': '11',
  'ديسمبر': '12',
};

const ALGIERS_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ALGIERS_TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Algiers',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const CACHE_TTL_MS = 60_000;
const META_CACHE_TTL_MS = 10 * 60_000;
const responseCache = new Map<string, { value: unknown; expiresAt: number }>();

function getCached<T>(key: string): T | null {
  const hit = responseCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value as T;
  }
  return null;
}

function setCached(key: string, value: unknown, ttlMs = CACHE_TTL_MS): void {
  if (responseCache.size > 300) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeLirfLogoUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('https://www.lirf.dz/')) return trimmed;
  if (trimmed.startsWith('/')) return `${LIRF_ORIGIN}${trimmed}`;
  return undefined;
}

function parseScoreVal(val: string | number | null | undefined): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
    return Math.trunc(val);
  }
  if (typeof val === 'string') {
    const cleaned = val.trim();
    if (/^\d{1,2}$/.test(cleaned)) {
      return Number(cleaned);
    }
  }
  return null;
}

export function parseLirfDateTime(
  matchStartTimestamp?: number | null,
  dateAr?: string | null,
  timeStr?: string | null
): { date: string; time: string; timestamp: number } {
  const safeTimeFromStr =
    typeof timeStr === 'string' && /^\d{1,2}:\d{2}$/.test(timeStr.trim())
      ? timeStr.trim().padStart(5, '0')
      : '15:00';

  if (typeof matchStartTimestamp === 'number' && Number.isFinite(matchStartTimestamp) && matchStartTimestamp > 1_000_000_000) {
    const dt = new Date(matchStartTimestamp * 1000);
    if (!Number.isNaN(dt.getTime())) {
      const isoDate = ALGIERS_DATE_FMT.format(dt);
      const algTime = ALGIERS_TIME_FMT.format(dt);
      return {
        date: isoDate,
        time: algTime && algTime !== '24:00' ? algTime : safeTimeFromStr,
        timestamp: matchStartTimestamp * 1000,
      };
    }
  }

  if (typeof dateAr === 'string' && dateAr.trim()) {
    const m = dateAr.match(/(\d{1,2})\s+([^\s]+)\s+(20\d{2})/);
    if (m) {
      const dd = m[1].padStart(2, '0');
      const mm = ARABIC_MONTHS[m[2]] || '01';
      const yyyy = m[3];
      const dateIso = `${yyyy}-${mm}-${dd}`;
      const ts = Date.parse(`${dateIso}T${safeTimeFromStr}:00+01:00`);
      return {
        date: dateIso,
        time: safeTimeFromStr,
        timestamp: Number.isFinite(ts) ? ts : Date.now(),
      };
    }
  }

  const fallbackDate = ALGIERS_DATE_FMT.format(new Date());
  return {
    date: fallbackDate,
    time: safeTimeFromStr,
    timestamp: Date.now(),
  };
}

function mapLirfStatus(raw: RawLirfMatch, homeScore: number | null, awayScore: number | null): LirfMatchDto['status'] {
  if (raw.live) return 'live';
  if (raw.stopped) return 'postponed';
  const decision = String(raw.decision || '').toUpperCase();
  if (
    decision === 'PLAYED' ||
    raw.forfieted ||
    raw.lost ||
    (homeScore !== null && awayScore !== null)
  ) {
    return 'finished';
  }
  return 'scheduled';
}

function sanitizePositiveInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isInteger(num) || num < min || num > max) return fallback;
  return num;
}

function sanitizeShortCode(rawCode?: string | null, fallbackName?: string): string {
  const clean = String(rawCode || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  if (clean.length >= 2) return clean;
  const fromName = String(fallbackName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 5);
  return fromName.length >= 2 ? fromName : 'DZ';
}

async function fetchLirfJson<T>(locale: 'ar' | 'en', pathAndQuery: string, ttlMs = CACHE_TTL_MS): Promise<T> {
  if (locale !== 'ar' && locale !== 'en') {
    throw new Error('Invalid LIRF locale');
  }
  const cacheKey = `${locale}:${pathAndQuery}`;
  const cached = getCached<T>(cacheKey);
  if (cached !== null) return cached;

  const targetUrl = new URL(`/${locale}/${pathAndQuery.replace(/^\/+/, '')}`, LIRF_ORIGIN);
  if (targetUrl.origin !== LIRF_ORIGIN) {
    throw new Error('Disallowed LIRF origin');
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(targetUrl.toString(), {
        method: 'GET',
        signal: AbortSignal.timeout(14_000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DZProSport/2.0)',
          Accept: 'application/json, text/plain, */*',
          Connection: 'close',
        },
      });
      if (!res.ok) {
        throw new Error(`LIRF HTTP ${res.status}`);
      }
      const data = (await res.json()) as T;
      setCached(cacheKey, data, ttlMs);
      return data;
    } catch (err) {
      lastError = err;
      if (attempt < 2) {
        await sleep(220 * (attempt + 1));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to fetch from lirf.dz');
}

async function runWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function consume() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
      await sleep(60);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, () => consume()));
  return results;
}

export async function fetchLirfDivisionMeta(
  lirfDivisionId: number,
  seasonId = DEFAULT_LIRF_SEASON_ID
): Promise<LirfDivisionMeta> {
  const mapping = LIRF_BY_DIVISION_ID.get(lirfDivisionId);
  if (!mapping) {
    throw new Error('معرف مجموعة ما بين الرابطات غير صالح.');
  }
  const safeSeason = sanitizePositiveInt(seasonId, 1, 20, DEFAULT_LIRF_SEASON_ID);
  const [calRounds, rankRounds] = await Promise.all([
    fetchLirfJson<RawRoundsResponse>(
      'ar',
      `calendar-rounds-data?season=${safeSeason}&competition=${mapping.lirfDivisionId}`,
      META_CACHE_TTL_MS
    ),
    fetchLirfJson<RawRoundsResponse>(
      'ar',
      `ranking-rounds-data?season=${safeSeason}&competition=${mapping.lirfDivisionId}`,
      META_CACHE_TTL_MS
    ),
  ]);
  const totalRounds = Array.isArray(calRounds?.rounds) && calRounds.rounds.length > 0 ? calRounds.rounds.length : 30;
  const calSel = sanitizePositiveInt(calRounds?.selectedRoundNumber, 1, totalRounds, 1);
  const rankSel = sanitizePositiveInt(rankRounds?.selectedRoundNumber, 1, totalRounds, calSel);
  return {
    lirfDivisionId: mapping.lirfDivisionId,
    branchId: mapping.branchId,
    labelAr: mapping.labelAr,
    labelLatin: mapping.labelLatin,
    totalRounds,
    currentCalendarRound: calSel,
    currentRankingRound: rankSel,
  };
}

export async function fetchLirfRoundMatches(
  lirfDivisionId: number,
  roundNumber: number,
  seasonId = DEFAULT_LIRF_SEASON_ID,
  seasonLabel = DEFAULT_LIRF_SEASON_LABEL
): Promise<LirfMatchDto[]> {
  const mapping = LIRF_BY_DIVISION_ID.get(lirfDivisionId);
  if (!mapping) {
    throw new Error('معرف مجموعة ما بين الرابطات غير صالح.');
  }
  const safeSeason = sanitizePositiveInt(seasonId, 1, 20, DEFAULT_LIRF_SEASON_ID);
  const safeRound = sanitizePositiveInt(roundNumber, 1, 38, 1);

  const [arMatches, enMatches] = await Promise.all([
    fetchLirfJson<RawLirfMatch[]>(
      'ar',
      `calendar-data?division=${mapping.lirfDivisionId}&season=${safeSeason}&matchday=${safeRound}`
    ),
    fetchLirfJson<RawLirfMatch[]>(
      'en',
      `calendar-data?division=${mapping.lirfDivisionId}&season=${safeSeason}&matchday=${safeRound}`
    ).catch(() => [] as RawLirfMatch[]),
  ]);

  const enById = new Map<number, RawLirfMatch>();
  if (Array.isArray(enMatches)) {
    for (const m of enMatches) {
      if (typeof m?.id === 'number') enById.set(m.id, m);
    }
  }

  if (!Array.isArray(arMatches)) return [];

  return arMatches
    .filter((m): m is RawLirfMatch & { id: number } => typeof m?.id === 'number')
    .map((m) => {
      const en = enById.get(m.id);
      const homeScore = parseScoreVal(m.homeScore);
      const awayScore = parseScoreVal(m.awayScore);
      const { date, time, timestamp } = parseLirfDateTime(m.matchStartTimestamp, m.date, m.time);
      const status = mapLirfStatus(m, homeScore, awayScore);
      const homeNameAr = String(m.homeClub?.name || en?.homeClub?.name || '').trim();
      const homeNameLatin = String(en?.homeClub?.name || m.homeClub?.name || '').trim();
      const awayNameAr = String(m.awayClub?.name || en?.awayClub?.name || '').trim();
      const awayNameLatin = String(en?.awayClub?.name || m.awayClub?.name || '').trim();
      const homeShortCode = sanitizeShortCode(en?.homeClub?.surname, homeNameLatin);
      const awayShortCode = sanitizeShortCode(en?.awayClub?.surname, awayNameLatin);
      const venueClean = typeof m.stade === 'string' && m.stade.trim() && m.stade.trim() !== '-' ? m.stade.trim() : undefined;

      return {
        lirfMatchId: m.id,
        lirfDivisionId: mapping.lirfDivisionId,
        branchId: mapping.branchId,
        season: seasonLabel,
        roundNumber: safeRound,
        roundLabelAr: String(m.round || `الجولة ${safeRound}`).trim(),
        date,
        ...(typeof m.date === 'string' && m.date.trim() ? { dateDisplayAr: m.date.trim() } : {}),
        time,
        timestamp,
        status,
        ...(m.liveTime ? { liveTime: m.liveTime } : {}),
        homeLirfId: Number(m.homeClub?.id || 0),
        homeNameAr,
        homeNameLatin,
        homeShortCode,
        homeLogoUrl: normalizeLirfLogoUrl(m.homeClub?.imageUrl),
        awayLirfId: Number(m.awayClub?.id || 0),
        awayNameAr,
        awayNameLatin,
        awayShortCode,
        awayLogoUrl: normalizeLirfLogoUrl(m.awayClub?.imageUrl),
        homeScore: status === 'finished' || status === 'live' ? (homeScore ?? 0) : null,
        awayScore: status === 'finished' || status === 'live' ? (awayScore ?? 0) : null,
        ...(venueClean ? { venueName: venueClean } : {}),
        decision: String(m.decision || 'NOT_PLAYED'),
        ...(m.forfieted ? { forfeited: true } : {}),
        ...(m.noAudience ? { noAudience: true } : {}),
      };
    });
}

export async function fetchLirfRankings(
  lirfDivisionId: number,
  roundNumber: number,
  seasonId = DEFAULT_LIRF_SEASON_ID
): Promise<LirfStandingDto[]> {
  const mapping = LIRF_BY_DIVISION_ID.get(lirfDivisionId);
  if (!mapping) {
    throw new Error('معرف مجموعة ما بين الرابطات غير صالح.');
  }
  const safeSeason = sanitizePositiveInt(seasonId, 1, 20, DEFAULT_LIRF_SEASON_ID);
  const safeRound = sanitizePositiveInt(roundNumber, 1, 38, 1);

  const [arRows, enRows] = await Promise.all([
    fetchLirfJson<RawLirfRankRow[]>(
      'ar',
      `ranking-data?division=${mapping.lirfDivisionId}&season=${safeSeason}&matchday=${safeRound}`
    ),
    fetchLirfJson<RawLirfRankRow[]>(
      'en',
      `ranking-data?division=${mapping.lirfDivisionId}&season=${safeSeason}&matchday=${safeRound}`
    ).catch(() => [] as RawLirfRankRow[]),
  ]);

  const enById = new Map<number, RawLirfRankRow>();
  if (Array.isArray(enRows)) {
    for (const r of enRows) {
      if (typeof r?.id === 'number') enById.set(r.id, r);
    }
  }

  if (!Array.isArray(arRows)) return [];

  return arRows
    .filter((r): r is RawLirfRankRow & { id: number } => typeof r?.id === 'number')
    .map((r, index) => {
      const en = enById.get(r.id);
      const played = Number(r.matches_played || 0);
      const won = Number(r.wins || 0);
      const drawn = Number(r.nul || 0);
      const lost = Number(r.defeat || 0);
      const scored = Number(r.goals_plus || 0);
      const conceded = Number(r.goals_minus || 0);
      const diff = Number(r.diff ?? scored - conceded);
      const points = Number(r.points ?? won * 3 + drawn);
      const expectedRawPts = won * 3 + drawn;
      const pointsDelta = points - expectedRawPts;
      const nameAr = String(r.name || en?.name || '').trim();
      const nameLatin = String(en?.name || r.name || '').trim();
      const shortCode = sanitizeShortCode(en?.surname, nameLatin);
      const noteRaw = typeof r.obs_points === 'string' ? r.obs_points.trim() : '';

      return {
        lirfId: r.id,
        branchId: mapping.branchId,
        rank: index + 1,
        nameAr,
        nameLatin,
        shortCode,
        logoUrl: normalizeLirfLogoUrl(r.imageUrl),
        played,
        won,
        drawn,
        lost,
        scored,
        conceded,
        diff,
        points,
        pointsDelta,
        isWithdrawn: Boolean(r.isWithdrawn),
        ...(noteRaw ? { noteAr: noteRaw } : {}),
      };
    });
}

export async function browseLirfCalendar(options: {
  divisionId?: number;
  branchId?: string;
  matchday?: number;
  seasonId?: number;
}): Promise<LirfCalendarBrowseResult> {
  const safeSeason = sanitizePositiveInt(options.seasonId, 1, 20, DEFAULT_LIRF_SEASON_ID);
  const mapping =
    (options.branchId ? LIRF_BY_BRANCH_ID.get(options.branchId.trim()) : undefined) ||
    (options.divisionId ? LIRF_BY_DIVISION_ID.get(options.divisionId) : undefined) ||
    LIRF_GROUP_MAPPINGS[0];

  const [calRoundsResp, rankRoundsResp] = await Promise.all([
    fetchLirfJson<RawRoundsResponse>(
      'ar',
      `calendar-rounds-data?season=${safeSeason}&competition=${mapping.lirfDivisionId}`,
      META_CACHE_TTL_MS
    ),
    fetchLirfJson<RawRoundsResponse>(
      'ar',
      `ranking-rounds-data?season=${safeSeason}&competition=${mapping.lirfDivisionId}`,
      META_CACHE_TTL_MS
    ),
  ]);

  const roundsRaw = Array.isArray(calRoundsResp?.rounds) ? calRoundsResp.rounds : [];
  const totalRounds = roundsRaw.length > 0 ? roundsRaw.length : 30;
  const calSel = sanitizePositiveInt(calRoundsResp?.selectedRoundNumber, 1, totalRounds, 1);
  const rankSel = sanitizePositiveInt(rankRoundsResp?.selectedRoundNumber, 1, totalRounds, calSel);
  const selectedMatchday = sanitizePositiveInt(options.matchday, 1, totalRounds, calSel);

  const [matches, rankings] = await Promise.all([
    fetchLirfRoundMatches(mapping.lirfDivisionId, selectedMatchday, safeSeason),
    fetchLirfRankings(mapping.lirfDivisionId, rankSel, safeSeason),
  ]);

  const rounds = roundsRaw
    .map((r) => ({
      roundNumber: Number(r.roundNumber || 0),
      nameAr: String(r.name || `الجولة ${r.roundNumber || 0}`),
      isCurrent: Boolean(r.isCurrent || r.roundNumber === calSel),
    }))
    .filter((r) => r.roundNumber > 0);

  return {
    seasonId: safeSeason,
    seasonLabel: DEFAULT_LIRF_SEASON_LABEL,
    division: {
      lirfDivisionId: mapping.lirfDivisionId,
      branchId: mapping.branchId,
      labelAr: mapping.labelAr,
      labelLatin: mapping.labelLatin,
      totalRounds,
      currentCalendarRound: calSel,
      currentRankingRound: rankSel,
    },
    selectedMatchday,
    rounds:
      rounds.length > 0
        ? rounds
        : Array.from({ length: totalRounds }, (_, i) => ({
            roundNumber: i + 1,
            nameAr: `الجولة ${i + 1}`,
            isCurrent: i + 1 === calSel,
          })),
    matches,
    rankings,
    rankingMatchday: rankSel,
    fetchedAt: new Date().toISOString(),
  };
}

export async function syncLirfInterRegions(options?: {
  branchIds?: string[];
  divisionIds?: number[];
  mode?: 'latest' | 'range' | 'all_rounds';
  fromRound?: number;
  toRound?: number;
  seasonId?: number;
}): Promise<LirfSyncResult> {
  const safeSeason = sanitizePositiveInt(options?.seasonId, 1, 20, DEFAULT_LIRF_SEASON_ID);
  const mode = options?.mode === 'range' || options?.mode === 'all_rounds' ? options.mode : 'latest';

  let targetGroups = [...LIRF_GROUP_MAPPINGS];
  if (Array.isArray(options?.branchIds) && options.branchIds.length > 0) {
    const allowed = new Set(options.branchIds.map((b) => b.trim()));
    const filtered = targetGroups.filter((g) => allowed.has(g.branchId));
    if (filtered.length > 0) targetGroups = filtered;
  } else if (Array.isArray(options?.divisionIds) && options.divisionIds.length > 0) {
    const allowed = new Set(options.divisionIds);
    const filtered = targetGroups.filter((g) => allowed.has(g.lirfDivisionId));
    if (filtered.length > 0) targetGroups = filtered;
  }

  // Guard Firestore catalog size: all_rounds across all 7 groups at once would be ~1,450 matches;
  // permit all_rounds for 1-2 selected groups or range up to 10 rounds per sync.
  const divisionsMeta = await runWithConcurrency(targetGroups, 2, (g) =>
    fetchLirfDivisionMeta(g.lirfDivisionId, safeSeason)
  );

  const allMatches: LirfMatchDto[] = [];
  const allStandings: LirfStandingDto[] = [];
  const clubsByKey = new Map<string, LirfClubDto>();
  const syncedRoundsByBranch: Record<string, number[]> = {};

  await runWithConcurrency(divisionsMeta, 2, async (meta) => {
    const rankRows = await fetchLirfRankings(meta.lirfDivisionId, meta.currentRankingRound, safeSeason);
    allStandings.push(...rankRows);

    for (const r of rankRows) {
      const key = `${meta.branchId}::${r.lirfId}`;
      clubsByKey.set(key, {
        lirfId: r.lirfId,
        branchId: meta.branchId,
        nameAr: r.nameAr,
        nameLatin: r.nameLatin,
        shortCode: r.shortCode,
        ...(r.logoUrl ? { logoUrl: r.logoUrl } : {}),
      });
    }

    let roundsToFetch: number[] = [];
    if (mode === 'all_rounds') {
      const capRounds = targetGroups.length <= 2 ? meta.totalRounds : Math.min(meta.totalRounds, 8);
      roundsToFetch = Array.from({ length: capRounds }, (_, i) => i + 1);
    } else if (mode === 'range') {
      const start = sanitizePositiveInt(options?.fromRound, 1, meta.totalRounds, meta.currentRankingRound);
      const endRaw = sanitizePositiveInt(options?.toRound, start, meta.totalRounds, start);
      const end = Math.min(endRaw, start + 14);
      for (let rd = start; rd <= end; rd += 1) {
        roundsToFetch.push(rd);
      }
    } else {
      // 'latest': sync previous completed round, current calendar round, and next upcoming round
      const cand = new Set<number>([
        Math.max(1, meta.currentRankingRound),
        Math.max(1, meta.currentCalendarRound),
        Math.min(meta.totalRounds, meta.currentCalendarRound + 1),
      ]);
      roundsToFetch = Array.from(cand).sort((a, b) => a - b);
    }

    syncedRoundsByBranch[meta.branchId] = roundsToFetch;

    const roundMatchBatches = await runWithConcurrency(roundsToFetch, 2, (rd) =>
      fetchLirfRoundMatches(meta.lirfDivisionId, rd, safeSeason)
    );

    for (const batch of roundMatchBatches) {
      for (const m of batch) {
        allMatches.push(m);
        if (m.homeLirfId > 0) {
          const hk = `${meta.branchId}::${m.homeLirfId}`;
          const prev = clubsByKey.get(hk);
          clubsByKey.set(hk, {
            lirfId: m.homeLirfId,
            branchId: meta.branchId,
            nameAr: m.homeNameAr || prev?.nameAr || m.homeNameLatin,
            nameLatin: m.homeNameLatin || prev?.nameLatin || m.homeNameAr,
            shortCode: prev?.shortCode || m.homeShortCode,
            logoUrl: m.homeLogoUrl || prev?.logoUrl,
            stadiumName: m.venueName || prev?.stadiumName,
          });
        }
        if (m.awayLirfId > 0) {
          const ak = `${meta.branchId}::${m.awayLirfId}`;
          const prev = clubsByKey.get(ak);
          clubsByKey.set(ak, {
            lirfId: m.awayLirfId,
            branchId: meta.branchId,
            nameAr: m.awayNameAr || prev?.nameAr || m.awayNameLatin,
            nameLatin: m.awayNameLatin || prev?.nameLatin || m.awayNameAr,
            shortCode: prev?.shortCode || m.awayShortCode,
            logoUrl: m.awayLogoUrl || prev?.logoUrl,
            stadiumName: prev?.stadiumName,
          });
        }
      }
    }
  });

  return {
    seasonId: safeSeason,
    seasonLabel: DEFAULT_LIRF_SEASON_LABEL,
    divisions: divisionsMeta,
    clubs: Array.from(clubsByKey.values()),
    matches: allMatches,
    standings: allStandings,
    syncedRoundsByBranch,
    fetchedAt: new Date().toISOString(),
  };
}
