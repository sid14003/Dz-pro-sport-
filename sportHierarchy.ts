import {
  CategoryNode,
  CustomSportConfig,
  SportType,
  TournamentRulesConfig,
} from '../types/dzsport';
import {
  CONTINENT_META,
  ContinentKey,
  federationToContinentKey,
  inferContinentKeyFromNode,
  isCountryFlagDataUrl,
  isRawOddsSlug,
  localizeOddsCompetitionMeta,
  makeCountryFlagDataUrl,
  resolveCountryFromCompetitionKeyOrTitle,
  resolveCountryMeta,
} from './countryFlags';

const ODDS_SPORT_LABELS: Record<
  string,
  { nameAr: string; nameLatin: string; emoji: string; mode: 'team' | 'individual'; preset: ScoringPresetId }
> = {
  rugby: { nameAr: 'الرجبي', nameLatin: 'Rugby', emoji: '🏉', mode: 'team', preset: 'custom' },
  ice_hockey: { nameAr: 'هوكي الجليد', nameLatin: 'Ice Hockey', emoji: '🏒', mode: 'team', preset: 'football_3_1_0' },
  american_football: { nameAr: 'كرة القدم الأمريكية', nameLatin: 'American Football', emoji: '🏈', mode: 'team', preset: 'basketball_2_1_no_draw' },
  baseball: { nameAr: 'البيسبول', nameLatin: 'Baseball', emoji: '⚾', mode: 'team', preset: 'basketball_2_1_no_draw' },
  cricket: { nameAr: 'الكريكيت', nameLatin: 'Cricket', emoji: '🏏', mode: 'team', preset: 'basketball_2_1_no_draw' },
  aussie_rules: { nameAr: 'الكرة الأسترالية', nameLatin: 'Aussie Rules', emoji: '🏉', mode: 'team', preset: 'basketball_2_1_no_draw' },
  lacrosse: { nameAr: 'اللاكروس', nameLatin: 'Lacrosse', emoji: '🥍', mode: 'team', preset: 'basketball_2_1_no_draw' },
  other_sports: { nameAr: 'رياضات أخرى', nameLatin: 'Other Sports', emoji: '🏆', mode: 'team', preset: 'football_3_1_0' },
};

export function inferSportTypeFromOddsKey(keyOrId: string, groupOrTitle = ''): SportType {
  const k = (keyOrId || '').trim().toLowerCase().replace(/^odds-/, '');
  const g = (groupOrTitle || '').trim().toLowerCase();
  if (k.includes('futsal') || g.includes('futsal')) return 'futsal';
  if (k.startsWith('soccer_') || g.includes('soccer')) return 'football';
  if (k.startsWith('basketball_') || g.includes('basketball')) return 'basketball';
  if (k.startsWith('handball_') || g.includes('handball')) return 'handball';
  if (k.startsWith('volleyball_') || g.includes('volleyball')) return 'volleyball';
  if (k.startsWith('rugbyleague_') || k.startsWith('rugbyunion_') || k.startsWith('rugby_') || g.includes('rugby')) {
    return 'rugby';
  }
  if (k.startsWith('icehockey_') || k.startsWith('ice_hockey_') || g.includes('ice hockey') || g.includes('hockey')) {
    return 'ice_hockey';
  }
  if (k.startsWith('americanfootball_') || g.includes('american football')) {
    return 'american_football';
  }
  if (k.startsWith('baseball_') || g.includes('baseball')) {
    return 'baseball';
  }
  if (k.startsWith('cricket_') || g.includes('cricket')) {
    return 'cricket';
  }
  if (k.startsWith('aussierules_') || g.includes('aussie rules')) {
    return 'aussie_rules';
  }
  if (k.startsWith('lacrosse_') || g.includes('lacrosse')) {
    return 'lacrosse';
  }
  if (
    k.startsWith('tennis_') ||
    k.startsWith('mma_') ||
    k.startsWith('boxing_') ||
    k.startsWith('golf_') ||
    k.startsWith('motorsport_') ||
    k.startsWith('racing_') ||
    k.startsWith('f1_') ||
    k.startsWith('athletics_') ||
    k.startsWith('cycling_') ||
    k.startsWith('snooker_') ||
    k.startsWith('darts_') ||
    g.includes('tennis') ||
    g.includes('boxing') ||
    g.includes('mma') ||
    g.includes('mixed martial') ||
    g.includes('golf') ||
    g.includes('racing') ||
    g.includes('formula') ||
    g.includes('motorsport') ||
    g.includes('cycling') ||
    g.includes('athletics') ||
    g.includes('karate') ||
    g.includes('judo') ||
    g.includes('wrestling') ||
    g.includes('snooker') ||
    g.includes('darts')
  ) {
    return 'individual';
  }
  if (k.startsWith('politics_') || g.includes('politics')) return 'other_sports';
  return k ? 'other_sports' : 'football';
}

export function inferIndividualDisciplineHubMeta(
  keyOrId: string,
  title = ''
): { id: string; nameAr: string; nameLatin: string; shortTag: string; order: number } {
  const combined = `${keyOrId} ${title}`.toLowerCase();
  if (combined.includes('tennis') || combined.includes('atp') || combined.includes('wta')) {
    return { id: 'ind-tennis', nameAr: 'تنس', nameLatin: 'Tennis', shortTag: 'ATP', order: 4 };
  }
  if (
    combined.includes('golf') ||
    combined.includes('pga') ||
    combined.includes('lpga') ||
    combined.includes('masters tournament') ||
    combined.includes('the open') ||
    combined.includes('us open')
  ) {
    return { id: 'ind-golf', nameAr: 'الغولف', nameLatin: 'Golf', shortTag: 'PGA', order: 5 };
  }
  if (combined.includes('mma') || combined.includes('ufc') || combined.includes('mixed martial')) {
    return { id: 'ind-mma', nameAr: 'MMA', nameLatin: 'MMA', shortTag: 'MMA', order: 6 };
  }
  if (combined.includes('boxing')) {
    return { id: 'ind-boxing', nameAr: 'ملاكمة', nameLatin: 'Boxing', shortTag: 'BOX', order: 2 };
  }
  if (combined.includes('f1') || combined.includes('formula') || combined.includes('racing') || combined.includes('motorsport')) {
    return { id: 'ind-formula1', nameAr: 'فورمولا 1', nameLatin: 'Formula 1', shortTag: 'F1', order: 7 };
  }
  if (combined.includes('karate')) {
    return { id: 'ind-karate', nameAr: 'كاراتيه', nameLatin: 'Karate', shortTag: 'KRT', order: 3 };
  }
  return { id: 'ind-running', nameAr: 'العدو السريع', nameLatin: 'Running', shortTag: 'RUN', order: 1 };
}

export function ensureDiscoveredSportsInConfig(
  sports: CustomSportConfig[],
  categories: CategoryNode[]
): CustomSportConfig[] {
  const existingIds = new Set(sports.map((s) => s.id));
  const additions: CustomSportConfig[] = [];
  for (const cat of categories) {
    if (cat.isHidden) continue;
    const st = cat.sportType;
    if (!st || existingIds.has(st)) continue;
    const meta = ODDS_SPORT_LABELS[st];
    if (!meta) continue;
    existingIds.add(st);
    additions.push({
      id: st,
      nameAr: meta.nameAr,
      nameLatin: meta.nameLatin,
      emoji: meta.emoji,
      mode: meta.mode,
      defaultRules: buildRulesConfigFromPreset(meta.preset),
    });
  }
  return additions.length > 0 ? [...sports, ...additions] : sports;
}

export type ScoringPresetId =
  | 'football_3_1_0'
  | 'basketball_2_1_no_draw'
  | 'handball_2_1_0'
  | 'volleyball_sets'
  | 'custom';

export interface ScoringPresetOption {
  id: ScoringPresetId;
  labelAr: string;
  labelLatin: string;
  summaryAr: string;
  rulesConfig: TournamentRulesConfig;
}

export const SCORING_PRESET_OPTIONS: ScoringPresetOption[] = [
  {
    id: 'football_3_1_0',
    labelAr: 'قانون كرة القدم (3 فوز · 1 تعادل · 0 خسارة)',
    labelLatin: 'Football Standard (3 / 1 / 0)',
    summaryAr: 'الفوز 3 نقاط · التعادل نقطة · الخسارة 0',
    rulesConfig: {
      pointsWin: 3,
      pointsDraw: 1,
      pointsLoss: 0,
      winPoints: 3,
      drawPoints: 1,
      lossPoints: 0,
      allowDraws: true,
      preset: 'football_3_1_0',
      tiebreakers: ['points', 'goal_diff', 'goals_for', 'head_to_head'],
    },
  },
  {
    id: 'basketball_2_1_no_draw',
    labelAr: 'قانون السلة FIBA (2 فوز · 1 خسارة · بدون تعادل)',
    labelLatin: 'Basketball FIBA (2 / 1 No Draw)',
    summaryAr: 'الفوز نقطتان · الخسارة نقطة (بدون تعادل)',
    rulesConfig: {
      pointsWin: 2,
      pointsDraw: 0,
      pointsLoss: 1,
      winPoints: 2,
      drawPoints: 0,
      lossPoints: 1,
      allowDraws: false,
      allowExtraTime: true,
      preset: 'basketball_2_1_no_draw',
      tiebreakers: ['points', 'head_to_head', 'goal_diff', 'goals_for'],
    },
  },
  {
    id: 'handball_2_1_0',
    labelAr: 'قانون كرة اليد IHF (2 فوز · 1 تعادل · 0 خسارة)',
    labelLatin: 'Handball IHF (2 / 1 / 0)',
    summaryAr: 'الفوز نقطتان · التعادل نقطة · الخسارة 0',
    rulesConfig: {
      pointsWin: 2,
      pointsDraw: 1,
      pointsLoss: 0,
      winPoints: 2,
      drawPoints: 1,
      lossPoints: 0,
      allowDraws: true,
      preset: 'handball_2_1_0',
      tiebreakers: ['points', 'head_to_head', 'goal_diff', 'goals_for'],
    },
  },
  {
    id: 'volleyball_sets',
    labelAr: 'قانون الأشواط FIVB (3-0/3-1 = 3ن · 3-2 = 2/1)',
    labelLatin: 'Volleyball Sets (FIVB 3/2/1)',
    summaryAr: '3-0 أو 3-1 (3 نقاط) · 3-2 (نقطتان للفائز و1 للخاسر)',
    rulesConfig: {
      sportFormat: 'volleyball_sets',
      pointsWin: 3,
      pointsDraw: 0,
      pointsLoss: 0,
      winPoints: 3,
      drawPoints: 0,
      lossPoints: 0,
      allowDraws: false,
      preset: 'volleyball_sets',
      tiebreakers: ['points', 'wins_count', 'sets_ratio', 'goal_diff'],
    },
  },
  {
    id: 'custom',
    labelAr: 'قانون مخصص (تحديد النقاط يدوياً)',
    labelLatin: 'Custom Points System',
    summaryAr: 'قانون نقاط مخصص',
    rulesConfig: {
      pointsWin: 3,
      pointsDraw: 1,
      pointsLoss: 0,
      winPoints: 3,
      drawPoints: 1,
      lossPoints: 0,
      allowDraws: true,
      preset: 'custom',
      tiebreakers: ['points', 'goal_diff', 'goals_for'],
    },
  },
];

export function buildRulesConfigFromPreset(
  preset: ScoringPresetId,
  custom?: {
    pointsWin?: number;
    pointsDraw?: number;
    pointsLoss?: number;
    allowDraws?: boolean;
    customNotesAr?: string;
  }
): TournamentRulesConfig {
  const base =
    SCORING_PRESET_OPTIONS.find((p) => p.id === preset)?.rulesConfig ||
    SCORING_PRESET_OPTIONS[0].rulesConfig;
  if (preset !== 'custom') {
    return {
      ...base,
      ...(custom?.customNotesAr ? { customNotesAr: custom.customNotesAr } : {}),
    };
  }
  const allowDraws = custom?.allowDraws ?? true;
  const win = Math.max(0, Number(custom?.pointsWin ?? base.pointsWin ?? 3));
  const draw = allowDraws ? Math.max(0, Number(custom?.pointsDraw ?? base.pointsDraw ?? 1)) : 0;
  const loss = Math.max(0, Number(custom?.pointsLoss ?? base.pointsLoss ?? 0));
  return {
    preset: 'custom',
    pointsWin: win,
    pointsDraw: draw,
    pointsLoss: loss,
    winPoints: win,
    drawPoints: draw,
    lossPoints: loss,
    allowDraws,
    tiebreakers: [...(base.tiebreakers || ['points', 'goal_diff', 'goals_for'])],
    ...(custom?.customNotesAr?.trim() ? { customNotesAr: custom.customNotesAr.trim() } : {}),
  };
}

function makeSimpleSvgBadge(code: string, bg: string, accent = '#D4AF37'): string {
  const safeCode = (code || 'SP').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'SP';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
    <path d="M48 6 L84 18 V46 C84 68 68 84 48 91 C28 84 12 68 12 46 V18 Z" fill="${bg}" stroke="${accent}" stroke-width="5"/>
    <circle cx="48" cy="46" r="24" fill="rgba(255,255,255,0.12)"/>
    <text x="48" y="54" text-anchor="middle" font-family="Cairo, Arial, sans-serif" font-weight="800" font-size="22" fill="#FFFFFF">${safeCode}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export interface StarterCustomSportParams {
  sport: CustomSportConfig;
  season?: string;
  initialCountry?: string;
  initialLeagueNameAr?: string;
  initialLeagueNameLatin?: string;
  teamCount?: number;
  logoMaker?: (nameLatinOrAr: string, kind?: string) => string;
  crestMaker?: (code: string, bg: string, accent?: string) => string;
}

/**
 * Generates an organized, ready-to-play hierarchy for any newly added manual sport:
 * - Root Countries folder (+ starter Country folder e.g. Algeria)
 * - Root Continents folder (Africa/CAF, Europe/UEFA, Asia/AFC, Americas)
 * - Root International/National Teams folder
 * - Ready-to-use Championship League (standings + match fixtures + scoring law)
 * - Ready-to-use Cup competition
 */
export function buildStarterCatalogForCustomSport({
  sport,
  season,
  initialCountry = 'Algeria',
  initialLeagueNameAr,
  initialLeagueNameLatin,
  teamCount = 16,
  logoMaker,
  crestMaker,
}: StarterCustomSportParams): {
  categories: CategoryNode[];
  starterLeagueId: string;
} {
  const crest = crestMaker || makeSimpleSvgBadge;
  const compLogo =
    logoMaker ||
    ((lbl: string, kind?: string) =>
      makeSimpleSvgBadge(
        lbl.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || (kind === 'cup' ? 'CUP' : 'LG'),
        kind === 'cup' ? '#B45309' : '#066839'
      ));

  const sportPrefix = sport.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const nowDate = new Date();
  const nowYear = Math.max(2026, nowDate.getFullYear());
  const clubStartYear = nowDate.getMonth() >= 6 ? nowYear : nowYear - 1;
  const defaultClubSeason = season || `${clubStartYear}/${clubStartYear + 1}`;
  const defaultYearSeason = String(nowYear);
  const effectiveRules = sport.defaultRules || buildRulesConfigFromPreset('football_3_1_0');

  if (sport.mode === 'individual' || sport.mode === 'olympics') {
    const menFolderId = `${sportPrefix}-ind-men`;
    const womenFolderId = `${sportPrefix}-ind-women`;
    const contFolderId = `${sportPrefix}-ind-continental`;
    const starterEventId = `${sportPrefix}-ind-champ`;
    return {
      starterLeagueId: starterEventId,
      categories: [
        {
          id: `${sportPrefix}-ind-countries`,
          parentId: null,
          sportType: sport.id,
          nameAr: 'بطولات الدول والوطنية',
          nameLatin: 'National Championships',
          kind: 'folder',
          season: defaultYearSeason,
          logoUrl: crest('NAT', '#066839', '#D4AF37'),
          order: 1,
          rulesConfig: effectiveRules,
        },
        {
          id: contFolderId,
          parentId: null,
          sportType: sport.id,
          nameAr: 'البطولات القارية والعالمية',
          nameLatin: 'Continental & World Events',
          kind: 'folder',
          season: defaultYearSeason,
          logoUrl: crest('WRL', '#1D4ED8', '#D4AF37'),
          order: 2,
          rulesConfig: effectiveRules,
        },
        {
          id: menFolderId,
          parentId: `${sportPrefix}-ind-countries`,
          sportType: sport.id,
          nameAr: `${sport.nameAr} — رجال`,
          nameLatin: `${sport.nameLatin} Men`,
          kind: 'individual',
          genderCategory: 'men',
          gender: 'men',
          season: defaultYearSeason,
          logoUrl: sport.logoUrl || crest('MEN', '#066839', '#D4AF37'),
          order: 1,
          rulesConfig: effectiveRules,
        },
        {
          id: womenFolderId,
          parentId: `${sportPrefix}-ind-countries`,
          sportType: sport.id,
          nameAr: `${sport.nameAr} — سيدات`,
          nameLatin: `${sport.nameLatin} Women`,
          kind: 'individual',
          genderCategory: 'women',
          gender: 'women',
          season: defaultYearSeason,
          logoUrl: sport.logoUrl || crest('WMN', '#7C3AED', '#D4AF37'),
          order: 2,
          rulesConfig: effectiveRules,
        },
        {
          id: starterEventId,
          parentId: contFolderId,
          sportType: sport.id,
          nameAr: initialLeagueNameAr?.trim() || `بطولة ${sport.nameAr} الكبرى`,
          nameLatin: initialLeagueNameLatin?.trim() || `${sport.nameLatin} Championship`,
          kind: 'individual',
          entity_mode: 'individual',
          promotionCount: 0,
          relegationCount: 0,
          africanCompCount: 0,
          season: defaultYearSeason,
          logoUrl: sport.logoUrl || compLogo(sport.nameLatin, 'individual'),
          order: 1,
          rulesConfig: {
            ...effectiveRules,
            allowDraws: false,
          },
        },
      ],
    };
  }

  const countriesFolderId = `${sportPrefix}-countries`;
  const continentalFolderId = `${sportPrefix}-continental`;
  const internationalFolderId = `${sportPrefix}-international`;

  const resolvedCountry = resolveCountryMeta(initialCountry) || resolveCountryMeta('Algeria')!;
  const countryFolderId = `${sportPrefix}-country-${resolvedCountry.canonical
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}`;

  const continentFolders: CategoryNode[] = (
    ['africa', 'europe', 'asia', 'south_america', 'north_america'] as ContinentKey[]
  ).map((ck) => {
    const meta = CONTINENT_META[ck];
    return {
      id: `${sportPrefix}-continent-${ck}`,
      parentId: continentalFolderId,
      sportType: sport.id,
      nameAr: meta.nameAr,
      nameLatin: meta.nameLatin,
      kind: 'folder',
      continent: meta.nameLatin.split(' ')[0],
      federation: meta.federation,
      season: defaultClubSeason,
      logoUrl: crest(meta.shortCode, meta.colorHex, '#D4AF37'),
      order: meta.order,
    };
  });

  const starterLeagueId = `${sportPrefix}-league-main`;
  const starterCupId = `${sportPrefix}-cup-main`;

  const leagueNameAr =
    initialLeagueNameAr?.trim() || `البطولة الممتازة — ${sport.nameAr}`;
  const leagueNameLatin =
    initialLeagueNameLatin?.trim() || `${sport.nameLatin} Premier League`;

  const starterLeague: CategoryNode = {
    id: starterLeagueId,
    parentId: countryFolderId,
    sportType: sport.id,
    nameAr: leagueNameAr,
    nameLatin: leagueNameLatin,
    kind: 'league',
    competitionFormat: 'league',
    competitionScope: 'club',
    country: resolvedCountry.canonical,
    continent: CONTINENT_META[federationToContinentKey(resolvedCountry.federation) || 'africa'].nameLatin.split(' ')[0],
    federation: resolvedCountry.federation,
    season: defaultClubSeason,
    teamCount,
    promotionCount: 2,
    relegationCount: 2,
    rulesConfig: effectiveRules,
    logoUrl: sport.logoUrl || compLogo(leagueNameLatin, 'league'),
    order: 1,
  };

  const starterCup: CategoryNode = {
    id: starterCupId,
    parentId: countryFolderId,
    sportType: sport.id,
    nameAr: `كأس ${resolvedCountry.nameAr} — ${sport.nameAr}`,
    nameLatin: `${resolvedCountry.canonical} ${sport.nameLatin} Cup`,
    kind: 'cup',
    competitionFormat: 'cup',
    competitionScope: 'club',
    country: resolvedCountry.canonical,
    continent: CONTINENT_META[federationToContinentKey(resolvedCountry.federation) || 'africa'].nameLatin.split(' ')[0],
    federation: resolvedCountry.federation,
    season: defaultClubSeason,
    teamCount: 16,
    rulesConfig: effectiveRules,
    logoUrl: compLogo(`${sport.nameLatin} Cup`, 'cup'),
    order: 2,
  };

  const categories: CategoryNode[] = [
    {
      id: countriesFolderId,
      parentId: null,
      sportType: sport.id,
      nameAr: 'دوريات وكؤوس الدول',
      nameLatin: 'Countries & Domestic Leagues',
      kind: 'folder',
      season: defaultClubSeason,
      logoUrl: crest('NAT', '#066839', '#D4AF37'),
      order: 1,
      rulesConfig: effectiveRules,
    },
    {
      id: continentalFolderId,
      parentId: null,
      sportType: sport.id,
      nameAr: 'بطولات القارات والأندية',
      nameLatin: 'Continents & Continental Clubs',
      kind: 'folder',
      season: defaultClubSeason,
      logoUrl: crest('CNT', '#1D4ED8', '#D4AF37'),
      order: 2,
      rulesConfig: effectiveRules,
    },
    {
      id: internationalFolderId,
      parentId: null,
      sportType: sport.id,
      nameAr: 'المنتخبات والبطولات الدولية',
      nameLatin: 'National Teams & World Events',
      kind: 'folder',
      competitionScope: 'national',
      season: defaultYearSeason,
      logoUrl: crest('INT', '#B45309', '#D4AF37'),
      order: 3,
      rulesConfig: effectiveRules,
    },
    {
      id: countryFolderId,
      parentId: countriesFolderId,
      sportType: sport.id,
      nameAr: resolvedCountry.nameAr,
      nameLatin: resolvedCountry.canonical,
      kind: 'folder',
      country: resolvedCountry.canonical,
      federation: resolvedCountry.federation,
      season: defaultClubSeason,
      logoUrl: makeCountryFlagDataUrl(resolvedCountry.code, resolvedCountry.canonical),
      order: 1,
    },
    ...continentFolders,
    starterLeague,
    starterCup,
  ];

  return { categories, starterLeagueId };
}

/**
 * Organizes existing competitions cleanly by Countries & Continents across sports:
 * - Preserves Football's canonical root folders ('fb-countries', 'fb-continental-clubs', 'fb-international-national')
 *   and nests continental clubs cleanly inside continent folders (أفريقيا / أوروبا / آسيا / أمريكا الجنوبية / أمريكا الشمالية).
 * - Preserves any node with `is_custom_edited === true` where the admin placed it manually.
 * - For non-football team sports or custom sports, automatically creates Countries/Continents folders if needed
 *   for top-level ungrouped leagues/cups that carry country or continent metadata.
 */
export function organizeHierarchiesByCountriesAndContinents(
  cats: CategoryNode[],
  options?: {
    makeCrest?: (code: string, bg: string, accent?: string) => string;
  }
): CategoryNode[] {
  const crest = options?.makeCrest || makeSimpleSvgBadge;
  const result = [...cats];
  const byId = new Map<string, number>();
  result.forEach((c, idx) => byId.set(c.id, idx));

  const ensureFolder = (folder: CategoryNode): string => {
    if (!byId.has(folder.id)) {
      byId.set(folder.id, result.length);
      result.push(folder);
    }
    return folder.id;
  };

  const ensureSportRootFolder = (
    sportType: SportType,
    kindKey: 'countries' | 'continental' | 'international',
    season: string
  ): string => {
    if (sportType === 'football') {
      if (kindKey === 'countries') return 'fb-countries';
      if (kindKey === 'continental') return 'fb-continental-clubs';
      return 'fb-international-national';
    }
    const prefix = sportType.replace(/[^a-zA-Z0-9_-]/g, '');
    const id = `${prefix}-${kindKey}`;
    const meta =
      kindKey === 'countries'
        ? {
            nameAr: 'دوريات وكؤوس الدول',
            nameLatin: 'Countries & Domestic Leagues',
            code: 'NAT',
            bg: '#066839',
            order: 1,
          }
        : kindKey === 'continental'
        ? {
            nameAr: 'بطولات القارات والأندية',
            nameLatin: 'Continents & Continental Clubs',
            code: 'CNT',
            bg: '#1D4ED8',
            order: 2,
          }
        : {
            nameAr: 'المنتخبات والبطولات الدولية',
            nameLatin: 'National Teams & World Events',
            code: 'INT',
            bg: '#B45309',
            order: 3,
          };
    return ensureFolder({
      id,
      parentId: null,
      sportType,
      nameAr: meta.nameAr,
      nameLatin: meta.nameLatin,
      kind: 'folder',
      season,
      ...(kindKey === 'international' ? { competitionScope: 'national' as const } : {}),
      logoUrl: crest(meta.code, meta.bg, '#D4AF37'),
      order: meta.order,
    });
  };

  const ensureSportCountryFolder = (
    sportType: SportType,
    rawCountry: string,
    season: string
  ): string => {
    const clean = rawCountry.trim();
    const cMeta = resolveCountryMeta(clean);
    const canonical = cMeta?.canonical || clean;
    const slug = canonical
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'other';
    const prefix = sportType === 'football' ? 'fb' : sportType.replace(/[^a-zA-Z0-9_-]/g, '');
    const countriesRootId = ensureSportRootFolder(sportType, 'countries', season);
    const folderId = `${prefix}-country-${slug}`;
    const flagLogo = makeCountryFlagDataUrl(cMeta?.code || canonical, canonical);
    if (byId.has(folderId)) {
      const idx = byId.get(folderId)!;
      const existing = result[idx];
      if (
        !existing.is_custom_edited &&
        (!existing.logoUrl ||
          (existing.logoUrl.startsWith('data:image/svg+xml') && !isCountryFlagDataUrl(existing.logoUrl)))
      ) {
        result[idx] = { ...existing, logoUrl: flagLogo };
      }
      return folderId;
    }
    return ensureFolder({
      id: folderId,
      parentId: countriesRootId,
      sportType,
      nameAr: cMeta?.nameAr || clean,
      nameLatin: canonical,
      kind: 'folder',
      country: canonical,
      ...(cMeta?.federation ? { federation: cMeta.federation } : {}),
      season,
      logoUrl: flagLogo,
      order:
        result.filter((c) => c.sportType === sportType && c.parentId === countriesRootId).length +
        1,
    });
  };

  const ensureSportContinentFolder = (
    sportType: SportType,
    continentKey: ContinentKey,
    season: string
  ): string => {
    const meta = CONTINENT_META[continentKey];
    const prefix = sportType === 'football' ? 'fb' : sportType.replace(/[^a-zA-Z0-9_-]/g, '');
    const continentalRootId = ensureSportRootFolder(sportType, 'continental', season);
    const folderId = `${prefix}-continent-${continentKey}`;
    return ensureFolder({
      id: folderId,
      parentId: continentalRootId,
      sportType,
      nameAr: meta.nameAr,
      nameLatin: meta.nameLatin,
      kind: 'folder',
      continent: meta.nameLatin.split(' ')[0],
      federation: meta.federation,
      season,
      logoUrl: crest(meta.shortCode, meta.colorHex, '#D4AF37'),
      order: meta.order,
    });
  };

  // Pre-pass: re-classify any mis-typed Odds API nodes (e.g. rugby/ice hockey/golf saved as football)
  const domesticLeagueRe =
    /(super[ _-]*league|superleague|super[ _-]*lig|bundesliga|premiership|serie[ _-]*[ab]|eredivisie|primeira[ _-]*liga|pro[ _-]*league|superliga|allsvenskan|eliteserien|a-league|j[ _-]*league|liga[ _-]*mx|brasileirao|\bnba\b|\bwnba\b|\bncaab\b|\bwncaab\b|\bnhl\b|\bnfl\b|\bmlb\b|\bnrl\b|league[ _-]*one|league[ _-]*two|championship)/i;
  const cupKeywordRe = /(cup|copa|coppa|coupe|pokal|trophy|shield|كأس)/i;

  for (let i = 0; i < result.length; i += 1) {
    const node = result[i];
    if (node.kind === 'folder' || node.is_custom_edited) continue;
    const rawLabel = `${node.externalIds?.['the-odds-api'] || ''} ${node.nameLatin} ${node.nameAr}`;
    if (node.kind === 'cup' && domesticLeagueRe.test(rawLabel) && !cupKeywordRe.test(rawLabel)) {
      result[i] = {
        ...node,
        kind: 'league',
        competitionFormat: 'league',
      };
    }

    const curr = result[i];
    const oddsKey =
      curr.externalIds?.['the-odds-api'] ||
      (curr.id.startsWith('odds-') ? curr.id.slice(5) : '');

    const localized = localizeOddsCompetitionMeta(oddsKey || curr.id, curr.nameAr, curr.nameLatin);
    const patch: Partial<CategoryNode> = {};
    if (localized) {
      const arLooksRaw =
        !curr.nameAr ||
        isRawOddsSlug(curr.nameAr) ||
        curr.nameAr === oddsKey ||
        curr.nameAr === curr.nameLatin;
      const latLooksRaw = !curr.nameLatin || isRawOddsSlug(curr.nameLatin) || curr.nameLatin === oddsKey;
      if (arLooksRaw && localized.nameAr && curr.nameAr !== localized.nameAr) {
        patch.nameAr = localized.nameAr;
      }
      if (latLooksRaw && localized.nameLatin && curr.nameLatin !== localized.nameLatin) {
        patch.nameLatin = localized.nameLatin;
      }
      if (localized.federation && curr.federation !== localized.federation) {
        patch.federation = localized.federation;
      }
      if (localized.competitionScope && curr.competitionScope !== localized.competitionScope) {
        patch.competitionScope = localized.competitionScope;
      }
      if (localized.competitionFormat && !curr.competitionFormat) {
        patch.competitionFormat = localized.competitionFormat;
      }
      if (localized.country && !curr.country) {
        patch.country = localized.country;
      }
    }

    if (oddsKey) {
      const expectedSport = inferSportTypeFromOddsKey(oddsKey, `${curr.nameLatin} ${curr.nameAr}`);
      const countryHint =
        resolveCountryMeta(curr.country || '') ||
        resolveCountryFromCompetitionKeyOrTitle(oddsKey, curr.nameLatin || curr.nameAr);
      if (expectedSport && expectedSport !== curr.sportType) {
        patch.sportType = expectedSport;
        if (curr.parentId?.startsWith('fb-')) {
          patch.parentId = null;
        }
        if (expectedSport === 'individual') {
          patch.kind = 'individual';
          patch.entity_mode = 'individual';
          patch.competitionScope = 'national';
          patch.promotionCount = 0;
          patch.relegationCount = 0;
          patch.africanCompCount = 0;
          patch.secondaryContinentalCount = 0;
        }
      }
      if (countryHint && !curr.country && !localized?.country) {
        patch.country = countryHint.canonical;
      }
    }
    if (
      /club[ _-]*world[ _-]*cup|كأس العالم للأندية/i.test(
        `${oddsKey} ${curr.nameLatin} ${curr.nameAr}`
      ) &&
      curr.competitionScope !== 'club'
    ) {
      patch.competitionScope = 'club';
      if (curr.parentId === 'fb-international-national') {
        patch.parentId = 'fb-continental-clubs';
      }
    }
    if (Object.keys(patch).length > 0) {
      result[i] = { ...curr, ...patch };
    }
  }

  for (let i = 0; i < result.length; i += 1) {
    const node = result[i];
    if (node.kind === 'folder') {
      if (
        !node.is_custom_edited &&
        (node.country || node.id.includes('-country-') || node.parentId?.endsWith('-countries'))
      ) {
        const cMeta =
          resolveCountryMeta(node.country || '') ||
          resolveCountryMeta(node.nameLatin || '') ||
          resolveCountryMeta(node.nameAr || '');
        if (
          cMeta &&
          (!node.logoUrl ||
            (node.logoUrl.startsWith('data:image/svg+xml') && !isCountryFlagDataUrl(node.logoUrl)))
        ) {
          result[i] = {
            ...node,
            country: cMeta.canonical,
            logoUrl: makeCountryFlagDataUrl(cMeta.code, cMeta.canonical),
          };
        }
      }
      continue;
    }

    // Individual competitions: enforce 0 pro/rel/continental zones & nest child tours under ind-* discipline hubs
    if (node.kind === 'individual' || node.sportType === 'individual') {
      const isBaseHub = node.id.startsWith('ind-');
      let nextParentId = node.parentId;
      if (
        !isBaseHub &&
        !node.is_custom_edited &&
        (!node.parentId || !byId.has(node.parentId) || node.parentId.startsWith('fb-'))
      ) {
        const hub = inferIndividualDisciplineHubMeta(
          node.externalIds?.['the-odds-api'] || node.id,
          `${node.nameLatin} ${node.nameAr}`
        );
        ensureFolder({
          id: hub.id,
          parentId: null,
          sportType: 'individual',
          nameAr: hub.nameAr,
          nameLatin: hub.nameLatin,
          kind: 'individual',
          entity_mode: 'individual',
          promotionCount: 0,
          relegationCount: 0,
          africanCompCount: 0,
          secondaryContinentalCount: 0,
          season: node.season || String(new Date().getFullYear()),
          logoUrl: crest(hub.shortTag, '#1E293B', '#D4AF37'),
          order: hub.order,
        });
        nextParentId = hub.id;
      }
      result[i] = {
        ...node,
        parentId: isBaseHub ? null : nextParentId,
        kind: 'individual',
        entity_mode: 'individual',
        promotionCount: 0,
        relegationCount: 0,
        africanCompCount: 0,
        secondaryContinentalCount: 0,
      };
      continue;
    }

    if (node.is_custom_edited && node.parentId && byId.has(node.parentId)) continue;

    // Preserve multi-group branch parents, regional associations, Algeria 48 wilaya sub-folders, and qualifiers folders
    if (
      node.parentId &&
      byId.has(node.parentId) &&
      (node.parentId === 'dz-ligue-2' ||
        node.parentId === 'dz-women-ligue-2' ||
        node.parentId === 'dz-inter-regions' ||
        node.parentId === 'dz-regional-leagues-folder' ||
        /^dz-lrf-[a-z-]+$/.test(node.parentId) ||
        node.parentId === 'dz-bball-dn1-men' ||
        node.parentId === 'odds-soccer_argentina_primera_division' ||
        node.parentId === 'odds-soccer_usa_mls' ||
        node.parentId === 'lby-premier-league' ||
        node.parentId === 'dz-wilayas-folder' ||
        /^dz-wilaya-\d{2}$/.test(node.parentId) ||
        node.parentId.endsWith('-qualifiers'))
    ) {
      continue;
    }

    const prefix =
      node.sportType === 'football'
        ? 'fb'
        : node.sportType.replace(/[^a-zA-Z0-9_-]/g, '');
    const season = node.season || '2025/2026';
    const rawName = `${node.externalIds?.['the-odds-api'] || ''} ${node.nameLatin} ${node.nameAr}`.toLowerCase();
    const isUnderContinentalRoot =
      node.parentId === 'fb-continental-clubs' ||
      node.parentId === `${prefix}-continental`;
    const isUnderAnyContinentFolder = Boolean(
      isUnderContinentalRoot || (node.parentId && node.parentId.includes('-continent-'))
    );
    const isOrphaned = !node.parentId || !byId.has(node.parentId);

    const countryMeta =
      resolveCountryMeta(node.country || '') ||
      resolveCountryFromCompetitionKeyOrTitle(
        node.externalIds?.['the-odds-api'] || node.id,
        node.nameLatin || node.nameAr
      );

    // Move mis-placed domestic or national-team events (including CONCACAF Gold Cup wrongly placed in CAF) to their true folder
    const isNationalTeamsEvent =
      !/club[ _-]*world[ _-]*cup|كأس العالم للأندية/i.test(rawName) &&
      (node.competitionScope === 'national' ||
        /world_cup|world cup|fifa_world|european_championship|nations_league|africa_cup|afcon|copa_america|gold_cup|gold cup|asian_cup|asian cup|six_nations|six nations|rugby championship|fiba world|olympic|afrobasket|eurobasket|كأس العالم|أمم أوروبا|أمم أفريقيا|الذهبية|المنتخبات/.test(
          rawName
        ));

    if (isNationalTeamsEvent && (isOrphaned || isUnderAnyContinentFolder)) {
      const intlId = ensureSportRootFolder(node.sportType, 'international', season);
      const inferredContinent = inferContinentKeyFromNode(node);
      result[i] = {
        ...node,
        parentId: intlId,
        competitionScope: 'national',
        ...(inferredContinent ? { federation: CONTINENT_META[inferredContinent].federation } : {}),
      };
      continue;
    }

    if (countryMeta && (isOrphaned || isUnderAnyContinentFolder)) {
      const cFolderId = ensureSportCountryFolder(node.sportType, countryMeta.canonical, season);
      result[i] = {
        ...node,
        parentId: cFolderId,
        country: countryMeta.canonical,
        federation: node.federation || countryMeta.federation,
      };
      continue;
    }

    if (isUnderAnyContinentFolder || isOrphaned) {
      const continentKey = inferContinentKeyFromNode(node);
      if (continentKey) {
        const subFolderId = ensureSportContinentFolder(node.sportType, continentKey, season);
        const correctFed = CONTINENT_META[continentKey].federation;
        if (node.parentId !== subFolderId || node.federation !== correctFed) {
          result[i] = {
            ...node,
            parentId: subFolderId,
            continent: CONTINENT_META[continentKey].nameLatin.split(' ')[0],
            federation: correctFed,
          };
        }
      } else if (isOrphaned && node.sportType !== 'football') {
        const contRootId = ensureSportRootFolder(node.sportType, 'continental', season);
        result[i] = { ...node, parentId: contRootId };
      }
      continue;
    }
  }

  return result;
}
