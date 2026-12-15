import type { MatchEvent, MatchLineupPlayer, MatchStats, SportType } from '../src/types/dzsport';
import {
  resolveCountryFromCompetitionKeyOrTitle,
  resolveCountryMeta,
} from '../src/utils/countryFlags';
import { inferSportTypeFromOddsKey } from '../src/utils/sportHierarchy';
import {
  fetchEspnSummary,
  mapEspnEventToEnrichedData,
  type RawEspnEvent,
  type RawEspnSummaryResponse,
} from './espnEnrichment.ts';

const ODDS_API_BASE_URL = 'https://api.the-odds-api.com/v4';
const ESPN_API_BASE_URL = 'https://site.api.espn.com/apis/site/v2/sports';
const ESPN_STANDINGS_BASE_URL = 'https://site.api.espn.com/apis/v2/sports';
const ODDS_MONTHLY_FREE_LIMIT = 500;
const SPORTS_CACHE_TTL_MS = 5 * 60_000;
const ESPN_BULK_CACHE_TTL_MS = 10 * 60_000;
const ESPN_TEAMS_CACHE_TTL_MS = 60 * 60_000;
const ESPN_STANDINGS_CACHE_TTL_MS = 15 * 60_000;
const MAX_BATCH_SPORTS = 40;
const VALID_SPORT_KEY_RE = /^[a-z0-9_]{3,64}$/;

export type OddsApiSyncMode = 'eco_single_credit' | 'selected_scores';

export interface OddsApiQuotaSnapshot {
  monthlyLimit: number;
  used: number;
  remaining: number;
  lastCost: number;
  monthKey: string;
  updatedAt: string | null;
}

export interface NormalizedOddsSport {
  key: string;
  group: string;
  title: string;
  description: string;
  active: boolean;
  hasOutrights: boolean;
  sportType: SportType;
  suggestedFdCode?: string;
  inferredCountry?: string;
  competitionScope: 'club' | 'national';
  kind: 'league' | 'cup' | 'individual';
  logoUrl?: string;
}

export interface NormalizedOddsTeam {
  sportKey: string;
  sportType: NormalizedOddsSport['sportType'];
  nameLatin: string;
  shortCode: string;
  colorHex?: string;
  logoUrl?: string;
  country?: string;
  stadiumLatin?: string;
  stadiumCity?: string;
}

export interface NormalizedOddsMatch {
  id: string;
  sportKey: string;
  sportTitle: string;
  sportGroup: string;
  sportType: NormalizedOddsSport['sportType'];
  date: string;
  time: string;
  season: string;
  status: 'scheduled' | 'live' | 'finished';
  currentMinute?: number;
  addedTime?: number;
  livePeriod?: string;
  clockDisplay?: string;
  homeNameLatin: string;
  awayNameLatin: string;
  homeShortCode?: string;
  awayShortCode?: string;
  homeColorHex?: string;
  awayColorHex?: string;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  homeScore: number | null;
  awayScore: number | null;
  penaltyHomeScore?: number | null;
  penaltyAwayScore?: number | null;
  venueName?: string;
  venueCity?: string;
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
  commenceTimeIso: string;
  lastUpdateIso?: string;
  inferredCountry?: string;
  sourceName?: 'the-odds-api' | 'espn';
}

export interface NormalizedOddsStandingEntry {
  sportKey: string;
  sportType: NormalizedOddsSport['sportType'];
  season: string;
  groupLabel?: string;
  teamNameLatin: string;
  shortCode?: string;
  logoUrl?: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
}

export interface NormalizedOddsScorer {
  sportKey: string;
  sportType: NormalizedOddsSport['sportType'];
  season: string;
  playerNameLatin: string;
  teamNameLatin: string;
  teamLogoUrl?: string;
  goals: number;
  assists?: number;
  appearances?: number;
}

export const ODDS_KEY_TO_FD_CODE: Record<string, string> = {
  soccer_epl: 'PL',
  soccer_spain_la_liga: 'PD',
  soccer_italy_serie_a: 'SA',
  soccer_germany_bundesliga: 'BL1',
  soccer_france_ligue_one: 'FL1',
  soccer_netherlands_eredivisie: 'DED',
  soccer_portugal_primeira_liga: 'PPL',
  soccer_brazil_campeonato: 'BSA',
  soccer_efl_champ: 'ELC',
  soccer_uefa_champs_league: 'CL',
  soccer_fifa_world_cup: 'WC',
  soccer_uefa_european_championship: 'EC',
  soccer_euro_2024: 'EC',
};

interface EspnLeagueMapping {
  espnPath: string;
  sportKey: string;
  sportTitle: string;
  sportGroup: string;
  sportType: NormalizedOddsSport['sportType'];
  country?: string;
  competitionScope: 'club' | 'national';
  kind: 'league' | 'cup' | 'individual';
}

const ESPN_BULK_LEAGUES: EspnLeagueMapping[] = [
  { espnPath: 'soccer/eng.1', sportKey: 'soccer_epl', sportTitle: 'Premier League', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/eng.2', sportKey: 'soccer_efl_champ', sportTitle: 'Championship', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/eng.3', sportKey: 'soccer_england_league1', sportTitle: 'League 1', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/eng.4', sportKey: 'soccer_england_league2', sportTitle: 'League 2', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/eng.league_cup', sportKey: 'soccer_england_efl_cup', sportTitle: 'EFL Cup', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/eng.trophy', sportKey: 'soccer_efl_trophy', sportTitle: 'EFL Trophy', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/eng.fa', sportKey: 'soccer_fa_cup', sportTitle: 'FA Cup', sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/esp.1', sportKey: 'soccer_spain_la_liga', sportTitle: 'La Liga', sportGroup: 'Soccer', sportType: 'football', country: 'Spain', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/esp.2', sportKey: 'soccer_spain_segunda_division', sportTitle: 'La Liga 2', sportGroup: 'Soccer', sportType: 'football', country: 'Spain', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/esp.copa_del_rey', sportKey: 'soccer_spain_copa_del_rey', sportTitle: 'Copa del Rey', sportGroup: 'Soccer', sportType: 'football', country: 'Spain', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/ita.1', sportKey: 'soccer_italy_serie_a', sportTitle: 'Serie A', sportGroup: 'Soccer', sportType: 'football', country: 'Italy', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ita.2', sportKey: 'soccer_italy_serie_b', sportTitle: 'Serie B', sportGroup: 'Soccer', sportType: 'football', country: 'Italy', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ita.coppa_italia', sportKey: 'soccer_italy_coppa_italia', sportTitle: 'Coppa Italia', sportGroup: 'Soccer', sportType: 'football', country: 'Italy', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/ger.1', sportKey: 'soccer_germany_bundesliga', sportTitle: 'Bundesliga', sportGroup: 'Soccer', sportType: 'football', country: 'Germany', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ger.2', sportKey: 'soccer_germany_bundesliga2', sportTitle: '2. Bundesliga', sportGroup: 'Soccer', sportType: 'football', country: 'Germany', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ger.dfb_pokal', sportKey: 'soccer_germany_dfb_pokal', sportTitle: 'DFB Pokal', sportGroup: 'Soccer', sportType: 'football', country: 'Germany', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/fra.1', sportKey: 'soccer_france_ligue_one', sportTitle: 'Ligue 1', sportGroup: 'Soccer', sportType: 'football', country: 'France', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/fra.2', sportKey: 'soccer_france_ligue_two', sportTitle: 'Ligue 2', sportGroup: 'Soccer', sportType: 'football', country: 'France', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/fra.coupe_de_france', sportKey: 'soccer_france_coupe_de_france', sportTitle: 'Coupe de France', sportGroup: 'Soccer', sportType: 'football', country: 'France', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/por.1', sportKey: 'soccer_portugal_primeira_liga', sportTitle: 'Primeira Liga', sportGroup: 'Soccer', sportType: 'football', country: 'Portugal', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ned.1', sportKey: 'soccer_netherlands_eredivisie', sportTitle: 'Eredivisie', sportGroup: 'Soccer', sportType: 'football', country: 'Netherlands', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/bra.1', sportKey: 'soccer_brazil_campeonato', sportTitle: 'Brasileirao', sportGroup: 'Soccer', sportType: 'football', country: 'Brazil', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/arg.1', sportKey: 'soccer_argentina_primera_division', sportTitle: 'Liga Profesional Argentina', sportGroup: 'Soccer', sportType: 'football', country: 'Argentina', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/tur.1', sportKey: 'soccer_turkey_super_league', sportTitle: 'Turkish Super Lig', sportGroup: 'Soccer', sportType: 'football', country: 'Turkey', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/bel.1', sportKey: 'soccer_belgium_first_div', sportTitle: 'Belgian Pro League', sportGroup: 'Soccer', sportType: 'football', country: 'Belgium', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/sco.1', sportKey: 'soccer_spl', sportTitle: 'Scottish Premiership', sportGroup: 'Soccer', sportType: 'football', country: 'Scotland', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/gre.1', sportKey: 'soccer_greece_super_league', sportTitle: 'Super League Greece', sportGroup: 'Soccer', sportType: 'football', country: 'Greece', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/sui.1', sportKey: 'soccer_switzerland_superleague', sportTitle: 'Swiss Superleague', sportGroup: 'Soccer', sportType: 'football', country: 'Switzerland', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/aut.1', sportKey: 'soccer_austria_bundesliga', sportTitle: 'Austrian Football Bundesliga', sportGroup: 'Soccer', sportType: 'football', country: 'Austria', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/den.1', sportKey: 'soccer_denmark_superliga', sportTitle: 'Denmark Superliga', sportGroup: 'Soccer', sportType: 'football', country: 'Denmark', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/swe.1', sportKey: 'soccer_sweden_allsvenskan', sportTitle: 'Allsvenskan - Sweden', sportGroup: 'Soccer', sportType: 'football', country: 'Sweden', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/nor.1', sportKey: 'soccer_norway_eliteserien', sportTitle: 'Eliteserien - Norway', sportGroup: 'Soccer', sportType: 'football', country: 'Norway', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/rus.1', sportKey: 'soccer_russia_premier_league', sportTitle: 'Premier League - Russia', sportGroup: 'Soccer', sportType: 'football', country: 'Russia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ksa.1', sportKey: 'soccer_saudi_pro_league', sportTitle: 'Saudi Pro League', sportGroup: 'Soccer', sportType: 'football', country: 'Saudi Arabia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/rsa.1', sportKey: 'soccer_south_africa_premiership', sportTitle: 'South African Premiership', sportGroup: 'Soccer', sportType: 'football', country: 'South Africa', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/egy.1', sportKey: 'soccer_egypt_premier_league', sportTitle: 'Egyptian Premier League', sportGroup: 'Soccer', sportType: 'football', country: 'Egypt', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/mar.1', sportKey: 'soccer_morocco_botola_pro', sportTitle: 'Botola Pro', sportGroup: 'Soccer', sportType: 'football', country: 'Morocco', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/tun.1', sportKey: 'soccer_tunisia_ligue_1', sportTitle: 'Tunisian Ligue 1', sportGroup: 'Soccer', sportType: 'football', country: 'Tunisia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/alg.1', sportKey: 'soccer_algeria_ligue_1', sportTitle: 'Ligue 1 Mobilis', sportGroup: 'Soccer', sportType: 'football', country: 'Algeria', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/qat.1', sportKey: 'soccer_qatar_stars_league', sportTitle: 'Qatar Stars League', sportGroup: 'Soccer', sportType: 'football', country: 'Qatar', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/uae.1', sportKey: 'soccer_uae_pro_league', sportTitle: 'UAE Pro League', sportGroup: 'Soccer', sportType: 'football', country: 'United Arab Emirates', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/uru.1', sportKey: 'soccer_uruguay_primera_division', sportTitle: 'Primera División Uruguay', sportGroup: 'Soccer', sportType: 'football', country: 'Uruguay', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/cro.1', sportKey: 'soccer_croatia_hnl', sportTitle: 'SuperSport HNL', sportGroup: 'Soccer', sportType: 'football', country: 'Croatia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/usa.1', sportKey: 'soccer_usa_mls', sportTitle: 'MLS', sportGroup: 'Soccer', sportType: 'football', country: 'United States', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/mex.1', sportKey: 'soccer_mexico_ligamx', sportTitle: 'Liga MX', sportGroup: 'Soccer', sportType: 'football', country: 'Mexico', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/jpn.1', sportKey: 'soccer_japan_j_league', sportTitle: 'J League', sportGroup: 'Soccer', sportType: 'football', country: 'Japan', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/kor.1', sportKey: 'soccer_korea_kleague1', sportTitle: 'K League 1', sportGroup: 'Soccer', sportType: 'football', country: 'South Korea', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/aus.1', sportKey: 'soccer_australia_aleague', sportTitle: 'A-League', sportGroup: 'Soccer', sportType: 'football', country: 'Australia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/chn.1', sportKey: 'soccer_china_superleague', sportTitle: 'Super League - China', sportGroup: 'Soccer', sportType: 'football', country: 'China', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/eng.w.1', sportKey: 'soccer_england_wsl', sportTitle: "Women's Super League", sportGroup: 'Soccer', sportType: 'football', country: 'England', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/usa.nwsl', sportKey: 'soccer_usa_nwsl', sportTitle: 'NWSL Women', sportGroup: 'Soccer', sportType: 'football', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/esp.w.1', sportKey: 'soccer_spain_liga_f', sportTitle: 'Liga F Women', sportGroup: 'Soccer', sportType: 'football', country: 'Spain', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ger.w.1', sportKey: 'soccer_germany_frauen_bundesliga', sportTitle: 'Frauen-Bundesliga', sportGroup: 'Soccer', sportType: 'football', country: 'Germany', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/fra.w.1', sportKey: 'soccer_france_premiere_ligue', sportTitle: 'Première Ligue Féminine', sportGroup: 'Soccer', sportType: 'football', country: 'France', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/ita.w.1', sportKey: 'soccer_italy_serie_a_women', sportTitle: 'Serie A Femminile', sportGroup: 'Soccer', sportType: 'football', country: 'Italy', competitionScope: 'club', kind: 'league' },
  { espnPath: 'soccer/uefa.wchampions', sportKey: 'soccer_uefa_womens_champions_league', sportTitle: "UEFA Women's Champions League", sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/uefa.champions', sportKey: 'soccer_uefa_champs_league', sportTitle: 'UEFA Champions League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/uefa.europa', sportKey: 'soccer_uefa_europa_league', sportTitle: 'UEFA Europa League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/uefa.europa.conf', sportKey: 'soccer_uefa_europa_conference_league', sportTitle: 'UEFA Conference League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/caf.champions', sportKey: 'soccer_caf_champions_league', sportTitle: 'CAF Champions League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/caf.confederation', sportKey: 'soccer_caf_confederation_cup', sportTitle: 'CAF Confederation Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/afc.champions', sportKey: 'soccer_afc_champions_league', sportTitle: 'AFC Champions League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/concacaf.champions', sportKey: 'soccer_concacaf_champions_cup', sportTitle: 'CONCACAF Champions Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/conmebol.libertadores', sportKey: 'soccer_conmebol_copa_libertadores', sportTitle: 'Copa Libertadores', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/conmebol.sudamericana', sportKey: 'soccer_conmebol_copa_sudamericana', sportTitle: 'Copa Sudamericana', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/fifa.cwc', sportKey: 'soccer_fifa_club_world_cup', sportTitle: 'FIFA Club World Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'club', kind: 'cup' },
  { espnPath: 'soccer/fifa.world', sportKey: 'soccer_fifa_world_cup', sportTitle: 'FIFA World Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/fifa.wwc', sportKey: 'soccer_fifa_womens_world_cup', sportTitle: "FIFA Women's World Cup", sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/uefa.euro', sportKey: 'soccer_uefa_european_championship', sportTitle: 'UEFA Euro', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/uefa.euroq', sportKey: 'soccer_uefa_euro_qualification', sportTitle: 'UEFA Euro Qualification', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/uefa.nations', sportKey: 'soccer_uefa_nations_league', sportTitle: 'UEFA Nations League', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/fifa.worldq.uefa', sportKey: 'soccer_fifa_world_cup_qualifiers_europe', sportTitle: 'FIFA World Cup Qualifiers - Europe', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/fifa.worldq.caf', sportKey: 'soccer_fifa_world_cup_qualifiers_africa', sportTitle: 'FIFA World Cup Qualifiers - Africa', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/fifa.worldq.conmebol', sportKey: 'soccer_fifa_world_cup_qualifiers_south_america', sportTitle: 'FIFA World Cup Qualifiers - South America', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/caf.nations', sportKey: 'soccer_africa_cup_of_nations', sportTitle: 'Africa Cup of Nations', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/conmebol.america', sportKey: 'soccer_conmebol_copa_america', sportTitle: 'Copa America', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/concacaf.gold', sportKey: 'soccer_concacaf_gold_cup', sportTitle: 'CONCACAF Gold Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'soccer/afc.asian.cup', sportKey: 'soccer_afc_asian_cup', sportTitle: 'AFC Asian Cup', sportGroup: 'Soccer', sportType: 'football', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'basketball/nba', sportKey: 'basketball_nba', sportTitle: 'NBA', sportGroup: 'Basketball', sportType: 'basketball', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'basketball/wnba', sportKey: 'basketball_wnba', sportTitle: 'WNBA', sportGroup: 'Basketball', sportType: 'basketball', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'basketball/mens-college-basketball', sportKey: 'basketball_ncaab', sportTitle: 'NCAAB', sportGroup: 'Basketball', sportType: 'basketball', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'basketball/womens-college-basketball', sportKey: 'basketball_wncaab', sportTitle: 'WNCAAB', sportGroup: 'Basketball', sportType: 'basketball', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'basketball/fiba', sportKey: 'basketball_fiba', sportTitle: 'FIBA Basketball', sportGroup: 'Basketball', sportType: 'basketball', competitionScope: 'national', kind: 'cup' },
  { espnPath: 'hockey/nhl', sportKey: 'icehockey_nhl', sportTitle: 'NHL', sportGroup: 'Ice Hockey', sportType: 'ice_hockey', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'football/nfl', sportKey: 'americanfootball_nfl', sportTitle: 'NFL', sportGroup: 'American Football', sportType: 'american_football', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'baseball/mlb', sportKey: 'baseball_mlb', sportTitle: 'MLB', sportGroup: 'Baseball', sportType: 'baseball', country: 'USA', competitionScope: 'club', kind: 'league' },
  { espnPath: 'rugby/83', sportKey: 'rugbyleague_nrl', sportTitle: 'NRL', sportGroup: 'Rugby League', sportType: 'rugby', country: 'Australia', competitionScope: 'club', kind: 'league' },
  { espnPath: 'tennis/atp', sportKey: 'tennis_atp', sportTitle: 'ATP Tour', sportGroup: 'Tennis', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
  { espnPath: 'tennis/wta', sportKey: 'tennis_wta', sportTitle: 'WTA Tour', sportGroup: 'Tennis', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
  { espnPath: 'golf/pga', sportKey: 'golf_pga', sportTitle: 'PGA Tour', sportGroup: 'Golf', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
  { espnPath: 'golf/lpga', sportKey: 'golf_lpga', sportTitle: 'LPGA Tour', sportGroup: 'Golf', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
  { espnPath: 'mma/ufc', sportKey: 'mma_mixed_martial_arts', sportTitle: 'UFC / MMA', sportGroup: 'Mixed Martial Arts', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
  { espnPath: 'racing/f1', sportKey: 'motorsport_f1', sportTitle: 'Formula 1', sportGroup: 'Racing', sportType: 'individual', competitionScope: 'national', kind: 'individual' },
];

const ESPN_BY_SPORT_KEY = new Map(ESPN_BULK_LEAGUES.map((item) => [item.sportKey, item]));

const ODDS_KEY_COUNTRY_HINTS: Array<{ prefix: string; country: string }> = [
  { prefix: 'soccer_epl', country: 'England' },
  { prefix: 'soccer_efl', country: 'England' },
  { prefix: 'soccer_england', country: 'England' },
  { prefix: 'soccer_fa_cup', country: 'England' },
  { prefix: 'soccer_spain', country: 'Spain' },
  { prefix: 'soccer_italy', country: 'Italy' },
  { prefix: 'soccer_germany', country: 'Germany' },
  { prefix: 'soccer_france', country: 'France' },
  { prefix: 'soccer_portugal', country: 'Portugal' },
  { prefix: 'soccer_netherlands', country: 'Netherlands' },
  { prefix: 'soccer_brazil', country: 'Brazil' },
  { prefix: 'soccer_argentina', country: 'Argentina' },
  { prefix: 'soccer_turkey', country: 'Turkey' },
  { prefix: 'soccer_belgium', country: 'Belgium' },
  { prefix: 'soccer_spl', country: 'Scotland' },
  { prefix: 'soccer_scotland', country: 'Scotland' },
  { prefix: 'soccer_saudi', country: 'Saudi Arabia' },
  { prefix: 'soccer_egypt', country: 'Egypt' },
  { prefix: 'soccer_morocco', country: 'Morocco' },
  { prefix: 'soccer_tunisia', country: 'Tunisia' },
  { prefix: 'soccer_algeria', country: 'Algeria' },
  { prefix: 'soccer_usa', country: 'USA' },
  { prefix: 'soccer_mexico', country: 'Mexico' },
  { prefix: 'soccer_japan', country: 'Japan' },
  { prefix: 'soccer_korea', country: 'South Korea' },
  { prefix: 'soccer_china', country: 'China' },
  { prefix: 'soccer_australia', country: 'Australia' },
  { prefix: 'soccer_greece', country: 'Greece' },
  { prefix: 'soccer_switzerland', country: 'Switzerland' },
  { prefix: 'soccer_austria', country: 'Austria' },
  { prefix: 'soccer_denmark', country: 'Denmark' },
  { prefix: 'soccer_sweden', country: 'Sweden' },
  { prefix: 'soccer_norway', country: 'Norway' },
  { prefix: 'soccer_finland', country: 'Finland' },
  { prefix: 'soccer_poland', country: 'Poland' },
  { prefix: 'soccer_chile', country: 'Chile' },
  { prefix: 'soccer_colombia', country: 'Colombia' },
  { prefix: 'soccer_russia', country: 'Russia' },
  { prefix: 'soccer_ukraine', country: 'Ukraine' },
  { prefix: 'soccer_croatia', country: 'Croatia' },
  { prefix: 'soccer_romania', country: 'Romania' },
  { prefix: 'soccer_league_of_ireland', country: 'Ireland' },
  { prefix: 'soccer_ireland', country: 'Ireland' },
  { prefix: 'soccer_south_africa', country: 'South Africa' },
  { prefix: 'soccer_qatar', country: 'Qatar' },
  { prefix: 'soccer_uae', country: 'United Arab Emirates' },
  { prefix: 'soccer_uruguay', country: 'Uruguay' },
  { prefix: 'soccer_libya', country: 'Libya' },
  { prefix: 'soccer_mauritania', country: 'Mauritania' },
  { prefix: 'basketball_nba', country: 'United States' },
  { prefix: 'basketball_ncaab', country: 'United States' },
  { prefix: 'basketball_wncaab', country: 'United States' },
  { prefix: 'basketball_wnba', country: 'United States' },
  { prefix: 'basketball_nbl', country: 'Australia' },
  { prefix: 'basketball_spain', country: 'Spain' },
  { prefix: 'basketball_turkey', country: 'Turkey' },
  { prefix: 'basketball_france', country: 'France' },
  { prefix: 'basketball_italy', country: 'Italy' },
  { prefix: 'basketball_greece', country: 'Greece' },
  { prefix: 'basketball_germany', country: 'Germany' },
  { prefix: 'basketball_lithuania', country: 'Lithuania' },
  { prefix: 'basketball_china', country: 'China' },
  { prefix: 'basketball_algeria', country: 'Algeria' },
  { prefix: 'basketball_morocco', country: 'Morocco' },
  { prefix: 'basketball_tunisia', country: 'Tunisia' },
  { prefix: 'basketball_egypt', country: 'Egypt' },
  { prefix: 'basketball_brazil', country: 'Brazil' },
  { prefix: 'basketball_russia', country: 'Russia' },
  { prefix: 'basketball_england', country: 'England' },
  { prefix: 'basketball_uk', country: 'England' },
  { prefix: 'basketball_hungary', country: 'Hungary' },
  { prefix: 'basketball_denmark', country: 'Denmark' },
  { prefix: 'basketball_poland', country: 'Poland' },
  { prefix: 'handball_algeria', country: 'Algeria' },
  { prefix: 'handball_morocco', country: 'Morocco' },
  { prefix: 'handball_tunisia', country: 'Tunisia' },
  { prefix: 'handball_egypt', country: 'Egypt' },
  { prefix: 'handball_brazil', country: 'Brazil' },
  { prefix: 'handball_russia', country: 'Russia' },
  { prefix: 'handball_england', country: 'England' },
  { prefix: 'handball_uk', country: 'England' },
  { prefix: 'handball_hungary', country: 'Hungary' },
  { prefix: 'handball_germany', country: 'Germany' },
  { prefix: 'handball_france', country: 'France' },
  { prefix: 'handball_spain', country: 'Spain' },
  { prefix: 'handball_denmark', country: 'Denmark' },
  { prefix: 'handball_poland', country: 'Poland' },
  { prefix: 'handball_norway', country: 'Norway' },
  { prefix: 'handball_sweden', country: 'Sweden' },
  { prefix: 'volleyball_algeria', country: 'Algeria' },
  { prefix: 'volleyball_morocco', country: 'Morocco' },
  { prefix: 'volleyball_tunisia', country: 'Tunisia' },
  { prefix: 'volleyball_egypt', country: 'Egypt' },
  { prefix: 'volleyball_russia', country: 'Russia' },
  { prefix: 'volleyball_england', country: 'England' },
  { prefix: 'volleyball_uk', country: 'England' },
  { prefix: 'volleyball_hungary', country: 'Hungary' },
  { prefix: 'volleyball_denmark', country: 'Denmark' },
  { prefix: 'volleyball_spain', country: 'Spain' },
  { prefix: 'volleyball_italy', country: 'Italy' },
  { prefix: 'volleyball_poland', country: 'Poland' },
  { prefix: 'volleyball_turkey', country: 'Turkey' },
  { prefix: 'volleyball_brazil', country: 'Brazil' },
  { prefix: 'volleyball_france', country: 'France' },
  { prefix: 'icehockey_nhl', country: 'USA' },
  { prefix: 'icehockey_ahl', country: 'USA' },
  { prefix: 'icehockey_liiga', country: 'Finland' },
  { prefix: 'icehockey_mestis', country: 'Finland' },
  { prefix: 'icehockey_sweden', country: 'Sweden' },
  { prefix: 'rugbyleague_nrl', country: 'Australia' },
  { prefix: 'americanfootball_nfl', country: 'USA' },
  { prefix: 'americanfootball_ncaaf', country: 'USA' },
  { prefix: 'americanfootball_cfl', country: 'Canada' },
  { prefix: 'baseball_mlb', country: 'USA' },
  { prefix: 'baseball_npb', country: 'Japan' },
  { prefix: 'baseball_kbo', country: 'South Korea' },
  { prefix: 'aussierules_afl', country: 'Australia' },
];

let cachedMonthKey = getCurrentMonthKey();
let quotaState: OddsApiQuotaSnapshot = {
  monthlyLimit: ODDS_MONTHLY_FREE_LIMIT,
  used: 0,
  remaining: ODDS_MONTHLY_FREE_LIMIT,
  lastCost: 0,
  monthKey: cachedMonthKey,
  updatedAt: null,
};

let sportsCatalogCache: { items: NormalizedOddsSport[]; expiresAt: number } | null = null;
let espnBulkCache: {
  teams: NormalizedOddsTeam[];
  matches: NormalizedOddsMatch[];
  leagueLogos: Record<string, string>;
  standings: NormalizedOddsStandingEntry[];
  expiresAt: number;
} | null = null;
let espnTeamsCache: {
  teams: NormalizedOddsTeam[];
  leagueLogos: Record<string, string>;
  teamIdsBySportKey: Record<string, string[]>;
  expiresAt: number;
} | null = null;
let espnStandingsCache: {
  standings: NormalizedOddsStandingEntry[];
  scheduleMatches: NormalizedOddsMatch[];
  expiresAt: number;
} | null = null;

function getCurrentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function ensureQuotaMonthFresh(): void {
  const nowMonth = getCurrentMonthKey();
  if (nowMonth !== cachedMonthKey) {
    cachedMonthKey = nowMonth;
    quotaState = {
      monthlyLimit: ODDS_MONTHLY_FREE_LIMIT,
      used: 0,
      remaining: ODDS_MONTHLY_FREE_LIMIT,
      lastCost: 0,
      monthKey: nowMonth,
      updatedAt: null,
    };
  }
}

function getOddsApiKey(): string {
  return (process.env.ODDS_API_KEY || '').trim();
}

function redactOddsSecret(raw: string, apiKey: string): string {
  let out = raw || '';
  if (apiKey) {
    out = out.split(apiKey).join('[REDACTED]');
  }
  out = out.replace(/apiKey=[^&\s]+/gi, 'apiKey=[REDACTED]');
  return out;
}

function updateQuotaFromHeaders(headers: Headers): void {
  ensureQuotaMonthFresh();
  const remRaw = headers.get('x-requests-remaining');
  const usedRaw = headers.get('x-requests-used');
  const lastRaw = headers.get('x-requests-last');

  const parsedRem = remRaw !== null ? Number(remRaw) : NaN;
  const parsedUsed = usedRaw !== null ? Number(usedRaw) : NaN;
  const parsedLast = lastRaw !== null ? Number(lastRaw) : NaN;

  if (Number.isFinite(parsedRem) || Number.isFinite(parsedUsed) || Number.isFinite(parsedLast)) {
    const used = Number.isFinite(parsedUsed) ? Math.max(0, parsedUsed) : quotaState.used;
    const remaining = Number.isFinite(parsedRem)
      ? Math.max(0, parsedRem)
      : Math.max(0, ODDS_MONTHLY_FREE_LIMIT - used);
    quotaState = {
      monthlyLimit: Math.max(ODDS_MONTHLY_FREE_LIMIT, used + remaining),
      used,
      remaining,
      lastCost: Number.isFinite(parsedLast) ? Math.max(0, parsedLast) : 0,
      monthKey: cachedMonthKey,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function getOddsApiQuotaSnapshot(): OddsApiQuotaSnapshot {
  ensureQuotaMonthFresh();
  return { ...quotaState };
}

export function getOddsApiPublicStatus(): {
  configured: boolean;
  quota: OddsApiQuotaSnapshot;
} {
  return {
    configured: Boolean(getOddsApiKey()),
    quota: getOddsApiQuotaSnapshot(),
  };
}

export function pruneOddsApiCaches(): void {
  const now = Date.now();
  if (sportsCatalogCache && sportsCatalogCache.expiresAt <= now) {
    sportsCatalogCache = null;
  }
  if (espnBulkCache && espnBulkCache.expiresAt <= now) {
    espnBulkCache = null;
  }
  if (espnTeamsCache && espnTeamsCache.expiresAt <= now) {
    espnTeamsCache = null;
  }
  if (espnStandingsCache && espnStandingsCache.expiresAt <= now) {
    espnStandingsCache = null;
  }
  ensureQuotaMonthFresh();
}

function mapOddsGroupToSportType(groupRaw: string, keyRaw: string): NormalizedOddsSport['sportType'] {
  return inferSportTypeFromOddsKey(keyRaw, groupRaw);
}

function inferCountryFromOddsSport(key: string, title: string): string | undefined {
  const k = (key || '').toLowerCase();
  for (const hint of ODDS_KEY_COUNTRY_HINTS) {
    if (k.startsWith(hint.prefix)) {
      return resolveCountryMeta(hint.country)?.canonical || hint.country;
    }
  }
  const byComp = resolveCountryFromCompetitionKeyOrTitle(key, title);
  if (byComp) return byComp.canonical;
  return undefined;
}

function inferCompetitionScopeAndKind(
  key: string,
  title: string,
  sportType?: NormalizedOddsSport['sportType']
): { competitionScope: 'club' | 'national'; kind: 'league' | 'cup' | 'individual' } {
  if (sportType === 'individual') {
    return {
      competitionScope: 'national',
      kind: 'individual',
    };
  }
  const combined = `${key} ${title}`.toLowerCase();
  const isClubWorldCup = /club_world_cup|club world cup/i.test(combined);
  const isNational =
    !isClubWorldCup &&
    /world_cup|fifa_world|euro_|european_championship|copa_america|africa_cup|afcon|nations_league|six_nations|six nations|rugby championship|olympic|olympics|friendly|qualif|asian_cup|fiba_world|eurobasket|afrobasket/.test(
      combined
    );
  const isCup =
    isClubWorldCup ||
    /(?:^|[\s_-])(?:cup|copa|coppa|coupe|pokal|trophy|shield|taca)(?:$|[\s_-])|champions_league|europa_league|conference_league|libertadores|sudamericana|afcon|world_cup|uefa_euro|european_championship|euroleague|eurocup|six_nations|super[ _-]?(?:cup|copa|coppa|coupe|trophy|shield)/.test(
      combined
    );
  return {
    competitionScope: isNational ? 'national' : 'club',
    kind: isCup ? 'cup' : 'league',
  };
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

const CALENDAR_YEAR_SPORT_KEYS = new Set<string>([
  'soccer_brazil_campeonato',
  'soccer_argentina_primera_division',
  'soccer_usa_mls',
  'soccer_usa_nwsl',
  'soccer_sweden_allsvenskan',
  'soccer_norway_eliteserien',
  'soccer_finland_veikkausliiga',
  'soccer_league_of_ireland',
  'soccer_china_superleague',
  'soccer_japan_j_league',
  'soccer_korea_kleague1',
  'soccer_uruguay_primera_division',
  'basketball_wnba',
  'basketball_nbl',
  'americanfootball_nfl',
  'baseball_mlb',
  'rugbyleague_nrl',
]);

function deriveSeasonFromIso(
  isoDate?: string,
  sportType?: NormalizedOddsSport['sportType'],
  competitionScope?: 'club' | 'national',
  sportKey?: string
): string {
  const parsed = isoDate ? new Date(isoDate) : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const year = d.getUTCFullYear();
  if (
    sportType === 'individual' ||
    competitionScope === 'national' ||
    (sportKey && CALENDAR_YEAR_SPORT_KEYS.has(sportKey))
  ) {
    return String(year);
  }
  const month = d.getUTCMonth() + 1;
  return month >= 7 ? `${year}/${year + 1}` : `${year - 1}/${year}`;
}

async function fetchOddsApiJson<T>(endpointPath: string): Promise<{ data: T; headers: Headers }> {
  const apiKey = getOddsApiKey();
  if (!apiKey) {
    throw new Error('مفتاح ODDS_API_KEY غير مضبوط في بيئة الخادم.');
  }

  const separator = endpointPath.includes('?') ? '&' : '?';
  const url = `${ODDS_API_BASE_URL}${endpointPath}${separator}apiKey=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DZ-PRO-SPORT/1.1',
      },
    });
    updateQuotaFromHeaders(res.headers);

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({} as Record<string, unknown>));
      const rawMsg =
        typeof errJson?.message === 'string'
          ? errJson.message
          : typeof errJson?.error === 'string'
          ? errJson.error
          : `HTTP ${res.status}`;
      const safeMsg = redactOddsSecret(rawMsg, apiKey);
      if (res.status === 401) {
        throw new Error('مفتاح The Odds API غير صالح أو مرفوض.');
      }
      if (res.status === 429 || /OUT_OF_USAGE_CREDITS|quota/i.test(safeMsg)) {
        ensureQuotaMonthFresh();
        quotaState = {
          ...quotaState,
          remaining: 0,
          updatedAt: new Date().toISOString(),
        };
        throw new Error('تم بلوغ الحد المجاني الشهري (500 طلب/شهر) في The Odds API.');
      }
      throw new Error(`فشل الاتصال بخدمة The Odds API: ${safeMsg}`);
    }

    const data = (await res.json()) as T;
    return { data, headers: res.headers };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('انتهت مهلة الاتصال بخدمة The Odds API.');
    }
    if (err instanceof Error) {
      throw new Error(redactOddsSecret(err.message, apiKey));
    }
    throw new Error('تعذر الاتصال بخدمة The Odds API.');
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFreeEspnJson<T>(pathWithQuery: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    const res = await fetch(`${ESPN_API_BASE_URL}/${pathWithQuery}`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DZ-PRO-SPORT/1.1',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFreeEspnFullUrlJson<T>(fullUrl: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_000);
  try {
    const res = await fetch(fullUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DZ-PRO-SPORT/1.1',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface RawEspnTeamItem {
  team?: {
    id?: string;
    displayName?: string;
    name?: string;
    abbreviation?: string;
    color?: string;
    logos?: Array<{ href?: string }>;
    venue?: {
      fullName?: string;
      address?: { city?: string };
    };
  };
}

interface RawEspnTeamsPayload {
  sports?: Array<{
    leagues?: Array<{
      name?: string;
      logos?: Array<{ href?: string }>;
      teams?: RawEspnTeamItem[];
    }>;
  }>;
}

interface RawEspnScoreboardPayload {
  leagues?: Array<{
    name?: string;
    slug?: string;
    logos?: Array<{ href?: string }>;
  }>;
  events?: RawEspnEvent[];
}

interface RawEspnStandingStat {
  name?: string;
  value?: number;
  displayValue?: string;
}

interface RawEspnStandingEntry {
  team?: {
    id?: string;
    displayName?: string;
    name?: string;
    shortDisplayName?: string;
    abbreviation?: string;
    logos?: Array<{ href?: string }>;
  };
  stats?: RawEspnStandingStat[];
}

interface RawEspnStandingsGroup {
  name?: string;
  abbreviation?: string;
  standings?: { entries?: RawEspnStandingEntry[] };
  children?: RawEspnStandingsGroup[];
}

interface RawEspnStandingsPayload {
  seasons?: Array<{
    year?: number;
    displayName?: string;
    seasonYears?: string;
    startDate?: string;
    endDate?: string;
  }>;
  standings?: { entries?: RawEspnStandingEntry[] };
  children?: RawEspnStandingsGroup[];
}

interface RawEspnTeamSchedulePayload {
  events?: RawEspnEvent[];
}

function normalizeHexColor(raw?: string): string | undefined {
  const clean = (raw || '').replace(/^#/, '').trim();
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toUpperCase()}` : undefined;
}

function mapEspnSlugToSportKey(slugHint: string, fallbackKey: string): string {
  const s = (slugHint || '').toLowerCase();
  if (s.includes('english-premier-league')) return 'soccer_epl';
  if (s.includes('spanish-laliga') || s.includes('la-liga')) return 'soccer_spain_la_liga';
  if (s.includes('italian-serie-a')) return 'soccer_italy_serie_a';
  if (s.includes('german-bundesliga')) return 'soccer_germany_bundesliga';
  if (s.includes('french-ligue-1')) return 'soccer_france_ligue_one';
  if (s.includes('saudi-pro-league')) return 'soccer_saudi_pro_league';
  if (s.includes('uefa-champions')) return 'soccer_uefa_champs_league';
  if (s.includes('uefa-europa-conference')) return 'soccer_uefa_europa_conference_league';
  if (s.includes('uefa-europa')) return 'soccer_uefa_europa_league';
  if (s.includes('fifa-world')) return 'soccer_fifa_world_cup';
  return fallbackKey;
}

async function fetchEspnInBatches<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const chunk = items.slice(i, i + concurrency);
    const settled = await Promise.all(chunk.map(fn));
    results.push(...settled);
  }
  return results;
}

function normalizeEspnGroupLabel(rawName?: string): string | undefined {
  let clean = (rawName || '').trim();
  if (!clean) return undefined;
  const dashSplit = clean.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    clean = dashSplit[dashSplit.length - 1].trim();
  }
  const grpMatch = clean.match(/^(?:group|groupe|grupo|zona)\s+([a-z0-9]+)$/i);
  if (grpMatch) {
    return grpMatch[1].toUpperCase();
  }
  if (/^eastern conference$|^east region$|^east$/i.test(clean)) return 'Eastern Conference';
  if (/^western conference$|^west region$|^west$/i.test(clean)) return 'Western Conference';
  if (/^american football conference$|^afc$/i.test(clean)) return 'AFC';
  if (/^national football conference$|^nfc$/i.test(clean)) return 'NFC';
  if (/^american league$|^al$/i.test(clean)) return 'American League';
  if (/^national league$|^nl$/i.test(clean)) return 'National League';
  if (/^(?:overall|annual|anual|tabla\s*anual|aggregate|combined|general|standings|league phase|table|\d{4}(?:-\d{2,4})?)$/i.test(clean)) {
    return undefined;
  }
  return clean;
}

function collectEspnStandingEntries(
  payload: RawEspnStandingsPayload
): Array<{ entry: RawEspnStandingEntry; groupLabel?: string }> {
  const leafGroups: Array<{ labelRaw?: string; entries: RawEspnStandingEntry[] }> = [];

  if (Array.isArray(payload.standings?.entries) && payload.standings.entries.length > 0) {
    leafGroups.push({ entries: payload.standings.entries });
  }

  const walkGroup = (grp: RawEspnStandingsGroup, parentLabel?: string) => {
    const ownLabel = (grp.name || '').trim() || parentLabel;
    if (Array.isArray(grp.standings?.entries) && grp.standings.entries.length > 0) {
      leafGroups.push({ labelRaw: ownLabel, entries: grp.standings.entries });
    }
    if (Array.isArray(grp.children)) {
      for (const child of grp.children) walkGroup(child, ownLabel);
    }
  };

  for (const child of payload.children || []) {
    walkGroup(child);
  }

  const namedGroups = leafGroups.filter((lg) => Boolean(normalizeEspnGroupLabel(lg.labelRaw)));
  const hasMultipleNamedGroups = namedGroups.length >= 2;
  const sourceGroups = hasMultipleNamedGroups ? namedGroups : leafGroups;
  const out: Array<{ entry: RawEspnStandingEntry; groupLabel?: string }> = [];
  for (const lg of sourceGroups) {
    const groupLabel = hasMultipleNamedGroups ? normalizeEspnGroupLabel(lg.labelRaw) : undefined;
    for (const entry of lg.entries) {
      out.push({ entry, ...(groupLabel ? { groupLabel } : {}) });
    }
  }
  return out;
}

function deriveEspnStandingSeason(
  payload: RawEspnStandingsPayload | null | undefined,
  leagueMeta: EspnLeagueMapping
): string {
  const s0 = payload?.seasons?.[0];
  const seasonText = `${s0?.seasonYears || ''} ${s0?.displayName || ''}`.trim();
  const rangeMatch = seasonText.match(/\b(\d{4})\s*[-/]\s*(\d{2,4})\b/);
  if (rangeMatch && !CALENDAR_YEAR_SPORT_KEYS.has(leagueMeta.sportKey)) {
    const y1 = Number(rangeMatch[1]);
    const raw2 = rangeMatch[2];
    const y2 =
      raw2.length === 2 ? Number(`${String(y1).slice(0, 2)}${raw2}`) : Number(raw2);
    if (Number.isFinite(y1) && Number.isFinite(y2) && y2 >= y1) {
      return `${y1}/${y2}`;
    }
  }
  const singleYearInText = seasonText.match(/\b(20\d{2})\b/);
  const isCalendarOrSingleYearLeague =
    leagueMeta.sportType === 'individual' ||
    leagueMeta.competitionScope === 'national' ||
    CALENDAR_YEAR_SPORT_KEYS.has(leagueMeta.sportKey);
  if (singleYearInText) {
    if (isCalendarOrSingleYearLeague) {
      return singleYearInText[1];
    }
    const y = Number(s0?.year || singleYearInText[1]);
    if (Number.isFinite(y) && y >= 1990) {
      return `${y}/${y + 1}`;
    }
  }
  const seasonYear = s0?.year;
  if (seasonYear) {
    if (isCalendarOrSingleYearLeague) {
      return String(seasonYear);
    }
    return `${seasonYear}/${seasonYear + 1}`;
  }
  return deriveSeasonFromIso(
    undefined,
    leagueMeta.sportType,
    leagueMeta.competitionScope,
    leagueMeta.sportKey
  );
}

function getEspnScoreboardPath(leagueMeta: EspnLeagueMapping): string {
  if (
    leagueMeta.espnPath === 'basketball/mens-college-basketball' ||
    leagueMeta.espnPath === 'basketball/womens-college-basketball'
  ) {
    return `${leagueMeta.espnPath}/scoreboard?groups=50&limit=200`;
  }
  return `${leagueMeta.espnPath}/scoreboard`;
}

function getEspnTeamsPath(leagueMeta: EspnLeagueMapping): string {
  if (
    leagueMeta.espnPath === 'basketball/mens-college-basketball' ||
    leagueMeta.espnPath === 'basketball/womens-college-basketball'
  ) {
    return `${leagueMeta.espnPath}/teams?groups=50&limit=500`;
  }
  return `${leagueMeta.espnPath}/teams?limit=500`;
}

/**
 * Fetches clubs/national teams, logos, stadiums, standings, and live/finished matches from ESPN public JSON
 * at 0 Odds API credit cost. Cached ESPN /teams rosters/logos/stadiums are stored for 60 minutes
 * and attached to every score sync at near-zero latency.
 */
async function fetchFreeEspnBulkCatalogAndScores(options?: {
  includeAllTeams?: boolean;
  forceRefresh?: boolean;
  forceStandingsRefresh?: boolean;
}): Promise<{
  teams: NormalizedOddsTeam[];
  matches: NormalizedOddsMatch[];
  leagueLogos: Record<string, string>;
  standings: NormalizedOddsStandingEntry[];
  scorers: NormalizedOddsScorer[];
}> {
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    espnBulkCache &&
    espnBulkCache.expiresAt > now &&
    (!options?.includeAllTeams || espnBulkCache.teams.length > 0)
  ) {
    return {
      teams: espnBulkCache.teams,
      matches: espnBulkCache.matches,
      leagueLogos: espnBulkCache.leagueLogos,
      standings: espnBulkCache.standings,
      scorers: [],
    };
  }

  const teamsByKey = new Map<string, NormalizedOddsTeam>();
  const matches: NormalizedOddsMatch[] = [];
  const leagueLogos: Record<string, string> = {};

  const upsertEspnTeam = (entry: NormalizedOddsTeam) => {
    const dedupeKey = `${entry.sportKey}::${entry.nameLatin.trim().toLowerCase()}`;
    const prev = teamsByKey.get(dedupeKey);
    if (!prev) {
      teamsByKey.set(dedupeKey, entry);
      return;
    }
    teamsByKey.set(dedupeKey, {
      ...prev,
      logoUrl: prev.logoUrl || entry.logoUrl,
      colorHex: prev.colorHex || entry.colorHex,
      stadiumLatin: prev.stadiumLatin || entry.stadiumLatin,
      stadiumCity: prev.stadiumCity || entry.stadiumCity,
      country: prev.country || entry.country,
    });
  };

  // Honor 60-min /teams & 15-min /standings TTL caches on live score syncs so syncs finish in ~2 seconds!
  const shouldRefreshTeams =
    Boolean(options?.includeAllTeams) || !espnTeamsCache || espnTeamsCache.expiresAt <= now;
  const shouldRefreshStandings =
    Boolean(options?.forceStandingsRefresh) ||
    !espnStandingsCache ||
    espnStandingsCache.expiresAt <= now;

  const scoreboardInputs: Array<EspnLeagueMapping> = [
    ...ESPN_BULK_LEAGUES,
    {
      espnPath: 'soccer/all',
      sportKey: 'soccer_global_today',
      sportTitle: 'International Football',
      sportGroup: 'Soccer',
      sportType: 'football',
      competitionScope: 'club',
      kind: 'league',
    },
  ];

  const pureKnockoutCupPaths = new Set([
    'soccer/eng.league_cup',
    'soccer/eng.trophy',
    'soccer/eng.fa',
    'soccer/esp.copa_del_rey',
    'soccer/ita.coppa_italia',
    'soccer/ger.dfb_pokal',
    'soccer/fra.coupe_de_france',
    'soccer/concacaf.champions',
  ]);
  const standingsLeagues = ESPN_BULK_LEAGUES.filter(
    (m) => m.sportType !== 'individual' && !pureKnockoutCupPaths.has(m.espnPath)
  );

  const [sbResults, refreshedTeams, rawStandingsResults] = await Promise.all([
    fetchEspnInBatches(scoreboardInputs, 24, async (leagueMeta) => {
      const payload = await fetchFreeEspnJson<RawEspnScoreboardPayload>(
        getEspnScoreboardPath(leagueMeta)
      );
      return { leagueMeta, payload };
    }),
    shouldRefreshTeams
      ? fetchEspnInBatches(
          ESPN_BULK_LEAGUES.filter((m) => m.sportType !== 'individual'),
          24,
          async (leagueMeta) => {
            const payload = await fetchFreeEspnJson<RawEspnTeamsPayload>(
              getEspnTeamsPath(leagueMeta)
            );
            return { leagueMeta, payload };
          }
        )
      : Promise.resolve([]),
    shouldRefreshStandings
      ? fetchEspnInBatches(standingsLeagues, 24, async (leagueMeta) => {
          const payload = await fetchFreeEspnFullUrlJson<RawEspnStandingsPayload>(
            `${ESPN_STANDINGS_BASE_URL}/${leagueMeta.espnPath}/standings`
          );
          return { leagueMeta, payload };
        })
      : Promise.resolve([]),
  ]);

  if (shouldRefreshTeams) {
    const cachedTeamsList: NormalizedOddsTeam[] = [];
    const cachedLeagueLogos: Record<string, string> = {};
    const teamIdsBySportKey: Record<string, string[]> = {};
    for (const { leagueMeta, payload } of refreshedTeams) {
      if (!payload) continue;
      const espnLeague = payload.sports?.[0]?.leagues?.[0];
      const lLogo = espnLeague?.logos?.[0]?.href;
      if (lLogo) cachedLeagueLogos[leagueMeta.sportKey] = lLogo;
      const idsForLeague: string[] = [];
      for (const item of espnLeague?.teams || []) {
        const tm = item.team;
        if (tm?.id) idsForLeague.push(String(tm.id));
        const nameLatin = (tm?.displayName || tm?.name || '').trim();
        if (!nameLatin) continue;
        const logoUrl = tm?.logos?.[0]?.href;
        const shortCode =
          (tm?.abbreviation || nameLatin.replace(/[^A-Za-z0-9]/g, '').slice(0, 3)).toUpperCase() ||
          'DZ';
        const inferredCountry =
          leagueMeta.competitionScope === 'national'
            ? resolveCountryMeta(nameLatin)?.canonical
            : leagueMeta.country;
        cachedTeamsList.push({
          sportKey: leagueMeta.sportKey,
          sportType: leagueMeta.sportType,
          nameLatin,
          shortCode,
          colorHex: normalizeHexColor(tm?.color),
          logoUrl,
          country: inferredCountry,
          stadiumLatin: tm?.venue?.fullName?.trim() || undefined,
          stadiumCity: tm?.venue?.address?.city?.trim() || undefined,
        });
      }
      if (idsForLeague.length > 0) {
        teamIdsBySportKey[leagueMeta.sportKey] = idsForLeague;
      }
    }
    if (cachedTeamsList.length > 0 || !espnTeamsCache) {
      espnTeamsCache = {
        teams: cachedTeamsList,
        leagueLogos: cachedLeagueLogos,
        teamIdsBySportKey,
        expiresAt: Date.now() + ESPN_TEAMS_CACHE_TTL_MS,
      };
    }
  }

  if (espnTeamsCache) {
    Object.assign(leagueLogos, espnTeamsCache.leagueLogos);
    for (const tm of espnTeamsCache.teams) {
      upsertEspnTeam(tm);
    }
  }

  if (shouldRefreshStandings) {
    const collectedStandings: NormalizedOddsStandingEntry[] = [];
    const emptyStandingLeagues: EspnLeagueMapping[] = [];

    for (const { leagueMeta, payload } of rawStandingsResults) {
      const entries = payload ? collectEspnStandingEntries(payload) : [];
      if (entries.length === 0) {
        emptyStandingLeagues.push(leagueMeta);
        continue;
      }
      const derivedSeason = deriveEspnStandingSeason(payload, leagueMeta);
      const seasonYrMatch = derivedSeason.match(/\b(\d{4})\b/);
      const derivedStartYr = seasonYrMatch ? Number(seasonYrMatch[1]) : 0;
      const currentCalendarYr = new Date().getUTCFullYear();
      // Guard against stale archive standings tables (> 1 season old or future +2yr placeholder)
      if (
        derivedStartYr > 0 &&
        (derivedStartYr < currentCalendarYr - 1 || derivedStartYr > currentCalendarYr + 1)
      ) {
        continue;
      }

      const seenTeamNames = new Set<string>();
      const countByGroup = new Map<string, number>();
      const parsedLeagueRows: NormalizedOddsStandingEntry[] = [];
      for (let i = 0; i < entries.length; i += 1) {
        const { entry, groupLabel } = entries[i];
        const teamNameLatin = (
          entry.team?.displayName ||
          entry.team?.name ||
          entry.team?.shortDisplayName ||
          ''
        ).trim();
        if (!teamNameLatin) continue;
        const normNameKey = `${groupLabel || ''}::${teamNameLatin.toLowerCase()}`;
        if (seenTeamNames.has(normNameKey)) continue;
        seenTeamNames.add(normNameKey);

        const groupIdx = (countByGroup.get(groupLabel || '') || 0) + 1;
        countByGroup.set(groupLabel || '', groupIdx);

        const statMap = new Map<string, number>();
        for (const st of entry.stats || []) {
          if (!st?.name) continue;
          const v =
            typeof st.value === 'number' && Number.isFinite(st.value)
              ? st.value
              : st.displayValue !== undefined
              ? Number(st.displayValue)
              : NaN;
          if (Number.isFinite(v)) {
            statMap.set(st.name, Math.round(v));
          }
        }
        const won = statMap.get('wins') ?? 0;
        const drawn = statMap.get('ties') ?? statMap.get('draws') ?? 0;
        const lost = statMap.get('losses') ?? 0;
        const played = statMap.get('gamesPlayed') ?? won + drawn + lost;
        const scored = statMap.get('pointsFor') ?? 0;
        const conceded = statMap.get('pointsAgainst') ?? 0;
        const diff = statMap.get('pointDifferential') ?? scored - conceded;
        const isTwoOneSport =
          leagueMeta.sportType === 'basketball' ||
          leagueMeta.sportType === 'american_football' ||
          leagueMeta.sportType === 'baseball';
        // ESPN uses `points` in NBA/MLB for net differential/GB, not standings points! Only trust `points` stat for point-table sports (football, hockey, rugby, handball).
        const points = isTwoOneSport
          ? leagueMeta.sportType === 'basketball'
            ? won * 2 + lost
            : won * 2 + drawn
          : statMap.get('points') ??
            (leagueMeta.sportType === 'handball' || leagueMeta.sportType === 'rugby'
              ? won * 2 + drawn
              : won * 3 + drawn);
        const rank = statMap.get('rank') ?? statMap.get('playoffSeed') ?? groupIdx;
        const logoUrl = entry.team?.logos?.[0]?.href;
        const shortCode = (entry.team?.abbreviation || '').trim().toUpperCase() || undefined;
        const inferredRowCountry =
          leagueMeta.competitionScope === 'national'
            ? resolveCountryMeta(teamNameLatin)?.canonical
            : leagueMeta.country;

        parsedLeagueRows.push({
          sportKey: leagueMeta.sportKey,
          sportType: leagueMeta.sportType,
          season: derivedSeason,
          ...(groupLabel ? { groupLabel } : {}),
          teamNameLatin,
          ...(shortCode ? { shortCode } : {}),
          ...(logoUrl ? { logoUrl } : {}),
          rank,
          played,
          won,
          drawn,
          lost,
          scored,
          conceded,
          diff,
          points,
        });

        upsertEspnTeam({
          sportKey: leagueMeta.sportKey,
          sportType: leagueMeta.sportType,
          nameLatin: teamNameLatin,
          shortCode:
            shortCode || teamNameLatin.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'DZ',
          logoUrl,
          country: inferredRowCountry,
        });
      }
      parsedLeagueRows.sort(
        (a, b) =>
          (a.groupLabel || '').localeCompare(b.groupLabel || '') ||
          a.rank - b.rank ||
          b.points - a.points ||
          b.diff - a.diff
      );
      collectedStandings.push(...parsedLeagueRows);
    }

    // Bounded fallback: fetch schedule results only for at most 2 compact leagues (<=16 teams) with 4s overall budget
    const scheduleFallbackLeagues = emptyStandingLeagues
      .filter((m) => {
        const ids = espnTeamsCache?.teamIdsBySportKey?.[m.sportKey] || [];
        return m.sportType === 'football' && ids.length > 0 && ids.length <= 16;
      })
      .slice(0, 2);

    const scheduleMatchEvents: Array<{ leagueMeta: EspnLeagueMapping; ev: RawEspnEvent }> = [];
    if (scheduleFallbackLeagues.length > 0) {
      const seenScheduleEvIds = new Set<string>();
      const schedPromise = (async () => {
        for (const leagueMeta of scheduleFallbackLeagues) {
          const tIds = espnTeamsCache?.teamIdsBySportKey?.[leagueMeta.sportKey] || [];
          const schedPayloads = await fetchEspnInBatches(tIds, 16, async (tid) =>
            fetchFreeEspnJson<RawEspnTeamSchedulePayload>(
              `${leagueMeta.espnPath}/teams/${encodeURIComponent(tid)}/schedule`
            )
          );
          for (const sp of schedPayloads) {
            for (const ev of sp?.events || []) {
              if (!ev?.id) continue;
              const k = `${leagueMeta.sportKey}:${ev.id}`;
              if (seenScheduleEvIds.has(k)) continue;
              seenScheduleEvIds.add(k);
              scheduleMatchEvents.push({ leagueMeta, ev });
            }
          }
        }
      })();
      await Promise.race([schedPromise, new Promise((resolve) => setTimeout(resolve, 4_000))]);
    }

    const scheduleMatches: NormalizedOddsMatch[] = [];
    for (const { leagueMeta, ev } of scheduleMatchEvents) {
      const comp = ev.competitions?.[0];
      if (!comp) continue;
      const competitors = comp.competitors || [];
      const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
      const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
      const homeName = (home?.team?.displayName || home?.team?.name || '').trim();
      const awayName = (away?.team?.displayName || away?.team?.name || '').trim();
      if (!homeName || !awayName) continue;
      const compStatus = comp.status || ev.status;
      const state = compStatus?.type?.state;
      const status: NormalizedOddsMatch['status'] =
        compStatus?.type?.completed || state === 'post'
          ? 'finished'
          : state === 'in'
          ? 'live'
          : 'scheduled';
      const getScoreVal = (raw: unknown): number | null => {
        if (status === 'scheduled' || raw === undefined || raw === null || raw === '') return null;
        const cand =
          typeof raw === 'object' && raw !== null
            ? (raw as { value?: number; displayValue?: string }).value ??
              (raw as { displayValue?: string }).displayValue
            : raw;
        if (cand === undefined || cand === null || cand === '') return null;
        const n = Number(String(cand).replace(/[^\d.-]/g, ''));
        return Number.isFinite(n) ? Math.round(n) : null;
      };
      const matchDateIso = comp.date || ev.date;
      const { date, time } = formatUtcToAlgiers(matchDateIso);
      const matchId = comp.id || ev.id!;
      scheduleMatches.push({
        id: `espn-${matchId}`,
        sportKey: leagueMeta.sportKey,
        sportTitle: leagueMeta.sportTitle,
        sportGroup: leagueMeta.sportGroup,
        sportType: leagueMeta.sportType,
        date,
        time,
        season: deriveSeasonFromIso(
          matchDateIso,
          leagueMeta.sportType,
          leagueMeta.competitionScope,
          leagueMeta.sportKey
        ),
        status,
        homeNameLatin: homeName,
        awayNameLatin: awayName,
        homeShortCode: (home?.team?.abbreviation || '').toUpperCase() || undefined,
        awayShortCode: (away?.team?.abbreviation || '').toUpperCase() || undefined,
        homeLogoUrl: home?.team?.logo,
        awayLogoUrl: away?.team?.logo,
        homeScore: getScoreVal(home?.score),
        awayScore: getScoreVal(away?.score),
        venueName: comp.venue?.fullName?.trim() || undefined,
        venueCity: comp.venue?.address?.city?.trim() || undefined,
        commenceTimeIso: matchDateIso || new Date().toISOString(),
        inferredCountry: leagueMeta.country,
        sourceName: 'espn',
      });
    }

    espnStandingsCache = {
      standings: collectedStandings,
      scheduleMatches,
      expiresAt: Date.now() + ESPN_STANDINGS_CACHE_TTL_MS,
    };
  }

  const standings = espnStandingsCache?.standings || [];

  const parseEspnCompetitorScore = (
    rawScore: unknown,
    status: NormalizedOddsMatch['status']
  ): number | null => {
    if (status === 'scheduled' || rawScore === undefined || rawScore === null || rawScore === '') {
      return null;
    }
    const candidate =
      typeof rawScore === 'object' && rawScore !== null
        ? (rawScore as { value?: number; displayValue?: string }).value ??
          (rawScore as { displayValue?: string }).displayValue
        : rawScore;
    if (candidate === undefined || candidate === null || candidate === '') return null;
    const n = Number(String(candidate).replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const extractCompetitorInfo = (
    compItem: NonNullable<NonNullable<RawEspnEvent['competitions']>[0]['competitors']>[0] | undefined,
    fallbackCountry?: string,
    useCountryResolution = false
  ) => {
    const name = (
      compItem?.team?.displayName ||
      compItem?.team?.name ||
      compItem?.athlete?.fullName ||
      compItem?.athlete?.displayName ||
      compItem?.athlete?.shortName ||
      compItem?.athlete?.name ||
      ''
    ).trim();
    const headshotRaw = compItem?.athlete?.headshot;
    const headshotUrl =
      typeof headshotRaw === 'string'
        ? headshotRaw
        : headshotRaw && typeof headshotRaw === 'object'
        ? headshotRaw.href
        : undefined;
    const logo = compItem?.team?.logo || headshotUrl || compItem?.athlete?.flag?.href;
    const color = normalizeHexColor(compItem?.team?.color);
    const shortRaw =
      compItem?.team?.abbreviation ||
      name
        .split(/\s+/)
        .pop()
        ?.replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 3) ||
      name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3);
    const shortCode = (shortRaw || 'PRO').toUpperCase();
    const athleteCountryRaw =
      compItem?.athlete?.flag?.alt || compItem?.athlete?.citizenship || compItem?.athlete?.country;
    const country = athleteCountryRaw
      ? resolveCountryMeta(athleteCountryRaw)?.canonical || athleteCountryRaw
      : useCountryResolution
      ? resolveCountryMeta(name)?.canonical || fallbackCountry
      : fallbackCountry;
    return { name, logo, color, shortCode, country };
  };

  // Process scoreboards (league logos + stadiums + home/away logos + live/finished scores + details)
  interface PendingEspnMatch {
    ev: RawEspnEvent;
    matchId: string;
    matchDateIso?: string;
    resolvedSportKey: string;
    mappedMeta: EspnLeagueMapping;
    homeName: string;
    awayName: string;
    homeShort: string;
    awayShort: string;
    homeColor?: string;
    awayColor?: string;
    homeLogo?: string;
    awayLogo?: string;
    homeCountry?: string;
    awayCountry?: string;
    status: NormalizedOddsMatch['status'];
    parsedHomeScore: number | null;
    parsedAwayScore: number | null;
    date: string;
    time: string;
    venueName?: string;
    venueCity?: string;
  }

  const pendingMatches: PendingEspnMatch[] = [];
  const seenMatchIds = new Set<string>();
  for (const res of sbResults) {
    if (!res?.payload) continue;
    const { leagueMeta, payload } = res;
    const lLogo = payload.leagues?.[0]?.logos?.[0]?.href;
    if (lLogo && leagueMeta.sportKey !== 'soccer_global_today') {
      leagueLogos[leagueMeta.sportKey] = lLogo;
    }

    for (const ev of payload.events || []) {
      const resolvedSportKey =
        leagueMeta.sportKey === 'soccer_global_today'
          ? mapEspnSlugToSportKey(ev.season?.slug || '', 'soccer_global_today')
          : leagueMeta.sportKey;

      if (resolvedSportKey === 'soccer_global_today') {
        continue;
      }

      const mappedMeta = ESPN_BY_SPORT_KEY.get(resolvedSportKey) || leagueMeta;
      const expandedCompetitions = [
        ...(ev.competitions || []),
        ...((ev.groupings || []).flatMap((g) => g.competitions || [])),
      ];

      for (const comp of expandedCompetitions) {
        const competitors = comp?.competitors || [];
        if (competitors.length === 0) continue;

        // Upsert individual leaderboard entrants (Golf PGA/LPGA, F1 Racing) so all ranked athletes sync cleanly
        if (mappedMeta.sportType === 'individual' && competitors.length > 2) {
          for (const entrant of competitors.slice(0, 24)) {
            const info = extractCompetitorInfo(entrant, mappedMeta.country, true);
            if (!info.name) continue;
            upsertEspnTeam({
              sportKey: resolvedSportKey,
              sportType: mappedMeta.sportType,
              nameLatin: info.name,
              shortCode: info.shortCode,
              colorHex: info.color,
              logoUrl: info.logo,
              country: info.country,
            });
          }
        }

        const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
        const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];
        if (!home || !away) continue;

        const homeInfo = extractCompetitorInfo(
          home,
          mappedMeta.country,
          mappedMeta.competitionScope === 'national' || mappedMeta.sportType === 'individual'
        );
        const awayInfo = extractCompetitorInfo(
          away,
          mappedMeta.country,
          mappedMeta.competitionScope === 'national' || mappedMeta.sportType === 'individual'
        );

        const compMatchId = comp.id || ev.id;
        if (!compMatchId || !homeInfo.name || !awayInfo.name) continue;

        const venueName = comp?.venue?.fullName?.trim() || undefined;
        const venueCity = comp?.venue?.address?.city?.trim() || undefined;

        upsertEspnTeam({
          sportKey: resolvedSportKey,
          sportType: mappedMeta.sportType,
          nameLatin: homeInfo.name,
          shortCode: homeInfo.shortCode,
          colorHex: homeInfo.color,
          logoUrl: homeInfo.logo,
          country: homeInfo.country,
          stadiumLatin: venueName,
          stadiumCity: venueCity,
        });

        upsertEspnTeam({
          sportKey: resolvedSportKey,
          sportType: mappedMeta.sportType,
          nameLatin: awayInfo.name,
          shortCode: awayInfo.shortCode,
          colorHex: awayInfo.color,
          logoUrl: awayInfo.logo,
          country: awayInfo.country,
        });

        const dedupeMatchId = `${resolvedSportKey}:${compMatchId}`;
        if (seenMatchIds.has(dedupeMatchId)) continue;
        seenMatchIds.add(dedupeMatchId);

        const compStatus = comp.status || ev.status;
        const state = compStatus?.type?.state;
        const status: NormalizedOddsMatch['status'] =
          compStatus?.type?.completed || state === 'post'
            ? 'finished'
            : state === 'in'
            ? 'live'
            : 'scheduled';

        const parsedHomeScore = parseEspnCompetitorScore(home.score, status);
        const parsedAwayScore = parseEspnCompetitorScore(away.score, status);
        const matchDateIso = comp.date || ev.date;
        const { date, time } = formatUtcToAlgiers(matchDateIso);

        pendingMatches.push({
          ev,
          matchId: compMatchId,
          matchDateIso,
          resolvedSportKey,
          mappedMeta,
          homeName: homeInfo.name,
          awayName: awayInfo.name,
          homeShort: homeInfo.shortCode,
          awayShort: awayInfo.shortCode,
          homeColor: homeInfo.color,
          awayColor: awayInfo.color,
          homeLogo: homeInfo.logo,
          awayLogo: awayInfo.logo,
          homeCountry: homeInfo.country,
          awayCountry: awayInfo.country,
          status,
          parsedHomeScore,
          parsedAwayScore,
          date,
          time,
          venueName,
          venueCity,
        });
      }
    }
  }

  // Fetch lineups, subs, coaches, formations & summary venues for up to 10 active/finished matches (3.5s budget)
  const summaryByKey = new Map<string, RawEspnSummaryResponse | null>();
  if (!options?.includeAllTeams) {
    const summaryCandidates = pendingMatches
      .filter((pm) => pm.ev.id && (pm.status === 'live' || pm.status === 'finished'))
      .sort((a, b) => {
        const scoreA = (a.status === 'live' ? 2 : 0) + (a.mappedMeta.sportType === 'football' ? 1 : 0);
        const scoreB = (b.status === 'live' ? 2 : 0) + (b.mappedMeta.sportType === 'football' ? 1 : 0);
        return scoreB - scoreA;
      })
      .slice(0, 10);

    await Promise.race([
      fetchEspnInBatches(summaryCandidates, 10, async (pm) => {
        const eventId = pm.ev.id!;
        const espnPath = pm.mappedMeta.espnPath;
        const sKey = `${espnPath}:${eventId}`;
        if (summaryByKey.has(sKey)) return;
        const summary = await fetchEspnSummary(espnPath, eventId);
        summaryByKey.set(sKey, summary);
      }),
      new Promise((resolve) => setTimeout(resolve, 3_500)),
    ]);
  }

  for (const pm of pendingMatches) {
    const summary = pm.ev.id
      ? summaryByKey.get(`${pm.mappedMeta.espnPath}:${pm.ev.id}`) ?? null
      : null;
    const enriched = mapEspnEventToEnrichedData(pm.ev, pm.mappedMeta.espnPath, summary);
    const finalVenueName = pm.venueName || enriched?.venueName;
    const finalVenueCity = pm.venueCity || enriched?.venueCity;

    if (finalVenueName && (!pm.venueName || !pm.venueCity)) {
      upsertEspnTeam({
        sportKey: pm.resolvedSportKey,
        sportType: pm.mappedMeta.sportType,
        nameLatin: pm.homeName,
        shortCode: pm.homeShort,
        country: pm.homeCountry,
        stadiumLatin: finalVenueName,
        stadiumCity: finalVenueCity,
      });
    }

    matches.push({
      id: `espn-${pm.matchId}`,
      sportKey: pm.resolvedSportKey,
      sportTitle: pm.mappedMeta.sportTitle,
      sportGroup: pm.mappedMeta.sportGroup,
      sportType: pm.mappedMeta.sportType,
      date: pm.date,
      time: pm.time,
      season: deriveSeasonFromIso(
        pm.matchDateIso || pm.ev.date,
        pm.mappedMeta.sportType,
        pm.mappedMeta.competitionScope,
        pm.resolvedSportKey
      ),
      status: pm.status,
      ...(typeof enriched?.currentMinute === 'number'
        ? { currentMinute: enriched.currentMinute }
        : {}),
      ...(typeof enriched?.addedTime === 'number' ? { addedTime: enriched.addedTime } : {}),
      ...(enriched?.livePeriod ? { livePeriod: enriched.livePeriod } : {}),
      ...(enriched?.clockDisplay ? { clockDisplay: enriched.clockDisplay } : {}),
      homeNameLatin: pm.homeName,
      awayNameLatin: pm.awayName,
      homeShortCode: pm.homeShort,
      awayShortCode: pm.awayShort,
      homeColorHex: pm.homeColor,
      awayColorHex: pm.awayColor,
      homeLogoUrl: pm.homeLogo,
      awayLogoUrl: pm.awayLogo,
      homeScore: pm.parsedHomeScore,
      awayScore: pm.parsedAwayScore,
      ...(typeof enriched?.penaltyHomeScore === 'number'
        ? { penaltyHomeScore: enriched.penaltyHomeScore }
        : {}),
      ...(typeof enriched?.penaltyAwayScore === 'number'
        ? { penaltyAwayScore: enriched.penaltyAwayScore }
        : {}),
      venueName: finalVenueName,
      venueCity: finalVenueCity,
      ...(enriched?.events?.length ? { events: enriched.events } : {}),
      ...(enriched?.stats ? { stats: enriched.stats } : {}),
      ...(enriched?.lineupStatus ? { lineupStatus: enriched.lineupStatus } : {}),
      ...(enriched?.lineupHome?.length ? { lineupHome: enriched.lineupHome } : {}),
      ...(enriched?.lineupAway?.length ? { lineupAway: enriched.lineupAway } : {}),
      ...(enriched?.lineupHomeDetails?.length
        ? { lineupHomeDetails: enriched.lineupHomeDetails }
        : {}),
      ...(enriched?.lineupAwayDetails?.length
        ? { lineupAwayDetails: enriched.lineupAwayDetails }
        : {}),
      ...(enriched?.subsHome?.length ? { subsHome: enriched.subsHome } : {}),
      ...(enriched?.subsAway?.length ? { subsAway: enriched.subsAway } : {}),
      ...(enriched?.coachHome ? { coachHome: enriched.coachHome } : {}),
      ...(enriched?.coachAway ? { coachAway: enriched.coachAway } : {}),
      ...(enriched?.formationHome ? { formationHome: enriched.formationHome } : {}),
      ...(enriched?.formationAway ? { formationAway: enriched.formationAway } : {}),
      commenceTimeIso: pm.matchDateIso || pm.ev.date || new Date().toISOString(),
      inferredCountry: pm.mappedMeta.country,
      sourceName: 'espn',
    });
  }

  // Propagate parent tournament logos to outright/qualifier/tour Odds keys
  const propagateAliasLogo = (targetKey: string, sourceKey: string) => {
    if (!leagueLogos[targetKey] && leagueLogos[sourceKey]) {
      leagueLogos[targetKey] = leagueLogos[sourceKey];
    }
  };
  propagateAliasLogo('soccer_fifa_world_cup_winner', 'soccer_fifa_world_cup');
  propagateAliasLogo('soccer_uefa_euro_qualification', 'soccer_uefa_european_championship');
  propagateAliasLogo('golf_masters_tournament_winner', 'golf_pga');
  propagateAliasLogo('golf_pga_championship_winner', 'golf_pga');
  propagateAliasLogo('golf_the_open_championship_winner', 'golf_pga');
  propagateAliasLogo('golf_us_open_winner', 'golf_pga');
  if (sportsCatalogCache?.items) {
    for (const s of sportsCatalogCache.items) {
      if (leagueLogos[s.key]) continue;
      if (s.key.startsWith('tennis_atp_') && leagueLogos.tennis_atp) {
        leagueLogos[s.key] = leagueLogos.tennis_atp;
      } else if (s.key.startsWith('tennis_wta_') && leagueLogos.tennis_wta) {
        leagueLogos[s.key] = leagueLogos.tennis_wta;
      } else if (s.key.startsWith('golf_') && leagueLogos.golf_pga) {
        leagueLogos[s.key] = leagueLogos.golf_pga;
      }
    }
  }

  if (espnStandingsCache?.scheduleMatches?.length) {
    const existingIds = new Set(matches.map((m) => m.id));
    for (const sm of espnStandingsCache.scheduleMatches) {
      if (!existingIds.has(sm.id)) {
        matches.push(sm);
        existingIds.add(sm.id);
      }
    }
  }

  const scorerAgg = new Map<string, NormalizedOddsScorer>();
  for (const m of matches) {
    if (!Array.isArray(m.events) || m.events.length === 0) continue;
    for (const ev of m.events) {
      if (
        ev.type !== 'goal' &&
        ev.type !== 'penalty_goal' &&
        ev.type !== 'et_goal'
      ) {
        continue;
      }
      const pName = (ev.playerLatin || ev.playerAr || '').trim();
      if (!pName) continue;
      const tmName = ev.side === 'home' ? m.homeNameLatin : m.awayNameLatin;
      const tmLogo = ev.side === 'home' ? m.homeLogoUrl : m.awayLogoUrl;
      const key = `${m.sportKey}::${m.season}::${tmName.toLowerCase()}::${pName.toLowerCase()}`;
      const existing = scorerAgg.get(key);
      if (existing) {
        existing.goals += 1;
      } else {
        scorerAgg.set(key, {
          sportKey: m.sportKey,
          sportType: m.sportType,
          season: m.season,
          playerNameLatin: pName,
          teamNameLatin: tmName,
          ...(tmLogo ? { teamLogoUrl: tmLogo } : {}),
          goals: 1,
        });
      }
    }
  }
  const scorers = Array.from(scorerAgg.values()).sort((a, b) => b.goals - a.goals);

  const teams = Array.from(teamsByKey.values());
  espnBulkCache = {
    teams,
    matches,
    leagueLogos,
    standings,
    expiresAt: Date.now() + ESPN_BULK_CACHE_TTL_MS,
  };

  return { teams, matches, leagueLogos, standings, scorers };
}

interface RawOddsSport {
  key?: string;
  group?: string;
  title?: string;
  description?: string;
  active?: boolean;
  has_outrights?: boolean;
}

export async function fetchOddsApiSportsCatalog(options?: {
  forceRefresh?: boolean;
  includeTeamsAndStadiums?: boolean;
}): Promise<{
  sports: NormalizedOddsSport[];
  teams: NormalizedOddsTeam[];
  matches: NormalizedOddsMatch[];
  leagueLogos: Record<string, string>;
  standings: NormalizedOddsStandingEntry[];
  scorers: NormalizedOddsScorer[];
  quota: OddsApiQuotaSnapshot;
  fromCache: boolean;
}> {
  const now = Date.now();
  let normalized: NormalizedOddsSport[] = [];
  let fromCache = false;

  if (!options?.forceRefresh && sportsCatalogCache && sportsCatalogCache.expiresAt > now) {
    normalized = sportsCatalogCache.items;
    fromCache = true;
  } else {
    const { data } = await fetchOddsApiJson<RawOddsSport[]>('/sports/?all=true');
    const rawList = Array.isArray(data) ? data : [];

    normalized = rawList
      .filter((s) => typeof s?.key === 'string' && VALID_SPORT_KEY_RE.test(s.key))
      .map((s) => {
        const key = String(s.key);
        const group = String(s.group || 'Other');
        const title = String(s.title || key);
        const description = String(s.description || '');
        const sportType = mapOddsGroupToSportType(group, key);
        const { competitionScope, kind } = inferCompetitionScopeAndKind(key, title, sportType);
        return {
          key,
          group,
          title,
          description,
          active: Boolean(s.active),
          hasOutrights: Boolean(s.has_outrights),
          sportType,
          suggestedFdCode: ODDS_KEY_TO_FD_CODE[key],
          inferredCountry: inferCountryFromOddsSport(key, title),
          competitionScope,
          kind,
        };
      });

    sportsCatalogCache = {
      items: normalized,
      expiresAt: Date.now() + SPORTS_CACHE_TTL_MS,
    };
  }

  let teams: NormalizedOddsTeam[] = [];
  let matches: NormalizedOddsMatch[] = [];
  let leagueLogos: Record<string, string> = {};
  let standings: NormalizedOddsStandingEntry[] = [];
  let scorers: NormalizedOddsScorer[] = [];

  if (options?.includeTeamsAndStadiums !== false) {
    const espnData = await fetchFreeEspnBulkCatalogAndScores({
      includeAllTeams: true,
      forceRefresh: Boolean(options?.forceRefresh),
      forceStandingsRefresh: Boolean(options?.forceRefresh),
    }).catch(() => ({ teams: [], matches: [], leagueLogos: {}, standings: [], scorers: [] }));
    teams = espnData.teams;
    matches = espnData.matches;
    leagueLogos = espnData.leagueLogos;
    standings = espnData.standings;
    scorers = espnData.scorers;

    normalized = normalized.map((s) =>
      leagueLogos[s.key] ? { ...s, logoUrl: leagueLogos[s.key] } : s
    );
  }

  return {
    sports: normalized,
    teams,
    matches,
    leagueLogos,
    standings,
    scorers,
    quota: getOddsApiQuotaSnapshot(),
    fromCache,
  };
}

interface RawOddsScoreEntry {
  name?: string;
  score?: string | number | null;
}

interface RawOddsEvent {
  id?: string;
  sport_key?: string;
  sport_title?: string;
  commence_time?: string;
  completed?: boolean;
  home_team?: string;
  away_team?: string;
  scores?: RawOddsScoreEntry[] | null;
  last_update?: string | null;
}

function parseScoreValue(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function extractHomeAwayScores(
  scores: RawOddsScoreEntry[] | null | undefined,
  homeName: string,
  awayName: string
): { homeScore: number | null; awayScore: number | null } {
  if (!Array.isArray(scores) || scores.length === 0) {
    return { homeScore: null, awayScore: null };
  }
  const hLower = homeName.trim().toLowerCase();
  const aLower = awayName.trim().toLowerCase();

  let homeScore: number | null = null;
  let awayScore: number | null = null;

  for (const entry of scores) {
    const entryName = (entry?.name || '').trim().toLowerCase();
    const val = parseScoreValue(entry?.score);
    if (val === null) continue;
    if (entryName === hLower) {
      homeScore = val;
    } else if (entryName === aLower) {
      awayScore = val;
    }
  }

  if (homeScore === null && awayScore === null && scores.length >= 2) {
    homeScore = parseScoreValue(scores[0]?.score);
    awayScore = parseScoreValue(scores[1]?.score);
  }
  return { homeScore, awayScore };
}

export async function syncOddsApiScoresBatch(params: {
  sportKeys?: string[];
  daysFrom?: number;
  mode?: OddsApiSyncMode;
  sportMetaByKey?: Record<string, { group?: string; title?: string }>;
}): Promise<{
  matches: NormalizedOddsMatch[];
  teams: NormalizedOddsTeam[];
  leagueLogos: Record<string, string>;
  standings: NormalizedOddsStandingEntry[];
  scorers: NormalizedOddsScorer[];
  syncedSportKeys: string[];
  errors: Array<{ sportKey: string; error: string }>;
  quota: OddsApiQuotaSnapshot;
  creditsSpent: number;
}> {
  const mode: OddsApiSyncMode =
    params.mode === 'selected_scores' ? 'selected_scores' : 'eco_single_credit';
  const cleanedKeys = Array.from(
    new Set(
      (Array.isArray(params.sportKeys) ? params.sportKeys : [])
        .map((k) => (typeof k === 'string' ? k.trim() : ''))
        .filter((k) => VALID_SPORT_KEY_RE.test(k))
    )
  ).slice(0, MAX_BATCH_SPORTS);

  if (mode === 'selected_scores' && cleanedKeys.length === 0) {
    throw new Error('يرجى تحديد بطولة واحدة على الأقل للمزامنة.');
  }

  // Always default daysFrom to 0 in targeted mode so /scores costs 1 credit instead of 2
  const rawDays = Number(params.daysFrom ?? 0);
  const daysFrom = Number.isFinite(rawDays) ? Math.max(0, Math.min(3, Math.trunc(rawDays))) : 0;
  const costPerSport = daysFrom > 0 ? 2 : 1;

  ensureQuotaMonthFresh();
  const initialRemaining = quotaState.remaining;

  // 1. Free ESPN multi-sport scores + cached logos + stadiums + standings (0 Odds API credits, <2.5s!)
  const espnFree = await fetchFreeEspnBulkCatalogAndScores({
    includeAllTeams: false,
    forceRefresh: true,
    forceStandingsRefresh: false,
  }).catch(() => ({ teams: [], matches: [], leagueLogos: {}, standings: [], scorers: [] }));

  const allMatches: NormalizedOddsMatch[] = [];
  const syncedSportKeys = new Set<string>();
  const errors: Array<{ sportKey: string; error: string }> = [];

  if (mode === 'eco_single_credit') {
    for (const m of espnFree.matches) {
      allMatches.push(m);
      syncedSportKeys.add(m.sportKey);
    }

    // 2. Single 1-credit call to The Odds API across ALL active sports (/v4/sports/upcoming/odds)
    if (quotaState.updatedAt === null || quotaState.remaining >= 1) {
      try {
        const { data } = await fetchOddsApiJson<RawOddsEvent[]>(
          '/sports/upcoming/odds/?regions=eu&markets=h2h&dateFormat=iso'
        );
        const upcomingEvents = Array.isArray(data) ? data : [];
        const nowMs = Date.now();
        for (const ev of upcomingEvents) {
          if (!ev?.id || !ev.home_team || !ev.away_team || !ev.sport_key) continue;
          const sKey = String(ev.sport_key);
          const metaGroup = params.sportMetaByKey?.[sKey]?.group || '';
          const sportType = mapOddsGroupToSportType(metaGroup, sKey);
          const scopeAndKind = inferCompetitionScopeAndKind(sKey, String(ev.sport_title || ''), sportType);
          const { date, time } = formatUtcToAlgiers(ev.commence_time);
          const commenceMs = ev.commence_time ? new Date(ev.commence_time).getTime() : NaN;
          const isLive =
            Number.isFinite(commenceMs) && commenceMs <= nowMs && nowMs - commenceMs < 3.5 * 3600_000;

          syncedSportKeys.add(sKey);
          allMatches.push({
            id: String(ev.id),
            sportKey: sKey,
            sportTitle: String(ev.sport_title || params.sportMetaByKey?.[sKey]?.title || sKey),
            sportGroup: metaGroup || (sportType === 'basketball' ? 'Basketball' : sportType === 'individual' ? 'Individual' : 'Soccer'),
            sportType,
            date,
            time,
            season: deriveSeasonFromIso(ev.commence_time, sportType, scopeAndKind.competitionScope),
            status: isLive ? 'live' : 'scheduled',
            homeNameLatin: String(ev.home_team).trim(),
            awayNameLatin: String(ev.away_team).trim(),
            homeScore: null,
            awayScore: null,
            commenceTimeIso: String(ev.commence_time || new Date().toISOString()),
            inferredCountry: inferCountryFromOddsSport(sKey, String(ev.sport_title || '')),
            sourceName: 'the-odds-api',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'تعذرت المزامنة الموحدة.';
        errors.push({ sportKey: 'upcoming', error: msg });
      }
    } else {
      errors.push({
        sportKey: 'upcoming',
        error: 'تم بلوغ الحد المجاني الشهري (500 طلب). تم الاعتماد على المصادر المجانية.',
      });
    }

    // 3. Free 0-credit /events fixtures for up to 5 Admin-selected sports not covered by ESPN
    const nonEspnSelected = cleanedKeys.filter((k) => !ESPN_BY_SPORT_KEY.has(k)).slice(0, 5);
    for (const sKey of nonEspnSelected) {
      try {
        const { data } = await fetchOddsApiJson<RawOddsEvent[]>(
          `/sports/${encodeURIComponent(sKey)}/events/?dateFormat=iso`
        );
        const events = Array.isArray(data) ? data : [];
        const metaGroup = params.sportMetaByKey?.[sKey]?.group || '';
        const sportType = mapOddsGroupToSportType(metaGroup, sKey);
        const nowMs = Date.now();
        for (const ev of events) {
          if (!ev?.id || !ev.home_team || !ev.away_team) continue;
          const scopeAndKind = inferCompetitionScopeAndKind(sKey, String(ev.sport_title || ''), sportType);
          const { date, time } = formatUtcToAlgiers(ev.commence_time);
          const commenceMs = ev.commence_time ? new Date(ev.commence_time).getTime() : NaN;
          const isLive =
            Number.isFinite(commenceMs) && commenceMs <= nowMs && nowMs - commenceMs < 3.5 * 3600_000;
          syncedSportKeys.add(sKey);
          allMatches.push({
            id: String(ev.id),
            sportKey: sKey,
            sportTitle: String(ev.sport_title || params.sportMetaByKey?.[sKey]?.title || sKey),
            sportGroup: metaGroup || 'Other',
            sportType,
            date,
            time,
            season: deriveSeasonFromIso(ev.commence_time, sportType, scopeAndKind.competitionScope),
            status: isLive ? 'live' : 'scheduled',
            homeNameLatin: String(ev.home_team).trim(),
            awayNameLatin: String(ev.away_team).trim(),
            homeScore: null,
            awayScore: null,
            commenceTimeIso: String(ev.commence_time || new Date().toISOString()),
            inferredCountry: inferCountryFromOddsSport(sKey, String(ev.sport_title || '')),
            sourceName: 'the-odds-api',
          });
        }
      } catch {
        // Non-fatal fallback
      }
    }
  } else {
    // Targeted mode: pull ESPN free scores first for any selected ESPN-covered league (0 credits!),
    // and only spend Odds API /scores credits on non-ESPN selected keys
    const selectedSet = new Set(cleanedKeys);
    for (const m of espnFree.matches) {
      if (selectedSet.has(m.sportKey)) {
        allMatches.push(m);
        syncedSportKeys.add(m.sportKey);
      }
    }

    const keysNeedingOddsScores = cleanedKeys.filter((k) => !ESPN_BY_SPORT_KEY.has(k));
    if (
      keysNeedingOddsScores.length > 0 &&
      quotaState.updatedAt !== null &&
      quotaState.remaining < costPerSport
    ) {
      throw new Error('تم استنفاد الرصيد الشهري المجاني (500 طلب/شهر) في The Odds API.');
    }

    for (const sportKey of keysNeedingOddsScores) {
      ensureQuotaMonthFresh();
      if (quotaState.updatedAt !== null && quotaState.remaining < costPerSport) {
        errors.push({
          sportKey,
          error: 'توقفت المزامنة لتجنب تجاوز الحد المجاني الشهري (500 طلب).',
        });
        break;
      }

      const qs = daysFrom > 0 ? `?daysFrom=${daysFrom}&dateFormat=iso` : '?dateFormat=iso';
      try {
        const { data } = await fetchOddsApiJson<RawOddsEvent[]>(
          `/sports/${encodeURIComponent(sportKey)}/scores/${qs}`
        );
        syncedSportKeys.add(sportKey);
        const events = Array.isArray(data) ? data : [];
        const metaGroup = params.sportMetaByKey?.[sportKey]?.group || '';
        const sportType = mapOddsGroupToSportType(metaGroup, sportKey);

        for (const ev of events) {
          if (!ev?.id || !ev.home_team || !ev.away_team) continue;
          const { date, time } = formatUtcToAlgiers(ev.commence_time);
          const { homeScore, awayScore } = extractHomeAwayScores(
            ev.scores,
            ev.home_team,
            ev.away_team
          );
          const commenceMs = ev.commence_time ? new Date(ev.commence_time).getTime() : NaN;
          const nowMs = Date.now();
          const isLive =
            !ev.completed &&
            ((homeScore !== null && awayScore !== null) ||
              (Number.isFinite(commenceMs) &&
                commenceMs <= nowMs &&
                nowMs - commenceMs < 3.5 * 3600_000));

          const scopeAndKind = inferCompetitionScopeAndKind(sportKey, String(ev.sport_title || ''), sportType);
          allMatches.push({
            id: String(ev.id),
            sportKey: String(ev.sport_key || sportKey),
            sportTitle: String(ev.sport_title || params.sportMetaByKey?.[sportKey]?.title || sportKey),
            sportGroup: metaGroup || (sportType === 'basketball' ? 'Basketball' : sportType === 'individual' ? 'Individual' : 'Soccer'),
            sportType,
            date,
            time,
            season: deriveSeasonFromIso(ev.commence_time, sportType, scopeAndKind.competitionScope),
            status: ev.completed ? 'finished' : isLive ? 'live' : 'scheduled',
            homeNameLatin: String(ev.home_team).trim(),
            awayNameLatin: String(ev.away_team).trim(),
            homeScore,
            awayScore,
            commenceTimeIso: String(ev.commence_time || new Date().toISOString()),
            lastUpdateIso: ev.last_update ? String(ev.last_update) : undefined,
            inferredCountry: inferCountryFromOddsSport(sportKey, String(ev.sport_title || '')),
            sourceName: 'the-odds-api',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'فشل جلب نتائج هذه البطولة.';
        errors.push({ sportKey, error: msg });
        if (/الحد المجاني|500 طلب/.test(msg)) {
          break;
        }
      }
    }
  }

  const finalQuota = getOddsApiQuotaSnapshot();
  const creditsSpent = Math.max(0, initialRemaining - finalQuota.remaining);

  return {
    matches: allMatches,
    teams: espnFree.teams,
    leagueLogos: espnFree.leagueLogos,
    standings:
      mode === 'selected_scores'
        ? espnFree.standings.filter((s) => new Set(cleanedKeys).has(s.sportKey))
        : espnFree.standings,
    scorers:
      mode === 'selected_scores'
        ? espnFree.scorers.filter((s) => new Set(cleanedKeys).has(s.sportKey))
        : espnFree.scorers,
    syncedSportKeys: Array.from(syncedSportKeys),
    errors,
    quota: finalQuota,
    creditsSpent,
  };
}
