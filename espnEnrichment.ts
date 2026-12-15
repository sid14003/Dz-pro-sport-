import type { MatchEvent, MatchLineupPlayer, MatchStats } from '../src/types/dzsport';

const ESPN_SOCCER_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';

const FD_CODE_TO_ESPN_SLUG: Record<string, string> = {
  PL: 'eng.1',
  ELC: 'eng.2',
  PD: 'esp.1',
  BL1: 'ger.1',
  SA: 'ita.1',
  FL1: 'fra.1',
  PPL: 'por.1',
  DED: 'ned.1',
  BSA: 'bra.1',
  CL: 'uefa.champions',
  EL: 'uefa.europa',
  EC: 'uefa.euro',
  WC: 'fifa.world',
  CLI: 'conmebol.libertadores',
  CSA: 'conmebol.sudamericana',
};

const ESPN_SPORTS_ROOT = 'https://site.api.espn.com/apis/site/v2/sports';

function buildEspnBasePath(slugOrPath: string): string {
  const clean = slugOrPath.trim().replace(/^\/+|\/+$/g, '');
  if (clean.includes('/')) {
    return `${ESPN_SPORTS_ROOT}/${clean.split('/').map(encodeURIComponent).join('/')}`;
  }
  return `${ESPN_SOCCER_BASE}/${encodeURIComponent(clean)}`;
}

export interface EspnEnrichedMatchData {
  espnEventId: string;
  espnSlug: string;
  venueName?: string;
  venueCity?: string;
  currentMinute?: number;
  addedTime?: number;
  livePeriod?: string;
  clockDisplay?: string;
  penaltyHomeScore?: number;
  penaltyAwayScore?: number;
  events?: MatchEvent[];
  stats?: MatchStats;
  lineupStatus?: 'official' | 'expected';
  lineupHome?: string[];
  lineupAway?: string[];
  lineupHomeDetails?: MatchLineupPlayer[];
  lineupAwayDetails?: MatchLineupPlayer[];
  subsHome?: MatchLineupPlayer[];
  subsAway?: MatchLineupPlayer[];
  coachHome?: string;
  coachAway?: string;
  formationHome?: string;
  formationAway?: string;
}

interface RawEspnCompetitor {
  homeAway?: 'home' | 'away';
  score?: string | number | { value?: number; displayValue?: string };
  shootoutScore?: number;
  team?: {
    id?: string;
    name?: string;
    shortDisplayName?: string;
    displayName?: string;
    abbreviation?: string;
    color?: string;
    logo?: string;
  };
  athlete?: {
    id?: string;
    name?: string;
    fullName?: string;
    displayName?: string;
    shortName?: string;
    headshot?: string | { href?: string };
    flag?: { href?: string; alt?: string };
    citizenship?: string;
    country?: string;
  };
  statistics?: Array<{
    name?: string;
    displayValue?: string;
  }>;
}

interface RawEspnDetail {
  type?: { id?: string; text?: string };
  clock?: { value?: number; displayValue?: string };
  team?: { id?: string };
  scoringPlay?: boolean;
  yellowCard?: boolean;
  redCard?: boolean;
  penaltyKick?: boolean;
  ownGoal?: boolean;
  shootout?: boolean;
  athletesInvolved?: Array<{
    displayName?: string;
    shortName?: string;
    fullName?: string;
  }>;
}

export interface RawEspnCompetition {
  id?: string;
  date?: string;
  status?: {
    clock?: number;
    displayClock?: string;
    period?: number;
    type?: { state?: string; completed?: boolean; name?: string; shortDetail?: string; detail?: string };
  };
  venue?: {
    fullName?: string;
    address?: { city?: string };
  };
  competitors?: RawEspnCompetitor[];
  details?: RawEspnDetail[];
}

export interface RawEspnEvent {
  id?: string;
  name?: string;
  shortName?: string;
  date?: string;
  season?: { slug?: string };
  status?: {
    clock?: number;
    displayClock?: string;
    period?: number;
    type?: { state?: string; completed?: boolean; name?: string; shortDetail?: string; detail?: string };
  };
  competitions?: RawEspnCompetition[];
  groupings?: Array<{
    grouping?: { slug?: string; displayName?: string };
    competitions?: RawEspnCompetition[];
  }>;
}

interface RawEspnRosterEntry {
  starter?: boolean;
  jersey?: string;
  athlete?: {
    displayName?: string;
    shortName?: string;
    fullName?: string;
  };
  position?: {
    abbreviation?: string;
    displayName?: string;
  };
}

export interface RawEspnSummaryResponse {
  gameInfo?: {
    venue?: {
      fullName?: string;
      address?: { city?: string };
    };
    officials?: Array<{ fullName?: string; displayName?: string }>;
  };
  rosters?: Array<{
    homeAway?: 'home' | 'away';
    formation?: string;
    coach?: { fullName?: string; displayName?: string } | string;
    headCoach?: { fullName?: string; displayName?: string } | string;
    roster?: RawEspnRosterEntry[];
  }>;
}

const SCOREBOARD_CACHE = new Map<string, { events: RawEspnEvent[]; expiresAt: number }>();
const SUMMARY_CACHE = new Map<string, { summary: RawEspnSummaryResponse; expiresAt: number }>();

const TEAM_TOKEN_STOPWORDS = new Set([
  'fc',
  'cf',
  'sc',
  'ac',
  'afc',
  'club',
  'de',
  'la',
  'el',
  'real',
  'athletic',
  'atletico',
  'sporting',
  'united',
  'city',
  'town',
  'rovers',
  'wanderers',
  'albion',
  'calcio',
  'sv',
  'vfl',
  'vfb',
  'tsg',
  'fsv',
  'rb',
  'og',
  'olympique',
  'stade',
  'racing',
  'us',
  'as',
  'rc',
  'cd',
  'ud',
  'sd',
  'rcd',
  'ca',
  'ss',
  'ssc',
  'usm',
  'cr',
  'mc',
  'js',
  'es',
  'cs',
  '1',
  '04',
  '05',
  '1899',
  '1900',
  '1909',
]);

const TEAM_ALIAS_MAP: Record<string, string> = {
  'man utd': 'manchester united',
  'manchester utd': 'manchester united',
  'man city': 'manchester city',
  'wolves': 'wolverhampton wanderers',
  'wolverhampton': 'wolverhampton wanderers',
  'spurs': 'tottenham hotspur',
  'tottenham': 'tottenham hotspur',
  'brighton': 'brighton hove albion',
  'west ham': 'west ham united',
  'newcastle': 'newcastle united',
  'leicester': 'leicester city',
  'nottingham': 'nottingham forest',
  'nott m forest': 'nottingham forest',
  'sheff utd': 'sheffield united',
  'psg': 'paris saint germain',
  'paris sg': 'paris saint germain',
  'paris': 'paris saint germain',
  'om': 'olympique marseille',
  'marseille': 'olympique marseille',
  'ol': 'olympique lyon',
  'lyon': 'olympique lyon',
  'lyonnais': 'olympique lyon',
  'bayern': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'dortmund': 'borussia dortmund',
  'leverkusen': 'bayer leverkusen',
  'gladbach': 'borussia monchengladbach',
  'monchengladbach': 'borussia monchengladbach',
  'frankfurt': 'eintracht frankfurt',
  'inter': 'internazionale',
  'inter milan': 'internazionale',
  'ac milan': 'milan',
  'barca': 'barcelona',
  'atleti': 'atletico madrid',
  'ath bilbao': 'athletic bilbao',
  'athletic club': 'athletic bilbao',
  'betis': 'real betis',
  'rayo': 'rayo vallecano',
  'deportivo alaves': 'alaves',
  'alaves': 'alaves',
  'celta': 'celta vigo',
  'la coruna': 'deportivo',
  'sporting cp': 'sporting lisbon',
};

export function normalizeSoccerTeamName(raw?: string): string {
  const cleaned = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`.-]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return TEAM_ALIAS_MAP[cleaned] || cleaned;
}

function teamMatchScore(a?: string, b?: string): number {
  const na = normalizeSoccerTeamName(a);
  const nb = normalizeSoccerTeamName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 100;
  if (na.includes(nb) || nb.includes(na)) return 85;

  const tokensA = na.split(' ').filter((t) => t.length >= 2);
  const tokensB = nb.split(' ').filter((t) => t.length >= 2);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const sigA = tokensA.filter((t) => !TEAM_TOKEN_STOPWORDS.has(t));
  const sigB = tokensB.filter((t) => !TEAM_TOKEN_STOPWORDS.has(t));
  const listA = sigA.length > 0 ? sigA : tokensA;
  const listB = sigB.length > 0 ? sigB : tokensB;

  let hits = 0;
  for (const ta of listA) {
    if (listB.some((tb) => tb === ta || (ta.length >= 4 && tb.startsWith(ta)) || (tb.length >= 4 && ta.startsWith(tb)))) {
      hits += 1;
    }
  }
  if (hits === 0) return 0;
  return Math.round((hits / Math.max(listA.length, listB.length)) * 80);
}

export function resolveEspnSlugForCompetition(code?: string): string | undefined {
  const clean = (code || '').trim().toUpperCase();
  if (!clean) return undefined;
  return FD_CODE_TO_ESPN_SLUG[clean];
}

function toCompactYmd(dateStr?: string): string | undefined {
  if (!dateStr) return undefined;
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return undefined;
  return `${m[1]}${m[2]}${m[3]}`;
}

function shiftDateYmd(dateStr: string, offsetDays: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export async function fetchEspnScoreboard(slug: string, dateYmd?: string): Promise<RawEspnEvent[]> {
  const compact = toCompactYmd(dateYmd);
  const cacheKey = `${slug}:${compact || 'current'}`;
  const now = Date.now();
  const cached = SCOREBOARD_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.events;
  }

  const basePath = buildEspnBasePath(slug);
  const url = compact
    ? `${basePath}/scoreboard?dates=${compact}`
    : `${basePath}/scoreboard`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DZ-PRO-SPORT/1.2',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { events?: RawEspnEvent[] };
    const events = Array.isArray(data?.events) ? data.events : [];

    const hasLive = events.some((ev) => ev.status?.type?.state === 'in');
    const ttlMs = hasLive ? 25_000 : compact ? 300_000 : 120_000;
    SCOREBOARD_CACHE.set(cacheKey, { events, expiresAt: now + ttlMs });
    if (SCOREBOARD_CACHE.size > 50) {
      for (const [k, v] of SCOREBOARD_CACHE.entries()) {
        if (v.expiresAt <= now) SCOREBOARD_CACHE.delete(k);
      }
      while (SCOREBOARD_CACHE.size > 50) {
        const oldest = SCOREBOARD_CACHE.keys().next().value;
        if (!oldest) break;
        SCOREBOARD_CACHE.delete(oldest);
      }
    }
    return events;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchEspnSummary(
  slug: string,
  eventId: string
): Promise<RawEspnSummaryResponse | null> {
  const cacheKey = `${slug}:${eventId}`;
  const now = Date.now();
  const cached = SUMMARY_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.summary;
  }

  const basePath = buildEspnBasePath(slug);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(
      `${basePath}/summary?event=${encodeURIComponent(eventId)}`,
      {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'DZ-PRO-SPORT/1.2',
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as RawEspnSummaryResponse;
    SUMMARY_CACHE.set(cacheKey, { summary: data, expiresAt: now + 300_000 });
    if (SUMMARY_CACHE.size > 80) {
      for (const [k, v] of SUMMARY_CACHE.entries()) {
        if (v.expiresAt <= now) SUMMARY_CACHE.delete(k);
      }
      while (SUMMARY_CACHE.size > 80) {
        const oldest = SUMMARY_CACHE.keys().next().value;
        if (!oldest) break;
        SUMMARY_CACHE.delete(oldest);
      }
    }
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function pruneEspnCaches(): void {
  const now = Date.now();
  for (const [k, v] of SCOREBOARD_CACHE.entries()) {
    if (v.expiresAt <= now) SCOREBOARD_CACHE.delete(k);
  }
  while (SCOREBOARD_CACHE.size > 50) {
    const oldest = SCOREBOARD_CACHE.keys().next().value;
    if (!oldest) break;
    SCOREBOARD_CACHE.delete(oldest);
  }
  for (const [k, v] of SUMMARY_CACHE.entries()) {
    if (v.expiresAt <= now) SUMMARY_CACHE.delete(k);
  }
  while (SUMMARY_CACHE.size > 60) {
    const oldest = SUMMARY_CACHE.keys().next().value;
    if (!oldest) break;
    SUMMARY_CACHE.delete(oldest);
  }
}

function detectEspnSportCategory(
  slug: string
):
  | 'basketball'
  | 'ice_hockey'
  | 'american_football'
  | 'baseball'
  | 'rugby'
  | 'handball'
  | 'volleyball'
  | 'individual'
  | 'football' {
  const s = (slug || '').toLowerCase();
  if (s.startsWith('basketball/')) return 'basketball';
  if (s.startsWith('hockey/')) return 'ice_hockey';
  if (s.startsWith('football/')) return 'american_football';
  if (s.startsWith('baseball/')) return 'baseball';
  if (s.startsWith('rugby/')) return 'rugby';
  if (s.startsWith('handball/')) return 'handball';
  if (s.startsWith('volleyball/')) return 'volleyball';
  if (
    s.startsWith('tennis/') ||
    s.startsWith('golf/') ||
    s.startsWith('mma/') ||
    s.startsWith('racing/')
  ) {
    return 'individual';
  }
  return 'football';
}

function parseClockMinute(displayClock?: string, rawClockSec?: number): {
  minute?: number;
  addedTime?: number;
  clockText?: string;
  label: string;
} {
  const clean = (displayClock || '').replace(/'/g, '').trim();
  const countdownMatch = clean.match(/^(\d{1,2}):(\d{2})(?:\.\d+)?$/);
  if (countdownMatch) {
    return {
      clockText: clean,
      label: clean,
    };
  }
  const match = clean.match(/^(\d+)(?:\+(\d+))?$/);
  if (match) {
    const base = Number(match[1]);
    const added = match[2] ? Number(match[2]) : undefined;
    return {
      minute: Number.isFinite(base) ? base : undefined,
      ...(typeof added === 'number' && Number.isFinite(added) && added > 0 ? { addedTime: added } : {}),
      label: match[2] ? `${match[1]}+${match[2]}` : match[1],
    };
  }
  if (typeof rawClockSec === 'number' && rawClockSec > 0) {
    const m = Math.max(1, Math.round(rawClockSec / 60));
    return { minute: m, label: String(m) };
  }
  return { label: '—' };
}

function parseStatNum(comp: RawEspnCompetitor | undefined, name: string): number | undefined {
  const found = (comp?.statistics || []).find((s) => s.name === name);
  if (!found || found.displayValue === undefined) return undefined;
  const num = Number(found.displayValue);
  return Number.isFinite(num) ? Math.round(num) : undefined;
}

export function mapEspnEventToEnrichedData(
  ev: RawEspnEvent,
  slug: string,
  summary?: RawEspnSummaryResponse | null
): EspnEnrichedMatchData | null {
  const comp = ev.competitions?.[0];
  if (!comp) return null;

  const sportCategory = detectEspnSportCategory(slug);
  const isSoccer = sportCategory === 'football';
  const hasCards = sportCategory === 'football' || sportCategory === 'handball' || sportCategory === 'rugby';
  const isCollegeBasketball = sportCategory === 'basketball' && slug.includes('college-basketball');

  const homeComp = comp.competitors?.find((c) => c.homeAway === 'home');
  const awayComp = comp.competitors?.find((c) => c.homeAway === 'away');
  const homeEspnId = homeComp?.team?.id;
  const awayEspnId = awayComp?.team?.id;

  const events: Array<MatchEvent & { sortOrder: number }> = [];
  let yellowCardsHome = 0;
  let yellowCardsAway = 0;
  let redCardsHome = 0;
  let redCardsAway = 0;

  let shootoutHomeGoals = 0;
  let shootoutAwayGoals = 0;

  for (const d of comp.details || []) {
    const teamId = d.team?.id;
    const side: 'home' | 'away' = teamId && teamId === awayEspnId ? 'away' : 'home';
    const { minute, label } = parseClockMinute(d.clock?.displayValue, d.clock?.value);
    const sortBase = minute ?? events.length;

    const primaryPlayer =
      (d.athletesInvolved?.[0]?.displayName ||
        d.athletesInvolved?.[0]?.shortName ||
        d.athletesInvolved?.[0]?.fullName ||
        '').trim();
    const assistPlayer =
      (d.athletesInvolved?.[1]?.displayName ||
        d.athletesInvolved?.[1]?.shortName ||
        '').trim();

    if (d.shootout && isSoccer) {
      if (d.scoringPlay) {
        if (side === 'home') shootoutHomeGoals += 1;
        else shootoutAwayGoals += 1;
      }
      events.push({
        sortOrder: 130 + events.length * 0.01,
        minute: 'ر.ت',
        type: d.scoringPlay ? 'penalty_shootout' : 'penalty_missed',
        playerAr: primaryPlayer || (side === 'home' ? 'لاعب المضيف' : 'لاعب الضيف'),
        playerLatin: primaryPlayer || (side === 'home' ? 'Home Player' : 'Away Player'),
        period: 'PEN',
        side,
      });
      continue;
    }

    const evPeriod: MatchEvent['period'] | undefined = isSoccer
      ? sortBase > 105
        ? 'ET2'
        : sortBase > 90
        ? 'ET1'
        : sortBase > 45
        ? '2H'
        : sortBase > 0
        ? '1H'
        : undefined
      : undefined;

    if (d.scoringPlay) {
      const type: MatchEvent['type'] = !isSoccer
        ? 'point'
        : d.ownGoal
        ? 'own_goal'
        : d.penaltyKick
        ? 'penalty_goal'
        : 'goal';
      const fallbackTeam =
        side === 'home'
          ? homeComp?.team?.shortDisplayName || homeComp?.team?.displayName || 'Home'
          : awayComp?.team?.shortDisplayName || awayComp?.team?.displayName || 'Away';
      events.push({
        sortOrder: sortBase,
        minute: label,
        type,
        playerAr: primaryPlayer || fallbackTeam,
        playerLatin: primaryPlayer || fallbackTeam,
        ...(evPeriod ? { period: evPeriod } : {}),
        ...(assistPlayer ? { assistAr: assistPlayer, assistLatin: assistPlayer } : {}),
        side,
      });
    } else if (hasCards && d.redCard) {
      if (side === 'home') redCardsHome += 1;
      else redCardsAway += 1;
      events.push({
        sortOrder: sortBase + 0.25,
        minute: label,
        type: 'red',
        playerAr: primaryPlayer || (side === 'home' ? 'لاعب المضيف' : 'لاعب الضيف'),
        playerLatin: primaryPlayer || (side === 'home' ? 'Home Player' : 'Away Player'),
        ...(evPeriod ? { period: evPeriod } : {}),
        side,
      });
    } else if (hasCards && d.yellowCard) {
      if (side === 'home') yellowCardsHome += 1;
      else yellowCardsAway += 1;
      events.push({
        sortOrder: sortBase + 0.2,
        minute: label,
        type: 'yellow',
        playerAr: primaryPlayer || (side === 'home' ? 'لاعب المضيف' : 'لاعب الضيف'),
        playerLatin: primaryPlayer || (side === 'home' ? 'Home Player' : 'Away Player'),
        ...(evPeriod ? { period: evPeriod } : {}),
        side,
      });
    }
  }

  events.sort((a, b) => a.sortOrder - b.sortOrder);
  const cleanEvents = events.map(({ sortOrder: _sortOrder, ...rest }) => rest);

  const stats: MatchStats = {};
  const possH = parseStatNum(homeComp, 'possessionPct');
  const shotsH = parseStatNum(homeComp, 'totalShots');
  const shotsA = parseStatNum(awayComp, 'totalShots');
  const sogH = parseStatNum(homeComp, 'shotsOnTarget');
  const sogA = parseStatNum(awayComp, 'shotsOnTarget');
  const cornersH = parseStatNum(homeComp, 'wonCorners');
  const cornersA = parseStatNum(awayComp, 'wonCorners');
  const foulsH = parseStatNum(homeComp, 'foulsCommitted') ?? parseStatNum(homeComp, 'fouls');
  const foulsA = parseStatNum(awayComp, 'foulsCommitted') ?? parseStatNum(awayComp, 'fouls');

  if (typeof possH === 'number') stats.possessionHome = possH;
  if (typeof shotsH === 'number') stats.shotsHome = shotsH;
  if (typeof shotsA === 'number') stats.shotsAway = shotsA;
  if (typeof sogH === 'number') stats.shotsOnTargetHome = sogH;
  if (typeof sogA === 'number') stats.shotsOnTargetAway = sogA;
  if (typeof cornersH === 'number') stats.cornersHome = cornersH;
  if (typeof cornersA === 'number') stats.cornersAway = cornersA;
  if (typeof foulsH === 'number') stats.foulsHome = foulsH;
  if (typeof foulsA === 'number') stats.foulsAway = foulsA;

  const isCompletedOrLive =
    ev.status?.type?.state === 'in' || ev.status?.type?.state === 'post' || ev.status?.type?.completed;
  if (
    hasCards &&
    (isCompletedOrLive ||
      yellowCardsHome > 0 ||
      yellowCardsAway > 0 ||
      redCardsHome > 0 ||
      redCardsAway > 0)
  ) {
    stats.yellowCardsHome = yellowCardsHome;
    stats.yellowCardsAway = yellowCardsAway;
    stats.redCardsHome = redCardsHome;
    stats.redCardsAway = redCardsAway;
  }

  const venueName =
    comp.venue?.fullName?.trim() || summary?.gameInfo?.venue?.fullName?.trim() || undefined;
  const venueCity =
    comp.venue?.address?.city?.trim() || summary?.gameInfo?.venue?.address?.city?.trim() || undefined;

  let currentMinute: number | undefined;
  let addedTime: number | undefined;
  let livePeriod: string | undefined;
  let clockDisplay: string | undefined;
  const statusObj = comp.status || ev.status;
  const statusTypeName = (statusObj?.type?.name || '').toUpperCase();
  const statusPeriod = statusObj?.period;
  const rawDisplayClock = (statusObj?.displayClock || '').trim();
  const statusShortDetail = (statusObj?.type?.shortDetail || statusObj?.type?.detail || '').trim();
  const isStateIn = statusObj?.type?.state === 'in';
  const isStatePost = statusObj?.type?.state === 'post' || statusObj?.type?.completed;

  if (isStateIn) {
    if (isSoccer || sportCategory === 'rugby' || sportCategory === 'handball') {
      const parsedClock = parseClockMinute(statusObj?.displayClock, statusObj?.clock);
      if (typeof parsedClock.minute === 'number' && parsedClock.minute > 0) {
        currentMinute = parsedClock.minute;
      }
      if (typeof parsedClock.addedTime === 'number' && parsedClock.addedTime > 0) {
        addedTime = parsedClock.addedTime;
      } else if (isSoccer && typeof currentMinute === 'number') {
        if (statusPeriod === 1 && currentMinute > 45) {
          addedTime = currentMinute - 45;
          currentMinute = 45;
        } else if (statusPeriod === 2 && currentMinute > 90) {
          addedTime = currentMinute - 90;
          currentMinute = 90;
        } else if (statusPeriod === 3 && currentMinute > 105) {
          addedTime = currentMinute - 105;
          currentMinute = 105;
        } else if (statusPeriod === 4 && currentMinute > 120) {
          addedTime = currentMinute - 120;
          currentMinute = 120;
        }
      }
      if (statusTypeName.includes('HALFTIME')) {
        livePeriod = isSoccer && statusPeriod && statusPeriod >= 3 ? 'ET_HT' : 'HT';
      } else if (isSoccer && (statusTypeName.includes('SHOOTOUT') || statusPeriod === 5)) {
        livePeriod = 'PEN';
      } else if (isSoccer && statusPeriod === 3) {
        livePeriod = 'ET1';
      } else if (isSoccer && statusPeriod === 4) {
        livePeriod = 'ET2';
      } else if (!isSoccer && statusPeriod && statusPeriod >= 3) {
        livePeriod = 'OT';
      } else if (statusPeriod === 2) {
        livePeriod = '2H';
      } else if (statusPeriod === 1) {
        livePeriod = '1H';
      }
    } else if (sportCategory === 'basketball') {
      if (statusTypeName.includes('HALFTIME')) {
        livePeriod = 'HT';
      } else if (isCollegeBasketball) {
        livePeriod =
          statusPeriod === 1 ? '1H' : statusPeriod === 2 ? '2H' : statusPeriod && statusPeriod >= 3 ? 'OT' : '1H';
      } else {
        livePeriod =
          statusPeriod === 1
            ? 'Q1'
            : statusPeriod === 2
            ? 'Q2'
            : statusPeriod === 3
            ? 'Q3'
            : statusPeriod === 4
            ? 'Q4'
            : statusPeriod && statusPeriod >= 5
            ? 'OT'
            : 'Q1';
      }
      if (rawDisplayClock && !/halftime|end|final/i.test(rawDisplayClock)) {
        clockDisplay = rawDisplayClock;
      }
    } else if (sportCategory === 'ice_hockey') {
      if (statusTypeName.includes('INTERMISSION')) {
        livePeriod = 'INT';
      } else if (statusTypeName.includes('SHOOTOUT')) {
        livePeriod = 'SO';
      } else if (statusPeriod && statusPeriod >= 4) {
        livePeriod = 'OT';
      } else {
        livePeriod = statusPeriod === 1 ? 'P1' : statusPeriod === 2 ? 'P2' : 'P3';
      }
      if (rawDisplayClock && !/intermission|end|final/i.test(rawDisplayClock)) {
        clockDisplay = rawDisplayClock;
      }
    } else if (sportCategory === 'american_football') {
      if (statusTypeName.includes('HALFTIME')) {
        livePeriod = 'HT';
      } else {
        livePeriod =
          statusPeriod === 1
            ? 'Q1'
            : statusPeriod === 2
            ? 'Q2'
            : statusPeriod === 3
            ? 'Q3'
            : statusPeriod === 4
            ? 'Q4'
            : statusPeriod && statusPeriod >= 5
            ? 'OT'
            : 'Q1';
      }
      if (rawDisplayClock && !/halftime|end|final/i.test(rawDisplayClock)) {
        clockDisplay = rawDisplayClock;
      }
    } else if (sportCategory === 'baseball') {
      livePeriod = statusPeriod ? `INN${statusPeriod}` : 'LIVE';
      clockDisplay = statusShortDetail || rawDisplayClock || undefined;
    } else if (sportCategory === 'volleyball' || sportCategory === 'individual') {
      livePeriod = statusPeriod ? `S${statusPeriod}` : 'LIVE';
      clockDisplay = statusShortDetail || rawDisplayClock || undefined;
    }
  } else if (isStatePost) {
    if (isSoccer) {
      if (statusTypeName.includes('PEN') || statusPeriod === 5 || shootoutHomeGoals > 0 || shootoutAwayGoals > 0) {
        livePeriod = 'PEN';
      } else if (statusTypeName.includes('AET') || (statusPeriod && statusPeriod >= 3)) {
        livePeriod = 'AET';
      }
    } else if (sportCategory === 'basketball') {
      const ot = isCollegeBasketball ? (statusPeriod || 0) >= 3 : (statusPeriod || 0) >= 5;
      if (ot) livePeriod = 'OT';
    } else if (sportCategory === 'ice_hockey') {
      if (statusTypeName.includes('SHOOTOUT')) livePeriod = 'SO';
      else if ((statusPeriod || 0) >= 4) livePeriod = 'OT';
    } else if (sportCategory === 'american_football') {
      if ((statusPeriod || 0) >= 5) livePeriod = 'OT';
    }
  }

  const penaltyHomeScore =
    typeof homeComp?.shootoutScore === 'number'
      ? homeComp.shootoutScore
      : shootoutHomeGoals > 0 || shootoutAwayGoals > 0
      ? shootoutHomeGoals
      : undefined;
  const penaltyAwayScore =
    typeof awayComp?.shootoutScore === 'number'
      ? awayComp.shootoutScore
      : shootoutHomeGoals > 0 || shootoutAwayGoals > 0
      ? shootoutAwayGoals
      : undefined;

  let lineupHomeDetails: MatchLineupPlayer[] | undefined;
  let lineupAwayDetails: MatchLineupPlayer[] | undefined;
  let subsHome: MatchLineupPlayer[] | undefined;
  let subsAway: MatchLineupPlayer[] | undefined;
  let coachHome: string | undefined;
  let coachAway: string | undefined;
  let formationHome: string | undefined;
  let formationAway: string | undefined;

  const extractCoachName = (raw?: { fullName?: string; displayName?: string } | string): string | undefined => {
    if (!raw) return undefined;
    if (typeof raw === 'string') return raw.trim() || undefined;
    return (raw.fullName || raw.displayName || '').trim() || undefined;
  };

  if (summary?.rosters && summary.rosters.length > 0) {
    const mapRosterSide = (entries: RawEspnRosterEntry[], starterFlag: boolean) => {
      const list: MatchLineupPlayer[] = [];
      for (const r of entries) {
        if (Boolean(r.starter) !== starterFlag) continue;
        const playerName = (
          r.athlete?.displayName ||
          r.athlete?.shortName ||
          r.athlete?.fullName ||
          ''
        ).trim();
        if (!playerName) continue;
        const num = r.jersey ? Number(r.jersey) : NaN;
        list.push({
          nameAr: playerName,
          nameLatin: playerName,
          ...(Number.isFinite(num) ? { number: num } : {}),
          ...(r.position?.abbreviation || r.position?.displayName
            ? { position: r.position.abbreviation || r.position.displayName }
            : {}),
        });
      }
      return list.length > 0 ? list : undefined;
    };

    const homeRoster = summary.rosters.find((r) => r.homeAway === 'home');
    const awayRoster = summary.rosters.find((r) => r.homeAway === 'away');
    if (homeRoster) {
      coachHome = extractCoachName(homeRoster.headCoach || homeRoster.coach);
      formationHome = homeRoster.formation?.trim() || undefined;
      if (homeRoster.roster) {
        lineupHomeDetails = mapRosterSide(homeRoster.roster, true);
        subsHome = mapRosterSide(homeRoster.roster, false);
      }
    }
    if (awayRoster) {
      coachAway = extractCoachName(awayRoster.headCoach || awayRoster.coach);
      formationAway = awayRoster.formation?.trim() || undefined;
      if (awayRoster.roster) {
        lineupAwayDetails = mapRosterSide(awayRoster.roster, true);
        subsAway = mapRosterSide(awayRoster.roster, false);
      }
    }
  }

  void homeEspnId;

  return {
    espnEventId: ev.id || '',
    espnSlug: slug,
    ...(venueName ? { venueName } : {}),
    ...(venueCity ? { venueCity } : {}),
    ...(typeof currentMinute === 'number' ? { currentMinute } : {}),
    ...(typeof addedTime === 'number' ? { addedTime } : {}),
    ...(livePeriod ? { livePeriod } : {}),
    ...(clockDisplay ? { clockDisplay } : {}),
    ...(typeof penaltyHomeScore === 'number' ? { penaltyHomeScore } : {}),
    ...(typeof penaltyAwayScore === 'number' ? { penaltyAwayScore } : {}),
    ...(cleanEvents.length > 0 ? { events: cleanEvents } : {}),
    ...(Object.keys(stats).length > 0 ? { stats } : {}),
    ...(coachHome ? { coachHome } : {}),
    ...(coachAway ? { coachAway } : {}),
    ...(lineupHomeDetails?.length || lineupAwayDetails?.length
      ? {
          lineupStatus: 'official' as const,
          lineupHome: lineupHomeDetails?.map((p) => p.nameLatin || p.nameAr),
          lineupAway: lineupAwayDetails?.map((p) => p.nameLatin || p.nameAr),
          lineupHomeDetails,
          lineupAwayDetails,
          subsHome,
          subsAway,
          formationHome,
          formationAway,
        }
      : {}),
  };
}

export function findBestMatchingEspnEvent(
  events: RawEspnEvent[],
  homeNames: string[],
  awayNames: string[]
): RawEspnEvent | null {
  let best: RawEspnEvent | null = null;
  let bestScore = 0;

  for (const ev of events) {
    const comp = ev.competitions?.[0];
    const homeComp = comp?.competitors?.find((c) => c.homeAway === 'home');
    const awayComp = comp?.competitors?.find((c) => c.homeAway === 'away');
    if (!homeComp?.team || !awayComp?.team) continue;

    const espnHomeNames = [
      homeComp.team.displayName,
      homeComp.team.shortDisplayName,
      homeComp.team.name,
    ].filter(Boolean) as string[];
    const espnAwayNames = [
      awayComp.team.displayName,
      awayComp.team.shortDisplayName,
      awayComp.team.name,
    ].filter(Boolean) as string[];

    let hScore = 0;
    for (const hn of homeNames) {
      for (const eh of espnHomeNames) {
        hScore = Math.max(hScore, teamMatchScore(hn, eh));
      }
    }
    let aScore = 0;
    for (const an of awayNames) {
      for (const ea of espnAwayNames) {
        aScore = Math.max(aScore, teamMatchScore(an, ea));
      }
    }

    if (hScore >= 55 && aScore >= 55) {
      const combined = hScore + aScore;
      if (combined > bestScore) {
        bestScore = combined;
        best = ev;
      }
    }
  }

  return best;
}

export async function findAndEnrichMatchViaEspn(params: {
  competitionCode?: string;
  date?: string;
  homeNames: string[];
  awayNames: string[];
  includeLineups?: boolean;
}): Promise<EspnEnrichedMatchData | null> {
  const slug = resolveEspnSlugForCompetition(params.competitionCode);
  const candidateSlugs = slug
    ? [slug]
    : ['eng.1', 'esp.1', 'ita.1', 'ger.1', 'fra.1', 'uefa.champions'];

  const candidateDates: Array<string | undefined> = params.date
    ? [params.date, shiftDateYmd(params.date, -1), shiftDateYmd(params.date, 1)]
    : [undefined];

  for (const s of candidateSlugs) {
    for (const d of candidateDates) {
      const events = await fetchEspnScoreboard(s, d);
      if (events.length === 0) continue;
      const matched = findBestMatchingEspnEvent(events, params.homeNames, params.awayNames);
      if (matched && matched.id) {
        const summary = params.includeLineups ? await fetchEspnSummary(s, matched.id) : null;
        return mapEspnEventToEnrichedData(matched, s, summary);
      }
    }
  }

  return null;
}

export async function batchEnrichCompetitionDateMatchesViaEspn<
  T extends {
    competitionCode?: string;
    date: string;
    homeNameLatin?: string;
    homeNameAr?: string;
    awayNameLatin?: string;
    awayNameAr?: string;
    venueName?: string;
    venueCity?: string;
    events?: MatchEvent[];
    stats?: MatchStats;
    currentMinute?: number;
    addedTime?: number;
    livePeriod?: string;
    lineupStatus?: 'unavailable' | 'expected' | 'official' | 'modified';
    lineupHome?: string[];
    lineupAway?: string[];
    lineupHomeDetails?: MatchLineupPlayer[];
    lineupAwayDetails?: MatchLineupPlayer[];
    subsHome?: MatchLineupPlayer[];
    subsAway?: MatchLineupPlayer[];
    coachHome?: string;
    coachAway?: string;
    formationHome?: string;
    formationAway?: string;
    status: string;
  }
>(matches: T[], maxUniqueBuckets = 16): Promise<T[]> {
  // Group by competitionCode + date so we issue only 1 ESPN scoreboard call per league+day
  const buckets = new Map<string, { slug: string; date: string }>();
  for (const m of matches) {
    const slug = resolveEspnSlugForCompetition(m.competitionCode);
    if (!slug || !m.date) continue;
    const key = `${slug}:${m.date}`;
    if (!buckets.has(key)) {
      if (buckets.size >= maxUniqueBuckets) continue;
      buckets.set(key, { slug, date: m.date });
    }
  }

  const eventsByBucket = new Map<string, RawEspnEvent[]>();
  await Promise.all(
    Array.from(buckets.entries()).map(async ([key, info]) => {
      const evs = await fetchEspnScoreboard(info.slug, info.date);
      eventsByBucket.set(key, evs);
    })
  );

  // Resolve matching ESPN event for each match first, and identify up to 12 live/finished matches missing lineups
  const matchedByIndex = new Map<number, { slug: string; ev: RawEspnEvent }>();
  const summaryTargets = new Map<string, { slug: string; eventId: string }>();
  const MAX_SUMMARY_FETCHES = 12;

  matches.forEach((m, idx) => {
    const slug = resolveEspnSlugForCompetition(m.competitionCode);
    if (!slug || !m.date) return;
    const evs = eventsByBucket.get(`${slug}:${m.date}`);
    if (!evs || evs.length === 0) return;

    const matched = findBestMatchingEspnEvent(
      evs,
      [m.homeNameLatin || '', m.homeNameAr || ''].filter(Boolean),
      [m.awayNameLatin || '', m.awayNameAr || ''].filter(Boolean)
    );
    if (!matched) return;
    matchedByIndex.set(idx, { slug, ev: matched });

    const evState = matched.status?.type?.state;
    const isActiveOrFinished =
      m.status === 'live' ||
      m.status === 'paused' ||
      m.status === 'finished' ||
      m.status === 'finished_aet' ||
      m.status === 'finished_pen' ||
      evState === 'in' ||
      evState === 'post';

    if (
      matched.id &&
      isActiveOrFinished &&
      !m.lineupHome?.length &&
      summaryTargets.size < MAX_SUMMARY_FETCHES
    ) {
      const sKey = `${slug}:${matched.id}`;
      if (!summaryTargets.has(sKey)) {
        summaryTargets.set(sKey, { slug, eventId: matched.id });
      }
    }
  });

  const summaryByKey = new Map<string, RawEspnSummaryResponse | null>();
  const targetList = Array.from(summaryTargets.entries());
  const CONCURRENCY = 4;
  for (let i = 0; i < targetList.length; i += CONCURRENCY) {
    const chunk = targetList.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async ([sKey, info]) => {
        const summary = await fetchEspnSummary(info.slug, info.eventId);
        summaryByKey.set(sKey, summary);
      })
    );
  }

  return matches.map((m, idx) => {
    const entry = matchedByIndex.get(idx);
    if (!entry) return m;
    const { slug, ev } = entry;
    const summary = ev.id ? summaryByKey.get(`${slug}:${ev.id}`) ?? null : null;

    const enriched = mapEspnEventToEnrichedData(ev, slug, summary);
    if (!enriched) return m;

    const hasExistingGoals = (m.events || []).some(
      (evItem) =>
        evItem.type === 'goal' || evItem.type === 'penalty_goal' || evItem.type === 'own_goal'
    );
    const hasExistingCards =
      (m.events || []).some((evItem) => evItem.type === 'yellow' || evItem.type === 'red') ||
      typeof m.stats?.yellowCardsHome === 'number';

    return {
      ...m,
      venueName: m.venueName || enriched.venueName,
      venueCity: m.venueCity || enriched.venueCity,
      currentMinute:
        typeof m.currentMinute === 'number' ? m.currentMinute : enriched.currentMinute,
      addedTime: typeof m.addedTime === 'number' ? m.addedTime : enriched.addedTime,
      livePeriod: m.livePeriod || enriched.livePeriod,
      events:
        enriched.events &&
        enriched.events.length > 0 &&
        (!m.events?.length || !hasExistingGoals || !hasExistingCards)
          ? enriched.events
          : m.events,
      stats: enriched.stats
        ? {
            ...(enriched.stats || {}),
            ...(m.stats || {}),
            yellowCardsHome: m.stats?.yellowCardsHome ?? enriched.stats.yellowCardsHome,
            yellowCardsAway: m.stats?.yellowCardsAway ?? enriched.stats.yellowCardsAway,
            redCardsHome: m.stats?.redCardsHome ?? enriched.stats.redCardsHome,
            redCardsAway: m.stats?.redCardsAway ?? enriched.stats.redCardsAway,
          }
        : m.stats,
      lineupStatus: m.lineupStatus || enriched.lineupStatus,
      lineupHome: m.lineupHome?.length ? m.lineupHome : enriched.lineupHome,
      lineupAway: m.lineupAway?.length ? m.lineupAway : enriched.lineupAway,
      lineupHomeDetails: m.lineupHomeDetails?.length
        ? m.lineupHomeDetails
        : enriched.lineupHomeDetails,
      lineupAwayDetails: m.lineupAwayDetails?.length
        ? m.lineupAwayDetails
        : enriched.lineupAwayDetails,
      subsHome: m.subsHome?.length ? m.subsHome : enriched.subsHome,
      subsAway: m.subsAway?.length ? m.subsAway : enriched.subsAway,
      coachHome: m.coachHome || enriched.coachHome,
      coachAway: m.coachAway || enriched.coachAway,
      formationHome: m.formationHome || enriched.formationHome,
      formationAway: m.formationAway || enriched.formationAway,
    };
  });
}
