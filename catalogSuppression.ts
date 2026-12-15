import {
  AppSettings,
  AthleteItem,
  CategoryNode,
  MatchItem,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
} from '../types/dzsport';
import { resolveCountryMeta } from './countryFlags';

export type SuppressionSettingsLike = Pick<
  AppSettings,
  'blockedCategoryIds' | 'blockedCountries' | 'blockedProviderKeys'
>;

export function normalizeSuppressionCountry(raw?: string | null): string | undefined {
  const clean = (raw || '').trim();
  if (!clean) return undefined;
  return resolveCountryMeta(clean)?.canonical || clean;
}

export function extractCategoryProviderKeys(node: Partial<CategoryNode>): string[] {
  const keys: string[] = [];
  const oddsKey = (node.externalIds?.['the-odds-api'] || '').trim().toLowerCase();
  if (oddsKey) keys.push(`the-odds-api:${oddsKey}`);
  const fdCode = (node.externalIds?.['football-data-code'] || '').trim().toUpperCase();
  if (fdCode) keys.push(`football-data-code:${fdCode}`);
  const fdId = (node.externalIds?.['football-data'] || '').trim();
  if (fdId) keys.push(`football-data:${fdId}`);
  if (node.id?.startsWith('odds-')) {
    keys.push(`the-odds-api:${node.id.slice(5).toLowerCase()}`);
  }
  return Array.from(new Set(keys));
}

export function buildSuppressionSets(settings?: SuppressionSettingsLike | null): {
  blockedIds: Set<string>;
  blockedCountries: Set<string>;
  blockedProviderKeys: Set<string>;
} {
  const blockedIds = new Set<string>(
    (settings?.blockedCategoryIds || []).map((id) => id.trim()).filter(Boolean)
  );
  const blockedCountries = new Set<string>();
  for (const c of settings?.blockedCountries || []) {
    const canon = normalizeSuppressionCountry(c);
    if (canon) blockedCountries.add(canon.toLowerCase());
  }
  const blockedProviderKeys = new Set<string>(
    (settings?.blockedProviderKeys || []).map((k) => k.trim().toLowerCase()).filter(Boolean)
  );
  return { blockedIds, blockedCountries, blockedProviderKeys };
}

export function isCountryBlocked(
  country?: string | null,
  settings?: SuppressionSettingsLike | null
): boolean {
  if (!country || !settings?.blockedCountries?.length) return false;
  const { blockedCountries } = buildSuppressionSets(settings);
  const canon = normalizeSuppressionCountry(country);
  return Boolean(canon && blockedCountries.has(canon.toLowerCase()));
}

export function isProviderItemBlocked(
  params: {
    nodeId?: string;
    sportKey?: string;
    fdCode?: string;
    fdId?: string | number;
    country?: string;
  },
  settings?: SuppressionSettingsLike | null
): boolean {
  if (!settings) return false;
  const { blockedIds, blockedCountries, blockedProviderKeys } = buildSuppressionSets(settings);
  if (blockedIds.size === 0 && blockedCountries.size === 0 && blockedProviderKeys.size === 0) {
    return false;
  }
  if (params.nodeId && blockedIds.has(params.nodeId)) return true;
  if (params.sportKey) {
    const k = params.sportKey.trim().toLowerCase();
    if (blockedProviderKeys.has(`the-odds-api:${k}`) || blockedIds.has(`odds-${k}`)) {
      return true;
    }
  }
  if (params.fdCode) {
    const c = params.fdCode.trim().toUpperCase();
    if (
      blockedProviderKeys.has(`football-data-code:${c.toLowerCase()}`) ||
      blockedIds.has(`fd-${c.toLowerCase()}`)
    ) {
      return true;
    }
  }
  if (params.fdId !== undefined && params.fdId !== null) {
    if (blockedProviderKeys.has(`football-data:${String(params.fdId).toLowerCase()}`)) {
      return true;
    }
  }
  if (params.country) {
    const canon = normalizeSuppressionCountry(params.country);
    if (canon && blockedCountries.has(canon.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function isCategoryNodeBlocked(
  node: CategoryNode,
  settings?: SuppressionSettingsLike | null,
  allCategories?: CategoryNode[]
): boolean {
  if (!settings) return false;
  const { blockedIds, blockedCountries, blockedProviderKeys } = buildSuppressionSets(settings);
  if (blockedIds.size === 0 && blockedCountries.size === 0 && blockedProviderKeys.size === 0) {
    return false;
  }

  if (blockedIds.has(node.id)) return true;
  for (const pk of extractCategoryProviderKeys(node)) {
    if (blockedProviderKeys.has(pk.toLowerCase())) return true;
  }

  const nodeCountry =
    node.kind === 'folder' || node.competitionScope !== 'national'
      ? normalizeSuppressionCountry(node.country || (node.kind === 'folder' ? node.nameLatin : undefined))
      : undefined;
  if (nodeCountry && blockedCountries.has(nodeCountry.toLowerCase())) {
    return true;
  }

  if (allCategories && node.parentId) {
    const byId = new Map(allCategories.map((c) => [c.id, c]));
    const visited = new Set<string>([node.id]);
    let parentId: string | null = node.parentId;
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      if (blockedIds.has(parentId)) return true;
      const p = byId.get(parentId);
      if (!p) break;
      const pCountry =
        p.kind === 'folder'
          ? normalizeSuppressionCountry(p.country || p.nameLatin)
          : undefined;
      if (pCountry && blockedCountries.has(pCountry.toLowerCase())) return true;
      parentId = p.parentId;
    }
  }
  return false;
}

export function buildSuppressionPatchForCategories(
  targetIds: string[],
  allCategories: CategoryNode[],
  currentSettings?: SuppressionSettingsLike | null
): {
  removedNodeIds: Set<string>;
  blockedCategoryIds: string[];
  blockedCountries: string[];
  blockedProviderKeys: string[];
} {
  const removedNodeIds = new Set<string>(targetIds);
  let added = true;
  while (added) {
    added = false;
    for (const c of allCategories) {
      if (c.parentId && removedNodeIds.has(c.parentId) && !removedNodeIds.has(c.id)) {
        removedNodeIds.add(c.id);
        added = true;
      }
    }
  }

  const nextIds = new Set<string>(currentSettings?.blockedCategoryIds || []);
  const nextCountries = new Set<string>(
    (currentSettings?.blockedCountries || [])
      .map((c) => normalizeSuppressionCountry(c))
      .filter((c): c is string => Boolean(c))
  );
  const nextProviderKeys = new Set<string>(currentSettings?.blockedProviderKeys || []);

  const byId = new Map(allCategories.map((c) => [c.id, c]));
  for (const id of removedNodeIds) {
    nextIds.add(id);
    const node = byId.get(id);
    if (!node) continue;
    for (const pk of extractCategoryProviderKeys(node)) {
      nextProviderKeys.add(pk);
    }
    const isCountryFolder =
      node.kind === 'folder' &&
      Boolean(
        node.parentId === 'fb-countries' ||
          node.parentId?.endsWith('-countries') ||
          node.id.includes('-country-')
      );
    if (isCountryFolder) {
      const canon = normalizeSuppressionCountry(node.country || node.nameLatin || node.nameAr);
      if (canon) nextCountries.add(canon);
    }
  }

  return {
    removedNodeIds,
    blockedCategoryIds: Array.from(nextIds),
    blockedCountries: Array.from(nextCountries),
    blockedProviderKeys: Array.from(nextProviderKeys),
  };
}

export function applySuppressionFilterToCatalog(params: {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes?: AthleteItem[];
  adjustments?: StandingManualAdjustment[];
  topScorers?: TopScorerItem[];
  settings?: SuppressionSettingsLike | null;
}): {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes: AthleteItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  removedCategoryCount: number;
} {
  const { settings } = params;
  if (
    !settings ||
    (!settings.blockedCategoryIds?.length &&
      !settings.blockedCountries?.length &&
      !settings.blockedProviderKeys?.length)
  ) {
    return {
      categories: params.categories,
      teams: params.teams,
      matches: params.matches,
      athletes: params.athletes || [],
      adjustments: params.adjustments || [],
      topScorers: params.topScorers || [],
      removedCategoryCount: 0,
    };
  }

  const keptCategories = params.categories.filter(
    (c) => !isCategoryNodeBlocked(c, settings, params.categories)
  );
  const removedCategoryCount = params.categories.length - keptCategories.length;
  if (removedCategoryCount === 0) {
    return {
      categories: params.categories,
      teams: params.teams,
      matches: params.matches,
      athletes: params.athletes || [],
      adjustments: params.adjustments || [],
      topScorers: params.topScorers || [],
      removedCategoryCount: 0,
    };
  }

  const validCatIds = new Set(keptCategories.map((c) => c.id));
  const keptTeams = params.teams.map((tm) => {
    const filteredNodes = (tm.nodeIds || []).filter((nid) => validCatIds.has(nid));
    return filteredNodes.length === tm.nodeIds.length
      ? tm
      : { ...tm, nodeIds: filteredNodes };
  });
  const keptMatches = params.matches.filter((m) => validCatIds.has(m.nodeId));
  const keptAthletes = (params.athletes || []).filter((a) => !a.nodeId || validCatIds.has(a.nodeId));
  const keptAdjustments = (params.adjustments || []).filter((a) => validCatIds.has(a.nodeId));
  const keptScorers = (params.topScorers || []).filter((s) => validCatIds.has(s.nodeId));

  return {
    categories: keptCategories,
    teams: keptTeams,
    matches: keptMatches,
    athletes: keptAthletes,
    adjustments: keptAdjustments,
    topScorers: keptScorers,
    removedCategoryCount,
  };
}
