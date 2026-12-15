import type { MatchEvent, MatchLineupPlayer, MatchStats } from '../src/types/dzsport';
import {
  DOMESTIC_COMP_COUNTRY_BY_CODE,
  FootballFederation,
  inferClubCountryFromFederationAndName,
  resolveCountryMeta,
} from '../src/utils/countryFlags';
import {
  batchEnrichCompetitionDateMatchesViaEspn,
  findAndEnrichMatchViaEspn,
} from './espnEnrichment.ts';

const FOOTBALL_DATA_BASE_URL = 'https://api.football-data.org/v4';

export interface NormalizedFootballDataCompetition {
  id: number;
  code: string;
  nodeId: string;
  nameAr: string;
  nameLatin: string;
  kind: 'league' | 'cup';
  competitionFormat: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
  competitionScope: 'club' | 'national';
  country?: string;
  season: string;
  currentMatchday?: number;
  logoUrl?: string;
  teamCount?: number;
  continentalZonePreset?: 'uefa_cl' | 'conmebol_lib' | 'custom' | 'none';
  continentalLabelAr?: string;
  continentalLabelLatin?: string;
  africanCompCount?: number;
  secondaryContinentalPreset?: 'uefa_el' | 'custom' | 'none';
  secondaryContinentalLabelAr?: string;
  secondaryContinentalLabelLatin?: string;
  secondaryContinentalCount?: number;
  promotionCount?: number;
  relegationCount?: number;
  seasonWinner?: {
    id: number;
    name: string;
    shortName?: string;
    tla?: string;
    crest?: string;
  };
}

export interface NormalizedFootballDataTeam {
  id: number;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  colorHex: string;
  nodeId: string;
  groupLabel?: string;
  country?: string;
  stadiumLatin?: string;
  coachName?: string;
  foundedYear?: number;
}

export interface NormalizedFootballDataMatch {
  id: number;
  externalId: string;
  competitionCode: string;
  nodeId: string;
  season: string;
  round: string;
  stage?: string;
  groupLabel?: string;
  isCupMatch?: boolean;
  cupStageIndex?: number;
  date: string;
  time: string;
  status: 'scheduled' | 'live' | 'paused' | 'postponed' | 'cancelled' | 'finished' | 'finished_aet' | 'finished_pen';
  currentMinute?: number;
  addedTime?: number;
  livePeriod?: string;
  homeTeamId: number;
  homeNameAr: string;
  homeNameLatin: string;
  homeShortCode: string;
  homeCrest?: string;
  homeCountry?: string;
  awayTeamId: number;
  awayNameAr: string;
  awayNameLatin: string;
  awayShortCode: string;
  awayCrest?: string;
  awayCountry?: string;
  homeScore: number | null;
  awayScore: number | null;
  regularHomeScore?: number | null;
  regularAwayScore?: number | null;
  extraTimeHomeScore?: number | null;
  extraTimeAwayScore?: number | null;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  venueName?: string;
  venueCity?: string;
  referee?: string;
  events?: MatchEvent[];
  stats?: MatchStats;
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
}

export interface FootballDataScorerDto {
  playerId: number;
  playerName: string;
  nationality?: string;
  teamId: number;
  teamName: string;
  teamCrest?: string;
  goals: number;
  assists?: number;
  penalties?: number;
  playedMatches?: number;
}

interface CompetitionMetaPreset {
  nameAr: string;
  kind?: 'league' | 'cup';
  format?: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
  scope?: 'club' | 'national';
  teamCount?: number;
  continentalZonePreset?: 'uefa_cl' | 'conmebol_lib' | 'custom' | 'none';
  continentalLabelAr?: string;
  continentalLabelLatin?: string;
  africanCompCount?: number;
  secondaryContinentalPreset?: 'uefa_el' | 'custom' | 'none';
  secondaryContinentalLabelAr?: string;
  secondaryContinentalLabelLatin?: string;
  secondaryContinentalCount?: number;
  promotionCount?: number;
  relegationCount?: number;
  order: number;
}

const KNOWN_COMPETITION_META: Record<string, CompetitionMetaPreset> = {
  WC: {
    nameAr: 'كأس العالم',
    kind: 'cup',
    format: 'groups_knockout',
    scope: 'national',
    teamCount: 4,
    promotionCount: 2,
    relegationCount: 0,
    order: 1,
  },
  CL: {
    nameAr: 'دوري أبطال أوروبا',
    kind: 'league',
    format: 'league_knockout',
    scope: 'club',
    teamCount: 36,
    continentalZonePreset: 'custom',
    continentalLabelAr: 'تأهل مباشر لثمن النهائي',
    continentalLabelLatin: 'Direct Round of 16',
    africanCompCount: 8,
    secondaryContinentalPreset: 'custom',
    secondaryContinentalLabelAr: 'ملحق دور الـ 16',
    secondaryContinentalLabelLatin: 'Knockout Play-offs',
    secondaryContinentalCount: 16,
    promotionCount: 8,
    relegationCount: 12,
    order: 2,
  },
  EC: {
    nameAr: 'كأس أمم أوروبا',
    kind: 'cup',
    format: 'groups_knockout',
    scope: 'national',
    teamCount: 4,
    promotionCount: 2,
    relegationCount: 0,
    order: 3,
  },
  PL: {
    nameAr: 'الدوري الإنجليزي الممتاز',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 20,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 4,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 3,
    order: 4,
  },
  PD: {
    nameAr: 'الدوري الإسباني (لا ليغا)',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 20,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 4,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 3,
    order: 5,
  },
  BL1: {
    nameAr: 'الدوري الألماني (البوندسليغا)',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 4,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 2,
    order: 6,
  },
  SA: {
    nameAr: 'الدوري الإيطالي (سيري آ)',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 20,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 4,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 3,
    order: 7,
  },
  FL1: {
    nameAr: 'الدوري الفرنسي (ليغ 1)',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 3,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 2,
    order: 8,
  },
  ELC: {
    nameAr: 'دوري البطولة الإنجليزية (التشامبيونشيب)',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 24,
    promotionCount: 2,
    relegationCount: 3,
    order: 9,
  },
  PPL: {
    nameAr: 'الدوري البرتغالي الممتاز',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 2,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 2,
    relegationCount: 2,
    order: 10,
  },
  DED: {
    nameAr: 'الدوري الهولندي الممتاز',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    continentalZonePreset: 'uefa_cl',
    africanCompCount: 2,
    secondaryContinentalPreset: 'uefa_el',
    secondaryContinentalCount: 1,
    relegationCount: 2,
    order: 11,
  },
  BSA: {
    nameAr: 'الدوري البرازيلي الممتاز',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 20,
    continentalZonePreset: 'conmebol_lib',
    continentalLabelAr: 'كوبا ليبرتادوريس',
    continentalLabelLatin: 'Copa Libertadores',
    africanCompCount: 6,
    secondaryContinentalPreset: 'custom',
    secondaryContinentalLabelAr: 'كوبا سود أمريكانا',
    secondaryContinentalLabelLatin: 'Copa Sudamericana',
    secondaryContinentalCount: 6,
    relegationCount: 4,
    order: 12,
  },
  EL: {
    nameAr: 'الدوري الأوروبي',
    kind: 'league',
    format: 'league_knockout',
    scope: 'club',
    teamCount: 36,
    continentalZonePreset: 'custom',
    continentalLabelAr: 'تأهل مباشر لثمن النهائي',
    continentalLabelLatin: 'Direct Round of 16',
    africanCompCount: 8,
    secondaryContinentalPreset: 'custom',
    secondaryContinentalLabelAr: 'ملحق دور الـ 16',
    secondaryContinentalLabelLatin: 'Knockout Play-offs',
    secondaryContinentalCount: 16,
    promotionCount: 8,
    relegationCount: 12,
    order: 13,
  },
  UECL: {
    nameAr: 'دوري المؤتمر الأوروبي',
    kind: 'league',
    format: 'league_knockout',
    scope: 'club',
    teamCount: 36,
    continentalZonePreset: 'custom',
    continentalLabelAr: 'تأهل مباشر لثمن النهائي',
    continentalLabelLatin: 'Direct Round of 16',
    africanCompCount: 8,
    secondaryContinentalPreset: 'custom',
    secondaryContinentalLabelAr: 'ملحق دور الـ 16',
    secondaryContinentalLabelLatin: 'Knockout Play-offs',
    secondaryContinentalCount: 16,
    promotionCount: 8,
    relegationCount: 12,
    order: 14,
  },
  SD: {
    nameAr: 'الدوري الإسباني الدرجة الثانية',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 22,
    promotionCount: 2,
    relegationCount: 4,
    order: 15,
  },
  BL2: {
    nameAr: 'الدوري الألماني الدرجة الثانية',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    promotionCount: 2,
    relegationCount: 2,
    order: 16,
  },
  SB: {
    nameAr: 'الدوري الإيطالي الدرجة الثانية',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 20,
    promotionCount: 2,
    relegationCount: 4,
    order: 17,
  },
  FL2: {
    nameAr: 'الدوري الفرنسي الدرجة الثانية',
    kind: 'league',
    format: 'league',
    scope: 'club',
    teamCount: 18,
    promotionCount: 2,
    relegationCount: 2,
    order: 18,
  },
  CLI: {
    nameAr: 'كوبا ليبرتادوريس',
    kind: 'cup',
    format: 'groups_knockout',
    scope: 'club',
    teamCount: 4,
    continentalZonePreset: 'conmebol_lib',
    continentalLabelAr: 'ثمن النهائي',
    continentalLabelLatin: 'Round of 16',
    africanCompCount: 2,
    promotionCount: 2,
    relegationCount: 0,
    order: 19,
  },
};

const COMP_AREA_FEDERATION_BY_CODE: Record<string, FootballFederation> = {
  CL: 'uefa',
  EL: 'uefa',
  UECL: 'uefa',
  EC: 'uefa',
  PL: 'uefa',
  ELC: 'uefa',
  PD: 'uefa',
  BL1: 'uefa',
  SA: 'uefa',
  FL1: 'uefa',
  PPL: 'uefa',
  DED: 'uefa',
  CLI: 'conmebol',
  CSA: 'conmebol',
  BSA: 'conmebol',
  CA: 'conmebol',
};

function resolveFdTeamCountryName(opts: {
  teamAreaName?: string;
  compAreaName?: string;
  compCode?: string;
  teamName?: string;
}): string | undefined {
  const explicitTeam = resolveCountryMeta(opts.teamAreaName);
  if (explicitTeam) return explicitTeam.canonical;

  const cleanCode = (opts.compCode || '').trim().toUpperCase();
  const domCountry = cleanCode ? DOMESTIC_COMP_COUNTRY_BY_CODE[cleanCode] : undefined;
  if (domCountry) {
    return resolveCountryMeta(domCountry)?.canonical || domCountry;
  }

  let compFed: FootballFederation | undefined = cleanCode
    ? COMP_AREA_FEDERATION_BY_CODE[cleanCode]
    : undefined;
  if (!compFed && opts.compAreaName) {
    const low = opts.compAreaName.toLowerCase();
    if (low.includes('south america') || low.includes('conmebol')) compFed = 'conmebol';
    else if (low.includes('europe') || low.includes('uefa')) compFed = 'uefa';
    else if (low.includes('africa') || low.includes('caf')) compFed = 'caf';
    else if (low.includes('asia') || low.includes('afc')) compFed = 'afc';
    else if (low.includes('north') || low.includes('concacaf')) compFed = 'concacaf';
  }

  if (opts.teamName && compFed) {
    const dictMatch = inferClubCountryFromFederationAndName(opts.teamName, compFed, cleanCode);
    if (dictMatch) return dictMatch.canonical;
  }

  const explicitComp = resolveCountryMeta(opts.compAreaName);
  return explicitComp?.canonical;
}

function getFootballDataApiKey(): string {
  return (process.env.FOOTBALL_DATA_API_KEY || process.env.FOOTBALL_DATA_TOKEN || '').trim();
}

export function getFootballDataPublicStatus(): {
  configured: boolean;
  baseUrl: string;
} {
  return {
    configured: Boolean(getFootballDataApiKey()),
    baseUrl: FOOTBALL_DATA_BASE_URL,
  };
}

function sanitizeHttpsImageUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return undefined;
}

const CALENDAR_YEAR_FD_CODES = new Set<string>(['BSA']);

function deriveSeasonString(startDate?: string, endDate?: string, compCode?: string): string {
  const startYear = startDate && /^\d{4}/.test(startDate) ? Number(startDate.slice(0, 4)) : 0;
  const endYear = endDate && /^\d{4}/.test(endDate) ? Number(endDate.slice(0, 4)) : 0;
  const isCalendarYear = Boolean(compCode && CALENDAR_YEAR_FD_CODES.has(compCode.toUpperCase()));
  if (isCalendarYear) {
    return String(startYear || endYear || new Date().getFullYear());
  }
  if (startYear && endYear && endYear > startYear) {
    return `${startYear}/${endYear}`;
  }
  if (startYear) return String(startYear);
  const nowYear = new Date().getFullYear();
  return `${nowYear}/${nowYear + 1}`;
}

function formatUtcToAlgiers(utcDate?: string): { date: string; time: string } {
  const fallbackDate = new Date().toISOString().slice(0, 10);
  if (!utcDate) return { date: fallbackDate, time: '16:00' };
  const parsed = new Date(utcDate);
  if (Number.isNaN(parsed.getTime())) {
    return { date: fallbackDate, time: '16:00' };
  }
  try {
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Algiers',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed);
    const y = dateParts.find((p) => p.type === 'year')?.value || fallbackDate.slice(0, 4);
    const m = dateParts.find((p) => p.type === 'month')?.value || fallbackDate.slice(5, 7);
    const d = dateParts.find((p) => p.type === 'day')?.value || fallbackDate.slice(8, 10);

    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Algiers',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    let hh = timeParts.find((p) => p.type === 'hour')?.value || '16';
    if (hh === '24') hh = '00';
    const mm = timeParts.find((p) => p.type === 'minute')?.value || '00';
    return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
  } catch {
    return { date: parsed.toISOString().slice(0, 10), time: parsed.toISOString().slice(11, 16) };
  }
}

function mapFootballDataStatus(
  status?: string,
  duration?: string
): NormalizedFootballDataMatch['status'] {
  switch ((status || '').toUpperCase()) {
    case 'FINISHED':
      if (duration === 'PENALTY_SHOOTOUT') return 'finished_pen';
      if (duration === 'EXTRA_TIME') return 'finished_aet';
      return 'finished';
    case 'IN_PLAY':
    case 'LIVE':
      return 'live';
    case 'PAUSED':
      return 'paused';
    case 'POSTPONED':
      return 'postponed';
    case 'CANCELLED':
    case 'SUSPENDED':
      return 'cancelled';
    default:
      return 'scheduled';
  }
}

function formatRoundLabelAr(stage?: string, matchday?: number | null): string {
  const stageMap: Record<string, string> = {
    FINAL: 'النهائي',
    THIRD_PLACE: 'تحديد المركز الثالث',
    SEMI_FINALS: 'نصف النهائي',
    QUARTER_FINALS: 'ربع النهائي',
    LAST_16: 'ثمن النهائي',
    ROUND_OF_16: 'ثمن النهائي',
    ROUND_OF_32: 'دور الـ 32',
    LAST_32: 'دور الـ 32',
    PLAYOFFS: 'الملحق الإقصائي',
    PLAYOFF_ROUND: 'الملحق الإقصائي',
    KNOCKOUT_ROUND_PLAY_OFFS: 'الملحق الإقصائي',
    PRELIMINARY_ROUND: 'الدور التمهيدي',
    QUALIFICATION: 'التصفيات',
  };
  const upperStage = (stage || '').toUpperCase();
  if (upperStage && stageMap[upperStage]) {
    return stageMap[upperStage];
  }
  if (typeof matchday === 'number' && matchday > 0) {
    return `الجولة ${matchday}`;
  }
  return stage ? stage.replace(/_/g, ' ') : 'الجولة 1';
}

function mapKnockoutStageInfo(stage?: string): { isCupMatch: boolean; cupStageIndex?: number } {
  const upper = (stage || '').toUpperCase();
  const stageIdxMap: Record<string, number> = {
    PRELIMINARY_ROUND: 0,
    QUALIFICATION: 0,
    QUALIFICATION_ROUND_1: 0,
    QUALIFICATION_ROUND_2: 0,
    QUALIFICATION_ROUND_3: 0,
    PLAYOFFS: 1,
    PLAYOFF_ROUND: 1,
    KNOCKOUT_ROUND_PLAY_OFFS: 1,
    ROUND_OF_32: 2,
    LAST_32: 2,
    ROUND_OF_16: 3,
    LAST_16: 3,
    QUARTER_FINALS: 4,
    SEMI_FINALS: 5,
    THIRD_PLACE: 6,
    FINAL: 7,
  };
  if (upper in stageIdxMap) {
    return { isCupMatch: true, cupStageIndex: stageIdxMap[upper] };
  }
  return { isCupMatch: false };
}

function deriveTeamShortCode(tla?: string, shortName?: string, name?: string): string {
  const cleanTla = (tla || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (cleanTla.length >= 2) return cleanTla.slice(0, 4);
  const src = (shortName || name || 'DZ').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (src || 'DZ').slice(0, 3);
}

function deterministicTeamColor(name: string): string {
  const palette = ['#066839', '#1D4ED8', '#B91C1C', '#0F766E', '#7C3AED', '#B45309', '#0F172A', '#BE123C'];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

async function fetchFootballDataJson<T>(endpointPath: string): Promise<{
  data: T;
  requestsAvailableMinute?: number;
  resetSeconds?: number;
}> {
  const apiKey = getFootballDataApiKey();
  if (!apiKey) {
    throw new Error(
      'مفتاح football-data.org غير مضبوط على الخادم (FOOTBALL_DATA_API_KEY). يرجى إضافته في إعدادات الأسرار.'
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16_000);
  try {
    const res = await fetch(`${FOOTBALL_DATA_BASE_URL}${endpointPath}`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'X-Auth-Token': apiKey,
        Accept: 'application/json',
        'User-Agent': 'DZ-PRO-SPORT/1.1',
      },
    });

    const availHeader = res.headers.get('x-requests-available-minute');
    const resetHeader = res.headers.get('x-requestcounter-reset');
    const requestsAvailableMinute = availHeader ? Number(availHeader) : undefined;
    const resetSeconds = resetHeader ? Number(resetHeader) : undefined;

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      let apiMsg = '';
      try {
        const parsedErr = JSON.parse(bodyText) as { message?: string };
        apiMsg = parsedErr.message || '';
      } catch {
        apiMsg = bodyText.slice(0, 140);
      }

      if (res.status === 401 || res.status === 403) {
        throw new Error(
          `تم رفض مفتاح football-data.org (${res.status})${apiMsg ? `: ${apiMsg}` : ''}`
        );
      }
      if (res.status === 429) {
        throw new Error(
          `تم الوصول للحد المجاني في football-data.org (10 طلبات/دقيقة). أعد المحاولة بعد ${
            resetSeconds || 60
          } ثانية.`
        );
      }
      throw new Error(
        `خطأ من football-data.org (${res.status})${apiMsg ? `: ${apiMsg}` : ''}`
      );
    }

    const data = (await res.json()) as T;
    return { data, requestsAvailableMinute, resetSeconds };
  } finally {
    clearTimeout(timeout);
  }
}

interface RawFdWinner {
  id?: number;
  name?: string;
  shortName?: string;
  tla?: string;
  crest?: string | null;
}

interface RawFdCompetition {
  id: number;
  name: string;
  code: string;
  type?: 'LEAGUE' | 'CUP' | string;
  emblem?: string | null;
  area?: { name?: string; code?: string };
  currentSeason?: {
    startDate?: string;
    endDate?: string;
    currentMatchday?: number;
    winner?: RawFdWinner | null;
  };
}

interface RawFdLineupPlayer {
  id?: number;
  name?: string;
  position?: string | null;
  shirtNumber?: number | null;
}

interface RawFdTeamStatistics {
  corner_kicks?: number;
  free_kicks?: number;
  goal_kicks?: number;
  offsides?: number;
  fouls?: number;
  ball_possession?: number;
  saves?: number;
  throw_ins?: number;
  shots?: number;
  shots_on_goal?: number;
  shots_off_goal?: number;
  yellow_cards?: number;
  yellow_red_cards?: number;
  red_cards?: number;
}

export interface RawFdMatch {
  id: number;
  utcDate: string;
  status: string;
  minute?: number | null;
  injuryTime?: number | null;
  matchday?: number | null;
  stage?: string;
  group?: string | null;
  venue?: string | null;
  referees?: Array<{ id?: number; name?: string; type?: string; nationality?: string }>;
  competition?: {
    id: number;
    name: string;
    code: string;
    emblem?: string | null;
    area?: { id?: number; name?: string; code?: string };
  };
  season?: {
    startDate?: string;
    endDate?: string;
  };
  homeTeam: {
    id: number;
    name: string;
    shortName?: string;
    tla?: string;
    crest?: string | null;
    area?: { id?: number; name?: string; code?: string };
    formation?: string | null;
    coach?: { id?: number; name?: string | null } | null;
    lineup?: RawFdLineupPlayer[];
    bench?: RawFdLineupPlayer[];
    statistics?: RawFdTeamStatistics;
  };
  awayTeam: {
    id: number;
    name: string;
    shortName?: string;
    tla?: string;
    crest?: string | null;
    area?: { id?: number; name?: string; code?: string };
    formation?: string | null;
    coach?: { id?: number; name?: string | null } | null;
    lineup?: RawFdLineupPlayer[];
    bench?: RawFdLineupPlayer[];
    statistics?: RawFdTeamStatistics;
  };
  score?: {
    duration?: string;
    fullTime?: { home: number | null; away: number | null };
    regularTime?: { home: number | null; away: number | null };
    halfTime?: { home: number | null; away: number | null };
    extraTime?: { home: number | null; away: number | null };
    penalties?: { home: number | null; away: number | null };
  };
  goals?: Array<{
    minute?: number | null;
    injuryTime?: number | null;
    type?: string;
    team?: { id?: number; name?: string };
    scorer?: { id?: number; name?: string };
    assist?: { id?: number; name?: string } | null;
  }>;
  bookings?: Array<{
    minute?: number | null;
    team?: { id?: number; name?: string };
    player?: { id?: number; name?: string };
    card?: string;
  }>;
  substitutions?: Array<{
    minute?: number | null;
    team?: { id?: number; name?: string };
    playerOut?: { id?: number; name?: string };
    playerIn?: { id?: number; name?: string };
  }>;
}

interface RawFdStandingsResponse {
  competition?: RawFdCompetition;
  season?: { startDate?: string; endDate?: string; currentMatchday?: number; winner?: RawFdWinner | null };
  standings?: Array<{
    stage?: string;
    type?: string;
    group?: string | null;
    table?: Array<{
      position: number;
      team: {
        id: number;
        name: string;
        shortName?: string;
        tla?: string;
        crest?: string | null;
        area?: { id?: number; name?: string; code?: string };
      };
    }>;
  }>;
}

function normalizeCompetition(raw: RawFdCompetition): NormalizedFootballDataCompetition {
  const code = (raw.code || String(raw.id)).toUpperCase();
  const preset = KNOWN_COMPETITION_META[code];
  const isCup = preset?.kind === 'cup' || raw.type === 'CUP';
  const rawNameLower = (raw.name || '').toLowerCase();
  const areaLower = (raw.area?.name || '').toLowerCase();
  const inferredNational =
    preset?.scope === 'national' ||
    areaLower === 'world' ||
    /world cup|european championship|nations league|africa cup|afcon|copa america|asian cup|gold cup|olympic/.test(
      rawNameLower
    );
  const rawWinner = raw.currentSeason?.winner;
  const seasonWinner =
    rawWinner?.id && rawWinner?.name
      ? {
          id: rawWinner.id,
          name: rawWinner.name,
          shortName: rawWinner.shortName,
          tla: rawWinner.tla,
          crest: sanitizeHttpsImageUrl(rawWinner.crest),
        }
      : undefined;
  return {
    id: raw.id,
    code,
    nodeId: `fd-${code.toLowerCase()}`,
    nameAr: preset?.nameAr || raw.name,
    nameLatin: raw.name,
    kind: preset?.kind || (isCup ? 'cup' : 'league'),
    competitionFormat: preset?.format || (isCup ? 'groups_knockout' : 'league'),
    competitionScope: preset?.scope || (inferredNational ? 'national' : 'club'),
    country: raw.area?.name,
    season: deriveSeasonString(raw.currentSeason?.startDate, raw.currentSeason?.endDate, code),
    currentMatchday: raw.currentSeason?.currentMatchday,
    logoUrl: sanitizeHttpsImageUrl(raw.emblem),
    teamCount: preset?.teamCount,
    continentalZonePreset: preset?.continentalZonePreset,
    continentalLabelAr: preset?.continentalLabelAr,
    continentalLabelLatin: preset?.continentalLabelLatin,
    africanCompCount: preset?.africanCompCount,
    secondaryContinentalPreset: preset?.secondaryContinentalPreset,
    secondaryContinentalLabelAr: preset?.secondaryContinentalLabelAr,
    secondaryContinentalLabelLatin: preset?.secondaryContinentalLabelLatin,
    secondaryContinentalCount: preset?.secondaryContinentalCount,
    promotionCount: preset?.promotionCount,
    relegationCount: preset?.relegationCount,
    ...(seasonWinner ? { seasonWinner } : {}),
  };
}

function normalizeGroupCode(rawGroup?: string | null): string | undefined {
  if (!rawGroup) return undefined;
  const cleaned = rawGroup.replace(/^GROUP_/i, '').trim();
  return cleaned || undefined;
}

function mapFdLineupList(raw?: RawFdLineupPlayer[]): MatchLineupPlayer[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const list: MatchLineupPlayer[] = [];
  for (const p of raw) {
    const cleanName = (p?.name || '').trim();
    if (!cleanName) continue;
    list.push({
      nameAr: cleanName,
      nameLatin: cleanName,
      ...(typeof p.shirtNumber === 'number' ? { number: p.shirtNumber } : {}),
      ...(p.position ? { position: p.position } : {}),
    });
  }
  return list.length > 0 ? list : undefined;
}

function mapFdEvents(m: RawFdMatch): MatchEvent[] | undefined {
  const homeId = m.homeTeam?.id;
  const awayId = m.awayTeam?.id;
  const events: Array<MatchEvent & { sortMin: number }> = [];

  for (const g of m.goals || []) {
    const scorerName = (g.scorer?.name || '').trim();
    if (!scorerName) continue;
    const side: 'home' | 'away' = g.team?.id === awayId ? 'away' : 'home';
    const rawMin = typeof g.minute === 'number' ? g.minute : 0;
    const minStr = g.injuryTime ? `${rawMin}+${g.injuryTime}` : String(rawMin || '');
    const typeUpper = (g.type || '').toUpperCase();
    const evType: MatchEvent['type'] =
      typeUpper === 'OWN' ? 'own_goal' : typeUpper === 'PENALTY' ? 'penalty_goal' : 'goal';
    const evPeriod: MatchEvent['period'] =
      rawMin > 105 ? 'ET2' : rawMin > 90 ? 'ET1' : rawMin > 45 ? '2H' : rawMin > 0 ? '1H' : undefined;
    const assistName = (g.assist?.name || '').trim();
    events.push({
      sortMin: rawMin + (g.injuryTime || 0) * 0.01,
      minute: minStr || '—',
      type: evType,
      playerAr: scorerName,
      playerLatin: scorerName,
      ...(evPeriod ? { period: evPeriod } : {}),
      ...(assistName ? { assistAr: assistName, assistLatin: assistName } : {}),
      side,
    });
  }

  for (const b of m.bookings || []) {
    const side: 'home' | 'away' = b.team?.id === awayId ? 'away' : 'home';
    const fallbackTeam =
      side === 'home'
        ? m.homeTeam?.shortName || m.homeTeam?.name || 'Home'
        : m.awayTeam?.shortName || m.awayTeam?.name || 'Away';
    const playerName = (b.player?.name || '').trim() || fallbackTeam;
    const rawMin = typeof b.minute === 'number' ? b.minute : 0;
    const cardUpper = (b.card || '').toUpperCase();
    const evType: MatchEvent['type'] =
      cardUpper === 'RED' || cardUpper === 'YELLOW_RED' ? 'red' : 'yellow';
    events.push({
      sortMin: rawMin + 0.2,
      minute: rawMin ? String(rawMin) : '—',
      type: evType,
      playerAr: playerName,
      playerLatin: playerName,
      side,
    });
  }

  for (const s of m.substitutions || []) {
    const inName = (s.playerIn?.name || '').trim();
    const outName = (s.playerOut?.name || '').trim();
    if (!inName && !outName) continue;
    const side: 'home' | 'away' = s.team?.id === awayId ? 'away' : 'home';
    const rawMin = typeof s.minute === 'number' ? s.minute : 0;
    events.push({
      sortMin: rawMin + 0.3,
      minute: rawMin ? String(rawMin) : '—',
      type: 'sub',
      playerAr: inName || outName,
      playerLatin: inName || outName,
      ...(outName && inName ? { playerOutAr: outName, playerOutLatin: outName } : {}),
      side,
    });
  }

  if (events.length === 0) return undefined;
  void homeId;
  events.sort((a, b) => a.sortMin - b.sortMin);
  return events.map(({ sortMin: _sortMin, ...rest }) => rest);
}

function mapFdMatchStats(
  homeStats?: RawFdTeamStatistics,
  awayStats?: RawFdTeamStatistics
): MatchStats | undefined {
  if (!homeStats && !awayStats) return undefined;
  const stats: MatchStats = {};
  if (typeof homeStats?.ball_possession === 'number') stats.possessionHome = homeStats.ball_possession;
  if (typeof homeStats?.shots === 'number') stats.shotsHome = homeStats.shots;
  if (typeof awayStats?.shots === 'number') stats.shotsAway = awayStats.shots;
  if (typeof homeStats?.shots_on_goal === 'number') stats.shotsOnTargetHome = homeStats.shots_on_goal;
  if (typeof awayStats?.shots_on_goal === 'number') stats.shotsOnTargetAway = awayStats.shots_on_goal;
  if (typeof homeStats?.corner_kicks === 'number') stats.cornersHome = homeStats.corner_kicks;
  if (typeof awayStats?.corner_kicks === 'number') stats.cornersAway = awayStats.corner_kicks;
  if (typeof homeStats?.fouls === 'number') stats.foulsHome = homeStats.fouls;
  if (typeof awayStats?.fouls === 'number') stats.foulsAway = awayStats.fouls;
  if (typeof homeStats?.yellow_cards === 'number') stats.yellowCardsHome = homeStats.yellow_cards;
  if (typeof awayStats?.yellow_cards === 'number') stats.yellowCardsAway = awayStats.yellow_cards;
  if (typeof homeStats?.red_cards === 'number') stats.redCardsHome = homeStats.red_cards;
  if (typeof awayStats?.red_cards === 'number') stats.redCardsAway = awayStats.red_cards;
  return Object.keys(stats).length > 0 ? stats : undefined;
}

export function normalizeMatchAndExtractTeams(
  m: RawFdMatch,
  fallbackCompCode?: string,
  fallbackSeason?: string,
  fallbackCompAreaName?: string
): {
  match: NormalizedFootballDataMatch;
  teams: NormalizedFootballDataTeam[];
} {
  const code = (m.competition?.code || fallbackCompCode || 'PL').toUpperCase();
  const nodeId = `fd-${code.toLowerCase()}`;
  const { date, time } = formatUtcToAlgiers(m.utcDate);
  const season =
    m.season?.startDate || m.season?.endDate
      ? deriveSeasonString(m.season?.startDate, m.season?.endDate)
      : fallbackSeason || deriveSeasonString();

  const status = mapFootballDataStatus(m.status, m.score?.duration);
  const durationUpper = (m.score?.duration || '').toUpperCase();
  const regular = m.score?.regularTime;
  const full = m.score?.fullTime;
  const half = m.score?.halfTime;
  const extraTime = m.score?.extraTime;
  const penalties = m.score?.penalties;
  const isOngoing = status === 'live' || status === 'paused';
  const isExtendedDuration =
    durationUpper === 'EXTRA_TIME' || durationUpper === 'PENALTY_SHOOTOUT' ||
    (extraTime && (extraTime.home !== null || extraTime.away !== null));

  const regularHomeScore = regular?.home ?? null;
  const regularAwayScore = regular?.away ?? null;
  const extraTimeHomeScore = extraTime?.home ?? null;
  const extraTimeAwayScore = extraTime?.away ?? null;

  // For extra time / penalties, fullTime reflects the 120-min aggregate score while regularTime stores 90-min score
  const homeScore =
    isExtendedDuration && full && full.home !== null
      ? full.home
      : isExtendedDuration && regularHomeScore !== null && extraTimeHomeScore !== null
      ? regularHomeScore + extraTimeHomeScore
      : regular && regular.home !== null
      ? regular.home
      : full && full.home !== null
      ? full.home
      : isOngoing && half && half.home !== null
      ? half.home
      : null;
  const awayScore =
    isExtendedDuration && full && full.away !== null
      ? full.away
      : isExtendedDuration && regularAwayScore !== null && extraTimeAwayScore !== null
      ? regularAwayScore + extraTimeAwayScore
      : regular && regular.away !== null
      ? regular.away
      : full && full.away !== null
      ? full.away
      : isOngoing && half && half.away !== null
      ? half.away
      : null;

  const derivedLivePeriod = (() => {
    if (status === 'paused') {
      return typeof m.minute === 'number' && m.minute >= 90 ? 'ET_HT' : 'HT';
    }
    if (status === 'live') {
      if (durationUpper === 'PENALTY_SHOOTOUT') return 'PEN';
      if (typeof m.minute === 'number') {
        if (m.minute > 105) return 'ET2';
        if (m.minute > 90) return 'ET1';
        if (m.minute > 45) return '2H';
        return '1H';
      }
      return undefined;
    }
    if (status === 'finished_pen') return 'PEN';
    if (status === 'finished_aet') return 'AET';
    return undefined;
  })();

  const homeName = m.homeTeam?.shortName || m.homeTeam?.name || 'Home';
  const awayName = m.awayTeam?.shortName || m.awayTeam?.name || 'Away';
  const homeCode = deriveTeamShortCode(m.homeTeam?.tla, m.homeTeam?.shortName, m.homeTeam?.name);
  const awayCode = deriveTeamShortCode(m.awayTeam?.tla, m.awayTeam?.shortName, m.awayTeam?.name);
  const homeCrest = sanitizeHttpsImageUrl(m.homeTeam?.crest);
  const awayCrest = sanitizeHttpsImageUrl(m.awayTeam?.crest);
  const groupLabel = normalizeGroupCode(m.group);
  const koInfo = mapKnockoutStageInfo(m.stage);

  const lineupHomeDetails = mapFdLineupList(m.homeTeam?.lineup);
  const lineupAwayDetails = mapFdLineupList(m.awayTeam?.lineup);
  const subsHome = mapFdLineupList(m.homeTeam?.bench);
  const subsAway = mapFdLineupList(m.awayTeam?.bench);
  const lineupHome = lineupHomeDetails?.map((p) => p.nameLatin || p.nameAr);
  const lineupAway = lineupAwayDetails?.map((p) => p.nameLatin || p.nameAr);
  const events = mapFdEvents(m);
  const stats = mapFdMatchStats(m.homeTeam?.statistics, m.awayTeam?.statistics);
  const mainRef =
    m.referees?.find((r) => (r.type || '').toUpperCase() === 'REFEREE')?.name ||
    m.referees?.[0]?.name ||
    undefined;

  const compAreaName = m.competition?.area?.name || fallbackCompAreaName;
  const homeCountry = resolveFdTeamCountryName({
    teamAreaName: m.homeTeam?.area?.name,
    compAreaName,
    compCode: code,
    teamName: m.homeTeam?.name || homeName,
  });
  const awayCountry = resolveFdTeamCountryName({
    teamAreaName: m.awayTeam?.area?.name,
    compAreaName,
    compCode: code,
    teamName: m.awayTeam?.name || awayName,
  });

  const teams: NormalizedFootballDataTeam[] = [];
  if (m.homeTeam?.id && m.homeTeam?.name) {
    teams.push({
      id: m.homeTeam.id,
      nameAr: m.homeTeam.shortName || m.homeTeam.name,
      nameLatin: m.homeTeam.name,
      shortCode: homeCode,
      logoUrl: homeCrest,
      colorHex: deterministicTeamColor(m.homeTeam.name),
      nodeId,
      groupLabel,
      ...(homeCountry ? { country: homeCountry } : {}),
      ...(m.homeTeam.coach?.name ? { coachName: m.homeTeam.coach.name } : {}),
    });
  }
  if (m.awayTeam?.id && m.awayTeam?.name) {
    teams.push({
      id: m.awayTeam.id,
      nameAr: m.awayTeam.shortName || m.awayTeam.name,
      nameLatin: m.awayTeam.name,
      shortCode: awayCode,
      logoUrl: awayCrest,
      colorHex: deterministicTeamColor(m.awayTeam.name),
      nodeId,
      groupLabel,
      ...(awayCountry ? { country: awayCountry } : {}),
      ...(m.awayTeam.coach?.name ? { coachName: m.awayTeam.coach.name } : {}),
    });
  }

  return {
    match: {
      id: m.id,
      externalId: `fd-m-${m.id}`,
      competitionCode: code,
      nodeId,
      season,
      round: formatRoundLabelAr(m.stage, m.matchday),
      stage: m.stage,
      groupLabel,
      isCupMatch: koInfo.isCupMatch,
      ...(koInfo.cupStageIndex !== undefined ? { cupStageIndex: koInfo.cupStageIndex } : {}),
      date,
      time,
      status,
      ...(typeof m.minute === 'number' && m.minute >= 0 ? { currentMinute: m.minute } : {}),
      ...(typeof m.injuryTime === 'number' && m.injuryTime > 0 ? { addedTime: m.injuryTime } : {}),
      ...(derivedLivePeriod ? { livePeriod: derivedLivePeriod } : {}),
      homeTeamId: m.homeTeam?.id || 0,
      homeNameAr: homeName,
      homeNameLatin: m.homeTeam?.name || homeName,
      homeShortCode: homeCode,
      homeCrest,
      ...(homeCountry ? { homeCountry } : {}),
      awayTeamId: m.awayTeam?.id || 0,
      awayNameAr: awayName,
      awayNameLatin: m.awayTeam?.name || awayName,
      awayShortCode: awayCode,
      awayCrest,
      ...(awayCountry ? { awayCountry } : {}),
      homeScore,
      awayScore,
      ...(regularHomeScore !== null ? { regularHomeScore } : {}),
      ...(regularAwayScore !== null ? { regularAwayScore } : {}),
      ...(extraTimeHomeScore !== null ? { extraTimeHomeScore } : {}),
      ...(extraTimeAwayScore !== null ? { extraTimeAwayScore } : {}),
      penaltyHomeScore: penalties?.home ?? null,
      penaltyAwayScore: penalties?.away ?? null,
      venueName: m.venue || undefined,
      ...(mainRef ? { referee: mainRef } : {}),
      ...(events ? { events } : {}),
      ...(stats ? { stats } : {}),
      ...(lineupHome?.length || lineupAway?.length ? { lineupStatus: 'official' as const } : {}),
      ...(lineupHome ? { lineupHome } : {}),
      ...(lineupAway ? { lineupAway } : {}),
      ...(lineupHomeDetails ? { lineupHomeDetails } : {}),
      ...(lineupAwayDetails ? { lineupAwayDetails } : {}),
      ...(subsHome ? { subsHome } : {}),
      ...(subsAway ? { subsAway } : {}),
      ...(m.homeTeam?.coach?.name ? { coachHome: m.homeTeam.coach.name } : {}),
      ...(m.awayTeam?.coach?.name ? { coachAway: m.awayTeam.coach.name } : {}),
      ...(m.homeTeam?.formation ? { formationHome: m.homeTeam.formation } : {}),
      ...(m.awayTeam?.formation ? { formationAway: m.awayTeam.formation } : {}),
    },
    teams,
  };
}

function getAlgiersDateString(offsetDays = 0): string {
  const target = new Date(Date.now() + offsetDays * 86_400_000);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Algiers',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(target);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback below
  }
  return target.toISOString().slice(0, 10);
}

function clampDateWindowTenDays(dateFrom?: string, dateTo?: string): { from: string; to: string } {
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  const defFrom = getAlgiersDateString(-2);
  const defTo = getAlgiersDateString(7);

  const from = dateFrom && isoRegex.test(dateFrom) ? dateFrom : defFrom;
  let to = dateTo && isoRegex.test(dateTo) ? dateTo : defTo;

  const fromMs = new Date(from).getTime();
  const toMs = new Date(to).getTime();
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) {
    return { from: defFrom, to: defTo };
  }
  const maxSpanMs = 9 * 86_400_000;
  if (toMs - fromMs > maxSpanMs) {
    to = new Date(fromMs + maxSpanMs).toISOString().slice(0, 10);
  }
  return { from, to };
}

export async function syncDailyResultsBulk(options?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<{
  competitions: NormalizedFootballDataCompetition[];
  teams: NormalizedFootballDataTeam[];
  matches: NormalizedFootballDataMatch[];
  teamGroupMapByNode: Record<string, Record<string, string>>;
  dateWindow: { from: string; to: string };
  requestsAvailableMinute?: number;
  resetSeconds?: number;
  apiCallsUsed: number;
}> {
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  const defaultFrom = getAlgiersDateString(-1);
  const defaultTo = getAlgiersDateString(0);
  const dateWindow =
    options?.dateFrom && isoRegex.test(options.dateFrom)
      ? clampDateWindowTenDays(options.dateFrom, options.dateTo || options.dateFrom)
      : { from: defaultFrom, to: defaultTo };

  // ONE single bulk API call to fetch all competitions' matches & live/finished results together
  const matchesRes = await fetchFootballDataJson<{ matches?: RawFdMatch[] }>(
    `/matches?dateFrom=${encodeURIComponent(dateWindow.from)}&dateTo=${encodeURIComponent(
      dateWindow.to
    )}`
  );
  const rawMatches = Array.isArray(matchesRes.data?.matches) ? matchesRes.data.matches : [];

  const compMap = new Map<string, NormalizedFootballDataCompetition>();
  const teamMap = new Map<string, NormalizedFootballDataTeam>();
  const teamGroupMapByNode: Record<string, Record<string, string>> = {};
  const matches: NormalizedFootballDataMatch[] = [];

  for (const rm of rawMatches) {
    const rawComp = rm.competition;
    const code = (rawComp?.code || '').toUpperCase();
    let fallbackSeason: string | undefined;
    if (rawComp && code) {
      const compNorm = normalizeCompetition({
        id: rawComp.id,
        name: rawComp.name,
        code: rawComp.code,
        emblem: rawComp.emblem,
        area: rawComp.area,
        currentSeason: rm.season,
      });
      fallbackSeason = compNorm.season;
      if (!compMap.has(compNorm.code)) {
        compMap.set(compNorm.code, compNorm);
      }
    }

    const norm = normalizeMatchAndExtractTeams(rm, code, fallbackSeason, rawComp?.area?.name);
    if (norm.match.homeTeamId && norm.match.awayTeamId) {
      matches.push(norm.match);
      if (norm.match.groupLabel) {
        if (!teamGroupMapByNode[norm.match.nodeId]) {
          teamGroupMapByNode[norm.match.nodeId] = {};
        }
        teamGroupMapByNode[norm.match.nodeId][`fd-t-${norm.match.homeTeamId}`] =
          norm.match.groupLabel;
        teamGroupMapByNode[norm.match.nodeId][`fd-t-${norm.match.awayTeamId}`] =
          norm.match.groupLabel;
      }
    }
    for (const tm of norm.teams) {
      teamMap.set(`${tm.nodeId}:${tm.id}`, tm);
    }
  }

  const enrichedMatches =
    matches.length > 0 ? await batchEnrichCompetitionDateMatchesViaEspn(matches, 16) : [];

  const competitions = Array.from(compMap.values()).sort((a, b) => {
    const ordA = KNOWN_COMPETITION_META[a.code]?.order ?? 99;
    const ordB = KNOWN_COMPETITION_META[b.code]?.order ?? 99;
    return ordA - ordB;
  });

  return {
    competitions,
    teams: Array.from(teamMap.values()),
    matches: enrichedMatches,
    teamGroupMapByNode,
    dateWindow,
    requestsAvailableMinute: matchesRes.requestsAvailableMinute,
    resetSeconds: matchesRes.resetSeconds,
    apiCallsUsed: 1,
  };
}

function isCompetitionActiveAndValid(raw: RawFdCompetition, activeMatchCodes: Set<string>): boolean {
  const code = (raw?.code || '').trim().toUpperCase();
  const name = (raw?.name || '').trim();
  if (!code || !name || !/^[A-Z0-9]{2,8}$/.test(code)) return false;
  if (/\b(test|dummy|archive|friendly)\b/i.test(name)) return false;
  if (KNOWN_COMPETITION_META[code] || activeMatchCodes.has(code)) return true;

  const endRaw = raw.currentSeason?.endDate;
  if (endRaw) {
    const endMs = Date.parse(endRaw);
    if (!Number.isNaN(endMs)) {
      const cutoffMs = Date.now() - 400 * 86_400_000;
      if (endMs < cutoffMs) return false;
    }
  }
  return Boolean(raw.currentSeason?.startDate || raw.emblem || raw.area?.name);
}

export async function syncAllFootballDataOverview(options?: {
  dateFrom?: string;
  dateTo?: string;
}): Promise<{
  competitions: NormalizedFootballDataCompetition[];
  teams: NormalizedFootballDataTeam[];
  matches: NormalizedFootballDataMatch[];
  teamGroupMapByNode: Record<string, Record<string, string>>;
  dateWindow: { from: string; to: string };
  filteredOutCount: number;
  requestsAvailableMinute?: number;
  resetSeconds?: number;
}> {
  const dateWindow = clampDateWindowTenDays(options?.dateFrom, options?.dateTo);
  const [compRes, matchesRes] = await Promise.all([
    fetchFootballDataJson<{ competitions?: RawFdCompetition[] }>('/competitions'),
    fetchFootballDataJson<{ matches?: RawFdMatch[] }>(
      `/matches?dateFrom=${encodeURIComponent(dateWindow.from)}&dateTo=${encodeURIComponent(
        dateWindow.to
      )}`
    ),
  ]);

  const rawComps = Array.isArray(compRes.data?.competitions) ? compRes.data.competitions : [];
  const rawMatches = Array.isArray(matchesRes.data?.matches) ? matchesRes.data.matches : [];

  const activeMatchCodes = new Set<string>();
  for (const rm of rawMatches) {
    const code = (rm.competition?.code || '').trim().toUpperCase();
    if (code) activeMatchCodes.add(code);
  }

  const compByCode = new Map<string, NormalizedFootballDataCompetition>();
  let filteredOutCount = 0;

  for (const rc of rawComps) {
    if (!isCompetitionActiveAndValid(rc, activeMatchCodes)) {
      filteredOutCount += 1;
      continue;
    }
    const norm = normalizeCompetition(rc);
    if (!compByCode.has(norm.code)) {
      compByCode.set(norm.code, norm);
    }
  }

  // Include competitions discovered inside the bulk matches response if missing from /competitions
  for (const rm of rawMatches) {
    const rc = rm.competition;
    const code = (rc?.code || '').trim().toUpperCase();
    if (rc && code && !compByCode.has(code)) {
      compByCode.set(
        code,
        normalizeCompetition({
          id: rc.id,
          name: rc.name,
          code: rc.code,
          emblem: rc.emblem,
          area: rc.area,
          currentSeason: rm.season,
        })
      );
    }
  }

  const competitions = Array.from(compByCode.values()).sort((a, b) => {
    const ordA = KNOWN_COMPETITION_META[a.code]?.order ?? 99;
    const ordB = KNOWN_COMPETITION_META[b.code]?.order ?? 99;
    return ordA - ordB;
  });

  const compSeasonMap = new Map(competitions.map((c) => [c.code, c.season]));
  const compAreaMap = new Map(competitions.map((c) => [c.code, c.country]));
  const teamMap = new Map<string, NormalizedFootballDataTeam>();
  const teamGroupMapByNode: Record<string, Record<string, string>> = {};
  const matches: NormalizedFootballDataMatch[] = [];

  for (const rm of rawMatches) {
    const code = (rm.competition?.code || '').toUpperCase();
    const fallbackSeason = compSeasonMap.get(code);
    const norm = normalizeMatchAndExtractTeams(rm, code, fallbackSeason, compAreaMap.get(code));
    if (norm.match.homeTeamId && norm.match.awayTeamId) {
      matches.push(norm.match);
      if (norm.match.groupLabel) {
        if (!teamGroupMapByNode[norm.match.nodeId]) {
          teamGroupMapByNode[norm.match.nodeId] = {};
        }
        teamGroupMapByNode[norm.match.nodeId][`fd-t-${norm.match.homeTeamId}`] =
          norm.match.groupLabel;
        teamGroupMapByNode[norm.match.nodeId][`fd-t-${norm.match.awayTeamId}`] =
          norm.match.groupLabel;
      }
    }
    for (const tm of norm.teams) {
      teamMap.set(`${tm.nodeId}:${tm.id}`, tm);
    }
  }

  const availQuota = matchesRes.requestsAvailableMinute ?? compRes.requestsAvailableMinute;
  const resetSeconds = matchesRes.resetSeconds ?? compRes.resetSeconds;
  const enrichedOverviewMatches =
    matches.length > 0 ? await batchEnrichCompetitionDateMatchesViaEspn(matches, 20) : [];

  return {
    competitions,
    teams: Array.from(teamMap.values()),
    matches: enrichedOverviewMatches,
    teamGroupMapByNode,
    dateWindow,
    filteredOutCount,
    requestsAvailableMinute: availQuota,
    resetSeconds,
  };
}

export async function syncSingleFootballDataCompetition(
  competitionCode: string,
  options?: { includeMatches?: boolean; standingsOnly?: boolean; matchesOnly?: boolean }
): Promise<{
  competition: NormalizedFootballDataCompetition | null;
  teams: NormalizedFootballDataTeam[];
  matches: NormalizedFootballDataMatch[];
  teamGroupMap: Record<string, string>;
  scorers: FootballDataScorerDto[];
  requestsAvailableMinute?: number;
  resetSeconds?: number;
  matchesRateLimited?: boolean;
}> {
  const cleanCode = competitionCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(cleanCode)) {
    throw new Error('رمز البطولة غير صالح.');
  }

  const nodeId = `fd-${cleanCode.toLowerCase()}`;
  let competition: NormalizedFootballDataCompetition | null = null;
  let season = deriveSeasonString();
  const teamMap = new Map<number, NormalizedFootballDataTeam>();
  const teamGroupMap: Record<string, string> = {};
  let requestsAvailableMinute: number | undefined;
  let resetSeconds: number | undefined;

  if (!options?.matchesOnly) {
    try {
      const standingsRes = await fetchFootballDataJson<RawFdStandingsResponse>(
        `/competitions/${encodeURIComponent(cleanCode)}/standings`
      );
      requestsAvailableMinute = standingsRes.requestsAvailableMinute;
      resetSeconds = standingsRes.resetSeconds;

      const rawComp = standingsRes.data?.competition;
      competition = rawComp
        ? normalizeCompetition({
            ...rawComp,
            currentSeason: rawComp.currentSeason || standingsRes.data?.season,
          })
        : null;

      season =
        competition?.season ||
        deriveSeasonString(
          standingsRes.data?.season?.startDate,
          standingsRes.data?.season?.endDate,
          cleanCode
        );

      for (const st of standingsRes.data?.standings || []) {
        if (st.type && st.type !== 'TOTAL') continue;
        const grp = normalizeGroupCode(st.group);
        for (const row of st.table || []) {
          const t = row.team;
          if (!t?.id || !t?.name) continue;
          if (grp) {
            teamGroupMap[`fd-t-${t.id}`] = grp;
          }
          if (!teamMap.has(t.id)) {
            const teamCountry = resolveFdTeamCountryName({
              teamAreaName: t.area?.name,
              compAreaName: competition?.country,
              compCode: cleanCode,
              teamName: t.name,
            });
            teamMap.set(t.id, {
              id: t.id,
              nameAr: t.shortName || t.name,
              nameLatin: t.name,
              shortCode: deriveTeamShortCode(t.tla, t.shortName, t.name),
              logoUrl: sanitizeHttpsImageUrl(t.crest),
              colorHex: deterministicTeamColor(t.name),
              nodeId,
              groupLabel: grp,
              ...(teamCountry ? { country: teamCountry } : {}),
            });
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      // Rethrow auth / rate-limit errors; tolerate 404/400 when standings haven't started (e.g. WC/cups)
      if (/401|403|الحد المجاني|غير مضبوط/.test(msg)) {
        throw err;
      }
    }

    // Also fetch /teams when teamMap is empty OR teams are missing stadium venues (standings doesn't include stadium venues)
    const missingVenueOrCountryCount = Array.from(teamMap.values()).filter(
      (tm) => !tm.stadiumLatin || !tm.country
    ).length;
    const shouldFetchTeamsForVenues =
      teamMap.size === 0 || (!options?.standingsOnly && missingVenueOrCountryCount > 0);
    if (
      shouldFetchTeamsForVenues &&
      (requestsAvailableMinute === undefined || requestsAvailableMinute > 2)
    ) {
      try {
        const teamsRes = await fetchFootballDataJson<{
          competition?: RawFdCompetition;
          season?: { startDate?: string; endDate?: string; currentMatchday?: number };
          teams?: Array<{
            id: number;
            name: string;
            shortName?: string;
            tla?: string;
            crest?: string | null;
            area?: { id?: number; name?: string; code?: string };
            venue?: string | null;
            founded?: number | null;
            coach?: { name?: string | null } | null;
          }>;
        }>(`/competitions/${encodeURIComponent(cleanCode)}/teams`);
        requestsAvailableMinute = teamsRes.requestsAvailableMinute ?? requestsAvailableMinute;
        resetSeconds = teamsRes.resetSeconds ?? resetSeconds;
        if (!competition && teamsRes.data?.competition) {
          competition = normalizeCompetition({
            ...teamsRes.data.competition,
            currentSeason: teamsRes.data.competition.currentSeason || teamsRes.data?.season,
          });
          season = competition.season;
        }
        for (const t of teamsRes.data?.teams || []) {
          if (!t?.id || !t?.name) continue;
          const prev = teamMap.get(t.id);
          const teamCountry = resolveFdTeamCountryName({
            teamAreaName: t.area?.name,
            compAreaName: competition?.country,
            compCode: cleanCode,
            teamName: t.name,
          });
          if (!prev) {
            teamMap.set(t.id, {
              id: t.id,
              nameAr: t.shortName || t.name,
              nameLatin: t.name,
              shortCode: deriveTeamShortCode(t.tla, t.shortName, t.name),
              logoUrl: sanitizeHttpsImageUrl(t.crest),
              colorHex: deterministicTeamColor(t.name),
              nodeId,
              ...(teamCountry ? { country: teamCountry } : {}),
              ...(t.venue ? { stadiumLatin: t.venue } : {}),
              ...(t.coach?.name ? { coachName: t.coach.name } : {}),
              ...(typeof t.founded === 'number' && t.founded > 1800 ? { foundedYear: t.founded } : {}),
            });
          } else {
            teamMap.set(t.id, {
              ...prev,
              ...(teamCountry && !prev.country ? { country: teamCountry } : {}),
              ...(t.venue && !prev.stadiumLatin ? { stadiumLatin: t.venue } : {}),
              ...(t.coach?.name && !prev.coachName ? { coachName: t.coach.name } : {}),
              ...(typeof t.founded === 'number' && t.founded > 1800 && !prev.foundedYear
                ? { foundedYear: t.founded }
                : {}),
            });
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/401|403|الحد المجاني|غير مضبوط/.test(msg)) {
          throw err;
        }
      }
    }
  }

  const matches: NormalizedFootballDataMatch[] = [];
  let matchesRateLimited = false;

  if (options?.includeMatches && !options?.standingsOnly) {
    if (!options?.matchesOnly && typeof requestsAvailableMinute === 'number' && requestsAvailableMinute <= 0) {
      matchesRateLimited = true;
    } else {
      try {
        const matchesRes = await fetchFootballDataJson<{
          competition?: RawFdCompetition;
          matches?: RawFdMatch[];
        }>(`/competitions/${encodeURIComponent(cleanCode)}/matches`);
        requestsAvailableMinute =
          matchesRes.requestsAvailableMinute ?? requestsAvailableMinute;
        resetSeconds = matchesRes.resetSeconds ?? resetSeconds;
        if (!competition && matchesRes.data?.competition) {
          competition = normalizeCompetition(matchesRes.data.competition);
          season = competition.season;
        }
        for (const rm of matchesRes.data?.matches || []) {
          const norm = normalizeMatchAndExtractTeams(rm, cleanCode, season, competition?.country);
          if (norm.match.homeTeamId && norm.match.awayTeamId) {
            matches.push(norm.match);
          }
          for (const tm of norm.teams) {
            const prev = teamMap.get(tm.id);
            if (!prev) {
              teamMap.set(tm.id, tm);
            } else if (tm.country && !prev.country) {
              teamMap.set(tm.id, { ...prev, country: tm.country });
            }
          }
        }

        // Enrich live/paused matches inside this competition with real-time minutes, scorers & lineups
        const liveCompIndexes = matches
          .map((m, idx) => ({ m, idx }))
          .filter(({ m }) => m.status === 'live' || m.status === 'paused')
          .slice(0, 3);
        for (const { m, idx } of liveCompIndexes) {
          if (typeof requestsAvailableMinute === 'number' && requestsAvailableMinute <= 2) break;
          try {
            const detail = await fetchFootballDataMatchDetails(m.id, true);
            if (!detail.cached) {
              requestsAvailableMinute = detail.requestsAvailableMinute ?? requestsAvailableMinute;
              resetSeconds = detail.resetSeconds ?? resetSeconds;
            }
            matches[idx] = {
              ...m,
              ...detail.match,
              competitionCode: m.competitionCode || detail.match.competitionCode,
              nodeId: m.nodeId || detail.match.nodeId,
              season: m.season || detail.match.season,
            };
          } catch {
            // Non-fatal: keep base match payload
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!options?.matchesOnly && /الحد المجاني/.test(msg)) {
          matchesRateLimited = true;
          requestsAvailableMinute = 0;
        } else {
          throw err;
        }
      }
    }
  }

  // Fill venueName from synced team stadium if missing, and enrich recent/today/live dates with ESPN goals/cards/venues
  const teamStadiumById = new Map<number, string>();
  for (const tm of teamMap.values()) {
    if (tm.stadiumLatin) teamStadiumById.set(tm.id, tm.stadiumLatin);
  }
  const matchesWithTeamVenues = matches.map((m) =>
    !m.venueName && teamStadiumById.has(m.homeTeamId)
      ? { ...m, venueName: teamStadiumById.get(m.homeTeamId) }
      : m
  );

  const windowFrom = getAlgiersDateString(-3);
  const windowTo = getAlgiersDateString(3);
  const windowTargets = matchesWithTeamVenues.filter(
    (m) =>
      m.status === 'live' ||
      m.status === 'paused' ||
      (m.date >= windowFrom && m.date <= windowTo)
  );
  const enrichedWindow =
    windowTargets.length > 0
      ? await batchEnrichCompetitionDateMatchesViaEspn(windowTargets, 8)
      : [];
  const enrichedByExtId = new Map(enrichedWindow.map((m) => [m.externalId, m]));
  const finalMatches = matchesWithTeamVenues.map((m) => enrichedByExtId.get(m.externalId) || m);

  let scorers: FootballDataScorerDto[] = [];
  if (!options?.matchesOnly && (requestsAvailableMinute === undefined || requestsAvailableMinute > 2)) {
    try {
      const scorersRes = await fetchFootballDataCompetitionScorers(cleanCode);
      scorers = scorersRes.scorers || [];
    } catch {
      scorers = [];
    }
  }

  return {
    competition: competition
      ? { ...competition, teamCount: Math.max(competition.teamCount || 0, teamMap.size) || undefined }
      : null,
    teams: Array.from(teamMap.values()),
    matches: finalMatches,
    teamGroupMap,
    scorers,
    requestsAvailableMinute,
    resetSeconds,
    matchesRateLimited,
  };
}

const MATCH_DETAIL_CACHE = new Map<
  number,
  { match: NormalizedFootballDataMatch; expiresAt: number }
>();

export interface MatchDetailHint {
  competitionCode?: string;
  date?: string;
  homeName?: string;
  awayName?: string;
  includeLineups?: boolean;
  backgroundOnly?: boolean;
}

function mergeEspnPatchIntoFdMatch(
  base: NormalizedFootballDataMatch,
  espn: Awaited<ReturnType<typeof findAndEnrichMatchViaEspn>>
): NormalizedFootballDataMatch {
  if (!espn) return base;
  const hasGoals = (base.events || []).some(
    (ev) => ev.type === 'goal' || ev.type === 'penalty_goal' || ev.type === 'own_goal'
  );
  const hasCards =
    (base.events || []).some((ev) => ev.type === 'yellow' || ev.type === 'red') ||
    typeof base.stats?.yellowCardsHome === 'number';

  return {
    ...base,
    venueName: base.venueName || espn.venueName,
    venueCity: base.venueCity || espn.venueCity,
    currentMinute: typeof base.currentMinute === 'number' ? base.currentMinute : espn.currentMinute,
    addedTime: typeof base.addedTime === 'number' ? base.addedTime : espn.addedTime,
    livePeriod: base.livePeriod || espn.livePeriod,
    ...(base.penaltyHomeScore === null || base.penaltyHomeScore === undefined
      ? typeof espn.penaltyHomeScore === 'number'
        ? { penaltyHomeScore: espn.penaltyHomeScore }
        : {}
      : {}),
    ...(base.penaltyAwayScore === null || base.penaltyAwayScore === undefined
      ? typeof espn.penaltyAwayScore === 'number'
        ? { penaltyAwayScore: espn.penaltyAwayScore }
        : {}
      : {}),
    events:
      espn.events && espn.events.length > 0 && (!base.events?.length || !hasGoals || !hasCards)
        ? espn.events
        : base.events,
    stats: espn.stats
      ? {
          ...(espn.stats || {}),
          ...(base.stats || {}),
          yellowCardsHome: base.stats?.yellowCardsHome ?? espn.stats.yellowCardsHome,
          yellowCardsAway: base.stats?.yellowCardsAway ?? espn.stats.yellowCardsAway,
          redCardsHome: base.stats?.redCardsHome ?? espn.stats.redCardsHome,
          redCardsAway: base.stats?.redCardsAway ?? espn.stats.redCardsAway,
        }
      : base.stats,
    lineupStatus: base.lineupStatus || espn.lineupStatus,
    lineupHome: base.lineupHome?.length ? base.lineupHome : espn.lineupHome,
    lineupAway: base.lineupAway?.length ? base.lineupAway : espn.lineupAway,
    lineupHomeDetails: base.lineupHomeDetails?.length
      ? base.lineupHomeDetails
      : espn.lineupHomeDetails,
    lineupAwayDetails: base.lineupAwayDetails?.length
      ? base.lineupAwayDetails
      : espn.lineupAwayDetails,
    subsHome: base.subsHome?.length ? base.subsHome : espn.subsHome,
    subsAway: base.subsAway?.length ? base.subsAway : espn.subsAway,
    coachHome: base.coachHome || espn.coachHome,
    coachAway: base.coachAway || espn.coachAway,
    formationHome: base.formationHome || espn.formationHome,
    formationAway: base.formationAway || espn.formationAway,
  };
}

function buildEspnFallbackMatch(
  matchId: number,
  espnData: NonNullable<Awaited<ReturnType<typeof findAndEnrichMatchViaEspn>>>,
  hint?: MatchDetailHint
): NormalizedFootballDataMatch {
  const code = (hint?.competitionCode || 'PL').toUpperCase();
  return {
    id: matchId,
    externalId: `fd-m-${matchId}`,
    competitionCode: code,
    nodeId: `fd-${code.toLowerCase()}`,
    season: deriveSeasonString(),
    round: '',
    date: hint?.date || getAlgiersDateString(0),
    time: '16:00',
    status:
      espnData.livePeriod === 'PEN' && espnData.currentMinute === undefined
        ? 'finished_pen'
        : espnData.livePeriod === 'AET' && espnData.currentMinute === undefined
        ? 'finished_aet'
        : typeof espnData.currentMinute === 'number'
        ? 'live'
        : 'finished',
    ...(typeof espnData.currentMinute === 'number'
      ? { currentMinute: espnData.currentMinute }
      : {}),
    ...(typeof espnData.addedTime === 'number' ? { addedTime: espnData.addedTime } : {}),
    ...(espnData.livePeriod ? { livePeriod: espnData.livePeriod } : {}),
    homeTeamId: 0,
    homeNameAr: hint?.homeName || 'Home',
    homeNameLatin: hint?.homeName || 'Home',
    homeShortCode: 'HOM',
    awayTeamId: 0,
    awayNameAr: hint?.awayName || 'Away',
    awayNameLatin: hint?.awayName || 'Away',
    awayShortCode: 'AWY',
    homeScore: null,
    awayScore: null,
    ...(typeof espnData.penaltyHomeScore === 'number'
      ? { penaltyHomeScore: espnData.penaltyHomeScore }
      : {}),
    ...(typeof espnData.penaltyAwayScore === 'number'
      ? { penaltyAwayScore: espnData.penaltyAwayScore }
      : {}),
    venueName: espnData.venueName,
    venueCity: espnData.venueCity,
    events: espnData.events,
    stats: espnData.stats,
    lineupStatus: espnData.lineupStatus,
    lineupHome: espnData.lineupHome,
    lineupAway: espnData.lineupAway,
    lineupHomeDetails: espnData.lineupHomeDetails,
    lineupAwayDetails: espnData.lineupAwayDetails,
    subsHome: espnData.subsHome,
    subsAway: espnData.subsAway,
    coachHome: espnData.coachHome,
    coachAway: espnData.coachAway,
    formationHome: espnData.formationHome,
    formationAway: espnData.formationAway,
  };
}

export async function fetchFootballDataMatchDetails(
  matchId: number,
  forceLiveRefresh = false,
  hint?: MatchDetailHint
): Promise<{
  match: NormalizedFootballDataMatch;
  requestsAvailableMinute?: number;
  resetSeconds?: number;
  cached: boolean;
}> {
  const now = Date.now();
  const cachedEntry = MATCH_DETAIL_CACHE.get(matchId);
  const cacheHasLineups = Boolean(cachedEntry?.match.lineupHome?.length);
  if (
    !forceLiveRefresh &&
    cachedEntry &&
    cachedEntry.expiresAt > now &&
    (!hint?.includeLineups || cacheHasLineups)
  ) {
    return { match: cachedEntry.match, cached: true };
  }

  // Fast-path for background schedule card enrichment: get goals, yellow/red cards, venue & stats from ESPN scoreboard cache without burning football-data.org 10 req/min quota
  if (
    hint?.backgroundOnly &&
    !forceLiveRefresh &&
    hint.competitionCode &&
    hint.date &&
    hint.homeName &&
    hint.awayName
  ) {
    const espnFast = await findAndEnrichMatchViaEspn({
      competitionCode: hint.competitionCode,
      date: hint.date,
      homeNames: [hint.homeName],
      awayNames: [hint.awayName],
      includeLineups: false,
    });
    if (espnFast) {
      const fastMatch = cachedEntry
        ? mergeEspnPatchIntoFdMatch(cachedEntry.match, espnFast)
        : buildEspnFallbackMatch(matchId, espnFast, hint);
      return { match: fastMatch, cached: true };
    }
  }

  let baseMatch: NormalizedFootballDataMatch | null = cachedEntry?.match || null;
  let requestsAvailableMinute: number | undefined;
  let resetSeconds: number | undefined;
  let fdError: unknown = null;

  if (!baseMatch || forceLiveRefresh) {
    try {
      const res = await fetchFootballDataJson<RawFdMatch>(`/matches/${matchId}`);
      const norm = normalizeMatchAndExtractTeams(res.data);
      baseMatch = norm.match;
      requestsAvailableMinute = res.requestsAvailableMinute;
      resetSeconds = res.resetSeconds;
    } catch (err) {
      fdError = err;
    }
  }

  const resolvedCode = baseMatch?.competitionCode || hint?.competitionCode;
  const resolvedDate = baseMatch?.date || hint?.date;
  const resolvedHomeNames = [
    baseMatch?.homeNameLatin || '',
    baseMatch?.homeNameAr || '',
    hint?.homeName || '',
  ].filter(Boolean);
  const resolvedAwayNames = [
    baseMatch?.awayNameLatin || '',
    baseMatch?.awayNameAr || '',
    hint?.awayName || '',
  ].filter(Boolean);

  const needsEspnDetails =
    !baseMatch ||
    !baseMatch.venueName ||
    !baseMatch.events?.length ||
    !baseMatch.lineupHome?.length ||
    typeof baseMatch.stats?.yellowCardsHome !== 'number';

  let enrichedMatch = baseMatch;
  if (needsEspnDetails && resolvedHomeNames.length > 0 && resolvedAwayNames.length > 0) {
    const espnData = await findAndEnrichMatchViaEspn({
      competitionCode: resolvedCode,
      date: resolvedDate,
      homeNames: resolvedHomeNames,
      awayNames: resolvedAwayNames,
      includeLineups: hint?.includeLineups !== false,
    });

    if (espnData) {
      if (baseMatch) {
        enrichedMatch = mergeEspnPatchIntoFdMatch(baseMatch, espnData);
      } else {
        enrichedMatch = buildEspnFallbackMatch(matchId, espnData, {
          ...hint,
          competitionCode: resolvedCode,
          date: resolvedDate,
        });
      }
    }
  }

  if (!enrichedMatch) {
    throw fdError instanceof Error ? fdError : new Error('تعذر جلب تفاصيل المباراة.');
  }

  const status = enrichedMatch.status;
  const ttlMs =
    status === 'live' || status === 'paused'
      ? 15_000
      : status === 'scheduled'
      ? 120_000
      : 600_000;
  MATCH_DETAIL_CACHE.set(matchId, { match: enrichedMatch, expiresAt: now + ttlMs });

  if (MATCH_DETAIL_CACHE.size > 60) {
    for (const [k, v] of MATCH_DETAIL_CACHE.entries()) {
      if (v.expiresAt <= now) MATCH_DETAIL_CACHE.delete(k);
    }
    while (MATCH_DETAIL_CACHE.size > 60) {
      const firstKey = MATCH_DETAIL_CACHE.keys().next().value;
      if (typeof firstKey !== 'number') break;
      MATCH_DETAIL_CACHE.delete(firstKey);
    }
  }

  return {
    match: enrichedMatch,
    requestsAvailableMinute,
    resetSeconds,
    cached: false,
  };
}

const SCORERS_CACHE = new Map<
  string,
  { scorers: FootballDataScorerDto[]; expiresAt: number }
>();

export async function fetchFootballDataCompetitionScorers(
  competitionCode: string
): Promise<{
  scorers: FootballDataScorerDto[];
  cached: boolean;
}> {
  const cleanCode = competitionCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(cleanCode)) {
    throw new Error('رمز البطولة غير صالح.');
  }
  const now = Date.now();
  const cachedEntry = SCORERS_CACHE.get(cleanCode);
  if (cachedEntry && cachedEntry.expiresAt > now) {
    return { scorers: cachedEntry.scorers, cached: true };
  }

  const res = await fetchFootballDataJson<{
    scorers?: Array<{
      player?: { id?: number; name?: string; nationality?: string };
      team?: { id?: number; name?: string; shortName?: string; crest?: string | null };
      playedMatches?: number;
      goals?: number;
      assists?: number | null;
      penalties?: number | null;
    }>;
  }>(`/competitions/${encodeURIComponent(cleanCode)}/scorers?limit=25`);

  const scorers: FootballDataScorerDto[] = [];
  for (const s of res.data?.scorers || []) {
    const playerName = (s.player?.name || '').trim();
    if (!playerName || typeof s.goals !== 'number') continue;
    scorers.push({
      playerId: s.player?.id || 0,
      playerName,
      nationality: s.player?.nationality || undefined,
      teamId: s.team?.id || 0,
      teamName: s.team?.shortName || s.team?.name || '',
      teamCrest: sanitizeHttpsImageUrl(s.team?.crest),
      goals: s.goals,
      assists: typeof s.assists === 'number' ? s.assists : undefined,
      penalties: typeof s.penalties === 'number' ? s.penalties : undefined,
      playedMatches: typeof s.playedMatches === 'number' ? s.playedMatches : undefined,
    });
  }

  SCORERS_CACHE.set(cleanCode, { scorers, expiresAt: now + 600_000 });
  if (SCORERS_CACHE.size > 20) {
    for (const [k, v] of SCORERS_CACHE.entries()) {
      if (v.expiresAt <= now) SCORERS_CACHE.delete(k);
    }
    while (SCORERS_CACHE.size > 20) {
      const firstKey = SCORERS_CACHE.keys().next().value;
      if (typeof firstKey !== 'string') break;
      SCORERS_CACHE.delete(firstKey);
    }
  }

  return { scorers, cached: false };
}

export function pruneFootballDataCaches(): void {
  const now = Date.now();
  for (const [k, v] of MATCH_DETAIL_CACHE.entries()) {
    if (v.expiresAt <= now) MATCH_DETAIL_CACHE.delete(k);
  }
  while (MATCH_DETAIL_CACHE.size > 60) {
    const firstKey = MATCH_DETAIL_CACHE.keys().next().value;
    if (typeof firstKey !== 'number') break;
    MATCH_DETAIL_CACHE.delete(firstKey);
  }
  for (const [k, v] of SCORERS_CACHE.entries()) {
    if (v.expiresAt <= now) SCORERS_CACHE.delete(k);
  }
  while (SCORERS_CACHE.size > 20) {
    const firstKey = SCORERS_CACHE.keys().next().value;
    if (typeof firstKey !== 'string') break;
    SCORERS_CACHE.delete(firstKey);
  }
}
