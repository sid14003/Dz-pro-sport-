import {
  AthleteItem,
  CategoryKind,
  CategoryNode,
  MatchItem,
  MatchStats,
  MatchStatus,
  SportType,
  StandingManualAdjustment,
  Team,
  TeamHonorItem,
  TopScorerItem,
} from '../types/dzsport';
import { getCategoryBreadcrumb, normalizeArabicText } from './standingsEngine';
import { compactAndClassifyCatalog } from './catalogOptimizer';
import { makeCrestDataUrl } from '../data/seedCatalog';
import {
  areTeamCountriesCompatible,
  inferNodeCountryAndFederation,
  resolveCountryMeta,
} from './countryFlags';
import {
  inferAccurateGender,
  resolveClubHistoricalHonors,
  resolveCompetitionIntelligence,
} from './competitionIntelligence';

export interface DetectedLogoPreview {
  imageIndex: number;
  matchedTeamId?: string;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  primaryColorHex?: string;
  accentColorHex?: string;
  box2d?: [number, number, number, number];
  croppedLogoUrl?: string;
}

export interface AiCategoryToCreate {
  tempId?: string;
  parentNodeId?: string;
  parentCategoryHint?: string;
  sportType?: SportType;
  kind?: CategoryKind;
  competitionFormat?: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
  gender?: 'men' | 'women';
  nameAr: string;
  nameLatin?: string;
  teamCount?: number;
  promotionCount?: number;
  relegationCount?: number;
}

export interface AiTeamToMove {
  teamId?: string;
  nameAr: string;
  nameLatin?: string;
  fromNodeId?: string;
  fromCategoryHint?: string;
  toNodeId?: string;
  toCategoryHint?: string;
}

export interface AiTeamToCreate {
  teamId?: string;
  targetNodeId?: string;
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  primaryColorHex?: string;
  accentColorHex?: string;
  logoUrl?: string;
  country?: string;
  gender?: 'men' | 'women';
  coachName?: string;
  foundedYear?: number;
  stadiumAr?: string;
  stadiumLatin?: string;
  stadiumCity?: string;
  titlesCount?: number;
  honors?: string[];
}

export interface AiMatchToApply {
  round?: string;
  groupLabel?: string;
  date?: string;
  time?: string;
  venueName?: string;
  venueCity?: string;
  referee?: string;
  homeCode?: string;
  awayCode?: string;
  homeNameAr: string;
  homeNameLatin: string;
  awayNameAr: string;
  awayNameLatin: string;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
  postponedReason?: string;
  formationHome?: string;
  formationAway?: string;
  lineupHome?: string[];
  lineupAway?: string[];
  stats?: MatchStats;
}

export interface AiCategoryLogoUpdate {
  nodeId?: string;
  categoryHint?: string;
  nameAr: string;
  nameLatin?: string;
  imageIndex?: number;
  box2d?: [number, number, number, number];
  logoUrl?: string;
  croppedLogoUrl?: string;
}

export interface AiStadiumUpdate {
  teamId?: string;
  teamNameAr: string;
  teamNameLatin?: string;
  stadiumAr: string;
  stadiumLatin?: string;
  stadiumCity?: string;
  stadiumCapacity?: number;
}

export interface AiTeamCalendarNumber {
  teamId?: string;
  teamNameAr: string;
  teamNameLatin?: string;
  calendarNumber: string;
}

export interface AiReturnRoundsRequest {
  fromRoundStart?: number;
  fromRoundEnd?: number;
  toRoundStart?: number;
}

export interface AiPreviewResult {
  replyAr?: string;
  extractedText?: string;
  summaryAr?: string;
  targetNodeId?: string;
  replaceGroupTeams?: boolean;
  generateReturnRounds?: AiReturnRoundsRequest;
  categoriesToCreate?: AiCategoryToCreate[];
  categoryLogosToUpdate?: AiCategoryLogoUpdate[];
  teamsToMove?: AiTeamToMove[];
  detectedLogos?: DetectedLogoPreview[];
  teamsToCreate?: AiTeamToCreate[];
  stadiumsToUpdate?: AiStadiumUpdate[];
  teamCalendarNumbers?: AiTeamCalendarNumber[];
  matches?: AiMatchToApply[];
  athletes?: {
    fullNameAr: string;
    fullNameLatin: string;
    age: number;
    specialtyAr: string;
    specialtyLatin: string;
    gender: string;
    countryCode: string;
    gold: number;
    silver: number;
    bronze: number;
    rankPoints: number;
  }[];
  standingsTable?: {
    rank?: number;
    teamNameAr: string;
    teamNameLatin?: string;
    played?: number;
    won?: number;
    drawn?: number;
    lost?: number;
    goalsFor?: number;
    goalsAgainst?: number;
    diff?: number;
    points?: number;
  }[];
  topScorers?: {
    playerNameAr: string;
    playerNameLatin?: string;
    teamNameAr?: string;
    teamNameLatin?: string;
    goals: number;
    assists?: number;
  }[];
  sourcesUsed?: {
    url: string;
    title: string;
    method: 'html_fetch' | 'gemini_url_context';
  }[];
}

export function cleanTeamDisplayName(raw: string): string {
  return (raw || '').replace(/^\s*\d+\s*[-.)\]]*\s+/, '').trim();
}

export function findFuzzyExistingTeam(
  nameAr: string,
  nameLatin: string,
  matchedTeamId?: string,
  pool: Team[] = [],
  sportType?: SportType,
  preferredNodeId?: string,
  options?: { country?: string; categories?: CategoryNode[] }
): Team | undefined {
  const basePool = sportType ? pool.filter((t) => t.sportType === sportType) : pool;
  if (matchedTeamId) {
    const byId = basePool.find((t) => t.id === matchedTeamId);
    if (byId) return byId;
  }

  const cats = options?.categories || [];
  const explicitCountry = resolveCountryMeta(options?.country)?.canonical;
  const targetStub = {
    nameAr,
    nameLatin,
    country: explicitCountry,
    nodeIds: preferredNodeId ? [preferredNodeId] : [],
  };
  const hasCountryOrFedConstraint = Boolean(explicitCountry || preferredNodeId);
  const compatiblePool = hasCountryOrFedConstraint
    ? basePool.filter((t) => areTeamCountriesCompatible(t, targetStub, cats))
    : basePool;

  const orderedPool = preferredNodeId
    ? [
        ...compatiblePool.filter((t) => t.nodeIds.includes(preferredNodeId)),
        ...compatiblePool.filter((t) => !t.nodeIds.includes(preferredNodeId)),
      ]
    : compatiblePool;

  const cleanAr = normalizeArabicText(cleanTeamDisplayName(nameAr));
  const cleanLatin = (nameLatin || '').trim().toLowerCase();

  // Tier 1: Exact normalized Arabic or exact Latin name match
  const exact = orderedPool.find((t) => {
    const tAr = normalizeArabicText(t.nameAr);
    if (cleanAr && tAr === cleanAr) return true;
    if (cleanLatin && t.nameLatin.trim().toLowerCase() === cleanLatin) return true;
    return false;
  });
  if (exact) return exact;

  // Tier 2: Safe whole-word token inclusion (avoids collisions like "نادي 1" vs "نادي 10" or "فريق أ" vs "فريق ب")
  const cleanTokens = cleanAr.split(' ').filter(Boolean);
  if (cleanAr.length >= 6 && cleanTokens.length >= 2) {
    const cleanSet = new Set(cleanTokens);
    return orderedPool.find((t) => {
      const tAr = normalizeArabicText(t.nameAr);
      const tTokens = tAr.split(' ').filter(Boolean);
      if (tTokens.length < 2) return false;
      const tSet = new Set(tTokens);
      const shorter = cleanTokens.length <= tTokens.length ? cleanTokens : tTokens;
      const longer = cleanTokens.length <= tTokens.length ? tTokens : cleanTokens;
      const longerSet = cleanTokens.length <= tTokens.length ? tSet : cleanSet;
      const shorterSet = cleanTokens.length <= tTokens.length ? cleanSet : tSet;
      if (longer.length - shorter.length > 1) return false;
      if (!shorter.every((tok) => longerSet.has(tok))) return false;
      const extraTokens = longer.filter((tok) => !shorterSet.has(tok));
      if (extraTokens.some((tok) => tok.length <= 2 || /^\d+$/.test(tok) || /^u\d+/i.test(tok))) {
        return false;
      }
      return true;
    });
  }
  return undefined;
}

export function resolveCategoryByHint(
  hint: string | undefined,
  categories: CategoryNode[],
  sportType?: SportType
): CategoryNode | undefined {
  const cleanHint = normalizeArabicText(hint || '');
  if (!cleanHint) return undefined;

  const scoped = sportType ? categories.filter((c) => c.sportType === sportType) : categories;
  const pool = scoped.length > 0 ? scoped : categories;

  // 1. Exact breadcrumb or node name match
  const exact = pool.find((c) => {
    const bread = normalizeArabicText(getCategoryBreadcrumb(c.id, categories, 'ar'));
    const nameN = normalizeArabicText(c.nameAr);
    const latN = c.nameLatin.trim().toLowerCase();
    return bread === cleanHint || nameN === cleanHint || latN === (hint || '').trim().toLowerCase();
  });
  if (exact) return exact;

  // 2. Token score matching against breadcrumb
  const tokens = cleanHint
    .split(/[\s/>›،,-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !['في', 'ل', 'من', 'الى', 'على', 'قسم', 'قسمين'].includes(t));

  let best: CategoryNode | undefined;
  let bestScore = 0;

  for (const c of pool) {
    const bread = normalizeArabicText(getCategoryBreadcrumb(c.id, categories, 'ar'));
    const latBread = getCategoryBreadcrumb(c.id, categories, 'fr').toLowerCase();
    let score = 0;
    for (const tk of tokens) {
      if (bread.includes(tk) || latBread.includes(tk)) {
        score += tk.length >= 4 ? 3 : 1;
      }
    }
    const nodeNameNorm = normalizeArabicText(c.nameAr);
    if (cleanHint.includes(nodeNameNorm) && nodeNameNorm.length >= 4) {
      score += 4;
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return bestScore >= 3 ? best : undefined;
}

const isInternationalNodeId = (id: string): boolean =>
  id.includes('-caf-') ||
  id.includes('-uefa-') ||
  id.includes('-arab-') ||
  id.includes('-world') ||
  id.includes('-nat-') ||
  id.includes('-euro');

const normalizeRoundKey = (round?: string): string => {
  const norm = normalizeArabicText(round || '');
  const nums = norm.match(/\d+/g);
  if (nums && nums.length > 0) return `r:${nums.join('-')}`;
  return norm;
};

export function extractRoundNumber(round?: string): number | null {
  const m = (round || '').match(/\d+/);
  if (!m) return null;
  const num = Number(m[0]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function normalizeCalendarCode(raw?: string): string {
  return (raw || '')
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function findTeamByCalendarCode(
  rawCode: string | undefined,
  pool: Team[],
  nodeId?: string,
  sportType?: SportType
): Team | undefined {
  const code = normalizeCalendarCode(rawCode);
  if (!code) return undefined;
  const scoped = sportType ? pool.filter((t) => t.sportType === sportType) : pool;

  // 1. Exact match in the target nodeId's calendarNumbers
  if (nodeId) {
    const inNode = scoped.find(
      (t) =>
        t.nodeIds.includes(nodeId) &&
        normalizeCalendarCode(t.calendarNumbers?.[nodeId]) === code
    );
    if (inNode) return inNode;

    const anyNodeMatchForCode = scoped.find(
      (t) => normalizeCalendarCode(t.calendarNumbers?.[nodeId]) === code
    );
    if (anyNodeMatchForCode) return anyNodeMatchForCode;
  }

  // 2. Fallback: match across any group's calendarNumbers on teams in that sport
  return scoped.find((t) =>
    Object.values(t.calendarNumbers || {}).some((val) => normalizeCalendarCode(val) === code)
  );
}

export interface ApplyAiCatalogInput {
  result: AiPreviewResult;
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes: AthleteItem[];
  adjustments: StandingManualAdjustment[];
  topScorers?: TopScorerItem[];
  fallbackNodeId?: string;
  syncStandingsFlag?: boolean;
  replaceGroupTeamsOverride?: boolean;
}

export interface ApplyAiCatalogOutput {
  nextCategories: CategoryNode[];
  categoriesChanged: boolean;
  nextTeams: Team[];
  teamsChanged: boolean;
  nextMatches: MatchItem[];
  modifiedMatches: MatchItem[];
  nextAthletes: AthleteItem[];
  athletesChanged: boolean;
  nextAdjustments: StandingManualAdjustment[];
  adjustmentsChanged: boolean;
  nextTopScorers: TopScorerItem[];
  topScorersChanged: boolean;
  effectiveTargetNodeId: string;
  summaryMsg: string;
  stats: {
    addedCategoriesCount: number;
    updatedCompetitionLogosCount: number;
    movedTeamsCount: number;
    addedTeamsCount: number;
    removedTeamsFromGroupCount: number;
    updatedLogoCount: number;
    updatedStadiumsCount: number;
    matchesCount: number;
    lineupStatsUpdatedCount: number;
    syncedStandingsCount: number;
    syncedScorersCount: number;
    addedAthletesCount: number;
  };
}

export function applyAiResultToCatalog({
  result,
  categories,
  teams,
  matches,
  athletes,
  adjustments,
  topScorers = [],
  fallbackNodeId,
  syncStandingsFlag = true,
  replaceGroupTeamsOverride,
}: ApplyAiCatalogInput): ApplyAiCatalogOutput {
  let workingCategories = [...categories];
  let categoriesChanged = false;
  let addedCategoriesCount = 0;
  const tempIdMap = new Map<string, string>();
  const createdCategoryNames: string[] = [];
  const createdPlayableIds: string[] = [];

  // 1. Create requested divisions / groups / folders FIRST
  if (Array.isArray(result.categoriesToCreate) && result.categoriesToCreate.length > 0) {
    result.categoriesToCreate.forEach((catReq, idx) => {
      const cleanAr = (catReq.nameAr || '').trim();
      const cleanLatin = (catReq.nameLatin || cleanAr).trim();
      if (!cleanAr) return;

      const requestedSport: SportType =
        catReq.sportType ||
        workingCategories.find((c) => c.id === fallbackNodeId)?.sportType ||
        'football';

      let resolvedParentId: string | null = null;
      if (catReq.parentNodeId) {
        if (tempIdMap.has(catReq.parentNodeId)) {
          resolvedParentId = tempIdMap.get(catReq.parentNodeId)!;
        } else if (workingCategories.some((c) => c.id === catReq.parentNodeId)) {
          resolvedParentId = catReq.parentNodeId;
        }
      }
      if (!resolvedParentId && catReq.parentCategoryHint) {
        const hintNode = resolveCategoryByHint(
          catReq.parentCategoryHint,
          workingCategories,
          requestedSport
        );
        if (hintNode) resolvedParentId = hintNode.id;
      }

      const parentNode = resolvedParentId
        ? workingCategories.find((c) => c.id === resolvedParentId)
        : undefined;
      const effectiveSport: SportType = parentNode?.sportType || requestedSport;

      // Avoid duplicating an existing sibling with the exact same Arabic name
      const cleanArNorm = normalizeArabicText(cleanAr);
      const duplicateSibling = workingCategories.find(
        (c) =>
          c.sportType === effectiveSport &&
          c.parentId === resolvedParentId &&
          normalizeArabicText(c.nameAr) === cleanArNorm
      );
      if (duplicateSibling) {
        if (catReq.tempId) tempIdMap.set(catReq.tempId, duplicateSibling.id);
        if (duplicateSibling.kind !== 'folder') createdPlayableIds.push(duplicateSibling.id);
        return;
      }

      // Promote non-folder parent (e.g. "الجهوي الثاني") into a folder so children appear cleanly inside it
      if (resolvedParentId && parentNode && parentNode.kind !== 'folder') {
        workingCategories = workingCategories.map((c) =>
          c.id === resolvedParentId ? { ...c, kind: 'folder' as CategoryKind } : c
        );
        categoriesChanged = true;
      }

      const intel = resolveCompetitionIntelligence({
        sportType: effectiveSport,
        kind:
          catReq.kind === 'folder' || catReq.kind === 'cup' || catReq.kind === 'league'
            ? catReq.kind
            : parentNode?.kind === 'cup'
            ? 'cup'
            : 'league',
        nameAr: cleanAr,
        nameLatin: cleanLatin,
        country: parentNode?.country,
        teamCount: catReq.teamCount,
        gender: catReq.gender || parentNode?.gender || parentNode?.genderCategory,
      });

      const kind: CategoryKind =
        catReq.kind === 'folder'
          ? 'folder'
          : catReq.kind === 'cup' || catReq.kind === 'league'
          ? catReq.kind
          : intel.kind;

      const seasonStr = parentNode?.season || '2026/2027';
      const existingSiblingsCount = workingCategories.filter(
        (c) => c.sportType === effectiveSport && c.parentId === resolvedParentId
      ).length;

      const looksTopDiv = cleanArNorm.includes('القسم الاول') && !cleanArNorm.includes('الجهوي');
      const teamCount =
        kind !== 'folder'
          ? typeof catReq.teamCount === 'number' && catReq.teamCount > 0
            ? catReq.teamCount
            : intel.teamCount || parentNode?.teamCount || 16
          : undefined;
      const promotionCount =
        kind === 'league' && !looksTopDiv
          ? typeof catReq.promotionCount === 'number'
            ? catReq.promotionCount
            : intel.promotionCount ?? parentNode?.promotionCount ?? 1
          : undefined;
      const africanCompCount =
        kind === 'league'
          ? intel.africanCompCount ?? (looksTopDiv ? 3 : undefined)
          : undefined;
      const relegationCount =
        kind === 'league'
          ? typeof catReq.relegationCount === 'number'
            ? catReq.relegationCount
            : intel.relegationCount ?? parentNode?.relegationCount ?? 2
          : undefined;
      const resolvedGender = catReq.gender || intel.gender;
      const resolvedFormat =
        kind === 'folder'
          ? undefined
          : catReq.competitionFormat || intel.competitionFormat || (kind === 'cup' ? 'cup' : 'league');

      const newNode: CategoryNode = {
        id: `node-ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        parentId: resolvedParentId,
        sportType: effectiveSport,
        nameAr: cleanAr,
        nameLatin: cleanLatin,
        kind,
        ...(resolvedFormat ? { competitionFormat: resolvedFormat } : {}),
        ...(intel.competitionScope ? { competitionScope: intel.competitionScope } : {}),
        ...(kind !== 'folder' ? { gender: resolvedGender, genderCategory: resolvedGender } : {}),
        ...(intel.country ? { country: intel.country } : parentNode?.country ? { country: parentNode.country } : {}),
        season: seasonStr,
        order: existingSiblingsCount + 1,
        teamCount,
        promotionCount,
        africanCompCount,
        relegationCount,
        ...(intel.continentalZonePreset && intel.continentalZonePreset !== 'none'
          ? { continentalZonePreset: intel.continentalZonePreset }
          : {}),
        ...(intel.continentalLabelAr ? { continentalLabelAr: intel.continentalLabelAr } : {}),
        ...(intel.continentalLabelLatin ? { continentalLabelLatin: intel.continentalLabelLatin } : {}),
        ...(intel.secondaryContinentalPreset && intel.secondaryContinentalPreset !== 'none'
          ? { secondaryContinentalPreset: intel.secondaryContinentalPreset }
          : {}),
        ...(intel.secondaryContinentalLabelAr
          ? { secondaryContinentalLabelAr: intel.secondaryContinentalLabelAr }
          : {}),
        ...(intel.secondaryContinentalLabelLatin
          ? { secondaryContinentalLabelLatin: intel.secondaryContinentalLabelLatin }
          : {}),
        ...(typeof intel.secondaryContinentalCount === 'number'
          ? { secondaryContinentalCount: intel.secondaryContinentalCount }
          : {}),
        seasonZones:
          kind === 'league'
            ? {
                [seasonStr]: {
                  teamCount,
                  promotionCount,
                  africanCompCount,
                  relegationCount,
                },
              }
            : undefined,
      };

      workingCategories = [...workingCategories, newNode];
      categoriesChanged = true;
      addedCategoriesCount++;
      createdCategoryNames.push(cleanAr);
      if (catReq.tempId) tempIdMap.set(catReq.tempId, newNode.id);
      if (kind !== 'folder') createdPlayableIds.push(newNode.id);
    });
  }

  // 1b. Update competition/division logos (categoryLogosToUpdate)
  let updatedCompetitionLogosCount = 0;
  if (Array.isArray(result.categoryLogosToUpdate) && result.categoryLogosToUpdate.length > 0) {
    result.categoryLogosToUpdate.forEach((catLogo) => {
      const nextUrl = (catLogo.croppedLogoUrl || catLogo.logoUrl || '').trim();
      if (!nextUrl) return;
      let targetCat: CategoryNode | undefined;
      if (catLogo.nodeId) {
        const mappedId = tempIdMap.get(catLogo.nodeId) || catLogo.nodeId;
        targetCat = workingCategories.find((c) => c.id === mappedId);
      }
      if (!targetCat && (catLogo.categoryHint || catLogo.nameAr)) {
        targetCat = resolveCategoryByHint(
          catLogo.categoryHint || catLogo.nameAr,
          workingCategories,
          workingCategories.find((c) => c.id === fallbackNodeId)?.sportType
        );
      }
      if (!targetCat && fallbackNodeId) {
        targetCat = workingCategories.find((c) => c.id === fallbackNodeId);
      }
      if (targetCat && targetCat.logoUrl !== nextUrl) {
        workingCategories = workingCategories.map((c) =>
          c.id === targetCat!.id ? { ...c, logoUrl: nextUrl } : c
        );
        categoriesChanged = true;
        updatedCompetitionLogosCount++;
      }
    });
  }

  // Resolve effective target node ID (mapping tempIds if newly created)
  let resolvedNodeId = fallbackNodeId;
  if (result.targetNodeId) {
    if (tempIdMap.has(result.targetNodeId)) {
      resolvedNodeId = tempIdMap.get(result.targetNodeId)!;
    } else if (workingCategories.some((c) => c.id === result.targetNodeId)) {
      resolvedNodeId = result.targetNodeId;
    }
  }
  if (!workingCategories.some((c) => c.id === resolvedNodeId) && createdPlayableIds.length > 0) {
    resolvedNodeId = createdPlayableIds[0];
  } else if (
    createdPlayableIds.length > 0 &&
    !result.targetNodeId &&
    workingCategories.find((c) => c.id === resolvedNodeId)?.kind === 'folder'
  ) {
    resolvedNodeId = createdPlayableIds[0];
  }

  const node = workingCategories.find((c) => c.id === resolvedNodeId);
  let workingTeams = [...teams];
  let teamsChanged = false;
  let updatedLogoCount = 0;
  let updatedStadiumsCount = 0;
  let addedTeamsCount = 0;
  let movedTeamsCount = 0;
  let removedTeamsFromGroupCount = 0;
  const touchedNames: string[] = [];
  const keptTeamIdsInTarget = new Set<string>();

  const findOrAddTeam = (
    nameAr: string,
    nameLatin: string,
    meta?: {
      matchedTeamId?: string;
      targetNodeId?: string;
      shortCode?: string;
      primaryColorHex?: string;
      accentColorHex?: string;
      logoUrl?: string;
      country?: string;
      gender?: 'men' | 'women';
      coachName?: string;
      foundedYear?: number;
      stadiumAr?: string;
      stadiumLatin?: string;
      stadiumCity?: string;
      titlesCount?: number;
      honors?: string[];
    }
  ): Team => {
    const cleanAr = cleanTeamDisplayName(nameAr);
    const cleanLatin = (nameLatin || '').trim();
    const targetId =
      (meta?.targetNodeId &&
        (tempIdMap.get(meta.targetNodeId) ||
          (workingCategories.some((c) => c.id === meta.targetNodeId) ? meta.targetNodeId : ''))) ||
      node?.id ||
      '';
    const targetNode = workingCategories.find((c) => c.id === targetId) || node;
    const sport = targetNode?.sportType || 'football';

    const inferredCountry =
      resolveCountryMeta(meta?.country)?.canonical ||
      (targetNode
        ? inferNodeCountryAndFederation(targetNode.id, workingCategories).country?.canonical
        : undefined);
    const resolvedGender: 'men' | 'women' =
      meta?.gender === 'women' || meta?.gender === 'men'
        ? meta.gender
        : targetNode
        ? inferAccurateGender({
            id: targetNode.id,
            nameAr: `${cleanAr} ${targetNode.nameAr}`,
            nameLatin: `${cleanLatin} ${targetNode.nameLatin}`,
            gender: targetNode.gender,
            genderCategory: targetNode.genderCategory,
          })
        : 'men';
    const hist = resolveClubHistoricalHonors(cleanLatin || cleanAr, sport);
    const cleanHonors: TeamHonorItem[] | undefined = Array.isArray(meta?.honors)
      ? meta!.honors
          .map((h) => h.trim())
          .filter(Boolean)
          .map((title) => ({
            titleAr: title,
            titleLatin: title,
            count: 1,
            years: [],
          }))
      : undefined;

    const found = findFuzzyExistingTeam(
      cleanAr,
      cleanLatin,
      meta?.matchedTeamId,
      workingTeams,
      sport,
      targetNode?.id,
      { country: inferredCountry, categories: workingCategories }
    );
    if (found) {
      let updated = { ...found };
      let mutated = false;
      if (inferredCountry && !resolveCountryMeta(updated.country)) {
        updated.country = inferredCountry;
        updated.countryName = inferredCountry;
        mutated = true;
      }
      if (!updated.gender) {
        updated.gender = resolvedGender;
        mutated = true;
      }
      if (meta?.coachName?.trim() && !updated.coachName) {
        updated.coachName = meta.coachName.trim();
        mutated = true;
      }
      if (typeof meta?.foundedYear === 'number' && meta.foundedYear > 1800 && !updated.foundedYear) {
        updated.foundedYear = meta.foundedYear;
        mutated = true;
      }
      if (meta?.stadiumAr?.trim() && !updated.stadiumAr) {
        updated.stadiumAr = meta.stadiumAr.trim();
        updated.stadiumNameAr = updated.stadiumNameAr || meta.stadiumAr.trim();
        mutated = true;
      }
      if (meta?.stadiumLatin?.trim() && !updated.stadiumLatin) {
        updated.stadiumLatin = meta.stadiumLatin.trim();
        updated.stadiumNameLatin = updated.stadiumNameLatin || meta.stadiumLatin.trim();
        mutated = true;
      }
      if (meta?.stadiumCity?.trim() && !updated.stadiumCity) {
        updated.stadiumCity = meta.stadiumCity.trim();
        mutated = true;
      }
      let nextHonors: TeamHonorItem[] | undefined = updated.honors;
      if (cleanHonors && cleanHonors.length > 0) {
        const mergedHonors = [...(updated.honors || [])];
        for (const ch of cleanHonors) {
          if (
            !mergedHonors.some(
              (eh) =>
                eh.titleAr.toLowerCase() === ch.titleAr.toLowerCase() ||
                eh.titleLatin.toLowerCase() === ch.titleLatin.toLowerCase()
            )
          ) {
            mergedHonors.push(ch);
          }
        }
        nextHonors = mergedHonors;
      } else if ((!updated.honors || updated.honors.length === 0) && hist?.honors) {
        nextHonors = hist.honors;
      }
      const nextTitles =
        typeof meta?.titlesCount === 'number' && meta.titlesCount > (updated.titlesCount || 0)
          ? meta.titlesCount
          : typeof updated.titlesCount === 'number' && updated.titlesCount > 0
          ? updated.titlesCount
          : hist?.titlesCount ?? (nextHonors ? nextHonors.reduce((acc, h) => acc + (h.count || 1), 0) : undefined);
      if (nextHonors && nextHonors !== updated.honors) {
        updated.honors = nextHonors;
        mutated = true;
      }
      if (typeof nextTitles === 'number' && nextTitles !== updated.titlesCount) {
        updated.titlesCount = nextTitles;
        mutated = true;
      }
      if (targetNode) {
        if (targetNode.id === node?.id) keptTeamIdsInTarget.add(updated.id);
        if (!updated.nodeIds.includes(targetNode.id)) {
          updated.nodeIds = [...updated.nodeIds, targetNode.id];
          addedTeamsCount++;
          mutated = true;
        }
      }
      if (meta?.logoUrl && meta.logoUrl !== updated.logoUrl) {
        updated.logoUrl = meta.logoUrl;
        updatedLogoCount++;
        mutated = true;
      }
      if (mutated) {
        workingTeams = workingTeams.map((t) => (t.id === found.id ? updated : t));
        teamsChanged = true;
      }
      touchedNames.push(updated.nameAr);
      return updated;
    }

    const code =
      (meta?.shortCode || cleanLatin || 'DZ')
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase() || 'DZ';
    const primaryColor = meta?.primaryColorHex || '#066839';
    const accentColor = meta?.accentColorHex || '#D4AF37';
    const generatedCrest = meta?.logoUrl || makeCrestDataUrl(code, primaryColor, accentColor);

    const initHonors = cleanHonors && cleanHonors.length > 0 ? cleanHonors : hist?.honors;
    const initTitles =
      typeof meta?.titlesCount === 'number'
        ? meta.titlesCount
        : hist?.titlesCount ?? (initHonors ? initHonors.length : undefined);

    const created: Team = {
      id: `tm-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nameAr: cleanAr || cleanLatin,
      nameLatin: cleanLatin || cleanAr,
      shortCode: code.slice(0, 3),
      colorHex: primaryColor,
      logoUrl: generatedCrest,
      sportType: sport,
      gender: resolvedGender,
      nodeIds: targetNode ? [targetNode.id] : [],
      ...(inferredCountry ? { country: inferredCountry, countryName: inferredCountry } : {}),
      ...(meta?.coachName?.trim() ? { coachName: meta.coachName.trim() } : {}),
      ...(typeof meta?.foundedYear === 'number' && meta.foundedYear > 1800
        ? { foundedYear: meta.foundedYear }
        : {}),
      ...(meta?.stadiumAr?.trim()
        ? { stadiumAr: meta.stadiumAr.trim(), stadiumNameAr: meta.stadiumAr.trim() }
        : {}),
      ...(meta?.stadiumLatin?.trim()
        ? { stadiumLatin: meta.stadiumLatin.trim(), stadiumNameLatin: meta.stadiumLatin.trim() }
        : {}),
      ...(meta?.stadiumCity?.trim() ? { stadiumCity: meta.stadiumCity.trim() } : {}),
      ...(initHonors ? { honors: initHonors } : {}),
      ...(typeof initTitles === 'number' ? { titlesCount: initTitles } : {}),
    };
    workingTeams = [...workingTeams, created];
    teamsChanged = true;
    addedTeamsCount++;
    if (targetNode && targetNode.id === node?.id) {
      keptTeamIdsInTarget.add(created.id);
    }
    if (meta?.logoUrl) updatedLogoCount++;
    touchedNames.push(created.nameAr);
    return created;
  };

  // 2. Move teams between groups (teamsToMove)
  if (Array.isArray(result.teamsToMove) && result.teamsToMove.length > 0) {
    result.teamsToMove.forEach((mv) => {
      const cleanAr = cleanTeamDisplayName(mv.nameAr);
      const cleanLatin = (mv.nameLatin || cleanAr).trim();
      if (!cleanAr && !mv.teamId) return;

      let destNode: CategoryNode | undefined;
      if (mv.toNodeId) {
        const mappedId = tempIdMap.get(mv.toNodeId) || mv.toNodeId;
        destNode = workingCategories.find((c) => c.id === mappedId);
      }
      if (!destNode && mv.toCategoryHint) {
        destNode = resolveCategoryByHint(mv.toCategoryHint, workingCategories, node?.sportType);
      }
      if (!destNode) destNode = node;
      if (!destNode) return;

      let fromNode: CategoryNode | undefined;
      if (mv.fromNodeId) {
        const mappedFrom = tempIdMap.get(mv.fromNodeId) || mv.fromNodeId;
        fromNode = workingCategories.find((c) => c.id === mappedFrom);
      }
      if (!fromNode && mv.fromCategoryHint) {
        fromNode = resolveCategoryByHint(
          mv.fromCategoryHint,
          workingCategories,
          destNode.sportType
        );
      }

      const existing = findFuzzyExistingTeam(
        cleanAr,
        cleanLatin,
        mv.teamId,
        workingTeams,
        destNode.sportType,
        fromNode?.id
      );

      if (existing) {
        let nextNodeIds = [...existing.nodeIds];
        if (fromNode) {
          nextNodeIds = nextNodeIds.filter((nid) => nid !== fromNode!.id);
        } else if (fallbackNodeId && fallbackNodeId !== destNode.id && nextNodeIds.includes(fallbackNodeId)) {
          nextNodeIds = nextNodeIds.filter((nid) => nid !== fallbackNodeId);
        } else {
          // Detach sibling or domestic division nodeIds matching destNode kind
          nextNodeIds = nextNodeIds.filter((nid) => {
            if (nid === destNode!.id) return true;
            const c = workingCategories.find((cat) => cat.id === nid);
            if (!c) return true;
            if (c.sportType !== destNode!.sportType || c.kind !== destNode!.kind) return true;
            if (c.parentId && destNode!.parentId && c.parentId === destNode!.parentId) return false;
            if (!isInternationalNodeId(c.id) && !isInternationalNodeId(destNode!.id)) return false;
            return true;
          });
        }
        if (!nextNodeIds.includes(destNode.id)) {
          nextNodeIds.push(destNode.id);
        }
        workingTeams = workingTeams.map((t) =>
          t.id === existing.id ? { ...t, nodeIds: nextNodeIds } : t
        );
        teamsChanged = true;
        movedTeamsCount++;
        if (destNode.id === node?.id) keptTeamIdsInTarget.add(existing.id);
        touchedNames.push(existing.nameAr);
      } else {
        const created = findOrAddTeam(cleanAr, cleanLatin, { targetNodeId: destNode.id });
        movedTeamsCount++;
        if (destNode.id === node?.id) keptTeamIdsInTarget.add(created.id);
      }
    });
  }

  // 3. Apply detected logos
  if (result.detectedLogos) {
    for (const dl of result.detectedLogos) {
      if (!dl.croppedLogoUrl) continue;
      findOrAddTeam(dl.nameAr, dl.nameLatin, {
        matchedTeamId: dl.matchedTeamId,
        shortCode: dl.shortCode,
        primaryColorHex: dl.primaryColorHex,
        accentColorHex: dl.accentColorHex,
        logoUrl: dl.croppedLogoUrl,
      });
    }
  }

  // 4. Bulk create / attach teams
  if (result.teamsToCreate) {
    for (const t of result.teamsToCreate) {
      findOrAddTeam(t.nameAr, t.nameLatin, {
        matchedTeamId: t.teamId,
        targetNodeId: t.targetNodeId,
        shortCode: t.shortCode,
        primaryColorHex: t.primaryColorHex,
        accentColorHex: t.accentColorHex,
        logoUrl: t.logoUrl,
        country: t.country,
        gender: t.gender,
        coachName: t.coachName,
        foundedYear: t.foundedYear,
        stadiumAr: t.stadiumAr,
        stadiumLatin: t.stadiumLatin,
        stadiumCity: t.stadiumCity,
        titlesCount: t.titlesCount,
        honors: t.honors,
      });
    }
  }

  // 5. Replace group teams: remove targetNodeId from any team not in the incoming roster
  const shouldReplaceGroup =
    typeof replaceGroupTeamsOverride === 'boolean'
      ? replaceGroupTeamsOverride
      : Boolean(result.replaceGroupTeams);

  if (
    shouldReplaceGroup &&
    node &&
    node.kind !== 'folder' &&
    keptTeamIdsInTarget.size > 0
  ) {
    const nextTeamsAfterReplace: Team[] = [];
    for (const tm of workingTeams) {
      if (tm.nodeIds.includes(node.id) && !keptTeamIdsInTarget.has(tm.id)) {
        removedTeamsFromGroupCount++;
        const remainingNodeIds = tm.nodeIds.filter((nid) => nid !== node.id);
        teamsChanged = true;
        if (remainingNodeIds.length > 0) {
          nextTeamsAfterReplace.push({ ...tm, nodeIds: remainingNodeIds });
        }
        // If remainingNodeIds.length === 0, team is deleted cleanly so no orphan remains
      } else {
        nextTeamsAfterReplace.push(tm);
      }
    }
    workingTeams = nextTeamsAfterReplace;
  }

  // 5b. Apply team stadiums (stadiumsToUpdate)
  if (Array.isArray(result.stadiumsToUpdate) && result.stadiumsToUpdate.length > 0) {
    result.stadiumsToUpdate.forEach((st) => {
      const cleanStadiumAr = (st.stadiumAr || '').trim();
      const cleanStadiumLat = (st.stadiumLatin || cleanStadiumAr).trim();
      if (!cleanStadiumAr && !cleanStadiumLat) return;
      const existing = findFuzzyExistingTeam(
        st.teamNameAr || '',
        st.teamNameLatin || st.teamNameAr || '',
        st.teamId,
        workingTeams,
        node?.sportType,
        node?.id
      );
      if (existing) {
        workingTeams = workingTeams.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                stadiumAr: cleanStadiumAr || t.stadiumAr,
                stadiumNameAr: cleanStadiumAr || t.stadiumNameAr,
                stadiumLatin: cleanStadiumLat || t.stadiumLatin,
                stadiumNameLatin: cleanStadiumLat || t.stadiumNameLatin,
                stadiumCity: st.stadiumCity?.trim() || t.stadiumCity,
                stadiumCapacity:
                  typeof st.stadiumCapacity === 'number' && st.stadiumCapacity > 0
                    ? st.stadiumCapacity
                    : t.stadiumCapacity,
              }
            : t
        );
        teamsChanged = true;
        updatedStadiumsCount++;
      } else if (st.teamNameAr?.trim()) {
        const created = findOrAddTeam(st.teamNameAr, st.teamNameLatin || st.teamNameAr);
        workingTeams = workingTeams.map((t) =>
          t.id === created.id
            ? {
                ...t,
                stadiumAr: cleanStadiumAr || t.stadiumAr,
                stadiumNameAr: cleanStadiumAr || t.stadiumNameAr,
                stadiumLatin: cleanStadiumLat || t.stadiumLatin,
                stadiumNameLatin: cleanStadiumLat || t.stadiumNameLatin,
                stadiumCity: st.stadiumCity?.trim() || t.stadiumCity,
                stadiumCapacity:
                  typeof st.stadiumCapacity === 'number' && st.stadiumCapacity > 0
                    ? st.stadiumCapacity
                    : t.stadiumCapacity,
              }
            : t
        );
        teamsChanged = true;
        updatedStadiumsCount++;
      }
    });
  }

  // 5c. Apply team calendar numbers for season fixtures/draws (teamCalendarNumbers)
  if (Array.isArray(result.teamCalendarNumbers) && result.teamCalendarNumbers.length > 0 && node) {
    result.teamCalendarNumbers.forEach((entry) => {
      const code = normalizeCalendarCode(entry.calendarNumber);
      if (!code) return;
      const existing = findFuzzyExistingTeam(
        entry.teamNameAr || '',
        entry.teamNameLatin || entry.teamNameAr || '',
        entry.teamId,
        workingTeams,
        node.sportType,
        node.id
      );
      if (existing) {
        workingTeams = workingTeams.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                calendarNumbers: { ...(t.calendarNumbers || {}), [node.id]: code },
              }
            : t
        );
        teamsChanged = true;
      }
    });
  }

  // 6. Auto-fill / create / update matches and round results (with calendar code resolution)
  let workingMatches = [...matches];
  const modifiedMatches: MatchItem[] = [];
  let lineupStatsUpdatedCount = 0;

  const resolveAiMatchTeam = (
    nameAr: string,
    nameLatin: string,
    explicitCode?: string
  ): Team => {
    const codeCandidate =
      explicitCode && explicitCode.trim()
        ? explicitCode.trim()
        : /^\s*[\d\u0660-\u0669]{1,5}\s*$/.test(nameAr || '')
        ? nameAr.trim()
        : '';
    if (codeCandidate) {
      const byCode = findTeamByCalendarCode(
        codeCandidate,
        workingTeams,
        node?.id,
        node?.sportType
      );
      if (byCode) {
        if (node && !byCode.nodeIds.includes(node.id)) {
          const updated = { ...byCode, nodeIds: [...byCode.nodeIds, node.id] };
          workingTeams = workingTeams.map((t) => (t.id === byCode.id ? updated : t));
          teamsChanged = true;
          return updated;
        }
        return byCode;
      }
    }
    return findOrAddTeam(nameAr, nameLatin);
  };

  if (result.matches && node) {
    result.matches.forEach((m, idx) => {
      const home = resolveAiMatchTeam(m.homeNameAr, m.homeNameLatin, m.homeCode);
      const away = resolveAiMatchTeam(m.awayNameAr, m.awayNameLatin, m.awayCode);
      const hasLineupOrStats = Boolean(
        m.formationHome ||
          m.formationAway ||
          (m.lineupHome && m.lineupHome.length > 0) ||
          (m.lineupAway && m.lineupAway.length > 0) ||
          (m.stats && Object.values(m.stats).some((v) => v !== null && v !== undefined))
      );
      if (hasLineupOrStats) lineupStatsUpdatedCount++;

      const cleanStats = (st?: MatchStats, swapped = false): MatchStats | undefined => {
        if (!st) return undefined;
        const out: MatchStats = {};
        const cleanNum = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
        const poss = cleanNum(st.possessionHome);
        if (poss !== undefined) {
          out.possessionHome = swapped ? Math.max(0, 100 - Math.min(100, poss)) : Math.min(100, poss);
        }
        const sh = cleanNum(swapped ? st.shotsAway : st.shotsHome);
        const sa = cleanNum(swapped ? st.shotsHome : st.shotsAway);
        if (sh !== undefined) out.shotsHome = sh;
        if (sa !== undefined) out.shotsAway = sa;
        const sth = cleanNum(swapped ? st.shotsOnTargetAway : st.shotsOnTargetHome);
        const sta = cleanNum(swapped ? st.shotsOnTargetHome : st.shotsOnTargetAway);
        if (sth !== undefined) out.shotsOnTargetHome = sth;
        if (sta !== undefined) out.shotsOnTargetAway = sta;
        const ch = cleanNum(swapped ? st.cornersAway : st.cornersHome);
        const ca = cleanNum(swapped ? st.cornersHome : st.cornersAway);
        if (ch !== undefined) out.cornersHome = ch;
        if (ca !== undefined) out.cornersAway = ca;
        const fh = cleanNum(swapped ? st.foulsAway : st.foulsHome);
        const fa = cleanNum(swapped ? st.foulsHome : st.foulsAway);
        if (fh !== undefined) out.foulsHome = fh;
        if (fa !== undefined) out.foulsAway = fa;
        const yh = cleanNum(swapped ? st.yellowCardsAway : st.yellowCardsHome);
        const ya = cleanNum(swapped ? st.yellowCardsHome : st.yellowCardsAway);
        if (yh !== undefined) out.yellowCardsHome = yh;
        if (ya !== undefined) out.yellowCardsAway = ya;
        const rh = cleanNum(swapped ? st.redCardsAway : st.redCardsHome);
        const ra = cleanNum(swapped ? st.redCardsHome : st.redCardsAway);
        if (rh !== undefined) out.redCardsHome = rh;
        if (ra !== undefined) out.redCardsAway = ra;
        return Object.keys(out).length > 0 ? out : undefined;
      };

      const hasNumericScores =
        typeof m.homeScore === 'number' &&
        Number.isFinite(m.homeScore) &&
        typeof m.awayScore === 'number' &&
        Number.isFinite(m.awayScore);

      let status: MatchStatus =
        m.status === 'finished' || m.status === 'live' || m.status === 'postponed'
          ? m.status
          : 'scheduled';
      if (status === 'scheduled' && hasNumericScores) {
        status = 'finished';
      }

      const nextDate =
        m.date && m.date.trim() ? m.date.trim() : new Date().toISOString().slice(0, 10);
      const nextTime = m.time !== undefined ? m.time.trim() : '';
      const incomingRoundKey = normalizeRoundKey(m.round);

      const isSamePair = (ex: MatchItem) =>
        (ex.homeTeamId === home.id && ex.awayTeamId === away.id) ||
        (ex.homeTeamId === away.id && ex.awayTeamId === home.id);

      let existingIdx = -1;
      if (incomingRoundKey) {
        existingIdx = workingMatches.findIndex(
          (ex) =>
            ex.nodeId === node.id &&
            ex.season === node.season &&
            isSamePair(ex) &&
            normalizeRoundKey(ex.round) === incomingRoundKey
        );
      }
      if (existingIdx === -1) {
        existingIdx = workingMatches.findIndex((ex) => {
          if (ex.nodeId !== node.id || ex.season !== node.season || !isSamePair(ex)) return false;
          const exRoundKey = normalizeRoundKey(ex.round);
          // Never merge across explicitly different rounds (e.g. Round 1 vs Round 16 return leg)
          if (incomingRoundKey && exRoundKey && incomingRoundKey !== exRoundKey) return false;
          return hasLineupOrStats || ex.status !== 'finished';
        });
      }

      if (existingIdx !== -1) {
        const ex = workingMatches[existingIdx];
        const swapped = ex.homeTeamId === away.id;
        const mergedStats = cleanStats(m.stats, swapped);
        const nextFormHome = swapped ? m.formationAway : m.formationHome;
        const nextFormAway = swapped ? m.formationHome : m.formationAway;
        const nextLineupHome = swapped ? m.lineupAway : m.lineupHome;
        const nextLineupAway = swapped ? m.lineupHome : m.lineupAway;
        const resolvedStatus: MatchStatus =
          hasLineupOrStats && ex.status === 'finished' && status === 'scheduled'
            ? 'finished'
            : status;
        const resolvedHomeScore =
          resolvedStatus === 'postponed'
            ? null
            : swapped
            ? m.awayScore ?? ex.homeScore
            : m.homeScore ?? ex.homeScore;
        const resolvedAwayScore =
          resolvedStatus === 'postponed'
            ? null
            : swapped
            ? m.homeScore ?? ex.awayScore
            : m.awayScore ?? ex.awayScore;

        const updated: MatchItem = {
          ...ex,
          round: m.round || ex.round,
          groupLabel: m.groupLabel || ex.groupLabel,
          date: m.date && m.date.trim() ? m.date.trim() : ex.date,
          time: nextTime || ex.time,
          venueName: m.venueName?.trim() || ex.venueName,
          venueCity: m.venueCity?.trim() || ex.venueCity,
          referee: m.referee?.trim() || ex.referee,
          homeScore: resolvedHomeScore,
          awayScore: resolvedAwayScore,
          status: resolvedStatus,
          postponedReasonAr: m.postponedReason || ex.postponedReasonAr,
          postponedReasonLatin: m.postponedReason || ex.postponedReasonLatin,
          formationHome: nextFormHome || ex.formationHome,
          formationAway: nextFormAway || ex.formationAway,
          lineupHome:
            nextLineupHome && nextLineupHome.length > 0 ? nextLineupHome : ex.lineupHome,
          lineupAway:
            nextLineupAway && nextLineupAway.length > 0 ? nextLineupAway : ex.lineupAway,
          stats: mergedStats ? { ...(ex.stats || {}), ...mergedStats } : ex.stats,
        };
        workingMatches[existingIdx] = updated;
        modifiedMatches.push(updated);
      } else {
        const createdMatch: MatchItem = {
          id: `m-ai-${Date.now()}-${idx}`,
          nodeId: node.id,
          season: node.season,
          round: m.round || 'الجولة 1',
          groupLabel: m.groupLabel,
          date: nextDate,
          time: nextTime,
          venueName: m.venueName?.trim() || home.stadiumAr || home.stadiumNameAr || undefined,
          venueCity: m.venueCity?.trim() || home.stadiumCity || undefined,
          referee: m.referee?.trim() || undefined,
          homeTeamId: home.id,
          awayTeamId: away.id,
          homeScore: status === 'postponed' ? null : m.homeScore,
          awayScore: status === 'postponed' ? null : m.awayScore,
          status,
          postponedReasonAr: m.postponedReason,
          postponedReasonLatin: m.postponedReason,
          formationHome: m.formationHome || undefined,
          formationAway: m.formationAway || undefined,
          lineupHome: m.lineupHome && m.lineupHome.length > 0 ? m.lineupHome : undefined,
          lineupAway: m.lineupAway && m.lineupAway.length > 0 ? m.lineupAway : undefined,
          stats: cleanStats(m.stats, false),
          isCupMatch: node.kind === 'cup',
          cupStageIndex: node.kind === 'cup' ? 0 : undefined,
          cupMatchIndex: node.kind === 'cup' ? idx : undefined,
        };
        workingMatches = [createdMatch, ...workingMatches];
        modifiedMatches.push(createdMatch);
      }
    });
  }

  // 6b. Generate reversed return-leg rounds when requested (e.g. Round 1..15 -> Round 16..30)
  let generatedReturnMatchesCount = 0;
  if (result.generateReturnRounds && node) {
    const groupTeamCount = workingTeams.filter((t) => t.nodeIds.includes(node.id)).length;
    const defaultHalf =
      groupTeamCount >= 2
        ? groupTeamCount % 2 === 0
          ? groupTeamCount - 1
          : groupTeamCount
        : 15;
    const fromStart = Math.max(1, result.generateReturnRounds.fromRoundStart || 1);
    const fromEnd = Math.max(fromStart, result.generateReturnRounds.fromRoundEnd || defaultHalf);
    const toStart = Math.max(2, result.generateReturnRounds.toRoundStart || fromEnd + 1);

    for (let srcNum = fromStart; srcNum <= fromEnd; srcNum++) {
      const dstNum = toStart + (srcNum - fromStart);
      const dstRoundLabel = `الجولة ${dstNum}`;
      const dstRoundKey = `r:${dstNum}`;
      const srcMatches = workingMatches.filter(
        (m) =>
          m.nodeId === node.id &&
          m.season === node.season &&
          extractRoundNumber(m.round) === srcNum
      );
      if (srcMatches.length === 0) continue;

      srcMatches.forEach((srcMatch, sIdx) => {
        const revHomeId = srcMatch.awayTeamId;
        const revAwayId = srcMatch.homeTeamId;
        const existingIdx = workingMatches.findIndex(
          (ex) =>
            ex.nodeId === node.id &&
            ex.season === node.season &&
            normalizeRoundKey(ex.round) === dstRoundKey &&
            ((ex.homeTeamId === revHomeId && ex.awayTeamId === revAwayId) ||
              (ex.homeTeamId === revAwayId && ex.awayTeamId === revHomeId))
        );

        let revDate = srcMatch.date;
        if (/^\d{4}-\d{2}-\d{2}$/.test(srcMatch.date)) {
          const dt = new Date(`${srcMatch.date}T12:00:00Z`);
          if (!Number.isNaN(dt.getTime())) {
            dt.setUTCDate(dt.getUTCDate() + (dstNum - srcNum) * 7);
            revDate = dt.toISOString().slice(0, 10);
          }
        }

        if (existingIdx === -1) {
          const created: MatchItem = {
            id: `m-ret-${Date.now()}-${dstNum}-${sIdx}`,
            nodeId: node.id,
            season: node.season,
            round: dstRoundLabel,
            groupLabel: srcMatch.groupLabel,
            date: revDate,
            time: srcMatch.time || '15:00',
            homeTeamId: revHomeId,
            awayTeamId: revAwayId,
            homeScore: null,
            awayScore: null,
            status: 'scheduled',
            isCupMatch: node.kind === 'cup',
          };
          workingMatches = [created, ...workingMatches];
          modifiedMatches.push(created);
          generatedReturnMatchesCount++;
        }
      });
    }
  }

  // 7. Athletes
  let nextAthletes = [...athletes];
  let athletesChanged = false;
  let addedAthletesCount = 0;
  if (result.athletes && result.athletes.length > 0) {
    const addedAthletes: AthleteItem[] = result.athletes.map((a, idx) => ({
      id: `ath-ai-${Date.now()}-${idx}`,
      sportType: node?.sportType || 'individual',
      nodeId: node?.id,
      gender: a.gender === 'women' ? 'women' : 'men',
      fullNameAr: a.fullNameAr,
      fullNameLatin: a.fullNameLatin,
      age: a.age || 23,
      specialtyAr: a.specialtyAr || '',
      specialtyLatin: a.specialtyLatin || '',
      countryCode: a.countryCode || 'DZ',
      photoUrl: '',
      gold: a.gold || 0,
      silver: a.silver || 0,
      bronze: a.bronze || 0,
      rankPoints: a.rankPoints || 50,
      order: athletes.length + idx + 1,
    }));
    nextAthletes = [...athletes, ...addedAthletes];
    athletesChanged = true;
    addedAthletesCount = addedAthletes.length;
  }

  // 8. Standings table sync
  let nextAdjustments = [...adjustments];
  let adjustmentsChanged = false;
  let syncedStandingsCount = 0;
  if (syncStandingsFlag && result.standingsTable && result.standingsTable.length > 0 && node) {
    result.standingsTable.forEach((row, idx) => {
      if (!row.teamNameAr?.trim() && !row.teamNameLatin?.trim()) return;
      const tm = findOrAddTeam(
        row.teamNameAr || row.teamNameLatin || '',
        row.teamNameLatin || row.teamNameAr || ''
      );
      const existingAdjIdx = nextAdjustments.findIndex(
        (a) => a.nodeId === node.id && a.season === node.season && a.teamId === tm.id
      );
      const rankOrder = typeof row.rank === 'number' && row.rank > 0 ? row.rank : idx + 1;
      const nextPlayed = typeof row.played === 'number' ? row.played : undefined;
      const nextPoints = typeof row.points === 'number' ? row.points : undefined;
      const nextDiff =
        typeof row.diff === 'number'
          ? row.diff
          : typeof row.goalsFor === 'number' && typeof row.goalsAgainst === 'number'
          ? row.goalsFor - row.goalsAgainst
          : undefined;

      if (existingAdjIdx !== -1) {
        nextAdjustments[existingAdjIdx] = {
          ...nextAdjustments[existingAdjIdx],
          manualOrder: rankOrder,
          overridePlayed: nextPlayed,
          overridePoints: nextPoints,
          overrideDiff: nextDiff,
        };
      } else {
        nextAdjustments = [
          ...nextAdjustments,
          {
            id: `adj-ai-${node.id}-${tm.id}-${Date.now()}-${idx}`,
            nodeId: node.id,
            season: node.season,
            teamId: tm.id,
            pointsDelta: 0,
            manualOrder: rankOrder,
            overridePlayed: nextPlayed,
            overridePoints: nextPoints,
            overrideDiff: nextDiff,
          },
        ];
      }
      syncedStandingsCount++;
    });
    if (syncedStandingsCount > 0) adjustmentsChanged = true;
  }

  // 8b. Top Scorers sync
  let nextTopScorers = [...topScorers];
  let topScorersChanged = false;
  let syncedScorersCount = 0;
  if (Array.isArray(result.topScorers) && result.topScorers.length > 0 && node) {
    const scorerMap = new Map<string, TopScorerItem>();
    for (const sc of nextTopScorers) {
      scorerMap.set(
        `${sc.nodeId}::${sc.season}::${(sc.playerNameLatin || sc.playerNameAr).toLowerCase()}`,
        sc
      );
    }
    result.topScorers.forEach((sc, idx) => {
      const cleanPAr = (sc.playerNameAr || sc.playerNameLatin || '').trim();
      const cleanPLat = (sc.playerNameLatin || sc.playerNameAr || '').trim();
      if (!cleanPAr || typeof sc.goals !== 'number' || sc.goals < 0) return;
      const tm = findOrAddTeam(
        sc.teamNameAr || sc.teamNameLatin || cleanPAr,
        sc.teamNameLatin || sc.teamNameAr || cleanPLat
      );
      const key = `${node.id}::${node.season}::${cleanPLat.toLowerCase()}`;
      const existing = scorerMap.get(key);
      scorerMap.set(key, {
        id: existing?.id || `sc-ai-${node.id}-${Date.now()}-${idx}`,
        nodeId: node.id,
        season: node.season,
        rank: existing?.rank || idx + 1,
        playerNameAr: cleanPAr,
        playerNameLatin: cleanPLat,
        teamId: tm.id,
        teamNameAr: tm.nameAr || sc.teamNameAr || sc.teamNameLatin || '',
        teamNameLatin: tm.nameLatin || sc.teamNameLatin || sc.teamNameAr || '',
        ...(tm.logoUrl ? { teamLogoUrl: tm.logoUrl } : {}),
        goals: sc.goals,
        ...(typeof sc.assists === 'number' ? { assists: sc.assists } : {}),
      });
      syncedScorersCount++;
    });
    if (syncedScorersCount > 0) {
      const groupedRanks = new Map<string, number>();
      nextTopScorers = Array.from(scorerMap.values())
        .sort((a, b) => b.goals - a.goals || (b.assists || 0) - (a.assists || 0))
        .map((sc) => {
          const rkKey = `${sc.nodeId}::${sc.season}`;
          const nextRank = (groupedRanks.get(rkKey) || 0) + 1;
          groupedRanks.set(rkKey, nextRank);
          return { ...sc, rank: nextRank };
        });
      topScorersChanged = true;
    }
  }

  // Build concise, informative Arabic summary
  const nodeLabel = node ? getCategoryBreadcrumb(node.id, workingCategories, 'ar') : '';
  const matchesCount = result.matches?.length || 0;
  const parts: string[] = [];
  if (addedCategoriesCount > 0) {
    parts.push(`إضافة ${addedCategoriesCount} قسم/مجموعة (${createdCategoryNames.join('، ')})`);
  }
  if (updatedCompetitionLogosCount > 0) {
    parts.push(`تحديث ${updatedCompetitionLogosCount} شعار بطولة/قسم`);
  }
  if (movedTeamsCount > 0) {
    parts.push(`نقل ${movedTeamsCount} فريق`);
  }
  if (updatedLogoCount > 0) {
    parts.push(`تحديث ${updatedLogoCount} شعار نادي`);
  }
  if (updatedStadiumsCount > 0) {
    parts.push(`تحديث ${updatedStadiumsCount} اسم ملعب`);
  }
  if (addedTeamsCount > 0) {
    parts.push(`إضافة/ربط ${addedTeamsCount} فريق`);
  }
  if (removedTeamsFromGroupCount > 0) {
    parts.push(`حذف ${removedTeamsFromGroupCount} فريق آخر من المجموعة`);
  }
  if (matchesCount > 0) {
    parts.push(
      lineupStatsUpdatedCount > 0
        ? `تحديث ${matchesCount} مباراة مع التشكيلة والإحصائيات`
        : `إدخال/تحديث ${matchesCount} مباراة ونتيجة`
    );
  }
  if (generatedReturnMatchesCount > 0) {
    parts.push(`توليد ${generatedReturnMatchesCount} مباراة إياب عكسية`);
  }
  if (syncedStandingsCount > 0) {
    parts.push(`مزامنة ترتيب ${syncedStandingsCount} فريق`);
  }
  if (syncedScorersCount > 0) {
    parts.push(`مزامنة جدول الهدافين (${syncedScorersCount})`);
  }
  if (addedAthletesCount > 0) {
    parts.push(`إضافة ${addedAthletesCount} رياضي`);
  }

  const summaryMsg =
    parts.length > 0
      ? `تم الحفظ ✓ — ${parts.join(' + ')}${nodeLabel ? ` (${nodeLabel})` : ''}`
      : result.summaryAr || result.replyAr || 'تم تنفيذ الطلب وتحديث البيانات';

  const optimizedAi = compactAndClassifyCatalog({
    categories: workingCategories,
    teams: workingTeams,
    matches: workingMatches,
    adjustments: nextAdjustments,
    topScorers: nextTopScorers,
  });

  return {
    nextCategories: optimizedAi.categories,
    categoriesChanged,
    nextTeams: optimizedAi.teams,
    teamsChanged: teamsChanged || optimizedAi.stats.mergedTeams > 0,
    nextMatches: optimizedAi.matches,
    modifiedMatches,
    nextAthletes,
    athletesChanged,
    nextAdjustments: optimizedAi.adjustments,
    adjustmentsChanged,
    nextTopScorers: optimizedAi.topScorers,
    topScorersChanged,
    effectiveTargetNodeId: node?.id || resolvedNodeId || fallbackNodeId || '',
    summaryMsg,
    stats: {
      addedCategoriesCount,
      updatedCompetitionLogosCount,
      movedTeamsCount,
      addedTeamsCount,
      removedTeamsFromGroupCount,
      updatedLogoCount,
      updatedStadiumsCount,
      matchesCount,
      lineupStatsUpdatedCount,
      syncedStandingsCount,
      syncedScorersCount,
      addedAthletesCount,
    },
  };
}
