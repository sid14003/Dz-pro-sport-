import {
  CalculatedStandingRow,
  CategoryKind,
  CategoryNode,
  ContinentalZonePreset,
  CustomSportConfig,
  MatchEvent,
  MatchItem,
  MatchStatus,
  ResolvedLanguage,
  SeasonZoneConfig,
  SportType,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
  TournamentRulesConfig,
} from '../types/dzsport';
import {
  areTeamCountriesCompatible,
  isCountryFlagDataUrl,
  makeCountryFlagDataUrl,
  resolveCountryMeta,
} from './countryFlags';
import {
  inferAccurateGender,
  resolveCompetitionIntelligence,
} from './competitionIntelligence';

export function isLiveMatchStatus(status?: MatchStatus | string | null): boolean {
  return (
    status === 'live' ||
    status === 'first_half' ||
    status === 'halftime' ||
    status === 'second_half' ||
    status === 'extra_time' ||
    status === 'penalties' ||
    status === 'paused' ||
    status === 'starting_soon'
  );
}

export function isFinishedMatchStatus(status?: MatchStatus | string | null): boolean {
  return status === 'finished' || status === 'finished_aet' || status === 'finished_pen';
}

export function isUnplayedMatchStatus(status?: MatchStatus | string | null): boolean {
  return status === 'scheduled' || isLiveMatchStatus(status);
}

function resolveNormalizedPointsRule(
  sportType: SportType,
  rulesConfig?: TournamentRulesConfig
): {
  mode: 'volleyball_sets' | 'fixed';
  winPts: number;
  drawPts: number;
  lossPts: number;
  hasDraws: boolean;
} {
  const customWin =
    typeof rulesConfig?.pointsWin === 'number'
      ? rulesConfig.pointsWin
      : typeof rulesConfig?.winPoints === 'number'
      ? rulesConfig.winPoints
      : undefined;
  const customDraw =
    typeof rulesConfig?.pointsDraw === 'number'
      ? rulesConfig.pointsDraw
      : typeof rulesConfig?.drawPoints === 'number'
      ? rulesConfig.drawPoints
      : undefined;
  const customLoss =
    typeof rulesConfig?.pointsLoss === 'number'
      ? rulesConfig.pointsLoss
      : typeof rulesConfig?.lossPoints === 'number'
      ? rulesConfig.lossPoints
      : undefined;

  if (rulesConfig?.sportFormat === 'volleyball_sets' || (sportType === 'volleyball' && customWin === undefined)) {
    return {
      mode: 'volleyball_sets',
      winPts: customWin ?? 3,
      drawPts: 0,
      lossPts: customLoss ?? 0,
      hasDraws: false,
    };
  }

  if (customWin !== undefined || customDraw !== undefined || customLoss !== undefined || rulesConfig?.allowDraws !== undefined) {
    const defaultDrawAllowed = sportType !== 'basketball' && sportType !== 'volleyball';
    const hasDraws = rulesConfig?.allowDraws ?? defaultDrawAllowed;
    return {
      mode: 'fixed',
      winPts: customWin ?? (sportType === 'basketball' || sportType === 'handball' ? 2 : 3),
      drawPts: hasDraws ? (customDraw ?? 1) : 0,
      lossPts: customLoss ?? (sportType === 'basketball' ? 1 : 0),
      hasDraws,
    };
  }

  if (sportType === 'basketball') {
    return { mode: 'fixed', winPts: 2, drawPts: 1, lossPts: 1, hasDraws: false };
  }
  if (sportType === 'handball') {
    return { mode: 'fixed', winPts: 2, drawPts: 1, lossPts: 0, hasDraws: true };
  }
  return { mode: 'fixed', winPts: 3, drawPts: 1, lossPts: 0, hasDraws: true };
}

export function resolveEffectiveTournamentRules(
  node?: Pick<CategoryNode, 'rulesConfig' | 'sportType'> | null,
  sportConfig?: CustomSportConfig | null
): TournamentRulesConfig | undefined {
  if (!node?.rulesConfig && !sportConfig?.defaultRules) return undefined;
  return {
    tiebreakers: node?.rulesConfig?.tiebreakers || sportConfig?.defaultRules?.tiebreakers || ['points', 'goal_diff', 'goals_for'],
    ...(sportConfig?.defaultRules || {}),
    ...(node?.rulesConfig || {}),
  };
}

/**
 * Calculates standings for a competition group strictly respecting sport-specific rules
 * and ignoring postponed / cancelled / unplayed / scheduled / live matches.
 */
export function calculateStandings(
  sportType: SportType,
  teams: Team[],
  matches: MatchItem[],
  adjustments: StandingManualAdjustment[],
  rulesConfig?: TournamentRulesConfig
): CalculatedStandingRow[] {
  const statsMap = new Map<string, CalculatedStandingRow>();
  const rule = resolveNormalizedPointsRule(sportType, rulesConfig);

  for (const team of teams) {
    statsMap.set(team.id, {
      rank: 0,
      team,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scored: 0,
      conceded: 0,
      diff: 0,
      points: 0,
      pointsDelta: 0,
      postponedCount: 0,
      unplayedCount: 0,
    });
  }

  // Only count FINISHED matches with valid scores; postponed/cancelled/scheduled/live are excluded
  for (const m of matches) {
    const home = statsMap.get(m.homeTeamId);
    const away = statsMap.get(m.awayTeamId);

    if (m.status === 'postponed' || m.status === 'cancelled') {
      if (home) home.postponedCount = (home.postponedCount || 0) + 1;
      if (away) away.postponedCount = (away.postponedCount || 0) + 1;
      continue;
    }
    if (isUnplayedMatchStatus(m.status)) {
      if (home) home.unplayedCount = (home.unplayedCount || 0) + 1;
      if (away) away.unplayedCount = (away.unplayedCount || 0) + 1;
      continue;
    }
    if (!isFinishedMatchStatus(m.status)) continue;
    if (m.homeScore === null || m.awayScore === null) continue;

    if (!home || !away) continue;

    const hs = m.homeScore;
    const as = m.awayScore;

    home.played += 1;
    away.played += 1;
    home.scored += hs;
    home.conceded += as;
    away.scored += as;
    away.conceded += hs;

    if (rule.mode === 'volleyball_sets') {
      // Volleyball (FIVB): 3-0 or 3-1 => 3 pts / 0 pts; 3-2 => 2 pts / 1 pt
      if (hs > as) {
        home.won += 1;
        away.lost += 1;
        if (hs - as >= 2) {
          home.points += 3;
        } else {
          home.points += 2;
          away.points += 1;
        }
      } else if (as > hs) {
        away.won += 1;
        home.lost += 1;
        if (as - hs >= 2) {
          away.points += 3;
        } else {
          away.points += 2;
          home.points += 1;
        }
      }
    } else {
      if (hs > as) {
        home.won += 1;
        home.points += rule.winPts;
        away.lost += 1;
        away.points += rule.lossPts;
      } else if (as > hs) {
        away.won += 1;
        away.points += rule.winPts;
        home.lost += 1;
        home.points += rule.lossPts;
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.points += rule.drawPts;
        away.points += rule.drawPts;
      }
    }
  }

  // Compute diff and apply manual admin adjustments
  const adjByTeam = new Map<string, StandingManualAdjustment>();
  for (const adj of adjustments) {
    adjByTeam.set(adj.teamId, adj);
  }

  // Detect stale bimodal api_import baselines (e.g. 38-match archive rows leaking into a 1-match active season)
  let maxActualMatchPlayed = 0;
  for (const r of statsMap.values()) {
    if (r.played > maxActualMatchPlayed) maxActualMatchPlayed = r.played;
  }
  const apiPlayedValues = Array.from(adjByTeam.values())
    .filter((a) => a.source === 'api_import' && typeof a.overridePlayed === 'number')
    .map((a) => a.overridePlayed || 0);
  const lowPlayedCount =
    apiPlayedValues.filter((p) => p <= 8).length +
    Array.from(statsMap.values()).filter((r) => r.played > 0 && r.played <= 8).length;
  const highPlayedCount = apiPlayedValues.filter((p) => p >= 25).length;
  const hasBimodalArchiveLeak =
    maxActualMatchPlayed <= 10 && lowPlayedCount >= 2 && highPlayedCount >= 4;

  const rows = Array.from(statsMap.values()).map((row) => {
    row.diff = row.scored - row.conceded;
    const adj = adjByTeam.get(row.team.id);
    if (adj) {
      row.pointsDelta = adj.pointsDelta || 0;
      const isApiImport = adj.source === 'api_import';
      const isStaleArchiveLeak =
        isApiImport && hasBimodalArchiveLeak && (adj.overridePlayed || 0) >= 25;
      const shouldApplyBaseline =
        !isApiImport ||
        (!isStaleArchiveLeak &&
          typeof adj.overridePlayed === 'number' &&
          adj.overridePlayed > row.played);

      if (shouldApplyBaseline) {
        if (typeof adj.overridePlayed === 'number') row.played = adj.overridePlayed;
        if (typeof adj.overrideWon === 'number') row.won = adj.overrideWon;
        if (typeof adj.overrideDrawn === 'number') row.drawn = adj.overrideDrawn;
        if (typeof adj.overrideLost === 'number') row.lost = adj.overrideLost;
        if (typeof adj.overrideScored === 'number') row.scored = adj.overrideScored;
        if (typeof adj.overrideConceded === 'number') row.conceded = adj.overrideConceded;
        if (typeof adj.overrideDiff === 'number') {
          row.diff = adj.overrideDiff;
        } else if (
          typeof adj.overrideScored === 'number' &&
          typeof adj.overrideConceded === 'number'
        ) {
          row.diff = adj.overrideScored - adj.overrideConceded;
        }
        if (typeof adj.overridePoints === 'number') {
          row.points = adj.overridePoints + (isApiImport ? row.pointsDelta : 0);
        } else {
          row.points += row.pointsDelta;
        }
      } else {
        row.points += row.pointsDelta;
      }
    }
    return row;
  });

  // Sort by manualOrder first if set, then sport-specific tiebreakers
  rows.sort((a, b) => {
    const adjA = adjByTeam.get(a.team.id);
    const adjB = adjByTeam.get(b.team.id);
    if (adjA?.manualOrder !== undefined && adjB?.manualOrder !== undefined) {
      return adjA.manualOrder - adjB.manualOrder;
    }
    if (b.points !== a.points) return b.points - a.points;
    if ((sportType === 'volleyball' || rule.mode === 'volleyball_sets') && b.won !== a.won) return b.won - a.won;
    if (b.diff !== a.diff) return b.diff - a.diff;
    if (b.scored !== a.scored) return b.scored - a.scored;
    return a.team.nameLatin.localeCompare(b.team.nameLatin);
  });

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

export function isValidSeasonString(raw?: string | null): boolean {
  if (!raw) return false;
  const s = String(raw).trim();
  if (/^\d{4}$/.test(s)) {
    const y = Number(s);
    return y >= 1990 && y <= 2099;
  }
  const m = s.match(/^(\d{4})\/(\d{4})$/);
  if (m) {
    const y1 = Number(m[1]);
    const y2 = Number(m[2]);
    return y1 >= 1990 && y1 <= 2099 && y2 >= y1 && y2 <= 2099;
  }
  return false;
}

export function filterValidSeasons(seasons: (string | undefined | null)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of seasons) {
    const clean = raw ? String(raw).trim() : '';
    if (!clean || !isValidSeasonString(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out.sort((a, b) => b.localeCompare(a));
}

export function sportHasDraws(
  sportType: SportType,
  rulesConfig?: TournamentRulesConfig
): boolean {
  if (rulesConfig?.sportFormat === 'volleyball_sets') return false;
  if (typeof rulesConfig?.allowDraws === 'boolean') return rulesConfig.allowDraws;
  return sportType !== 'basketball' && sportType !== 'volleyball';
}

export interface SportRulesConfig {
  sportType: SportType;
  hasDraws: boolean;
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  ruleSummary: string;
  scorerMetricLabelAr: string;
  scorerMetricLabelLatin: string;
}

export function getSportRulesConfig(
  sportType: SportType,
  lang: string,
  rulesConfig?: TournamentRulesConfig
): SportRulesConfig {
  if (rulesConfig) {
    const norm = resolveNormalizedPointsRule(sportType, rulesConfig);
    return {
      sportType,
      hasDraws: norm.hasDraws,
      winPoints: norm.winPts,
      drawPoints: norm.drawPts,
      lossPoints: norm.lossPts,
      ruleSummary: getSportScoringRuleText(sportType, lang, rulesConfig),
      scorerMetricLabelAr: norm.hasDraws && norm.winPts >= 3 ? 'أهداف' : 'نقاط',
      scorerMetricLabelLatin: norm.hasDraws && norm.winPts >= 3 ? 'Goals' : 'Pts',
    };
  }
  if (sportType === 'basketball') {
    return {
      sportType,
      hasDraws: false,
      winPoints: 2,
      drawPoints: 0,
      lossPoints: 1,
      ruleSummary: getSportScoringRuleText(sportType, lang),
      scorerMetricLabelAr: 'نقاط',
      scorerMetricLabelLatin: 'Pts',
    };
  }
  if (sportType === 'handball') {
    return {
      sportType,
      hasDraws: true,
      winPoints: 2,
      drawPoints: 1,
      lossPoints: 0,
      ruleSummary: getSportScoringRuleText(sportType, lang),
      scorerMetricLabelAr: 'أهداف',
      scorerMetricLabelLatin: 'Goals',
    };
  }
  if (sportType === 'volleyball') {
    return {
      sportType,
      hasDraws: false,
      winPoints: 3,
      drawPoints: 0,
      lossPoints: 0,
      ruleSummary: getSportScoringRuleText(sportType, lang),
      scorerMetricLabelAr: 'نقاط',
      scorerMetricLabelLatin: 'Pts',
    };
  }
  if (sportType === 'futsal') {
    return {
      sportType,
      hasDraws: true,
      winPoints: 3,
      drawPoints: 1,
      lossPoints: 0,
      ruleSummary: getSportScoringRuleText(sportType, lang),
      scorerMetricLabelAr: 'أهداف',
      scorerMetricLabelLatin: 'Goals',
    };
  }
  return {
    sportType,
    hasDraws: true,
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
    ruleSummary: getSportScoringRuleText(sportType, lang),
    scorerMetricLabelAr: 'أهداف',
    scorerMetricLabelLatin: 'Goals',
  };
}

export function getSportScoringRuleText(
  sportType: SportType,
  lang: string,
  rulesConfig?: TournamentRulesConfig
): string {
  if (rulesConfig) {
    if (rulesConfig.customNotesAr && lang === 'ar') {
      return rulesConfig.customNotesAr;
    }
    const norm = resolveNormalizedPointsRule(sportType, rulesConfig);
    if (norm.mode === 'volleyball_sets') {
      return lang === 'ar'
        ? 'قانون الأشواط (FIVB): 3-0 / 3-1 (3 نقاط) · 3-2 (نقطتان للفائز و1 للخاسر)'
        : 'Sets Rule (FIVB): 3-0 / 3-1 (3 pts) · 3-2 (2 pts / 1 pt)';
    }
    if (lang === 'ar') {
      return norm.hasDraws
        ? `قانون النقاط المعتمد: الفوز ${norm.winPts} ن · التعادل ${norm.drawPts} ن · الخسارة ${norm.lossPts} ن`
        : `قانون النقاط المعتمد: الفوز ${norm.winPts} ن · الخسارة ${norm.lossPts} ن (بدون تعادل)`;
    }
    return norm.hasDraws
      ? `Points Rule: Win ${norm.winPts} pts · Draw ${norm.drawPts} pt · Loss ${norm.lossPts} pt`
      : `Points Rule: Win ${norm.winPts} pts · Loss ${norm.lossPts} pt (No Draws)`;
  }
  if (sportType === 'basketball') {
    return lang === 'ar'
      ? 'قانون السلة (FIBA): الفوز نقطتان · الخسارة نقطة واحدة'
      : lang === 'fr'
      ? 'Règle Basket (FIBA) : Victoire 2 pts · Défaite 1 pt'
      : lang === 'es'
      ? 'Regla Baloncesto (FIBA): Victoria 2 pts · Derrota 1 pt'
      : 'Basketball Rule (FIBA): Win 2 pts · Loss 1 pt';
  }
  if (sportType === 'handball') {
    return lang === 'ar'
      ? 'قانون كرة اليد (IHF): الفوز نقطتان · التعادل نقطة · الخسارة 0'
      : lang === 'fr'
      ? 'Règle Handball (IHF) : Victoire 2 pts · Nul 1 pt · Défaite 0'
      : lang === 'es'
      ? 'Regla Balonmano (IHF): Victoria 2 pts · Empate 1 pt · Derrota 0'
      : 'Handball Rule (IHF): Win 2 pts · Draw 1 pt · Loss 0';
  }
  if (sportType === 'volleyball') {
    return lang === 'ar'
      ? 'قانون الطائرة (FIVB): 3-0 / 3-1 (3 نقاط) · 3-2 (نقطتان للفائز و1 للخاسر)'
      : lang === 'fr'
      ? 'Règle Volley (FIVB) : 3-0 / 3-1 (3 pts) · 3-2 (2 pts / 1 pt)'
      : lang === 'es'
      ? 'Regla Voleibol (FIVB): 3-0 / 3-1 (3 pts) · 3-2 (2 pts / 1 pt)'
      : 'Volleyball Rule (FIVB): 3-0 / 3-1 (3 pts) · 3-2 (2 pts / 1 pt)';
  }
  if (sportType === 'futsal') {
    return lang === 'ar'
      ? 'قانون كرة القدم للصالات (Futsal): الفوز 3 نقاط · التعادل نقطة · الخسارة 0'
      : lang === 'fr'
      ? 'Règle Futsal : Victoire 3 pts · Nul 1 pt · Défaite 0'
      : lang === 'es'
      ? 'Regla Futsal: Victoria 3 pts · Empate 1 pt · Derrota 0'
      : 'Futsal Rule: Win 3 pts · Draw 1 pt · Loss 0';
  }
  if (sportType === 'individual') {
    return lang === 'ar'
      ? 'قانون الرياضات الفردية: ترتيب حسب الميداليات والنقاط والتوقيت السنوي'
      : lang === 'fr'
      ? 'Sports Individuels : Classement par médailles, points et saison annuelle'
      : lang === 'es'
      ? 'Deportes Individuales: Clasificación por medallas, puntos y temporada anual'
      : 'Individual Sports: Ranked by medals, points and annual calendar';
  }
  return lang === 'ar'
    ? 'قانون كرة القدم: الفوز 3 نقاط · التعادل نقطة · الخسارة 0'
    : lang === 'fr'
    ? 'Règle Football : Victoire 3 pts · Nul 1 pt · Défaite 0'
    : lang === 'es'
    ? 'Regla Fútbol: Victoria 3 pts · Empate 1 pt · Derrota 0'
    : 'Football Rule: Win 3 pts · Draw 1 pt · Loss 0';
}

export function inferCompetitionScope(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): 'club' | 'national' {
  if (!node) return 'club';
  if (node.competitionScope) return node.competitionScope;
  const byId = new Map(categories.map((c) => [c.id, c]));
  let curr: CategoryNode | undefined = node;
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    if (curr.competitionScope) return curr.competitionScope;
    const text = `${curr.id} ${curr.nameAr} ${curr.nameLatin}`.toLowerCase();
    if (
      text.includes('منتخب') ||
      text.includes('المنتخبات') ||
      text.includes('national') ||
      text.includes('world cup') ||
      text.includes('كأس العالم') ||
      text.includes('أمم') ||
      text.includes('can ') ||
      text.includes('afcon') ||
      text.includes('olympic') ||
      text.includes('الأولمبياد')
    ) {
      return 'national';
    }
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return 'club';
}

export function getDefaultSeasonForScope(
  sportType: SportType,
  scope: 'club' | 'national' = 'club'
): string {
  const now = new Date();
  const nowYear = Math.max(2026, now.getFullYear());
  if (sportType === 'individual' || scope === 'national') {
    return String(nowYear);
  }
  const startYear = now.getMonth() >= 6 ? nowYear : nowYear - 1;
  return `${startYear}/${startYear + 1}`;
}

const CALENDAR_YEAR_COUNTRIES = new Set([
  'brazil',
  'brasil',
  'argentina',
  'usa',
  'united states',
  'sweden',
  'norway',
  'finland',
  'iceland',
  'ireland',
  'japan',
  'china',
  'south korea',
  'korea republic',
  'colombia',
  'ecuador',
  'peru',
  'chile',
  'uruguay',
  'paraguay',
  'bolivia',
  'kazakhstan',
  'belarus',
  'estonia',
  'latvia',
  'lithuania',
  'georgia',
  'uzbekistan',
  'vietnam',
  'thailand',
  'malaysia',
  'singapore',
  'indonesia',
  'canada',
]);

export function resolveAutoSeasonForCompetition(params: {
  sportType: SportType;
  country?: string;
  scope?: 'club' | 'national';
  kind?: CategoryKind;
  nameLatin?: string;
  nameAr?: string;
  parentNode?: CategoryNode | null;
  referenceDate?: Date;
}): string {
  const {
    sportType,
    country = '',
    scope = 'club',
    kind = 'league',
    nameLatin = '',
    nameAr = '',
    parentNode,
    referenceDate,
  } = params;
  const now = referenceDate || new Date();
  const nowYear = Math.max(2026, now.getFullYear());

  if (
    sportType === 'individual' ||
    kind === 'individual' ||
    kind === 'olympics' ||
    scope === 'national'
  ) {
    return String(nowYear);
  }

  const combinedText = `${nameAr} ${nameLatin} ${parentNode?.nameAr || ''} ${
    parentNode?.nameLatin || ''
  }`.toLowerCase();

  if (
    /world cup|afcon|euro\b|copa america|nations league|olympic|super cup|كأس العالم|أمم إفريقيا|كوبا أمريكا|أولمبياد|السوبر|دوري الأمم|منتخب/.test(
      combinedText
    )
  ) {
    return String(nowYear);
  }

  const normalizedCountry = `${country} ${parentNode?.nameLatin || ''} ${
    parentNode?.nameAr || ''
  }`.toLowerCase();
  for (const cKey of CALENDAR_YEAR_COUNTRIES) {
    if (normalizedCountry.includes(cKey)) {
      return String(nowYear);
    }
  }
  if (/البرازيل|الأرجنتين|الولايات المتحدة|أمريكا|السويد|النرويج|الصين|اليابان|كوريا|أوروغواي/.test(normalizedCountry)) {
    return String(nowYear);
  }

  const startYear = now.getMonth() >= 6 ? nowYear : nowYear - 1;
  return `${startYear}/${startYear + 1}`;
}

export interface SmartCompetitionPreset {
  id: 'league_16' | 'league_20' | 'cup_knockout' | 'groups_knockout' | 'dual_zone' | 'super_cup';
  labelAr: string;
  kind: CategoryKind;
  competitionFormat: 'league' | 'cup' | 'groups_knockout';
  teamCount: number;
  promotionCount: number;
  relegationCount: number;
  africanCompCount: number;
  batchLines?: string[];
}

export const SMART_COMPETITION_PRESETS: SmartCompetitionPreset[] = [
  {
    id: 'league_16',
    labelAr: 'دوري منتظم (16 فريق)',
    kind: 'league',
    competitionFormat: 'league',
    teamCount: 16,
    promotionCount: 1,
    relegationCount: 2,
    africanCompCount: 2,
  },
  {
    id: 'league_20',
    labelAr: 'دوري ممتاز (20 فريق)',
    kind: 'league',
    competitionFormat: 'league',
    teamCount: 20,
    promotionCount: 0,
    relegationCount: 3,
    africanCompCount: 4,
  },
  {
    id: 'cup_knockout',
    labelAr: 'كأس إقصائية',
    kind: 'cup',
    competitionFormat: 'cup',
    teamCount: 32,
    promotionCount: 0,
    relegationCount: 0,
    africanCompCount: 0,
  },
  {
    id: 'groups_knockout',
    labelAr: 'مجموعات + أدوار إقصائية',
    kind: 'league',
    competitionFormat: 'groups_knockout',
    teamCount: 16,
    promotionCount: 2,
    relegationCount: 0,
    africanCompCount: 2,
    batchLines: [
      'المجموعة أ | Group A',
      'المجموعة ب | Group B',
      'المجموعة ج | Group C',
      'المجموعة د | Group D',
    ],
  },
  {
    id: 'dual_zone',
    labelAr: 'مجموعتان + نهائيات',
    kind: 'league',
    competitionFormat: 'groups_knockout',
    teamCount: 14,
    promotionCount: 4,
    relegationCount: 1,
    africanCompCount: 0,
    batchLines: [
      'المجموعة أ | Zona A',
      'المجموعة ب | Zona B',
    ],
  },
  {
    id: 'super_cup',
    labelAr: 'كأس السوبر (4 فرق)',
    kind: 'cup',
    competitionFormat: 'cup',
    teamCount: 4,
    promotionCount: 0,
    relegationCount: 0,
    africanCompCount: 0,
  },
];

export function inferNodeGender(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): 'men' | 'women' {
  if (!node) return 'men';
  if (node.genderCategory === 'women' || node.gender === 'women') return 'women';
  if (node.genderCategory === 'men' || node.gender === 'men') return 'men';
  const direct = inferAccurateGender(node);
  if (direct === 'women') return 'women';
  const byId = new Map(categories.map((c) => [c.id, c]));
  let curr: CategoryNode | undefined = node.parentId ? byId.get(node.parentId) : undefined;
  const guard = new Set<string>([node.id]);
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    if (curr.genderCategory === 'women' || curr.gender === 'women') return 'women';
    if (inferAccurateGender(curr) === 'women') {
      return 'women';
    }
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return 'men';
}

export function computeEffectiveTopScorers(params: {
  node: CategoryNode | null | undefined;
  season: string;
  matches: MatchItem[];
  teams: Team[];
  manualScorers?: TopScorerItem[];
  hideAllTopScorers?: boolean;
}): TopScorerItem[] {
  const { node, season, matches, teams, manualScorers = [], hideAllTopScorers } = params;
  if (!node) return [];
  if (hideAllTopScorers || node.hideTopScorers) return [];

  const teamsMap = new Map(teams.map((t) => [t.id, t]));
  const autoMap = new Map<string, TopScorerItem>();

  // 1. Aggregate goal/point events automatically from finished/live matches in this node + season
  const nodeMatches = matches.filter(
    (m) =>
      m.nodeId === node.id &&
      m.season === season &&
      (isFinishedMatchStatus(m.status) || isLiveMatchStatus(m.status))
  );

  for (const m of nodeMatches) {
    if (!Array.isArray(m.events) || m.events.length === 0) continue;
    const seenPlayersInMatch = new Set<string>();
    for (const ev of m.events) {
      if (
        ev.type !== 'goal' &&
        ev.type !== 'point' &&
        ev.type !== 'penalty_goal' &&
        ev.type !== 'et_goal'
      ) {
        continue;
      }
      const pNameAr = (ev.playerAr || ev.playerLatin || '').trim();
      const pNameLat = (ev.playerLatin || ev.playerAr || '').trim();
      if (!pNameAr && !pNameLat) continue;
      const teamId = ev.side === 'home' ? m.homeTeamId : m.awayTeamId;
      const tm = teamsMap.get(teamId);
      const key = `${teamId}:${normalizeArabicText(pNameAr || pNameLat)}`;
      const existing = autoMap.get(key);
      if (existing) {
        existing.goals += 1;
        if (!seenPlayersInMatch.has(key)) {
          existing.appearances = (existing.appearances || 0) + 1;
          seenPlayersInMatch.add(key);
        }
      } else {
        seenPlayersInMatch.add(key);
        autoMap.set(key, {
          id: `auto-scorer-${node.id}-${key}`,
          nodeId: node.id,
          season,
          rank: 0,
          sportType: node.sportType,
          playerNameAr: pNameAr || pNameLat,
          playerNameLatin: pNameLat || pNameAr,
          teamId,
          teamName: tm ? tm.nameLatin : '',
          teamNameAr: tm ? tm.nameAr : '',
          teamNameLatin: tm ? tm.nameLatin : '',
          teamLogoUrl: tm?.logoUrl,
          goals: 1,
          appearances: 1,
          isManual: false,
        });
      }
    }
  }

  // 2. Merge Admin manual scorer overrides/entries for this competition & season
  const nodeManual = manualScorers.filter(
    (s) => s.nodeId === node.id && s.season === season && !s.isHidden
  );
  const hiddenKeys = new Set(
    manualScorers
      .filter((s) => s.nodeId === node.id && s.season === season && s.isHidden)
      .map((s) => `${s.teamId || ''}:${normalizeArabicText(s.playerNameAr || s.playerNameLatin)}`)
  );

  for (const hKey of hiddenKeys) {
    autoMap.delete(hKey);
  }

  for (const ms of nodeManual) {
    const key = `${ms.teamId || ''}:${normalizeArabicText(ms.playerNameAr || ms.playerNameLatin)}`;
    const tm = ms.teamId ? teamsMap.get(ms.teamId) : undefined;
    autoMap.set(key, {
      ...ms,
      teamNameAr: ms.teamNameAr || tm?.nameAr || ms.teamName || '',
      teamNameLatin: ms.teamNameLatin || tm?.nameLatin || ms.teamName || '',
      teamLogoUrl: ms.teamLogoUrl || tm?.logoUrl,
      sportType: ms.sportType || node.sportType,
      isManual: true,
    });
  }

  const combined = Array.from(autoMap.values()).sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    if ((b.assists || 0) !== (a.assists || 0)) return (b.assists || 0) - (a.assists || 0);
    return (a.playerNameAr || a.playerNameLatin).localeCompare(
      b.playerNameAr || b.playerNameLatin,
      'ar'
    );
  });

  return combined.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export interface TeamSplitStats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  points: number;
}

export interface DetailedTeamStatsRow {
  team: Team;
  overall: TeamSplitStats;
  home: TeamSplitStats;
  away: TeamSplitStats;
}

function emptySplitStats(): TeamSplitStats {
  return {
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    scored: 0,
    conceded: 0,
    diff: 0,
    points: 0,
  };
}

/**
 * Automatically computes separate detailed Home / Away / Overall attack, defense & points
 * statistics for a single competition group from its finished matches, without modifying
 * the standard league standings table.
 */
export function calculateDetailedLeagueStats(
  sportType: SportType,
  teams: Team[],
  matches: MatchItem[],
  rulesConfig?: TournamentRulesConfig
): DetailedTeamStatsRow[] {
  const map = new Map<string, DetailedTeamStatsRow>();
  const rule = resolveNormalizedPointsRule(sportType, rulesConfig);

  for (const team of teams) {
    map.set(team.id, {
      team,
      overall: emptySplitStats(),
      home: emptySplitStats(),
      away: emptySplitStats(),
    });
  }

  for (const m of matches) {
    if (!isFinishedMatchStatus(m.status)) continue;
    if (m.homeScore === null || m.awayScore === null) continue;

    const homeRow = map.get(m.homeTeamId);
    const awayRow = map.get(m.awayTeamId);
    if (!homeRow || !awayRow) continue;

    const hs = m.homeScore;
    const as = m.awayScore;

    homeRow.home.played += 1;
    homeRow.home.scored += hs;
    homeRow.home.conceded += as;

    awayRow.away.played += 1;
    awayRow.away.scored += as;
    awayRow.away.conceded += hs;

    if (rule.mode === 'volleyball_sets') {
      if (hs > as) {
        homeRow.home.won += 1;
        awayRow.away.lost += 1;
        if (hs - as >= 2) {
          homeRow.home.points += 3;
        } else {
          homeRow.home.points += 2;
          awayRow.away.points += 1;
        }
      } else if (as > hs) {
        awayRow.away.won += 1;
        homeRow.home.lost += 1;
        if (as - hs >= 2) {
          awayRow.away.points += 3;
        } else {
          awayRow.away.points += 2;
          homeRow.home.points += 1;
        }
      }
    } else {
      if (hs > as) {
        homeRow.home.won += 1;
        homeRow.home.points += rule.winPts;
        awayRow.away.lost += 1;
        awayRow.away.points += rule.lossPts;
      } else if (as > hs) {
        awayRow.away.won += 1;
        awayRow.away.points += rule.winPts;
        homeRow.home.lost += 1;
        homeRow.home.points += rule.lossPts;
      } else {
        homeRow.home.drawn += 1;
        awayRow.away.drawn += 1;
        homeRow.home.points += rule.drawPts;
        awayRow.away.points += rule.drawPts;
      }
    }
  }

  return Array.from(map.values()).map((entry) => {
    entry.home.diff = entry.home.scored - entry.home.conceded;
    entry.away.diff = entry.away.scored - entry.away.conceded;
    entry.overall = {
      played: entry.home.played + entry.away.played,
      won: entry.home.won + entry.away.won,
      drawn: entry.home.drawn + entry.away.drawn,
      lost: entry.home.lost + entry.away.lost,
      scored: entry.home.scored + entry.away.scored,
      conceded: entry.home.conceded + entry.away.conceded,
      diff: entry.home.diff + entry.away.diff,
      points: entry.home.points + entry.away.points,
    };
    return entry;
  });
}

export interface CupStage {
  stageIndex: number;
  labelAr: string;
  labelLatin: string;
  matches: MatchItem[];
}

export function getCupStageLabel(teamCount: number): { ar: string; latin: string } {
  if (teamCount <= 2) return { ar: 'النهائي', latin: 'Final' };
  if (teamCount <= 4) return { ar: 'نصف النهائي', latin: 'Semi-Finals' };
  if (teamCount <= 8) return { ar: 'ربع النهائي', latin: 'Quarter-Finals' };
  if (teamCount <= 16) return { ar: 'ثمن النهائي (دور 16)', latin: 'Round of 16' };
  if (teamCount <= 32) return { ar: 'دور 32', latin: 'Round of 32' };
  return { ar: 'دور 64', latin: 'Round of 64' };
}

/**
 * Groups cup matches by stage and derives winners/next-round pairings automatically
 */
export function buildCupBracketStages(matches: MatchItem[]): {
  stages: CupStage[];
  championTeamId: string | null;
} {
  if (matches.length === 0) return { stages: [], championTeamId: null };

  const stageMap = new Map<number, MatchItem[]>();
  for (const m of matches) {
    const idx = m.cupStageIndex ?? 0;
    const list = stageMap.get(idx) || [];
    list.push(m);
    stageMap.set(idx, list);
  }

  const sortedIndices = Array.from(stageMap.keys()).sort((a, b) => a - b);
  const stages: CupStage[] = sortedIndices.map((stageIndex) => {
    const stageMatches = (stageMap.get(stageIndex) || []).sort(
      (a, b) => (a.cupMatchIndex ?? 0) - (b.cupMatchIndex ?? 0)
    );
    const label = getCupStageLabel(stageMatches.length * 2);
    return {
      stageIndex,
      labelAr: stageMatches[0]?.round || label.ar,
      labelLatin: label.latin,
      matches: stageMatches,
    };
  });

  let championTeamId: string | null = null;
  const lastStage = stages[stages.length - 1];
  if (lastStage && lastStage.matches.length === 1) {
    const finalMatch = lastStage.matches[0];
    const winSide = getMatchWinnerSide(finalMatch);
    if (winSide === 'home') championTeamId = finalMatch.homeTeamId;
    else if (winSide === 'away') championTeamId = finalMatch.awayTeamId;
  }

  return { stages, championTeamId };
}

/**
 * Generates next round cup matches from finished winners of the latest stage
 */
export function advanceCupWinners(
  nodeId: string,
  season: string,
  existingMatches: MatchItem[]
): MatchItem[] {
  const { stages } = buildCupBracketStages(existingMatches);
  if (stages.length === 0) return [];
  const latest = stages[stages.length - 1];
  if (latest.matches.length <= 1) return [];

  const winners: string[] = [];
  for (const m of latest.matches) {
    if (isFinishedMatchStatus(m.status) && m.homeScore !== null && m.awayScore !== null) {
      const winSide = getMatchWinnerSide(m);
      if (winSide === 'home') winners.push(m.homeTeamId);
      else if (winSide === 'away') winners.push(m.awayTeamId);
      else winners.push(m.homeTeamId);
    }
  }

  if (winners.length < 2) return [];

  const nextStageIdx = latest.stageIndex + 1;
  const nextLabel = getCupStageLabel(winners.length);
  const newMatches: MatchItem[] = [];
  const today = new Date().toISOString().slice(0, 10);

  for (let i = 0; i + 1 < winners.length; i += 2) {
    newMatches.push({
      id: `cup-${nodeId}-${nextStageIdx}-${i / 2}-${Date.now()}`,
      nodeId,
      season,
      round: nextLabel.ar,
      date: today,
      time: '18:00',
      homeTeamId: winners[i],
      awayTeamId: winners[i + 1],
      homeScore: null,
      awayScore: null,
      status: 'scheduled',
      isCupMatch: true,
      cupStageIndex: nextStageIdx,
      cupMatchIndex: i / 2,
    });
  }
  return newMatches;
}

/**
 * Traverses competition categories depth-first inside each sport strictly
 * ordered by competition importance (`order` ascending) down to lower divisions.
 */
export function sortCategoriesByImportance(
  categories: CategoryNode[],
  sportOrder: SportType[] = []
): CategoryNode[] {
  const bySport = new Map<SportType, CategoryNode[]>();
  for (const c of categories) {
    const list = bySport.get(c.sportType) || [];
    list.push(c);
    bySport.set(c.sportType, list);
  }

  const orderedSports = Array.from(bySport.keys()).sort((a, b) => {
    const ia = sportOrder.indexOf(a);
    const ib = sportOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const result: CategoryNode[] = [];
  for (const sport of orderedSports) {
    const sportCats = bySport.get(sport) || [];
    const visit = (parentId: string | null) => {
      const children = sportCats
        .filter((c) => c.parentId === parentId)
        .sort((a, b) => a.order - b.order);
      for (const child of children) {
        result.push(child);
        visit(child.id);
      }
    };
    visit(null);
    // Include any orphaned nodes safely at the end
    const visitedIds = new Set(result.map((r) => r.id));
    for (const c of sportCats) {
      if (!visitedIds.has(c.id)) result.push(c);
    }
  }
  return result;
}

/**
 * Returns only categories that are visible to end users (neither hidden themselves
 * nor nested under any hidden ancestor folder).
 */
export function filterVisibleCategories(categories: CategoryNode[]): CategoryNode[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return categories.filter((c) => {
    let curr: CategoryNode | undefined = c;
    const guard = new Set<string>();
    while (curr && !guard.has(curr.id)) {
      if (curr.isHidden) return false;
      guard.add(curr.id);
      curr = curr.parentId ? byId.get(curr.parentId) : undefined;
    }
    return true;
  });
}

export function getCategoryBreadcrumb(
  nodeId: string,
  categories: CategoryNode[],
  lang: string
): string {
  const map = new Map(categories.map((c) => [c.id, c]));
  const parts: string[] = [];
  let curr = map.get(nodeId);
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    parts.unshift(lang === 'ar' ? curr.nameAr : curr.nameLatin || curr.nameAr);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }
  return parts.join(' › ');
}

export function getSportPrefixedCategoryLabel(
  nodeId: string,
  categories: CategoryNode[],
  sports: CustomSportConfig[],
  lang: string
): string {
  const node = categories.find((c) => c.id === nodeId);
  const breadcrumb = getCategoryBreadcrumb(nodeId, categories, lang);
  if (!node) return breadcrumb;
  const sport = sports.find((s) => s.id === node.sportType);
  if (!sport) return breadcrumb;
  const sportName = lang === 'ar' ? sport.nameAr : sport.nameLatin || sport.nameAr;
  return `${sport.emoji} ${sportName} · ${breadcrumb}`;
}

export function normalizeArabicText(input: string): string {
  return (input || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export type NodeFederation = 'caf' | 'uefa' | 'afc' | 'conmebol' | 'concacaf' | 'world';

export function inferNodeFederation(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): NodeFederation {
  if (!node) return 'caf';
  const byId = new Map(categories.map((c) => [c.id, c]));
  let curr: CategoryNode | undefined = node;
  const guard = new Set<string>();
  const combinedParts: string[] = [];

  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    const fed = (curr.federation || curr.continent || curr.taxonomy?.continent || '').toLowerCase();
    if (fed.includes('uefa') || fed.includes('euro')) return 'uefa';
    if (fed.includes('afc') || fed.includes('asia')) return 'afc';
    if (fed.includes('conmebol') || fed.includes('south_america')) return 'conmebol';
    if (fed.includes('concacaf') || fed.includes('north_america')) return 'concacaf';
    if (fed.includes('world') || fed.includes('fifa')) return 'world';
    if (fed.includes('caf') || fed.includes('africa')) return 'caf';
    combinedParts.push(
      `${curr.id || ''} ${curr.nameAr} ${curr.nameLatin || ''} ${curr.country || ''} ${curr.apiCountry || ''}`
    );
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }

  const hay = normalizeArabicText(combinedParts.join(' '));
  const rawLow = combinedParts.join(' ').toLowerCase();

  if (
    /-(eng|esp|ita|ger|fra|euro|uefa|por|ned)(-|$)/.test(rawLow) ||
    hay.includes('اوروبا') ||
    hay.includes('اوروب') ||
    hay.includes('انجلترا') ||
    hay.includes('الانجليزي') ||
    hay.includes('اسبانيا') ||
    hay.includes('الاسباني') ||
    hay.includes('ايطاليا') ||
    hay.includes('الايطالي') ||
    hay.includes('المانيا') ||
    hay.includes('الالماني') ||
    hay.includes('فرنسا') ||
    hay.includes('الفرنسي') ||
    rawLow.includes('premier league') ||
    rawLow.includes('la liga') ||
    rawLow.includes('serie a') ||
    rawLow.includes('bundesliga') ||
    rawLow.includes('uefa') ||
    (rawLow.includes('champions league') && !hay.includes('افريقيا') && !rawLow.includes('caf') && !rawLow.includes('afc'))
  ) {
    return 'uefa';
  }
  if (
    /-(afc|asia|ksa|sau|qat|uae)(-|$)/.test(rawLow) ||
    hay.includes('اسيا') ||
    hay.includes('اسيوي') ||
    hay.includes('السعودي') ||
    hay.includes('القطري') ||
    hay.includes('الاماراتي') ||
    rawLow.includes('afc')
  ) {
    return 'afc';
  }
  if (
    hay.includes('امريكا الجنوبيه') ||
    hay.includes('ليبرتادوريس') ||
    hay.includes('البرازيل') ||
    hay.includes('الارجنتين') ||
    rawLow.includes('conmebol')
  ) {
    return 'conmebol';
  }
  if (
    hay.includes('كونكاكاف') ||
    hay.includes('امريكا الشماليه') ||
    rawLow.includes('concacaf') ||
    rawLow.includes('leagues cup') ||
    rawLow.includes('gold cup')
  ) {
    return 'concacaf';
  }
  if (hay.includes('كاس العالم') || hay.includes('اولمبياد') || rawLow.includes('world cup')) {
    return 'world';
  }
  return 'caf';
}

export interface ContinentalPresetOption {
  id: ContinentalZonePreset;
  labelAr: string;
  labelLatin: string;
}

export const CONTINENTAL_ZONE_PRESETS: ContinentalPresetOption[] = [
  { id: 'none', labelAr: 'بدون منافسة قارية (صعود وهبوط فقط)', labelLatin: 'None (Domestic Only)' },
  { id: 'caf_cl', labelAr: 'دوري أبطال إفريقيا', labelLatin: 'CAF Champions League' },
  { id: 'caf_cc', labelAr: 'كأس الكونفدرالية الإفريقية', labelLatin: 'CAF Confederation Cup' },
  { id: 'caf', labelAr: 'منافسات إفريقية', labelLatin: 'African Competitions' },
  { id: 'uefa_cl', labelAr: 'دوري أبطال أوروبا', labelLatin: 'UEFA Champions League' },
  { id: 'uefa_el', labelAr: 'الدوري الأوروبي', labelLatin: 'UEFA Europa League' },
  { id: 'uefa_ecl', labelAr: 'دوري المؤتمر الأوروبي', labelLatin: 'UEFA Conference League' },
  { id: 'afc_cl', labelAr: 'دوري أبطال آسيا', labelLatin: 'AFC Champions League' },
  { id: 'conmebol_lib', labelAr: 'كوبا ليبرتادوريس', labelLatin: 'Copa Libertadores' },
  { id: 'concacaf_cc', labelAr: 'كأس أبطال الكونكاكاف', labelLatin: 'CONCACAF Champions Cup' },
  { id: 'custom', labelAr: 'مسمى مخصص', labelLatin: 'Custom Label' },
];

export function resolveContinentalLabels(
  preset: ContinentalZonePreset | undefined,
  customAr?: string,
  customLatin?: string,
  fallbackFederation: NodeFederation = 'caf'
): { ar: string; latin: string } {
  if (preset === 'none') return { ar: '', latin: '' };
  if (preset === 'custom') {
    const ar = (customAr || '').trim() || 'منافسة قارية';
    const latin = (customLatin || '').trim() || ar;
    return { ar, latin };
  }
  const matched = preset ? CONTINENTAL_ZONE_PRESETS.find((p) => p.id === preset) : undefined;
  if (matched) {
    return { ar: matched.labelAr, latin: matched.labelLatin };
  }
  return {
    ar: getContinentalZoneLabel(fallbackFederation, 'ar'),
    latin: getContinentalZoneLabel(fallbackFederation, 'en'),
  };
}

export function getContinentalZoneLabel(federation: NodeFederation, lang: string): string {
  if (federation === 'uefa') {
    return lang === 'ar'
      ? 'منافسات أوروبية'
      : lang === 'fr'
      ? 'Compétitions Européennes'
      : lang === 'es'
      ? 'Competiciones Europeas'
      : 'European Competitions';
  }
  if (federation === 'afc') {
    return lang === 'ar'
      ? 'منافسات آسيوية'
      : lang === 'fr'
      ? 'Compétitions Asiatiques'
      : lang === 'es'
      ? 'Competiciones Asiáticas'
      : 'Asian Competitions';
  }
  if (federation === 'conmebol') {
    return lang === 'ar' ? 'منافسات أمريكا الجنوبية' : 'CONMEBOL Competitions';
  }
  if (federation === 'concacaf') {
    return lang === 'ar' ? 'منافسات الكونكاكاف' : 'CONCACAF Competitions';
  }
  if (federation === 'world') {
    return lang === 'ar' ? 'منافسات دولية' : 'International Competitions';
  }
  return lang === 'ar'
    ? 'منافسات إفريقية'
    : lang === 'fr'
    ? 'Compétitions Africaines'
    : lang === 'es'
    ? 'Competiciones Africanas'
    : 'African Competitions';
}

function isLowerDivisionNode(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): boolean {
  if (!node) return false;
  const byId = new Map(categories.map((c) => [c.id, c]));
  let curr: CategoryNode | undefined = node;
  const guard = new Set<string>();
  const texts: string[] = [];
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    if (typeof curr.tierLevel === 'number' && curr.tierLevel >= 2) return true;
    texts.push(`${curr.id} ${curr.nameAr} ${curr.nameLatin || ''}`);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  const ar = normalizeArabicText(texts.join(' '));
  const raw = texts.join(' ').toLowerCase();
  return (
    /-(l2|d2|d3|d4|wl2|wd2|reg|reg1|reg2|hon|ir)(-|$)/.test(raw) ||
    ar.includes('القسم الثاني') ||
    ar.includes('القسم الثالث') ||
    ar.includes('القسم الرابع') ||
    ar.includes('الرابطه الثانيه') ||
    ar.includes('الجهوي') ||
    ar.includes('الشرفي') ||
    ar.includes('ما بين الرابطات') ||
    raw.includes('ligue 2') ||
    raw.includes('division 2') ||
    raw.includes('division 3') ||
    raw.includes('regional') ||
    raw.includes('honneur') ||
    raw.includes('inter-regions') ||
    raw.includes('championship') ||
    raw.includes('serie b') ||
    raw.includes('segunda')
  );
}

export function isTopDivisionNode(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): boolean {
  if (!node) return false;
  if (inferCompetitionScope(node, categories) === 'national') return false;
  if (isLowerDivisionNode(node, categories)) return false;

  if (
    node.id === 'fb-l1' ||
    node.id === 'bk-d1' ||
    node.id === 'hb-d1' ||
    node.id === 'vb-d1' ||
    node.id === 'fb-wl1' ||
    node.id === 'bk-wl1' ||
    node.id === 'hb-wl1' ||
    node.id === 'vb-wl1' ||
    node.id.endsWith('-wl1') ||
    node.id.endsWith('-l1') ||
    node.tierLevel === 1
  ) {
    return true;
  }
  if (typeof node.africanCompCount === 'number' && node.africanCompCount > 0) {
    return true;
  }
  const ar = normalizeArabicText(node.nameAr);
  const latin = (node.nameLatin || '').toLowerCase();
  if (
    ar.includes('القسم الاول') ||
    ar.includes('الرابطه المحترفه الاولي') ||
    ar.includes('الدوري الممتاز') ||
    ar.includes('دوري روشن') ||
    latin === 'ligue 1' ||
    latin === 'division 1' ||
    latin.includes('premier league') ||
    latin.includes('la liga') ||
    latin.includes('serie a') ||
    latin.includes('bundesliga') ||
    latin.includes('eredivisie') ||
    latin.includes('primeira liga') ||
    latin.includes('pro league') ||
    latin.includes('liga profesional') ||
    latin.includes('primera division') ||
    latin.includes('brasileiro') ||
    latin.includes('super lig') ||
    latin.includes('jupiler') ||
    latin.includes('scottish premiership') ||
    latin.includes('liga mx') ||
    latin.includes('major league soccer') ||
    /\b(mls|nba|wnba|nhl|nfl|mlb|nrl)\b/.test(latin)
  ) {
    return true;
  }
  if (
    node.kind === 'league' &&
    node.order === 1 &&
    Boolean(node.country || node.parentId?.includes('-country-'))
  ) {
    return true;
  }
  return false;
}

export interface ZoneConfigSummary {
  isTopDiv: boolean;
  scope: 'club' | 'national';
  federation: NodeFederation;
  continentalPreset: ContinentalZonePreset;
  continentalLabelAr: string;
  continentalLabelLatin: string;
  africanCount: number;
  secondaryContinentalCount: number;
  secondaryContinentalPreset?: ContinentalZonePreset;
  secondaryContinentalLabelAr: string;
  secondaryContinentalLabelLatin: string;
  promotionCount: number;
  relegationCount: number;
  expectedTeamCount: number;
}

export function getNodeZoneValuesForSeason(
  node: CategoryNode | null | undefined,
  season?: string
): SeasonZoneConfig {
  if (!node) return {};
  const targetSeason = (season || node.season || '').trim();
  const seasonal = targetSeason ? node.seasonZones?.[targetSeason] : undefined;
  return {
    teamCount: seasonal?.teamCount ?? node.teamCount,
    africanCompCount: seasonal?.africanCompCount ?? node.africanCompCount,
    continentalZonePreset: seasonal?.continentalZonePreset ?? node.continentalZonePreset,
    continentalLabelAr: seasonal?.continentalLabelAr ?? node.continentalLabelAr,
    continentalLabelLatin: seasonal?.continentalLabelLatin ?? node.continentalLabelLatin,
    secondaryContinentalCount:
      seasonal?.secondaryContinentalCount ?? node.secondaryContinentalCount,
    secondaryContinentalPreset:
      seasonal?.secondaryContinentalPreset ?? node.secondaryContinentalPreset,
    secondaryContinentalLabelAr:
      seasonal?.secondaryContinentalLabelAr ?? node.secondaryContinentalLabelAr,
    secondaryContinentalLabelLatin:
      seasonal?.secondaryContinentalLabelLatin ?? node.secondaryContinentalLabelLatin,
    promotionCount: seasonal?.promotionCount ?? node.promotionCount,
    relegationCount: seasonal?.relegationCount ?? node.relegationCount,
  };
}

export function applyZonePatchForSeason(
  node: CategoryNode,
  season: string,
  patch: SeasonZoneConfig
): CategoryNode {
  const targetSeason = (season || node.season || '2026/2027').trim();
  const currentForSeason = getNodeZoneValuesForSeason(node, targetSeason);
  const nextSeasonEntry: SeasonZoneConfig = {
    ...currentForSeason,
    ...patch,
  };
  const nextSeasonZones: Record<string, SeasonZoneConfig> = {
    ...(node.seasonZones || {}),
    [targetSeason]: nextSeasonEntry,
  };

  if (targetSeason === node.season) {
    return {
      ...node,
      ...patch,
      seasonZones: nextSeasonZones,
    };
  }

  return {
    ...node,
    seasonZones: nextSeasonZones,
  };
}

export function getEffectiveZoneCounts(
  node: CategoryNode | null | undefined,
  rowCount: number,
  season?: string,
  categories: CategoryNode[] = []
): ZoneConfigSummary {
  const intel = resolveCompetitionIntelligence(node, categories);
  const scope = inferCompetitionScope(node, categories);
  const federation = inferNodeFederation(node, categories);
  const isIndividual =
    node?.sportType === 'individual' ||
    node?.kind === 'individual' ||
    node?.entity_mode === 'individual';
  const effectiveFormat =
    !node?.is_custom_edited && intel.matchedKey
      ? intel.competitionFormat
      : node?.competitionFormat;
  const effectiveKind =
    !node?.is_custom_edited && intel.matchedKey ? intel.kind : node?.kind;
  const isKnockoutOnlyCup =
    effectiveKind === 'cup' && effectiveFormat !== 'groups_knockout';

  if (isIndividual || isKnockoutOnlyCup) {
    return {
      isTopDiv: false,
      scope: isIndividual ? 'national' : scope,
      federation,
      continentalPreset: 'none',
      continentalLabelAr: '',
      continentalLabelLatin: '',
      africanCount: 0,
      secondaryContinentalCount: 0,
      secondaryContinentalPreset: 'none',
      secondaryContinentalLabelAr: '',
      secondaryContinentalLabelLatin: '',
      promotionCount: 0,
      relegationCount: 0,
      expectedTeamCount: node?.teamCount && node.teamCount > 0 ? node.teamCount : rowCount,
    };
  }

  const targetSeasonKey = (season || node?.season || '').trim();
  const hasExplicitSeasonEntry = Boolean(targetSeasonKey && node?.seasonZones?.[targetSeasonKey]);
  const seasonal = getNodeZoneValuesForSeason(node, season);

  if (!node?.is_custom_edited && !hasExplicitSeasonEntry && intel.matchedKey) {
    const expectedCount =
      typeof intel.teamCount === 'number' && intel.teamCount > 0
        ? intel.teamCount
        : typeof seasonal.teamCount === 'number' && seasonal.teamCount > 0
        ? seasonal.teamCount
        : rowCount;
    const preset = intel.continentalZonePreset || 'none';
    const secPreset = intel.secondaryContinentalPreset || 'none';
    const labels = resolveContinentalLabels(
      preset === 'none' ? 'caf' : preset,
      intel.continentalLabelAr,
      intel.continentalLabelLatin,
      federation
    );
    const secLabels = resolveContinentalLabels(
      secPreset === 'none' ? 'caf_cc' : secPreset,
      intel.secondaryContinentalLabelAr,
      intel.secondaryContinentalLabelLatin,
      federation
    );
    return {
      isTopDiv: (intel.africanCompCount || 0) > 0,
      scope: intel.competitionScope,
      federation,
      continentalPreset: preset,
      continentalLabelAr: preset !== 'none' ? labels.ar : '',
      continentalLabelLatin: preset !== 'none' ? labels.latin : '',
      africanCount: intel.africanCompCount ?? 0,
      secondaryContinentalCount: intel.secondaryContinentalCount ?? 0,
      secondaryContinentalPreset: secPreset,
      secondaryContinentalLabelAr:
        secPreset !== 'none' && (intel.secondaryContinentalCount || 0) > 0 ? secLabels.ar : '',
      secondaryContinentalLabelLatin:
        secPreset !== 'none' && (intel.secondaryContinentalCount || 0) > 0 ? secLabels.latin : '',
      promotionCount: intel.promotionCount ?? 0,
      relegationCount: intel.relegationCount ?? 0,
      expectedTeamCount: expectedCount,
    };
  }

  const isTopDiv = scope === 'club' && isTopDivisionNode(node, categories);
  const expectedTeamCount =
    typeof seasonal.teamCount === 'number' && seasonal.teamCount > 0
      ? seasonal.teamCount
      : rowCount;

  const fallbackFedPreset: ContinentalZonePreset =
    federation === 'uefa'
      ? 'uefa_cl'
      : federation === 'afc'
      ? 'afc_cl'
      : federation === 'conmebol'
      ? 'conmebol_lib'
      : federation === 'concacaf'
      ? 'concacaf_cc'
      : 'caf';

  const secondaryPreset = seasonal.secondaryContinentalPreset || 'none';
  const secondaryLabels = resolveContinentalLabels(
    secondaryPreset === 'none' ? 'caf_cc' : secondaryPreset,
    seasonal.secondaryContinentalLabelAr,
    seasonal.secondaryContinentalLabelLatin,
    federation
  );

  if (scope === 'national') {
    const promotionCount =
      typeof seasonal.promotionCount === 'number'
        ? Math.max(0, seasonal.promotionCount)
        : rowCount >= 4
        ? 2
        : rowCount >= 2
        ? 1
        : 0;
    return {
      isTopDiv: false,
      scope: 'national',
      federation,
      continentalPreset: 'none',
      continentalLabelAr: '',
      continentalLabelLatin: '',
      africanCount: 0,
      secondaryContinentalCount: 0,
      secondaryContinentalPreset: 'none',
      secondaryContinentalLabelAr: '',
      secondaryContinentalLabelLatin: '',
      promotionCount,
      relegationCount: 0,
      expectedTeamCount,
    };
  }

  const explicitPreset = seasonal.continentalZonePreset;
  const hasExplicitPreset = explicitPreset !== undefined;

  if (hasExplicitPreset) {
    if (explicitPreset === 'none') {
      const promotionCount =
        typeof seasonal.promotionCount === 'number'
          ? Math.max(0, seasonal.promotionCount)
          : !isTopDiv && rowCount >= 4
          ? 1
          : 0;
      const relegationCount =
        typeof seasonal.relegationCount === 'number'
          ? Math.max(0, seasonal.relegationCount)
          : rowCount >= 6
          ? 2
          : 0;
      return {
        isTopDiv,
        scope: 'club',
        federation,
        continentalPreset: 'none',
        continentalLabelAr: '',
        continentalLabelLatin: '',
        africanCount: 0,
        secondaryContinentalCount: 0,
        secondaryContinentalPreset: 'none',
        secondaryContinentalLabelAr: '',
        secondaryContinentalLabelLatin: '',
        promotionCount,
        relegationCount,
        expectedTeamCount,
      };
    }

    const labels = resolveContinentalLabels(
      explicitPreset,
      seasonal.continentalLabelAr,
      seasonal.continentalLabelLatin,
      federation
    );
    const africanCount =
      typeof seasonal.africanCompCount === 'number'
        ? Math.max(0, seasonal.africanCompCount)
        : rowCount >= 3
        ? 3
        : rowCount > 0
        ? 1
        : 0;
    const secondaryContinentalCount =
      typeof seasonal.secondaryContinentalCount === 'number'
        ? Math.max(0, seasonal.secondaryContinentalCount)
        : 0;
    const promotionCount =
      typeof seasonal.promotionCount === 'number' ? Math.max(0, seasonal.promotionCount) : 0;
    const relegationCount =
      typeof seasonal.relegationCount === 'number'
        ? Math.max(0, seasonal.relegationCount)
        : rowCount >= 8
        ? 3
        : rowCount >= 6
        ? 2
        : 0;

    return {
      isTopDiv: true,
      scope: 'club',
      federation,
      continentalPreset: explicitPreset,
      continentalLabelAr: labels.ar,
      continentalLabelLatin: labels.latin,
      africanCount,
      secondaryContinentalCount,
      secondaryContinentalPreset: secondaryPreset,
      secondaryContinentalLabelAr: secondaryLabels.ar,
      secondaryContinentalLabelLatin: secondaryLabels.latin,
      promotionCount,
      relegationCount,
      expectedTeamCount,
    };
  }

  // Legacy defaults for pre-existing nodes without explicit continentalZonePreset
  if (isTopDiv) {
    const isClosedFranchiseSport =
      node?.sportType === 'basketball' ||
      node?.sportType === 'ice_hockey' ||
      node?.sportType === 'american_football' ||
      node?.sportType === 'baseball' ||
      node?.sportType === 'aussie_rules' ||
      node?.sportType === 'lacrosse';
    const labels = resolveContinentalLabels(
      fallbackFedPreset,
      seasonal.continentalLabelAr,
      seasonal.continentalLabelLatin,
      federation
    );
    const africanCount =
      typeof seasonal.africanCompCount === 'number'
        ? Math.max(0, seasonal.africanCompCount)
        : isClosedFranchiseSport
        ? 0
        : rowCount >= 3
        ? 3
        : rowCount > 0
        ? 1
        : 0;
    const secondaryContinentalCount =
      typeof seasonal.secondaryContinentalCount === 'number'
        ? Math.max(0, seasonal.secondaryContinentalCount)
        : 0;
    const relegationCount =
      typeof seasonal.relegationCount === 'number'
        ? Math.max(0, seasonal.relegationCount)
        : isClosedFranchiseSport
        ? 0
        : rowCount >= 8
        ? 3
        : rowCount >= 6
        ? 2
        : 0;
    return {
      isTopDiv: true,
      scope: 'club',
      federation,
      continentalPreset: africanCount > 0 ? fallbackFedPreset : 'none',
      continentalLabelAr: africanCount > 0 ? labels.ar : '',
      continentalLabelLatin: africanCount > 0 ? labels.latin : '',
      africanCount,
      secondaryContinentalCount,
      secondaryContinentalPreset: secondaryPreset,
      secondaryContinentalLabelAr: secondaryLabels.ar,
      secondaryContinentalLabelLatin: secondaryLabels.latin,
      promotionCount:
        typeof seasonal.promotionCount === 'number' ? Math.max(0, seasonal.promotionCount) : 0,
      relegationCount,
      expectedTeamCount,
    };
  }

  const promotionCount =
    typeof seasonal.promotionCount === 'number'
      ? Math.max(0, seasonal.promotionCount)
      : rowCount >= 4
      ? 1
      : 0;
  const relegationCount =
    typeof seasonal.relegationCount === 'number'
      ? Math.max(0, seasonal.relegationCount)
      : rowCount >= 6
      ? 2
      : 0;

  return {
    isTopDiv: false,
    scope: 'club',
    federation,
    continentalPreset: 'none',
    continentalLabelAr: '',
    continentalLabelLatin: '',
    africanCount: 0,
    secondaryContinentalCount: 0,
    secondaryContinentalPreset: 'none',
    secondaryContinentalLabelAr: '',
    secondaryContinentalLabelLatin: '',
    promotionCount,
    relegationCount,
    expectedTeamCount,
  };
}

export interface GroupStandingBlock {
  groupLabel: string;
  teams: Team[];
  rows: CalculatedStandingRow[];
  matches: MatchItem[];
}

export function normalizeStandingGroupLabel(raw?: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^(?:group|groupe|grupo|zona|zone|المجموعة)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (/^[a-z0-9]{1,4}$/i.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return cleaned;
}

export function buildGroupsStandings(
  node: CategoryNode,
  sportType: SportType,
  teams: Team[],
  matches: MatchItem[],
  adjustments: StandingManualAdjustment[],
  rulesConfig?: TournamentRulesConfig,
  season?: string
): GroupStandingBlock[] {
  const effectiveRules = rulesConfig || node.rulesConfig;
  const targetSeason = (season || node.season || '').trim();
  const groupMatches = matches.filter(
    (m) =>
      !m.isCupMatch &&
      (!targetSeason || !m.season || m.season === targetSeason)
  );
  const teamGroupMap =
    (targetSeason && node.seasonTeamGroupMap?.[targetSeason]) || node.teamGroupMap || {};
  const labelSet = new Set<string>();

  for (const m of groupMatches) {
    const norm = normalizeStandingGroupLabel(m.groupLabel);
    if (norm) labelSet.add(norm);
  }
  for (const tm of teams) {
    const assigned = normalizeStandingGroupLabel(teamGroupMap[tm.id]);
    if (assigned) labelSet.add(assigned);
  }

  // If no explicit group labels exist yet, partition teams cleanly by zone size (15 for 2x15 leagues, otherwise 4)
  if (labelSet.size === 0) {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const isLargeTwoZoneLeague =
      node.competitionFormat === 'groups_knockout' &&
      node.kind === 'league' &&
      teams.length >= 22 &&
      teams.length <= 36;
    const groupSize = isLargeTwoZoneLeague
      ? node.teamCount && node.teamCount >= 10 && node.teamCount <= 18
        ? node.teamCount
        : Math.ceil(teams.length / 2)
      : node.teamCount && node.teamCount >= 8 && node.teamCount <= 20 && teams.length >= Math.round(node.teamCount * 1.4)
      ? node.teamCount
      : Math.max(2, node.teamCount && node.teamCount <= 6 ? node.teamCount : 4);
    const blocks: GroupStandingBlock[] = [];
    const totalGroups = Math.max(1, Math.ceil(teams.length / groupSize));
    for (let i = 0; i < totalGroups; i++) {
      const lbl = letters[i] || `G${i + 1}`;
      const gTeams = teams.slice(i * groupSize, (i + 1) * groupSize);
      const gTeamIds = new Set(gTeams.map((t) => t.id));
      const gMatches =
        totalGroups === 1
          ? groupMatches
          : groupMatches.filter((m) => gTeamIds.has(m.homeTeamId) || gTeamIds.has(m.awayTeamId));
      blocks.push({
        groupLabel: lbl,
        teams: gTeams,
        rows: calculateStandings(sportType, gTeams, gMatches, adjustments, effectiveRules),
        matches: gMatches,
      });
    }
    return blocks;
  }

  const anyMappedTeamIds = new Set(
    Object.entries(teamGroupMap)
      .filter(([, val]) => Boolean(normalizeStandingGroupLabel(val)))
      .map(([tid]) => tid)
  );
  const preferredOrderMap = new Map<string, number>([
    ['وسط شرق', 1],
    ['وسط غرب', 2],
    ['الوسط غرب', 3],
    ['الوسط شرق', 4],
    ['الشرق', 5],
    ['الغرب', 6],
    ['الجنوب شرق', 7],
    ['الجنوب غرب أ', 8],
    ['الجنوب غرب ب', 9],
  ]);
  const sortedLabels = Array.from(labelSet).sort((a, b) => {
    const oa = preferredOrderMap.get(a);
    const ob = preferredOrderMap.get(b);
    if (oa !== undefined && ob !== undefined) return oa - ob;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    return a.localeCompare(b);
  });

  return sortedLabels.map((lbl) => {
    const explicitTeams = teams.filter(
      (tm) => normalizeStandingGroupLabel(teamGroupMap[tm.id]) === lbl
    );
    const explicitTeamIds = new Set(explicitTeams.map((tm) => tm.id));

    const gMatches = groupMatches.filter((m) => {
      const mLbl = normalizeStandingGroupLabel(m.groupLabel);
      if (mLbl) return mLbl === lbl;
      if (explicitTeamIds.size > 0) {
        return explicitTeamIds.has(m.homeTeamId) || explicitTeamIds.has(m.awayTeamId);
      }
      return lbl === 'A';
    });

    const explicitMatchTeamIds = new Set<string>();
    gMatches.forEach((m) => {
      if (normalizeStandingGroupLabel(m.groupLabel) === lbl || explicitTeamIds.size === 0) {
        explicitMatchTeamIds.add(m.homeTeamId);
        explicitMatchTeamIds.add(m.awayTeamId);
      }
    });

    const combinedTeams =
      explicitTeams.length > 0
        ? teams.filter(
            (tm) =>
              explicitTeamIds.has(tm.id) ||
              (!anyMappedTeamIds.has(tm.id) && explicitMatchTeamIds.has(tm.id))
          )
        : teams.filter((tm) => explicitMatchTeamIds.has(tm.id));

    return {
      groupLabel: lbl,
      teams: combinedTeams,
      rows: calculateStandings(sportType, combinedTeams, gMatches, adjustments, effectiveRules),
      matches: gMatches,
    };
  });
}

export function advanceGroupsToKnockout(
  node: CategoryNode,
  sportType: SportType,
  teams: Team[],
  matches: MatchItem[],
  adjustments: StandingManualAdjustment[],
  season?: string
): MatchItem[] {
  const targetSeason = (season || node.season || '').trim();
  const blocks = buildGroupsStandings(
    node,
    sportType,
    teams,
    matches,
    adjustments,
    node.rulesConfig,
    targetSeason
  );
  if (blocks.length === 0) return [];

  const zoneValues = getNodeZoneValuesForSeason(node, targetSeason);
  const qualifiersPerGroup = Math.max(1, zoneValues.promotionCount || 2);
  const today = new Date().toISOString().slice(0, 10);

  // Pair cross-group winners vs runners-up: (1A vs 2B), (1B vs 2A), (1C vs 2D), (1D vs 2C)...
  const pairs: [string, string][] = [];
  if (blocks.length >= 2 && qualifiersPerGroup >= 2) {
    for (let i = 0; i + 1 < blocks.length; i += 2) {
      const g1 = blocks[i].rows;
      const g2 = blocks[i + 1].rows;
      if (g1[0] && g2[1]) pairs.push([g1[0].team.id, g2[1].team.id]);
      if (g2[0] && g1[1]) pairs.push([g2[0].team.id, g1[1].team.id]);
    }
    if (blocks.length % 2 === 1) {
      const last = blocks[blocks.length - 1].rows;
      if (last[0] && last[1]) pairs.push([last[0].team.id, last[1].team.id]);
    }
  } else {
    const flatQualified = blocks.flatMap((b) =>
      b.rows.slice(0, qualifiersPerGroup).map((r) => r.team.id)
    );
    for (let i = 0; i + 1 < flatQualified.length; i += 2) {
      pairs.push([flatQualified[i], flatQualified[i + 1]]);
    }
  }

  if (pairs.length === 0) return [];
  const label = getCupStageLabel(pairs.length * 2);
  return pairs.map(([homeId, awayId], idx) => ({
    id: `ko-${node.id}-s0-${idx}-${Date.now()}`,
    nodeId: node.id,
    season: targetSeason || node.season,
    round: label.ar,
    date: today,
    time: '20:00',
    homeTeamId: homeId,
    awayTeamId: awayId,
    homeScore: null,
    awayScore: null,
    status: 'scheduled',
    isCupMatch: true,
    cupStageIndex: 0,
    cupMatchIndex: idx,
  }));
}

export interface TeamScheduleEntry {
  id: string;
  nodeId: string;
  season: string;
  leg: 'aller' | 'retour' | 'cup';
  roundNumber: number;
  roundLabel: string;
  date: string;
  time: string;
  homeTeam: Team;
  awayTeam: Team;
  homeScore: number | null;
  awayScore: number | null;
  status: MatchItem['status'];
  postponedReasonAr?: string;
  postponedReasonLatin?: string;
  isPlaceholder: boolean;
  match?: MatchItem;
}

export interface TeamSeasonScheduleResult {
  entries: TeamScheduleEntry[];
  allerCount: number;
  retourCount: number;
  playedCount: number;
  unplayedCount: number;
  teamCountInLeague: number;
}

export function extractRoundNumber(roundStr: string): number | null {
  const m = (roundStr || '').match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

/**
 * Builds the complete season schedule (Aller / الذهاب + Retour / الإياب) for a specific team
 * in a division and season. For an N-team league (e.g., 16 teams), produces all (N-1)*2 matches
 * (15 الذهاب + 15 الإياب = 30 matches), merging actual played/scheduled MatchItems with clean
 * scoreless fixtures for any matches not yet entered.
 */
export function buildTeamSeasonSchedule(
  team: Team,
  node: CategoryNode | null | undefined,
  season: string,
  divisionTeams: Team[],
  allMatches: MatchItem[],
  allTeamsMap: Map<string, Team>
): TeamSeasonScheduleResult {
  const targetSeason = (season || node?.season || '').trim();
  const isNodeActiveSeason = !node?.season || targetSeason === node.season;
  const matchesSeason = (m: MatchItem) => {
    if (!targetSeason) return true;
    const ms = (m.season || '').trim();
    if (ms) return ms === targetSeason;
    return isNodeActiveSeason;
  };
  const realMatches = allMatches
    .filter(
      (m) =>
        (m.homeTeamId === team.id || m.awayTeamId === team.id) &&
        (!node || m.nodeId === node.id) &&
        matchesSeason(m)
    )
    .sort((a, b) => {
      const ra = extractRoundNumber(a.round);
      const rb = extractRoundNumber(b.round);
      if (ra !== null && rb !== null && ra !== rb) return ra - rb;
      return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
    });

  // Collect deterministic pool of teams in this competition
  const poolMap = new Map<string, Team>();
  for (const tm of divisionTeams) {
    if (tm.sportType === team.sportType) poolMap.set(tm.id, tm);
  }
  for (const m of allMatches) {
    if (node && m.nodeId !== node.id) continue;
    if (!matchesSeason(m)) continue;
    const ht = allTeamsMap.get(m.homeTeamId);
    const at = allTeamsMap.get(m.awayTeamId);
    if (ht && ht.sportType === team.sportType) poolMap.set(ht.id, ht);
    if (at && at.sportType === team.sportType) poolMap.set(at.id, at);
  }
  poolMap.set(team.id, team);

  let pool = Array.from(poolMap.values()).sort((a, b) => a.id.localeCompare(b.id));

  // For groups_knockout competitions, restrict round-robin pool to the team's own group (season-aware)
  const seasonalGroupMap =
    (targetSeason && node?.seasonTeamGroupMap?.[targetSeason]) || node?.teamGroupMap;
  if (node?.competitionFormat === 'groups_knockout' && seasonalGroupMap?.[team.id]) {
    const myGroup = seasonalGroupMap[team.id];
    const sameGroup = pool.filter((tm) => seasonalGroupMap?.[tm.id] === myGroup);
    if (sameGroup.length >= 2) {
      pool = sameGroup;
    }
  }

  // Cup, individual, league_knockout (e.g. UCL 36-team Swiss phase), or fewer than 2 teams: return actual matches directly
  if (
    !node ||
    node.kind === 'cup' ||
    node.kind === 'individual' ||
    node.sportType === 'individual' ||
    node.competitionFormat === 'league_knockout' ||
    pool.length < 2
  ) {
    const entries: TeamScheduleEntry[] = realMatches
      .map((m, idx) => {
        const homeTeam = allTeamsMap.get(m.homeTeamId);
        const awayTeam = allTeamsMap.get(m.awayTeamId);
        if (!homeTeam || !awayTeam) return null;
        const rn = extractRoundNumber(m.round) ?? idx + 1;
        return {
          id: m.id,
          nodeId: m.nodeId,
          season: m.season || targetSeason,
          leg: node?.kind === 'cup' || m.isCupMatch ? 'cup' : 'aller',
          roundNumber: rn,
          roundLabel: m.round || `الجولة ${rn}`,
          date: m.date,
          time: m.time,
          homeTeam,
          awayTeam,
          homeScore: m.status === 'postponed' ? null : m.homeScore,
          awayScore: m.status === 'postponed' ? null : m.awayScore,
          status: m.status,
          postponedReasonAr: m.postponedReasonAr,
          postponedReasonLatin: m.postponedReasonLatin,
          isPlaceholder: false,
          match: m,
        } as TeamScheduleEntry;
      })
      .filter((x): x is TeamScheduleEntry => Boolean(x));

    const playedCount = entries.filter(
      (e) => isFinishedMatchStatus(e.status) && e.homeScore !== null && e.awayScore !== null
    ).length;
    return {
      entries,
      allerCount: entries.length,
      retourCount: 0,
      playedCount,
      unplayedCount: entries.length - playedCount,
      teamCountInLeague: pool.length,
    };
  }

  // Determine exact single-leg round boundary (e.g. 20 teams -> 19 aller + 19 retour = 38 rounds)
  const padded: (Team | null)[] = [...pool];
  if (padded.length % 2 === 1) padded.push(null);
  const M = padded.length;
  const half = M / 2;
  const bergerLegRounds = M - 1;

  const expectedLeagueTeams =
    node.competitionFormat === 'groups_knockout'
      ? pool.length
      : Math.max(pool.length, node.teamCount || 0);
  const expectedM =
    expectedLeagueTeams % 2 === 1 ? expectedLeagueTeams + 1 : expectedLeagueTeams;
  const singleLegRounds = Math.max(bergerLegRounds, expectedM - 1);

  const fixed = padded[0];
  const rotating = padded.slice(1);

  interface SlotDraft {
    leg: 'aller' | 'retour';
    roundNumber: number;
    homeTeam: Team;
    awayTeam: Team;
  }

  const allerSlots: SlotDraft[] = [];
  for (let r = 0; r < bergerLegRounds; r++) {
    const current = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = current[i];
      const t2 = current[M - 1 - i];
      if (!t1 || !t2) continue;
      if (t1.id !== team.id && t2.id !== team.id) continue;

      const swapHome = i === 0 ? r % 2 === 1 : (r + i) % 2 === 0;
      const homeTeam = swapHome ? t2 : t1;
      const awayTeam = swapHome ? t1 : t2;
      allerSlots.push({
        leg: 'aller',
        roundNumber: r + 1,
        homeTeam,
        awayTeam,
      });
    }
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const retourSlots: SlotDraft[] = allerSlots.map((slot) => ({
    leg: 'retour',
    roundNumber: slot.roundNumber + singleLegRounds,
    homeTeam: slot.awayTeam,
    awayTeam: slot.homeTeam,
  }));

  // Partition real matches strictly by round number (<= singleLegRounds -> aller, > singleLegRounds -> retour)
  const allerReal: MatchItem[] = [];
  const retourReal: MatchItem[] = [];
  const cupReal: MatchItem[] = [];
  const seenOpponents = new Set<string>();

  for (const rm of realMatches) {
    if (rm.isCupMatch) {
      cupReal.push(rm);
      continue;
    }
    const rn = extractRoundNumber(rm.round);
    const oppId = rm.homeTeamId === team.id ? rm.awayTeamId : rm.homeTeamId;
    if (rn !== null && rn >= 1) {
      if (rn <= singleLegRounds) {
        allerReal.push(rm);
      } else {
        retourReal.push(rm);
      }
      seenOpponents.add(oppId);
    } else if (!seenOpponents.has(oppId)) {
      allerReal.push(rm);
      seenOpponents.add(oppId);
    } else {
      retourReal.push(rm);
    }
  }

  const toRealEntry = (
    m: MatchItem,
    leg: 'aller' | 'retour' | 'cup',
    fallbackRound: number
  ): TeamScheduleEntry | null => {
    const homeTeam = allTeamsMap.get(m.homeTeamId);
    const awayTeam = allTeamsMap.get(m.awayTeamId);
    if (!homeTeam || !awayTeam) return null;
    const rn = extractRoundNumber(m.round) ?? fallbackRound;
    return {
      id: m.id,
      nodeId: m.nodeId,
      season: m.season || targetSeason,
      leg,
      roundNumber: rn,
      roundLabel: m.round || `الجولة ${rn}`,
      date: m.date,
      time: m.time,
      homeTeam,
      awayTeam,
      homeScore: m.status === 'postponed' ? null : m.homeScore,
      awayScore: m.status === 'postponed' ? null : m.awayScore,
      status: m.status,
      postponedReasonAr: m.postponedReasonAr,
      postponedReasonLatin: m.postponedReasonLatin,
      isPlaceholder: false,
      match: m,
    };
  };

  const buildLegSchedule = (
    leg: 'aller' | 'retour',
    legReal: MatchItem[],
    legSlots: SlotDraft[],
    roundStart: number
  ): TeamScheduleEntry[] => {
    const entries: TeamScheduleEntry[] = [];
    const occupiedRounds = new Set<number>();
    const coveredOpponents = new Set<string>();

    legReal.forEach((rm, idx) => {
      const parsedRn = extractRoundNumber(rm.round);
      const assignedRn =
        parsedRn !== null && !occupiedRounds.has(parsedRn)
          ? parsedRn
          : roundStart + idx;
      const entry = toRealEntry(rm, leg, assignedRn);
      if (entry) {
        entries.push(entry);
        occupiedRounds.add(entry.roundNumber);
        const oppId = rm.homeTeamId === team.id ? rm.awayTeamId : rm.homeTeamId;
        coveredOpponents.add(oppId);
      }
    });

    // If all rounds in this leg are already covered by real fixtures, don't inject synthetic placeholders
    if (legReal.length >= legSlots.length) {
      return entries;
    }

    // Collect candidate missing round numbers in this leg [roundStart .. roundStart + bergerLegRounds - 1]
    const openRounds: number[] = [];
    for (let r = roundStart; r < roundStart + bergerLegRounds; r++) {
      if (!occupiedRounds.has(r)) {
        openRounds.push(r);
      }
    }

    // Prefer Berger slots for opponents not yet scheduled in this leg
    const unplayedSlots = legSlots.filter((s) => {
      const oppId = s.homeTeam.id === team.id ? s.awayTeam.id : s.homeTeam.id;
      return !coveredOpponents.has(oppId);
    });

    const neededCount = Math.max(0, legSlots.length - entries.length);
    for (let i = 0; i < Math.min(neededCount, openRounds.length, unplayedSlots.length); i++) {
      const slot = unplayedSlots[i];
      const rn = openRounds[i];
      entries.push({
        id: `sched-${node.id}-${targetSeason}-${leg}-${rn}-${slot.homeTeam.id}-${slot.awayTeam.id}`,
        nodeId: node.id,
        season: targetSeason,
        leg,
        roundNumber: rn,
        roundLabel: `الجولة ${rn}`,
        date: '',
        time: '',
        homeTeam: slot.homeTeam,
        awayTeam: slot.awayTeam,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        isPlaceholder: true,
      });
    }

    return entries;
  };

  const slotEntries: TeamScheduleEntry[] = [
    ...buildLegSchedule('aller', allerReal, allerSlots, 1),
    ...buildLegSchedule('retour', retourReal, retourSlots, singleLegRounds + 1),
    ...cupReal
      .map((m, idx) => toRealEntry(m, 'cup', extractRoundNumber(m.round) ?? idx + 1))
      .filter((x): x is TeamScheduleEntry => Boolean(x)),
  ];

  slotEntries.sort((a, b) => a.roundNumber - b.roundNumber);

  const allerCount = slotEntries.filter((e) => e.leg === 'aller').length;
  const retourCount = slotEntries.filter((e) => e.leg === 'retour').length;
  const playedCount = slotEntries.filter(
    (e) => isFinishedMatchStatus(e.status) && e.homeScore !== null && e.awayScore !== null
  ).length;

  return {
    entries: slotEntries,
    allerCount,
    retourCount,
    playedCount,
    unplayedCount: slotEntries.length - playedCount,
    teamCountInLeague: pool.length,
  };
}

export function isUserCurrentlyBanned(
  user?: { isBanned?: boolean; bannedUntil?: string } | null
): boolean {
  if (!user || !user.isBanned) return false;
  if (user.bannedUntil) {
    const until = Date.parse(user.bannedUntil);
    if (!isNaN(until) && Date.now() > until) {
      return false; // Ban expired
    }
  }
  return true;
}

export function formatBanRemaining(
  bannedUntil?: string,
  isAr = true
): string {
  if (!bannedUntil) return isAr ? 'حظر دائم' : 'Permanent Ban';
  const until = Date.parse(bannedUntil);
  if (isNaN(until)) return isAr ? 'حظر دائم' : 'Permanent Ban';
  const diffMs = until - Date.now();
  if (diffMs <= 0) return isAr ? 'انتهت مدة الحظر' : 'Ban expired';
  const hours = Math.ceil(diffMs / (1000 * 60 * 60));
  if (hours < 24) {
    return isAr ? `متبقي ${hours} ساعة` : `${hours}h remaining`;
  }
  const days = Math.ceil(hours / 24);
  return isAr ? `متبقي ${days} يوم` : `${days}d remaining`;
}

const COUNTRY_FLAG_ENTRIES: Array<[string[], string]> = [
  [['algeria', 'الجزائر', 'dz', 'alg'], '🇩🇿'],
  [['england', 'انجلترا', 'إنجلترا', 'eng'], '🏴󠁧󠁢󠁥󠁮󠁧󠁿'],
  [['spain', 'اسبانيا', 'إسبانيا', 'esp'], '🇪🇸'],
  [['germany', 'المانيا', 'ألمانيا', 'ger', 'deu'], '🇩🇪'],
  [['italy', 'ايطاليا', 'إيطاليا', 'ita'], '🇮🇹'],
  [['france', 'فرنسا', 'fra'], '🇫🇷'],
  [['portugal', 'البرتغال', 'por'], '🇵🇹'],
  [['netherlands', 'holland', 'هولندا', 'ned'], '🇳🇱'],
  [['brazil', 'البرازيل', 'bra'], '🇧🇷'],
  [['argentina', 'الارجنتين', 'الأرجنتين', 'arg'], '🇦🇷'],
  [['belgium', 'بلجيكا', 'bel'], '🇧🇪'],
  [['scotland', 'اسكتلندا', 'sco'], '🏴󠁧󠁢󠁳󠁣󠁴󠁿'],
  [['turkey', 'turkiye', 'تركيا', 'tur'], '🇹🇷'],
  [['saudi arabia', 'saudi', 'السعودية', 'ksa', 'sau'], '🇸🇦'],
  [['egypt', 'مصر', 'egy'], '🇪🇬'],
  [['morocco', 'المغرب', 'mar'], '🇲🇦'],
  [['tunisia', 'تونس', 'tun'], '🇹🇳'],
  [['qatar', 'قطر', 'qat'], '🇶🇦'],
  [['united arab emirates', 'uae', 'الامارات', 'الإمارات'], '🇦🇪'],
  [['usa', 'united states', 'الولايات المتحدة', 'امريكا'], '🇺🇸'],
];

export function resolveCountryFlagEmoji(rawCountry?: string): string {
  const fromCatalog = resolveCountryMeta(rawCountry)?.flag;
  if (fromCatalog) return fromCatalog;
  const hay = normalizeArabicText(rawCountry || '');
  if (!hay) return '';
  for (const [keys, flag] of COUNTRY_FLAG_ENTRIES) {
    for (const k of keys) {
      const nk = normalizeArabicText(k);
      if (hay === nk || hay.includes(nk)) return flag;
    }
  }
  return '';
}

export interface CompetitionDisplayMeta {
  isContinentalOrIntl: boolean;
  countryFlag: string;
  countryLogoUrl?: string;
  countryNameAr?: string;
  countryNameLatin?: string;
}

const CONTINENTAL_AND_INTL_CODES = new Set([
  'CL',
  'EL',
  'UECL',
  'EC',
  'WC',
  'CLI',
  'CAF-CL',
  'CAF-CC',
  'AFCON',
]);

export function getCompetitionDisplayMeta(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): CompetitionDisplayMeta {
  if (!node) {
    return { isContinentalOrIntl: false, countryFlag: '' };
  }

  const byId = new Map(categories.map((c) => [c.id, c]));
  const ancestors: CategoryNode[] = [];
  let curr: CategoryNode | undefined = node;
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    ancestors.push(curr);
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }

  const fdCode = (node.externalIds?.['football-data-code'] || '').toUpperCase();
  const hasContinentalAncestor = ancestors.some(
    (a) =>
      a.id === 'fb-continental-clubs' ||
      a.id === 'fb-international-national' ||
      a.id.includes('continental') ||
      a.id.includes('international-national')
  );

  const combinedText = normalizeArabicText(
    ancestors.map((a) => `${a.nameAr} ${a.nameLatin} ${a.country || ''} ${a.apiCountry || ''}`).join(' ')
  );

  const isContinentalOrIntl =
    hasContinentalAncestor ||
    node.competitionScope === 'national' ||
    CONTINENTAL_AND_INTL_CODES.has(fdCode) ||
    /champions league|europa league|conference league|libertadores|world cup|european championship|afcon|nations league|دوري ابطال|كاس العالم|امم افريقيا|امم اوروبا|الكونفدراليه|القاريه للانديه|الدوليه للمنتخبات/.test(
      combinedText
    );

  if (isContinentalOrIntl) {
    return {
      isContinentalOrIntl: true,
      countryFlag: '',
    };
  }

  // Locate country ancestor (node right under *-countries or with country metadata)
  const countryFolder = ancestors.find(
    (a) =>
      a.id !== node.id &&
      (a.parentId === 'fb-countries' ||
        Boolean(a.parentId?.endsWith('-countries')) ||
        a.id.includes('-country-'))
  );

  const rawCountryCandidate =
    node.country ||
    node.apiCountry ||
    (countryFolder ? `${countryFolder.country || ''} ${countryFolder.nameLatin} ${countryFolder.nameAr}` : '') ||
    (ancestors.some((a) => a.id.startsWith('fb-dz') || a.id === 'fb-men' || a.id === 'fb-women' || a.id === 'fb-youth')
      ? 'Algeria'
      : `${node.nameLatin} ${node.nameAr}`);

  const resolvedMeta = resolveCountryMeta(rawCountryCandidate);
  const countryFlag = resolvedMeta?.flag || '';

  const customCountryLogo =
    countryFolder?.logoUrl &&
    (!countryFolder.logoUrl.startsWith('data:image/svg+xml') || isCountryFlagDataUrl(countryFolder.logoUrl))
      ? countryFolder.logoUrl
      : resolvedMeta
      ? makeCountryFlagDataUrl(resolvedMeta.code, resolvedMeta.canonical)
      : undefined;

  return {
    isContinentalOrIntl: false,
    countryFlag,
    countryLogoUrl: customCountryLogo,
    countryNameAr: countryFolder?.nameAr || resolvedMeta?.nameAr || node.country,
    countryNameLatin: countryFolder?.nameLatin || resolvedMeta?.canonical || node.country,
  };
}

const TEAM_ALIAS_MAP: Record<string, string> = {
  'paris saint germain': 'paris saint germain',
  'psg': 'paris saint germain',
  'internazionale': 'inter',
  'inter milan': 'inter',
  'inter milano': 'inter',
  'bayern munchen': 'bayern munich',
  'bayern munich': 'bayern munich',
  'atletico de madrid': 'atletico madrid',
  'atletico madrid': 'atletico madrid',
  'manchester utd': 'manchester united',
  'man utd': 'manchester united',
  'man city': 'manchester city',
  'spurs': 'tottenham hotspur',
  'tottenham': 'tottenham hotspur',
  'wolves': 'wolverhampton wanderers',
  'wolverhampton': 'wolverhampton wanderers',
  'athletic club': 'athletic bilbao',
  'athletic bilbao': 'athletic bilbao',
  'sporting cp': 'sporting portugal',
  'sporting lisbon': 'sporting portugal',
  'sporting clube de portugal': 'sporting portugal',
  'barca': 'barcelona',
  'psv eindhoven': 'psv',
  'bayer leverkusen': 'bayer 04 leverkusen',
  'borussia mgladbach': 'borussia monchengladbach',
  'austria wien': 'austria vienna',
  'austria vienna': 'austria vienna',
  'rapid wien': 'rapid vienna',
  'rapid vienna': 'rapid vienna',
  'rb salzburg': 'red bull salzburg',
  'lask linz': 'lask',
  'wsg wattens': 'wsg tirol',
  'grazer ak': 'gak',
  'blau weiss linz': 'bw linz',
  'al ahli saudi': 'al ahli',
  'al ahli jeddah': 'al ahli',
  'al hilal riyadh': 'al hilal',
  'al nassr riyadh': 'al nassr',
  'al ittihad jeddah': 'al ittihad',
  'al shabab riyadh': 'al shabab',
  'al faisaly harmah': 'al faisaly',
  'al faisaly ksa': 'al faisaly',
  'al qadsiah': 'al qadisiyah',
  'al qadisiya': 'al qadisiyah',
  'neom sc': 'neom',
  'al kholood': 'al khulood',
  'al okhdood': 'al akhdoud',
  'al hazem': 'al hazm',
  'al fayha': 'al feiha',
  'al raed buraidah': 'al raed',
  'damac fc': 'damac',
  'young boys bern': 'young boys',
  'bsc young boys': 'young boys',
  'grasshopper zurich': 'grasshoppers',
  'grasshopper': 'grasshoppers',
  'fc st gallen': 'st gallen',
  'servette geneva': 'servette',
  'yverdon sport': 'yverdon',
  'stade lausanne ouchy': 'lausanne ouchy',
  // Brazil Serie A & B cross-provider aliases (Football-Data vs ESPN/Odds)
  'clube do remo': 'remo',
  'club do remo': 'remo',
  'do remo': 'remo',
  'remo': 'remo',
  'athletico pr': 'athletico paranaense',
  'atletico pr': 'athletico paranaense',
  'ca paranaense': 'athletico paranaense',
  'c a paranaense': 'athletico paranaense',
  'athletico paranaense': 'athletico paranaense',
  'athletico paranaense pr': 'athletico paranaense',
  'atletico paranaense': 'athletico paranaense',
  'club athletico paranaense': 'athletico paranaense',
  'clube athletico paranaense': 'athletico paranaense',
  'club atletico paranaense': 'athletico paranaense',
  'clube atletico paranaense': 'athletico paranaense',
  'atletico mg': 'atletico mineiro',
  'ca mineiro': 'atletico mineiro',
  'c a mineiro': 'atletico mineiro',
  'club atletico mineiro': 'atletico mineiro',
  'clube atletico mineiro': 'atletico mineiro',
  'rb bragantino': 'red bull bragantino',
  'ca bragantino': 'red bull bragantino',
  'bragantino': 'red bull bragantino',
  'red bull bragantino': 'red bull bragantino',
  'red bull bragantino sp': 'red bull bragantino',
  'vasco': 'vasco da gama',
  'cr vasco da gama': 'vasco da gama',
  'botafogo fr': 'botafogo',
  'america mg': 'america mineiro',
  'atletico go': 'atletico goianiense',
  'ec vitoria': 'vitoria',
  'ec bahia': 'bahia',
  'ec juventude': 'juventude',
  'criciuma ec': 'criciuma',
  'cuiaba ec': 'cuiaba',
  'cr flamengo': 'flamengo',
  'se palmeiras': 'palmeiras',
  'sc corinthians': 'corinthians',
  'corinthians paulista': 'corinthians',
  'sc internacional': 'internacional',
  'gremio fbpa': 'gremio',
  'chapecoense af': 'chapecoense',
  'coritiba fbc': 'coritiba',
  // Argentina Liga Profesional cross-provider aliases
  'estudiantes lp': 'estudiantes de la plata',
  'estudiantes': 'estudiantes de la plata',
  'gimnasia lp': 'gimnasia la plata',
  'gimnasia y esgrima la plata': 'gimnasia la plata',
  'gimnasia y esgrima de la plata': 'gimnasia la plata',
  'central cordoba sde': 'central cordoba santiago del estero',
  'central cordoba': 'central cordoba santiago del estero',
  'central cordoba santiago del estero': 'central cordoba santiago del estero',
  'argentinos jrs': 'argentinos juniors',
  'newell s old boys': 'newells old boys',
  'instituto acc': 'instituto',
  'san lorenzo de almagro': 'san lorenzo',
  'talleres cordoba': 'talleres',
  'talleres de cordoba': 'talleres',
  'estudiantes de rio cuarto': 'estudiantes rio cuarto',
  'estudiantes rc': 'estudiantes rio cuarto',
  // Belgium / Netherlands / Europe aliases
  'oh leuven': 'oud heverlee leuven',
  'royale union saint gilloise': 'union saint gilloise',
  'union sg': 'union saint gilloise',
  'st truiden': 'sint truiden',
  'stvv': 'sint truiden',
};

function extractTeamQualifierTag(raw: string): string {
  const low = normalizeArabicText(raw);
  const parts: string[] = [];
  if (/(women|feminine|femenino|damen|frauen|ladies|\bwd?\b|سيدات|النسوي|نسوي|اناث|إناث)/.test(low)) {
    parts.push('women');
  }
  const ageMatch = low.match(/\b(?:u|under)[\s-]?(\d{2})\b/) || low.match(/اقل من\s*(\d{2})/);
  if (ageMatch) {
    parts.push(`u${ageMatch[1]}`);
  } else if (/(رديف|شباب|reserve|\bii\b|\bb\s+team\b)/.test(low)) {
    parts.push('res');
  }
  return parts.join('_');
}

function normalizeLatinClubName(raw: string): string {
  let s = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Collapse dotted initials such as C.D. / S.L. / F.C. / A.F.C. into CD / SL / FC / AFC
    .replace(/\b([a-z])\.([a-z])(?:\.([a-z]))?(?:\.([a-z]))?\.?/g, '$1$2$3$4')
    .replace(/&/g, ' and ')
    .replace(/['’`.]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';

  // Check exact alias BEFORE prefix/suffix stripping so abbreviations like "CA Mineiro" / "RB Bragantino" resolve safely
  if (TEAM_ALIAS_MAP[s]) {
    return TEAM_ALIAS_MAP[s];
  }

  // Strip common club prefix/suffix abbreviations safely without touching distinguishing words
  const stripTokens = new Set([
    'fc',
    'cf',
    'afc',
    'sc',
    'ac',
    'as',
    'ss',
    'sv',
    'fk',
    'sl',
    'rc',
    'cd',
    'ud',
    'sd',
    'ca',
    'ec',
    'gd',
    'ad',
    'cr',
    'se',
    'bk',
    'ik',
    'sk',
    'ogc',
    'osc',
    'rcd',
    'rb',
    'vfb',
    'vfl',
    'tsg',
    'fsv',
    'bsc',
    'bv',
    'krc',
    'rsc',
    'ssc',
    'acf',
    'us',
    'tsv',
    'ksa',
    'wsg',
    'scr',
    'ksv',
    'skn',
    'spvgg',
    'club',
    'clube',
    'desportivo',
    'deportivo',
    'calcio',
    'futebol',
    'futbol',
    'de',
    'do',
    'kv',
    'nk',
    'gnk',
    'paok',
  ]);

  let tokens = s.split(' ').filter(Boolean);
  while (tokens.length > 1 && stripTokens.has(tokens[0])) {
    tokens = tokens.slice(1);
  }
  while (tokens.length > 1 && stripTokens.has(tokens[tokens.length - 1])) {
    tokens = tokens.slice(0, -1);
  }
  // Remove standalone 4-digit founding years or "04"/"05" at start/end if more than 1 token remains
  if (tokens.length > 1 && /^(18\d{2}|19\d{2}|20\d{2}|04|05|09)$/.test(tokens[tokens.length - 1])) {
    tokens = tokens.slice(0, -1);
  }
  s = tokens.join(' ').trim();
  return TEAM_ALIAS_MAP[s] || s;
}

function normalizeArabicClubName(raw: string): string {
  let s = normalizeArabicText(raw)
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  s = s.replace(/^(نادي|فريق)\s+/, '').trim();
  return s;
}

export function getCanonicalClubKey(team: {
  nameAr?: string;
  nameLatin?: string;
  sportType?: string;
}): string {
  const combined = `${team.nameLatin || ''} ${team.nameAr || ''}`;
  const qualifier = extractTeamQualifierTag(combined);
  const latinKey = normalizeLatinClubName(team.nameLatin || '');
  const arKey = normalizeArabicClubName(team.nameAr || '');
  const base = latinKey.length >= 2 ? latinKey : arKey;
  if (!base) return '';
  return qualifier ? `${base}::${qualifier}` : base;
}

export function getTeamClubAliasIds(
  team: Team,
  allTeams: Team[],
  categories: CategoryNode[] = []
): Set<string> {
  const ids = new Set<string>([team.id]);
  const fdId = team.externalIds?.['football-data'] || (team.apiExternalId ? String(team.apiExternalId) : '');
  const canonical = getCanonicalClubKey(team);

  for (const other of allTeams) {
    if (other.sportType !== team.sportType) continue;
    if (other.id === team.id) continue;
    if (!areTeamCountriesCompatible(team, other, categories)) continue;

    const otherFdId =
      other.externalIds?.['football-data'] ||
      (other.apiExternalId ? String(other.apiExternalId) : '');
    if (fdId && otherFdId && fdId === otherFdId) {
      ids.add(other.id);
      continue;
    }

    if (canonical && canonical.length >= 3) {
      const otherCanonical = getCanonicalClubKey(other);
      if (otherCanonical && otherCanonical === canonical) {
        ids.add(other.id);
      }
    }
  }
  return ids;
}

export function deduplicateTeamsByClub(
  teamsList: Team[],
  preferredIds: string[] = [],
  categories: CategoryNode[] = []
): Team[] {
  const preferredSet = new Set(preferredIds);
  type Bucket = { fdKey?: string; nameKey?: string; rep: Team; items: Team[] };
  const buckets: Bucket[] = [];
  const fdMap = new Map<string, Bucket[]>();
  const nameMap = new Map<string, Bucket[]>();

  for (const tm of teamsList) {
    const fdId =
      tm.externalIds?.['football-data'] || (tm.apiExternalId ? String(tm.apiExternalId) : '');
    const canonical = getCanonicalClubKey(tm);
    const fdKey = fdId ? `${tm.sportType}:fd:${fdId}` : undefined;
    const nameKey = canonical.length >= 3 ? `${tm.sportType}:name:${canonical}` : undefined;

    let matchBucket: Bucket | undefined;
    if (fdKey) {
      const candidates = fdMap.get(fdKey);
      if (candidates) {
        matchBucket = candidates.find((b) => areTeamCountriesCompatible(b.rep, tm, categories));
      }
    }
    if (!matchBucket && nameKey) {
      const candidates = nameMap.get(nameKey);
      if (candidates) {
        matchBucket = candidates.find((b) => areTeamCountriesCompatible(b.rep, tm, categories));
      }
    }

    if (matchBucket) {
      matchBucket.items.push(tm);
      if (fdKey && !matchBucket.fdKey) {
        matchBucket.fdKey = fdKey;
        const list = fdMap.get(fdKey) || [];
        if (!list.includes(matchBucket)) list.push(matchBucket);
        fdMap.set(fdKey, list);
      }
      if (nameKey && !matchBucket.nameKey) {
        matchBucket.nameKey = nameKey;
        const list = nameMap.get(nameKey) || [];
        if (!list.includes(matchBucket)) list.push(matchBucket);
        nameMap.set(nameKey, list);
      }
    } else {
      const created: Bucket = { fdKey, nameKey, rep: tm, items: [tm] };
      buckets.push(created);
      if (fdKey) {
        const list = fdMap.get(fdKey) || [];
        list.push(created);
        fdMap.set(fdKey, list);
      }
      if (nameKey) {
        const list = nameMap.get(nameKey) || [];
        list.push(created);
        nameMap.set(nameKey, list);
      }
    }
  }

  const result: Team[] = [];
  for (const { items: group } of buckets) {
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }
    const sorted = [...group].sort((a, b) => {
      const pa = preferredSet.has(a.id) ? 0 : 1;
      const pb = preferredSet.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const logoA = a.logoUrl && !a.logoUrl.startsWith('data:image/svg+xml') ? 0 : 1;
      const logoB = b.logoUrl && !b.logoUrl.startsWith('data:image/svg+xml') ? 0 : 1;
      if (logoA !== logoB) return logoA - logoB;
      return b.nodeIds.length - a.nodeIds.length;
    });
    const primary = sorted[0];
    const mergedNodeIds = Array.from(new Set(group.flatMap((g) => g.nodeIds)));
    result.push({
      ...primary,
      nodeIds: mergedNodeIds,
    });
  }

  return result;
}

export function getMatchCardCounts(m: MatchItem): {
  yellowTotal: number;
  redTotal: number;
  yellowHome: number;
  yellowAway: number;
  redHome: number;
  redAway: number;
  hasCardData: boolean;
} {
  const events = m.events || [];
  const yellowEvHome = events.filter((e) => e.type === 'yellow' && e.side === 'home').length;
  const yellowEvAway = events.filter((e) => e.type === 'yellow' && e.side === 'away').length;
  const redEvHome = events.filter((e) => e.type === 'red' && e.side === 'home').length;
  const redEvAway = events.filter((e) => e.type === 'red' && e.side === 'away').length;

  const hasStatYellow =
    typeof m.stats?.yellowCardsHome === 'number' ||
    typeof m.stats?.yellowCardsAway === 'number';
  const hasStatRed =
    typeof m.stats?.redCardsHome === 'number' ||
    typeof m.stats?.redCardsAway === 'number';

  const yellowHome = hasStatYellow ? Math.max(m.stats?.yellowCardsHome ?? 0, yellowEvHome) : yellowEvHome;
  const yellowAway = hasStatYellow ? Math.max(m.stats?.yellowCardsAway ?? 0, yellowEvAway) : yellowEvAway;
  const redHome = hasStatRed ? Math.max(m.stats?.redCardsHome ?? 0, redEvHome) : redEvHome;
  const redAway = hasStatRed ? Math.max(m.stats?.redCardsAway ?? 0, redEvAway) : redEvAway;

  const yellowTotal = yellowHome + yellowAway;
  const redTotal = redHome + redAway;
  const hasCardData =
    hasStatYellow ||
    hasStatRed ||
    yellowEvHome + yellowEvAway > 0 ||
    redEvHome + redEvAway > 0;

  return {
    yellowTotal,
    redTotal,
    yellowHome,
    yellowAway,
    redHome,
    redAway,
    hasCardData,
  };
}

export function inferCompetitionCodeForNode(
  node?: CategoryNode | null,
  nodeId?: string
): string {
  const explicit = node?.externalIds?.['football-data-code'];
  if (explicit) return explicit.trim().toUpperCase();
  const idStr = (node?.id || nodeId || '').trim();
  const fdMatch = idStr.match(/^fd-([a-z0-9]{2,6})$/i);
  if (fdMatch) return fdMatch[1].toUpperCase();
  const hay = `${node?.nameLatin || ''} ${node?.nameAr || ''} ${idStr}`.toLowerCase();
  if (/premier league|الدوري الإنجليزي الممتاز|eng-pl/.test(hay)) return 'PL';
  if (/championship|التشامبيونشيب/.test(hay)) return 'ELC';
  if (/la liga|الدوري الإسباني|esp-laliga/.test(hay)) return 'PD';
  if (/bundesliga|الدوري الألماني|ger-bl/.test(hay)) return 'BL1';
  if (/serie a|الدوري الإيطالي|ita-sa/.test(hay)) return 'SA';
  if (/ligue 1|الدوري الفرنسي|fra-l1/.test(hay)) return 'FL1';
  if (/primeira liga|الدوري البرتغالي/.test(hay)) return 'PPL';
  if (/eredivisie|الدوري الهولندي/.test(hay)) return 'DED';
  if (/champions league|دوري أبطال أوروبا|uefa-cl/.test(hay) && !/أفريقيا|caf/.test(hay)) return 'CL';
  if (/europa league|الدوري الأوروبي|uefa-el/.test(hay)) return 'EL';
  return '';
}

export function getMatchWinnerSide(m: MatchItem): 'home' | 'away' | null {
  if (!isFinishedMatchStatus(m.status) || m.homeScore === null || m.awayScore === null) {
    return null;
  }
  if (m.homeScore > m.awayScore) return 'home';
  if (m.awayScore > m.homeScore) return 'away';
  if (
    typeof m.penaltyHomeScore === 'number' &&
    typeof m.penaltyAwayScore === 'number' &&
    m.penaltyHomeScore !== m.penaltyAwayScore
  ) {
    return m.penaltyHomeScore > m.penaltyAwayScore ? 'home' : 'away';
  }
  return null;
}

export interface SportMatchProfile {
  sportType: SportType;
  clockMode: 'running_up' | 'countdown' | 'sets' | 'innings';
  hasCards: boolean;
  hasPitchLineup: boolean;
  hasGoalsStat: boolean;
  scoreEmoji: string;
}

export function getSportMatchProfile(sportType?: SportType): SportMatchProfile {
  const s = (sportType || 'football').toLowerCase();
  if (s === 'basketball') {
    return {
      sportType: s,
      clockMode: 'countdown',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: false,
      scoreEmoji: '🏀',
    };
  }
  if (s === 'ice_hockey') {
    return {
      sportType: s,
      clockMode: 'countdown',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: true,
      scoreEmoji: '🏒',
    };
  }
  if (s === 'american_football' || s === 'aussie_rules' || s === 'lacrosse') {
    return {
      sportType: s,
      clockMode: 'countdown',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: false,
      scoreEmoji: '🏈',
    };
  }
  if (s === 'volleyball') {
    return {
      sportType: s,
      clockMode: 'sets',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: false,
      scoreEmoji: '🏐',
    };
  }
  if (s === 'individual') {
    return {
      sportType: s,
      clockMode: 'sets',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: false,
      scoreEmoji: '🏅',
    };
  }
  if (s === 'baseball' || s === 'cricket') {
    return {
      sportType: s,
      clockMode: 'innings',
      hasCards: false,
      hasPitchLineup: false,
      hasGoalsStat: false,
      scoreEmoji: s === 'baseball' ? '⚾' : '🏏',
    };
  }
  if (s === 'handball' || s === 'rugby') {
    return {
      sportType: s,
      clockMode: 'running_up',
      hasCards: true,
      hasPitchLineup: false,
      hasGoalsStat: true,
      scoreEmoji: s === 'handball' ? '🤾' : '🏉',
    };
  }
  return {
    sportType: s,
    clockMode: 'running_up',
    hasCards: true,
    hasPitchLineup: s === 'football' || s === 'futsal',
    hasGoalsStat: true,
    scoreEmoji: '⚽',
  };
}

export function getMatchTeamEventsBreakdown(
  m: MatchItem,
  sportType?: SportType
): {
  homeGoals: MatchEvent[];
  awayGoals: MatchEvent[];
  homePoints: MatchEvent[];
  awayPoints: MatchEvent[];
  homeCards: MatchEvent[];
  awayCards: MatchEvent[];
  homeSubs: MatchEvent[];
  awaySubs: MatchEvent[];
  shootoutEvents: MatchEvent[];
  cardCounts: ReturnType<typeof getMatchCardCounts>;
} {
  const profile = getSportMatchProfile(sportType || m.apiSport);
  const rawEvents = m.events || [];
  const seenKeys = new Set<string>();
  const events: MatchEvent[] = [];
  for (const ev of rawEvents) {
    if (!ev) continue;
    const key = `${ev.side}|${ev.type}|${String(ev.minute || '').trim()}|${normalizeArabicText(ev.playerLatin || ev.playerAr || '')}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    events.push(ev);
  }

  const isGoal = (t: MatchEvent['type']) =>
    t === 'goal' || t === 'penalty_goal' || t === 'own_goal' || t === 'et_goal';
  const isCard = (t: MatchEvent['type']) => t === 'yellow' || t === 'red';

  const homeGoals = events.filter((e) => e.side === 'home' && isGoal(e.type));
  const awayGoals = events.filter((e) => e.side === 'away' && isGoal(e.type));
  const homePoints = events.filter((e) => e.side === 'home' && (e.type === 'point' || isGoal(e.type)));
  const awayPoints = events.filter((e) => e.side === 'away' && (e.type === 'point' || isGoal(e.type)));
  const homeCards = profile.hasCards ? events.filter((e) => e.side === 'home' && isCard(e.type)) : [];
  const awayCards = profile.hasCards ? events.filter((e) => e.side === 'away' && isCard(e.type)) : [];
  const homeSubs = events.filter((e) => e.side === 'home' && e.type === 'sub');
  const awaySubs = events.filter((e) => e.side === 'away' && e.type === 'sub');
  const shootoutEvents = events.filter(
    (e) => e.period === 'PEN' || e.type === 'penalty_shootout'
  );

  const cardCounts = profile.hasCards
    ? getMatchCardCounts({ ...m, events })
    : {
        yellowTotal: 0,
        redTotal: 0,
        yellowHome: 0,
        yellowAway: 0,
        redHome: 0,
        redAway: 0,
        hasCardData: false,
      };

  return {
    homeGoals,
    awayGoals,
    homePoints,
    awayPoints,
    homeCards,
    awayCards,
    homeSubs,
    awaySubs,
    shootoutEvents,
    cardCounts,
  };
}

export interface MatchTimeBadgeInfo {
  kind: 'live' | 'finished' | 'postponed' | 'cancelled' | 'scheduled';
  statusLabel: string;
  minuteLabel: string | null;
  periodLabel: string | null;
  extendedNote: string | null;
  penaltyScoreLabel: string | null;
  cls: string;
}

export function formatMatchTimeBadgeInfo(
  m: MatchItem,
  lang: ResolvedLanguage,
  nowTick: number = Date.now(),
  sportType?: SportType
): MatchTimeBadgeInfo {
  const isAr = lang === 'ar';
  const effectiveSport = sportType || m.apiSport || 'football';
  const profile = getSportMatchProfile(effectiveSport);
  const isSoccerOrFutsal = effectiveSport === 'football' || effectiveSport === 'futsal';

  const hasPenalties =
    isSoccerOrFutsal &&
    typeof m.penaltyHomeScore === 'number' &&
    typeof m.penaltyAwayScore === 'number';
  const penaltyScoreLabel = hasPenalties
    ? isAr
      ? `ر.ت ${m.penaltyHomeScore} - ${m.penaltyAwayScore}`
      : `PEN ${m.penaltyHomeScore} - ${m.penaltyAwayScore}`
    : null;

  const hasExtraTime =
    isSoccerOrFutsal &&
    (m.status === 'extra_time' ||
      m.status === 'finished_aet' ||
      m.livePeriod === 'ET1' ||
      m.livePeriod === 'ET_HT' ||
      m.livePeriod === 'ET2' ||
      m.livePeriod === 'AET' ||
      (typeof m.currentMinute === 'number' && m.currentMinute > 90));

  let extendedNote: string | null = null;
  if (
    isSoccerOrFutsal &&
    typeof m.regularHomeScore === 'number' &&
    typeof m.regularAwayScore === 'number' &&
    (hasExtraTime || hasPenalties || m.status === 'finished_aet' || m.status === 'finished_pen')
  ) {
    const base90 = isAr
      ? `90د: ${m.regularHomeScore}-${m.regularAwayScore}`
      : `90m: ${m.regularHomeScore}-${m.regularAwayScore}`;
    const etPart =
      typeof m.extraTimeHomeScore === 'number' && typeof m.extraTimeAwayScore === 'number'
        ? isAr
          ? ` · إضافي: ${m.extraTimeHomeScore}-${m.extraTimeAwayScore}`
          : ` · ET: ${m.extraTimeHomeScore}-${m.extraTimeAwayScore}`
        : '';
    extendedNote = `${base90}${etPart}`;
  } else if (hasExtraTime && (m.status === 'finished_aet' || m.status === 'finished_pen')) {
    extendedNote = isAr ? 'بعد الوقت الإضافي' : 'After Extra Time';
  }

  let minuteLabel: string | null = null;
  const cleanClockDisplay = (m.clockDisplay || '').trim();
  if (m.status === 'halftime' || m.status === 'paused' || m.livePeriod === 'HT') {
    minuteLabel = isAr ? 'استراحة' : 'HT';
  } else if (m.livePeriod === 'INT') {
    minuteLabel = isAr ? 'استراحة' : 'INT';
  } else if (m.livePeriod === 'ET_HT') {
    minuteLabel = isAr ? 'استراحة إضافي' : 'ET HT';
  } else if (m.status === 'penalties' || (isLiveMatchStatus(m.status) && m.livePeriod === 'PEN')) {
    minuteLabel = isAr ? 'ركلات الترجيح' : 'PEN';
  } else if (cleanClockDisplay) {
    minuteLabel = cleanClockDisplay;
  } else if (profile.clockMode === 'running_up' && typeof m.currentMinute === 'number' && m.currentMinute > 0) {
    minuteLabel = `${m.currentMinute}${m.addedTime ? `+${m.addedTime}` : ''}'`;
  } else if (
    profile.clockMode === 'running_up' &&
    isLiveMatchStatus(m.status) &&
    m.homeScore !== null &&
    m.awayScore !== null &&
    m.date &&
    m.time
  ) {
    // Only estimate running clock from kickoff for continuous-clock sports when live telemetry is confirmed
    const kickoffMs = Date.parse(`${m.date}T${m.time}:00+01:00`);
    if (!Number.isNaN(kickoffMs)) {
      const elapsedMin = Math.floor((nowTick - kickoffMs) / 60_000);
      if (effectiveSport === 'handball') {
        if (elapsedMin >= 1 && elapsedMin <= 30) minuteLabel = `${elapsedMin}'`;
        else if (elapsedMin > 30 && elapsedMin <= 42) minuteLabel = isAr ? 'استراحة' : 'HT';
        else if (elapsedMin > 42 && elapsedMin <= 72) minuteLabel = `${Math.min(60, elapsedMin - 12)}'`;
      } else if (effectiveSport === 'rugby') {
        if (elapsedMin >= 1 && elapsedMin <= 40) minuteLabel = `${elapsedMin}'`;
        else if (elapsedMin > 40 && elapsedMin <= 52) minuteLabel = isAr ? 'استراحة' : 'HT';
        else if (elapsedMin > 52 && elapsedMin <= 92) minuteLabel = `${Math.min(80, elapsedMin - 12)}'`;
      } else {
        if (elapsedMin >= 1 && elapsedMin <= 45) minuteLabel = `${elapsedMin}'`;
        else if (elapsedMin > 45 && elapsedMin <= 49) minuteLabel = `45+${elapsedMin - 45}'`;
        else if (elapsedMin > 49 && elapsedMin <= 63) minuteLabel = isAr ? 'استراحة' : 'HT';
        else if (elapsedMin > 63 && elapsedMin <= 108) minuteLabel = `${Math.min(90, elapsedMin - 18)}'`;
      }
    }
  }

  let periodLabel: string | null = null;
  const lp = (m.livePeriod || '').toUpperCase();
  if (lp === 'ET1') periodLabel = isAr ? 'ش1 إضافي' : 'ET 1H';
  else if (lp === 'ET_HT') periodLabel = isAr ? 'استراحة إضافي' : 'ET HT';
  else if (lp === 'ET2') periodLabel = isAr ? 'ش2 إضافي' : 'ET 2H';
  else if (lp === 'PEN') periodLabel = isAr ? 'ركلات الترجيح' : 'Penalties';
  else if (lp === 'AET') periodLabel = isAr ? 'بعد التمديد' : 'AET';
  else if (lp === 'SO') periodLabel = isAr ? 'ضربات حاسمة' : 'SO';
  else if (lp === 'OT') periodLabel = isAr ? 'وقت إضافي' : 'OT';
  else if (lp === 'INT') periodLabel = isAr ? 'استراحة' : 'INT';
  else if (lp === 'Q1') periodLabel = isAr ? 'الربع 1' : 'Q1';
  else if (lp === 'Q2') periodLabel = isAr ? 'الربع 2' : 'Q2';
  else if (lp === 'Q3') periodLabel = isAr ? 'الربع 3' : 'Q3';
  else if (lp === 'Q4') periodLabel = isAr ? 'الربع 4' : 'Q4';
  else if (lp === 'P1') periodLabel = isAr ? 'الفترة 1' : 'P1';
  else if (lp === 'P2') periodLabel = isAr ? 'الفترة 2' : 'P2';
  else if (lp === 'P3') periodLabel = isAr ? 'الفترة 3' : 'P3';
  else if (/^S(\d+)$/.test(lp)) periodLabel = isAr ? `الشوط ${lp.slice(1)}` : `Set ${lp.slice(1)}`;
  else if (/^INN(\d+)$/.test(lp)) periodLabel = isAr ? `الجولة ${lp.slice(3)}` : `Inn ${lp.slice(3)}`;
  else if (lp === '1H' || m.status === 'first_half') periodLabel = isAr ? 'الشوط 1' : '1H';
  else if (lp === '2H' || m.status === 'second_half') periodLabel = isAr ? 'الشوط 2' : '2H';

  if (isLiveMatchStatus(m.status)) {
    const liveWord = isAr ? 'مباشر' : lang === 'fr' ? 'En direct' : lang === 'es' ? 'En vivo' : 'LIVE';
    const pieces = [liveWord];
    const shouldIncludePeriod =
      Boolean(periodLabel) &&
      (profile.clockMode !== 'running_up' || lp === 'ET1' || lp === 'ET2' || lp === 'ET_HT' || lp === 'PEN' || lp === 'OT');
    if (shouldIncludePeriod && periodLabel) {
      pieces.push(periodLabel);
    }
    if (minuteLabel && minuteLabel !== periodLabel) {
      pieces.push(minuteLabel);
    }
    return {
      kind: 'live',
      statusLabel: pieces.join(' · '),
      minuteLabel,
      periodLabel,
      extendedNote,
      penaltyScoreLabel,
      cls: 'text-rose-700 dark:text-rose-300 font-bold',
    };
  }

  if (m.status === 'postponed') {
    return {
      kind: 'postponed',
      statusLabel: isAr ? 'مؤجلة' : lang === 'fr' ? 'Reporté' : lang === 'es' ? 'Aplazado' : 'Postponed',
      minuteLabel: null,
      periodLabel: null,
      extendedNote: null,
      penaltyScoreLabel: null,
      cls: 'text-amber-700 dark:text-[#F4D06F] font-bold',
    };
  }

  if (m.status === 'cancelled') {
    return {
      kind: 'cancelled',
      statusLabel: isAr ? 'ملغاة' : lang === 'fr' ? 'Annulé' : lang === 'es' ? 'Cancelado' : 'Cancelled',
      minuteLabel: null,
      periodLabel: null,
      extendedNote: null,
      penaltyScoreLabel: null,
      cls: 'text-slate-600 dark:text-slate-300 font-bold',
    };
  }

  if (isFinishedMatchStatus(m.status)) {
    const statusLabel =
      m.status === 'finished_pen'
        ? isAr
          ? 'انتهت · ر.ت'
          : 'PEN'
        : m.status === 'finished_aet'
        ? isAr
          ? 'انتهت · ب.ت'
          : 'AET'
        : isAr
        ? 'انتهت'
        : lang === 'fr'
        ? 'Terminé'
        : lang === 'es'
        ? 'Final'
        : 'FT';
    return {
      kind: 'finished',
      statusLabel,
      minuteLabel: null,
      periodLabel,
      extendedNote,
      penaltyScoreLabel,
      cls: 'text-[#066839] dark:text-emerald-300 font-bold',
    };
  }

  return {
    kind: 'scheduled',
    statusLabel: isAr ? 'لم تبدأ' : lang === 'fr' ? 'À venir' : lang === 'es' ? 'Programado' : 'Scheduled',
    minuteLabel: null,
    periodLabel: null,
    extendedNote: null,
    penaltyScoreLabel: null,
    cls: 'text-slate-600 dark:text-emerald-200 font-semibold',
  };
}

/**
 * Country flags next to individual clubs/teams are ONLY meaningful in
 * continental or international competitions (e.g. Champions League, CAF CL,
 * World Cup, AFCON). Inside domestic leagues/cups, repeating 20 identical
 * national flags next to every club row clutters the table visually.
 */
export function shouldShowTeamCountryFlag(
  node: CategoryNode | null | undefined,
  categories: CategoryNode[] = []
): boolean {
  if (!node) return false;
  return getCompetitionDisplayMeta(node, categories).isContinentalOrIntl;
}

export type TeamFormResult = 'W' | 'D' | 'L';

/**
 * Computes the last N finished match outcomes (oldest -> newest) for a given team,
 * optionally scoped to a specific competition node and season.
 */
export function computeTeamRecentForm(
  teamId: string,
  matches: MatchItem[],
  limit = 5,
  nodeId?: string,
  season?: string
): TeamFormResult[] {
  const finished = matches
    .filter((m) => {
      if (nodeId && m.nodeId !== nodeId) return false;
      if (season && m.season !== season) return false;
      if (!isFinishedMatchStatus(m.status)) return false;
      if (m.homeScore === null || m.awayScore === null) return false;
      return m.homeTeamId === teamId || m.awayTeamId === teamId;
    })
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    .slice(0, limit);

  return finished
    .reverse()
    .map((m): TeamFormResult => {
      const isHome = m.homeTeamId === teamId;
      const gf = (isHome ? m.homeScore : m.awayScore) ?? 0;
      const ga = (isHome ? m.awayScore : m.homeScore) ?? 0;
      if (gf > ga) return 'W';
      if (gf < ga) return 'L';
      return 'D';
    });
}

