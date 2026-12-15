import {
  CategoryKind,
  CategoryNode,
  ContinentalZonePreset,
  MatchItem,
  SportType,
  StandingManualAdjustment,
  Team,
  TeamHonorItem,
  TopScorerItem,
} from '../types/dzsport';
import {
  areTeamCountriesCompatible,
  FootballFederation,
  isPureCountryEntityName,
  resolveCountryMeta,
  resolveTeamCountryMeta,
} from './countryFlags';
import { getDefaultSeasonForScope, normalizeArabicText } from './standingsEngine';
import { makeCompetitionLogoUrl } from '../data/seedCatalog';

function federationToContinent(fed?: FootballFederation): string | undefined {
  if (!fed) return undefined;
  if (fed === 'caf') return 'Africa';
  if (fed === 'uefa') return 'Europe';
  if (fed === 'afc') return 'Asia';
  if (fed === 'conmebol') return 'South America';
  if (fed === 'concacaf') return 'North America';
  if (fed === 'ofc') return 'Oceania';
  return undefined;
}

export interface DuplicateTeamCluster {
  id: string;
  sportType: SportType;
  suggestedPrimaryId: string;
  teams: Team[];
  matchReasonAr: string;
  isSafeAutoMerge: boolean;
}

export function normalizeLatinClubKey(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b([a-z])\.([a-z])(?:\.([a-z]))?(?:\.([a-z]))?\.?/g, '$1$2$3$4')
    .replace(/[.\-_/]/g, ' ')
    .replace(
      /\b(fc|cf|sc|ac|as|us|js|mc|cr|es|cs|cd|ud|sd|ca|ec|gd|ad|rc|rcd|ss|ssc|sl|bk|ik|sk|fk|nk|gnk|vfb|vfl|tsv|afc|bfc|cfc|rb|club|clube|desportivo|deportivo|sporting|athletic|atletico|athletico|team|calcio|futebol|futbol)\b/g,
      ' '
    )
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeLogoDupKey(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:image/svg+xml')) return '';
  if (/placeholder|default[-_]?logo|no[-_]?logo/i.test(trimmed)) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.replace(/^https?:\/\//i, '').replace(/\?.*$/, '').toLowerCase();
  }
  return trimmed.length > 32 ? trimmed : '';
}

function isCustomOrRealLogo(url?: string): number {
  if (!url || !url.trim()) return 0;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/svg+xml')) return 1;
  if (trimmed.startsWith('data:image/')) return 3;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return 2;
  }
  return 1;
}

function scoreTeamRichness(team: Team): number {
  let score = 0;
  score += isCustomOrRealLogo(team.logoUrl) * 10;
  if (team.country || team.countryName) score += 6;
  if (team.apiTeamId) score += 5;
  if (team.is_custom_edited) score += 4;
  if (team.stadiumAr || team.stadiumNameAr) score += 3;
  if (team.coachName) score += 2;
  if (team.honors && team.honors.length > 0) score += 3;
  score += Math.min(8, team.nodeIds.length * 2);
  return score;
}

function resolveEntityDupKey(team: Team): { arKey: string; latKey: string; countryKey: string } {
  const pureCountry = isPureCountryEntityName(team.nameAr, team.nameLatin);
  const countryMeta = pureCountry || resolveCountryMeta(team.country || team.countryName || '');
  const arKey = pureCountry
    ? `nation:${pureCountry.canonical.toLowerCase()}`
    : normalizeArabicText(team.nameAr || '').replace(/\s+/g, '');
  const latKey = pureCountry
    ? `nation:${pureCountry.canonical.toLowerCase()}`
    : normalizeLatinClubKey(team.nameLatin);
  return {
    arKey,
    latKey,
    countryKey: countryMeta?.canonical || '',
  };
}

/**
 * Finds duplicate team records within the same sport & compatible country using
 * normalized Arabic name, cleaned Latin club name (handling C.D. / S.L. / USA vs United States),
 * matching external API Team ID, or exact same non-placeholder logo URL.
 */
export function findDuplicateTeamClusters(
  teams: Team[],
  categories: CategoryNode[] = []
): DuplicateTeamCluster[] {
  const bySport = new Map<SportType, Team[]>();
  for (const t of teams) {
    const arr = bySport.get(t.sportType) || [];
    arr.push(t);
    bySport.set(t.sportType, arr);
  }

  const clusters: DuplicateTeamCluster[] = [];

  for (const [sportType, sportTeams] of bySport.entries()) {
    const n = sportTeams.length;
    if (n < 2) continue;

    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const unite = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const byAr = new Map<string, number[]>();
    const byLatin = new Map<string, number[]>();
    const byApi = new Map<number, number[]>();
    const byLogo = new Map<string, number[]>();
    const reasonPerPair = new Map<number, Set<string>>();

    const addReason = (idx: number, reason: string) => {
      const r = find(idx);
      const set = reasonPerPair.get(r) || new Set<string>();
      set.add(reason);
      reasonPerPair.set(r, set);
    };

    const resolveEffectiveTeamGender = (tm: Team): 'men' | 'women' => {
      if (tm.gender === 'women') return 'women';
      if (tm.gender === 'men') return 'men';
      const linkedCats = categories.filter((c) => tm.nodeIds?.includes(c.id));
      if (
        linkedCats.length > 0 &&
        linkedCats.every((c) => c.gender === 'women' || c.genderCategory === 'women')
      ) {
        return 'women';
      }
      return 'men';
    };
    const areTeamGendersCompatible = (a: Team, b: Team): boolean =>
      resolveEffectiveTeamGender(a) === resolveEffectiveTeamGender(b);

    const linkIfCompatible = (bucketMap: Map<string | number, number[]>, key: string | number, i: number, reason: string) => {
      const candidates = bucketMap.get(key);
      if (candidates && candidates.length > 0) {
        for (const prev of candidates) {
          const isRegPrev = sportTeams[prev].id.startsWith('cur-fb-reg-');
          const isRegCurr = sportTeams[i].id.startsWith('cur-fb-reg-');
          if (isRegPrev !== isRegCurr) continue;
          if (
            areTeamGendersCompatible(sportTeams[prev], sportTeams[i]) &&
            areTeamCountriesCompatible(sportTeams[prev], sportTeams[i], categories)
          ) {
            unite(prev, i);
            addReason(i, reason);
            break;
          }
        }
        candidates.push(i);
      } else {
        bucketMap.set(key, [i]);
      }
    };

    for (let i = 0; i < n; i++) {
      const t = sportTeams[i];
      const { arKey, latKey } = resolveEntityDupKey(t);
      const apiKey = typeof t.apiTeamId === 'number' && t.apiTeamId > 0 ? t.apiTeamId : null;
      const logoKey = normalizeLogoDupKey(t.logoUrl);

      if (apiKey !== null) {
        linkIfCompatible(byApi as Map<string | number, number[]>, apiKey, i, 'نفس معرّف API');
      }
      if (arKey.length >= 3) {
        linkIfCompatible(byAr as Map<string | number, number[]>, arKey, i, 'نفس الاسم العربي');
      }
      if (latKey.length >= 3) {
        linkIfCompatible(byLatin as Map<string | number, number[]>, latKey, i, 'نفس الاسم اللاتيني');
      }
      if (logoKey) {
        // Same logo URL inside the same country (or shared node) is a strong duplicate signal
        const candidates = byLogo.get(logoKey);
        if (candidates && candidates.length > 0) {
          for (const prev of candidates) {
            const pTeam = sportTeams[prev];
            if (!areTeamGendersCompatible(pTeam, t)) continue;
            if (!areTeamCountriesCompatible(pTeam, t, categories)) continue;
            const cA = resolveTeamCountryMeta(pTeam, categories)?.canonical;
            const cB = resolveTeamCountryMeta(t, categories)?.canonical;
            const sharesNode = t.nodeIds.some((nid) => pTeam.nodeIds.includes(nid));
            if ((cA && cB && cA === cB) || sharesNode) {
              unite(prev, i);
              addReason(i, 'نفس الشعار ونفس البلد');
              break;
            }
          }
          candidates.push(i);
        } else {
          byLogo.set(logoKey, [i]);
        }
      }
    }

    const groups = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      const arr = groups.get(r) || [];
      arr.push(i);
      groups.set(r, arr);
    }

    for (const [root, indices] of groups.entries()) {
      if (indices.length < 2) continue;
      const clusterTeams = indices
        .map((idx) => sportTeams[idx])
        .sort((a, b) => scoreTeamRichness(b) - scoreTeamRichness(a));

      const reasonSet = new Set<string>();
      for (const idx of indices) {
        const rs = reasonPerPair.get(find(idx)) || reasonPerPair.get(root);
        if (rs) rs.forEach((item) => reasonSet.add(item));
      }

      const resolvedCountries = new Set(
        clusterTeams
          .map((t) => resolveTeamCountryMeta(t, categories)?.canonical)
          .filter((c): c is string => Boolean(c))
      );
      const isSafeAutoMerge = resolvedCountries.size <= 1;

      clusters.push({
        id: `dup-${sportType}-${clusterTeams[0].id}`,
        sportType,
        suggestedPrimaryId: clusterTeams[0].id,
        teams: clusterTeams,
        matchReasonAr: Array.from(reasonSet).join(' · ') || 'تطابق بيانات النادي',
        isSafeAutoMerge,
      });
    }
  }

  return clusters;
}

/**
 * Merges duplicate clubs cleanly into a single canonical club record,
 * preserving union of `nodeIds`, best logo, country, stadium/honors metadata,
 * and updating MatchItem, StandingManualAdjustment, and TopScorerItem references.
 */
export function mergeDuplicateClubCluster(
  allTeams: Team[],
  allMatches: MatchItem[],
  clusterTeamIds: string[],
  preferredPrimaryId?: string,
  allAdjustments: StandingManualAdjustment[] = [],
  allTopScorers: TopScorerItem[] = []
): {
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  primaryTeamId: string;
  removedCount: number;
  remappedMatchCount: number;
} {
  const uniqueIds = Array.from(new Set(clusterTeamIds));
  const members = uniqueIds
    .map((id) => allTeams.find((t) => t.id === id))
    .filter((t): t is Team => Boolean(t));

  if (members.length < 2) {
    return {
      teams: allTeams,
      matches: allMatches,
      adjustments: allAdjustments,
      topScorers: allTopScorers,
      primaryTeamId: members[0]?.id || '',
      removedCount: 0,
      remappedMatchCount: 0,
    };
  }

  const sortedByRichness = [...members].sort(
    (a, b) => scoreTeamRichness(b) - scoreTeamRichness(a)
  );
  const primary =
    (preferredPrimaryId ? members.find((m) => m.id === preferredPrimaryId) : undefined) ||
    sortedByRichness[0];

  const mergedNodeIds: string[] = [];
  const nodeSeen = new Set<string>();
  const mergedCalendars: Record<string, string> = {};
  const altNames = new Set<string>();

  for (const m of [primary, ...sortedByRichness.filter((x) => x.id !== primary.id)]) {
    for (const nid of m.nodeIds || []) {
      if (nid && !nodeSeen.has(nid)) {
        nodeSeen.add(nid);
        mergedNodeIds.push(nid);
      }
    }
    if (m.calendarNumbers) {
      for (const [k, v] of Object.entries(m.calendarNumbers)) {
        if (!mergedCalendars[k] && v) mergedCalendars[k] = v;
      }
    }
    if (m.alternativeNames) {
      for (const a of m.alternativeNames) {
        if (a && a.trim()) altNames.add(a.trim());
      }
    }
    if (m.nameAr && m.nameAr !== primary.nameAr) altNames.add(m.nameAr);
    if (m.nameLatin && m.nameLatin !== primary.nameLatin) altNames.add(m.nameLatin);
  }

  const bestLogoTeam = [...members].sort(
    (a, b) => isCustomOrRealLogo(b.logoUrl) - isCustomOrRealLogo(a.logoUrl)
  )[0];
  const bestCountryRaw = members.find((m) => m.country || m.countryName);
  const countryMeta = resolveCountryMeta(
    bestCountryRaw?.country || bestCountryRaw?.countryName || ''
  );

  const pickFirst = <K extends keyof Team>(key: K): Team[K] | undefined => {
    for (const m of [primary, ...sortedByRichness]) {
      const val = m[key];
      if (val !== undefined && val !== null && val !== '') return val;
    }
    return undefined;
  };

  const mergedPrimary: Team = {
    ...primary,
    nameAr: primary.nameAr || pickFirst('nameAr') || primary.nameLatin,
    nameLatin: primary.nameLatin || pickFirst('nameLatin') || primary.nameAr,
    shortCode: primary.shortCode || pickFirst('shortCode') || 'CLB',
    logoUrl: bestLogoTeam?.logoUrl || primary.logoUrl,
    nodeIds: mergedNodeIds,
    calendarNumbers: Object.keys(mergedCalendars).length > 0 ? mergedCalendars : primary.calendarNumbers,
    country: countryMeta?.canonical || pickFirst('country'),
    countryName: countryMeta?.nameAr || pickFirst('countryName') || pickFirst('country'),
    city: pickFirst('city'),
    continent: federationToContinent(countryMeta?.federation) || pickFirst('continent'),
    stadiumAr: pickFirst('stadiumAr'),
    stadiumLatin: pickFirst('stadiumLatin'),
    stadiumNameAr: pickFirst('stadiumNameAr'),
    stadiumNameLatin: pickFirst('stadiumNameLatin'),
    stadiumCapacity: pickFirst('stadiumCapacity'),
    coachName: pickFirst('coachName'),
    foundedYear: pickFirst('foundedYear'),
    apiTeamId: pickFirst('apiTeamId'),
    apiExternalId: pickFirst('apiExternalId'),
    alternativeNames: altNames.size > 0 ? Array.from(altNames) : primary.alternativeNames,
    is_custom_edited: members.some((m) => m.is_custom_edited) || primary.is_custom_edited,
  };

  const removedSet = new Set(members.filter((m) => m.id !== primary.id).map((m) => m.id));
  const nextTeams = allTeams
    .filter((t) => !removedSet.has(t.id))
    .map((t) => (t.id === primary.id ? mergedPrimary : t));

  let remappedMatchCount = 0;
  const nextMatches = allMatches.map((match) => {
    const homeChanged = removedSet.has(match.homeTeamId);
    const awayChanged = removedSet.has(match.awayTeamId);
    if (!homeChanged && !awayChanged) return match;
    remappedMatchCount += 1;
    return {
      ...match,
      homeTeamId: homeChanged ? primary.id : match.homeTeamId,
      awayTeamId: awayChanged ? primary.id : match.awayTeamId,
    };
  });

  const nextAdjustments = allAdjustments.map((adj) =>
    removedSet.has(adj.teamId) ? { ...adj, teamId: primary.id } : adj
  );
  const nextScorers = allTopScorers.map((sc) =>
    sc.teamId && removedSet.has(sc.teamId)
      ? {
          ...sc,
          teamId: primary.id,
          teamNameAr: mergedPrimary.nameAr,
          teamNameLatin: mergedPrimary.nameLatin,
          teamLogoUrl: mergedPrimary.logoUrl || sc.teamLogoUrl,
        }
      : sc
  );

  return {
    teams: nextTeams,
    matches: nextMatches,
    adjustments: nextAdjustments,
    topScorers: nextScorers,
    primaryTeamId: primary.id,
    removedCount: removedSet.size,
    remappedMatchCount,
  };
}

/**
 * Safely merges all duplicate clusters whose members belong to the same country/sport,
 * keeping cross-country clubs strictly separated.
 */
export function mergeAllSafeDuplicateClusters(
  allTeams: Team[],
  allMatches: MatchItem[],
  categories: CategoryNode[] = [],
  allAdjustments: StandingManualAdjustment[] = [],
  allTopScorers: TopScorerItem[] = []
): {
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  mergedClusterCount: number;
  removedTeamCount: number;
  remappedMatchCount: number;
} {
  const clusters = findDuplicateTeamClusters(allTeams, categories).filter((c) => c.isSafeAutoMerge);
  let currTeams = allTeams;
  let currMatches = allMatches;
  let currAdjustments = allAdjustments;
  let currScorers = allTopScorers;
  let mergedClusterCount = 0;
  let removedTeamCount = 0;
  let remappedMatchCount = 0;

  for (const cluster of clusters) {
    const res = mergeDuplicateClubCluster(
      currTeams,
      currMatches,
      cluster.teams.map((t) => t.id),
      cluster.suggestedPrimaryId,
      currAdjustments,
      currScorers
    );
    if (res.removedCount > 0) {
      currTeams = res.teams;
      currMatches = res.matches;
      currAdjustments = res.adjustments;
      currScorers = res.topScorers;
      mergedClusterCount += 1;
      removedTeamCount += res.removedCount;
      remappedMatchCount += res.remappedMatchCount;
    }
  }

  return {
    teams: currTeams,
    matches: currMatches,
    adjustments: currAdjustments,
    topScorers: currScorers,
    mergedClusterCount,
    removedTeamCount,
    remappedMatchCount,
  };
}

export interface UpdateTeamManualPatch {
  nameAr?: string;
  nameLatin?: string;
  shortCode?: string;
  colorHex?: string;
  logoUrl?: string;
  sportType?: SportType;
  gender?: 'men' | 'women' | 'open' | null;
  country?: string;
  stadiumAr?: string;
  stadiumLatin?: string;
  stadiumCity?: string;
  coachName?: string;
  foundedYear?: number | null;
  titlesCount?: number | null;
  honors?: TeamHonorItem[] | null;
  nodeIds?: string[];
  apiTeamId?: number | null;
}

export function formatHonorsText(honors?: TeamHonorItem[]): string {
  if (!honors || honors.length === 0) return '';
  return honors
    .map((h) => {
      const title = (h.titleAr || h.titleLatin || '').trim();
      if (!title) return '';
      const years = (h.years || []).join(', ');
      return years ? `${title} | ${h.count || 1} | ${years}` : `${title} | ${h.count || 1}`;
    })
    .filter(Boolean)
    .join('\n');
}

export function parseHonorsText(raw: string): TeamHonorItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const items: TeamHonorItem[] = [];
  for (const line of lines) {
    const parts = line.split('|').map((p) => p.trim());
    const title = parts[0] || '';
    if (!title) continue;
    const countParsed = parts[1] ? Number(parts[1].replace(/[^\d]/g, '')) : NaN;
    const years = parts[2]
      ? parts[2]
          .split(/[,،]+/)
          .map((y) => y.trim())
          .filter(Boolean)
      : [];
    items.push({
      titleAr: title,
      titleLatin: title,
      count: Number.isFinite(countParsed) && countParsed > 0 ? countParsed : Math.max(1, years.length),
      years,
    });
  }
  return items;
}

/**
 * Manually updates a saved club's name, short code, logo, country (with normalized
 * flag metadata), sport, gender, coach, honors, or competition links without merging records.
 */
export function updateTeamManually(
  allTeams: Team[],
  teamId: string,
  patch: UpdateTeamManualPatch
): { teams: Team[]; updatedTeam: Team | null } {
  const existing = allTeams.find((t) => t.id === teamId);
  if (!existing) return { teams: allTeams, updatedTeam: null };

  let nextCountry = existing.country;
  let nextCountryName = existing.countryName;
  let nextContinent = existing.continent;

  if (patch.country !== undefined) {
    const rawCountry = patch.country.trim();
    if (!rawCountry) {
      nextCountry = undefined;
      nextCountryName = undefined;
      nextContinent = undefined;
    } else {
      const meta = resolveCountryMeta(rawCountry);
      nextCountry = meta?.canonical || rawCountry;
      nextCountryName = meta?.nameAr || meta?.canonical || rawCountry;
      nextContinent = federationToContinent(meta?.federation) || existing.continent;
    }
  }

  const nextNameAr =
    patch.nameAr !== undefined ? patch.nameAr.trim() || existing.nameAr : existing.nameAr;
  const nextNameLatin =
    patch.nameLatin !== undefined
      ? patch.nameLatin.trim() || nextNameAr
      : existing.nameLatin;
  const nextShortCode =
    patch.shortCode !== undefined
      ? patch.shortCode.trim().toUpperCase().slice(0, 5) || existing.shortCode
      : existing.shortCode;

  let nextApiTeamId = existing.apiTeamId;
  if (patch.apiTeamId === null) {
    nextApiTeamId = undefined;
  } else if (typeof patch.apiTeamId === 'number' && Number.isFinite(patch.apiTeamId) && patch.apiTeamId > 0) {
    nextApiTeamId = Math.floor(patch.apiTeamId);
  }

  let nextFoundedYear = existing.foundedYear;
  if (patch.foundedYear === null) {
    nextFoundedYear = undefined;
  } else if (typeof patch.foundedYear === 'number' && Number.isFinite(patch.foundedYear) && patch.foundedYear > 1800) {
    nextFoundedYear = Math.floor(patch.foundedYear);
  }

  let nextHonors = existing.honors;
  if (patch.honors === null) {
    nextHonors = undefined;
  } else if (Array.isArray(patch.honors)) {
    nextHonors = patch.honors.length > 0 ? patch.honors : undefined;
  }

  let nextTitlesCount = existing.titlesCount;
  if (patch.titlesCount === null) {
    nextTitlesCount = undefined;
  } else if (typeof patch.titlesCount === 'number' && Number.isFinite(patch.titlesCount) && patch.titlesCount >= 0) {
    nextTitlesCount = Math.floor(patch.titlesCount);
  } else if (Array.isArray(nextHonors) && nextHonors.length > 0 && typeof nextTitlesCount !== 'number') {
    nextTitlesCount = nextHonors.reduce((acc, h) => acc + (h.count || 0), 0);
  }

  const nextCoachName =
    patch.coachName !== undefined ? patch.coachName.trim() || undefined : existing.coachName;
  const nextGender =
    patch.gender === null
      ? undefined
      : patch.gender !== undefined
      ? patch.gender
      : existing.gender;
  const nextSportType = patch.sportType !== undefined ? patch.sportType : existing.sportType;
  const nextNodeIds =
    patch.nodeIds !== undefined
      ? Array.from(new Set(patch.nodeIds.filter(Boolean)))
      : existing.nodeIds;

  const nextStadiumAr =
    patch.stadiumAr !== undefined
      ? patch.stadiumAr.trim() || undefined
      : existing.stadiumAr || existing.stadiumNameAr;
  const nextStadiumLatin =
    patch.stadiumLatin !== undefined
      ? patch.stadiumLatin.trim() || undefined
      : existing.stadiumLatin || existing.stadiumNameLatin;
  const nextStadiumCity =
    patch.stadiumCity !== undefined
      ? patch.stadiumCity.trim() || undefined
      : existing.stadiumCity;

  const updatedTeam: Team = {
    ...existing,
    nameAr: nextNameAr,
    nameLatin: nextNameLatin,
    shortCode: nextShortCode,
    sportType: nextSportType,
    ...(nextGender ? { gender: nextGender } : {}),
    nodeIds: nextNodeIds,
    colorHex: patch.colorHex !== undefined ? patch.colorHex : existing.colorHex,
    logoUrl: patch.logoUrl !== undefined ? patch.logoUrl.trim() || undefined : existing.logoUrl,
    country: nextCountry,
    countryName: nextCountryName,
    continent: nextContinent,
    stadiumAr: nextStadiumAr || nextStadiumLatin,
    stadiumNameAr: nextStadiumAr || nextStadiumLatin,
    stadiumLatin: nextStadiumLatin || nextStadiumAr,
    stadiumNameLatin: nextStadiumLatin || nextStadiumAr,
    stadiumCity: nextStadiumCity,
    coachName: nextCoachName,
    foundedYear: nextFoundedYear,
    ...(typeof nextTitlesCount === 'number' ? { titlesCount: nextTitlesCount } : {}),
    ...(nextHonors ? { honors: nextHonors } : {}),
    apiTeamId: nextApiTeamId,
    is_custom_edited: true,
  };

  if (patch.gender === null) {
    delete updatedTeam.gender;
  }
  if (!nextHonors) {
    delete updatedTeam.honors;
  }
  if (typeof nextTitlesCount !== 'number') {
    delete updatedTeam.titlesCount;
  }

  return {
    teams: allTeams.map((t) => (t.id === teamId ? updatedTeam : t)),
    updatedTeam,
  };
}

/**
 * Manually deletes a saved club record. If `reassignMatchesToTeamId` is supplied and points
 * to another valid club, matches referencing the deleted club are reassigned cleanly;
 * otherwise matches referencing the deleted club are removed so no orphan references remain.
 */
export function deleteTeamManually(
  allTeams: Team[],
  allMatches: MatchItem[],
  teamIdToDelete: string,
  reassignMatchesToTeamId?: string
): {
  teams: Team[];
  matches: MatchItem[];
  deleted: boolean;
  removedMatchCount: number;
  reassignedMatchCount: number;
} {
  const exists = allTeams.some((t) => t.id === teamIdToDelete);
  if (!exists) {
    return {
      teams: allTeams,
      matches: allMatches,
      deleted: false,
      removedMatchCount: 0,
      reassignedMatchCount: 0,
    };
  }

  const nextTeams = allTeams.filter((t) => t.id !== teamIdToDelete);
  const validReassignTarget =
    reassignMatchesToTeamId &&
    reassignMatchesToTeamId !== teamIdToDelete &&
    nextTeams.some((t) => t.id === reassignMatchesToTeamId)
      ? reassignMatchesToTeamId
      : undefined;

  let removedMatchCount = 0;
  let reassignedMatchCount = 0;
  const nextMatches: MatchItem[] = [];

  for (const match of allMatches) {
    const usesHome = match.homeTeamId === teamIdToDelete;
    const usesAway = match.awayTeamId === teamIdToDelete;
    if (!usesHome && !usesAway) {
      nextMatches.push(match);
      continue;
    }

    if (validReassignTarget) {
      const nextHome = usesHome ? validReassignTarget : match.homeTeamId;
      const nextAway = usesAway ? validReassignTarget : match.awayTeamId;
      if (nextHome === nextAway) {
        removedMatchCount += 1;
        continue;
      }
      reassignedMatchCount += 1;
      nextMatches.push({
        ...match,
        homeTeamId: nextHome,
        awayTeamId: nextAway,
      });
    } else {
      removedMatchCount += 1;
    }
  }

  return {
    teams: nextTeams,
    matches: nextMatches,
    deleted: true,
    removedMatchCount,
    reassignedMatchCount,
  };
}

/**
 * Adds a target competition nodeId to all selected clubs without creating duplicates.
 */
export function assignTeamsToCompetition(
  allTeams: Team[],
  selectedTeamIds: string[],
  targetNodeId: string
): { teams: Team[]; addedCount: number } {
  if (!targetNodeId || selectedTeamIds.length === 0) {
    return { teams: allTeams, addedCount: 0 };
  }
  const selectedSet = new Set(selectedTeamIds);
  let addedCount = 0;
  const nextTeams = allTeams.map((team) => {
    if (!selectedSet.has(team.id)) return team;
    if (team.nodeIds.includes(targetNodeId)) return team;
    addedCount += 1;
    return {
      ...team,
      nodeIds: [...team.nodeIds, targetNodeId],
    };
  });
  return { teams: nextTeams, addedCount };
}

export interface CreateCompetitionWithTeamsInput {
  sportType: SportType;
  parentId: string | null;
  nameAr: string;
  nameLatin?: string;
  kind?: CategoryKind;
  competitionFormat?: 'league' | 'cup' | 'groups_knockout';
  season?: string;
  country?: string;
  promotionCount?: number;
  relegationCount?: number;
  continentalZonePreset?: ContinentalZonePreset;
  africanCompCount?: number;
  selectedTeamIds: string[];
}

/**
 * Creates a brand-new competition node and transfers/links all selected saved clubs into it at once.
 */
export function createCompetitionWithTeams(
  categories: CategoryNode[],
  teams: Team[],
  input: CreateCompetitionWithTeamsInput
): {
  categories: CategoryNode[];
  teams: Team[];
  createdNode: CategoryNode;
  addedCount: number;
} {
  const cleanAr = input.nameAr.trim();
  const cleanLatin = (input.nameLatin || cleanAr).trim();
  const countryMeta = resolveCountryMeta(input.country || '');
  const scope = countryMeta ? 'club' : 'club';
  const season = input.season?.trim() || getDefaultSeasonForScope(scope);
  const siblings = categories.filter(
    (c) => c.sportType === input.sportType && (c.parentId || null) === (input.parentId || null)
  );
  const maxOrder = siblings.reduce((m, c) => Math.max(m, c.order || 0), 0);
  const newNodeId = `cat-${input.sportType}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;

  const createdNode: CategoryNode = {
    id: newNodeId,
    parentId: input.parentId || null,
    sportType: input.sportType,
    nameAr: cleanAr,
    nameLatin: cleanLatin,
    kind: input.kind || 'league',
    competitionFormat: input.competitionFormat || (input.kind === 'cup' ? 'cup' : 'league'),
    season,
    country: countryMeta?.canonical || input.country?.trim() || undefined,
    continent: federationToContinent(countryMeta?.federation),
    teamCount: Math.max(2, input.selectedTeamIds.length || 16),
    promotionCount: input.promotionCount ?? 0,
    relegationCount: input.relegationCount ?? 0,
    continentalZonePreset: input.continentalZonePreset || 'none',
    africanCompCount: input.africanCompCount ?? 0,
    logoUrl: makeCompetitionLogoUrl(cleanLatin || cleanAr, input.sportType),
    order: maxOrder + 1,
    is_custom_edited: true,
    is_protected_manual_source: true,
  };

  const nextCategories = [...categories, createdNode];
  const { teams: nextTeams, addedCount } = assignTeamsToCompetition(
    teams,
    input.selectedTeamIds,
    newNodeId
  );

  return {
    categories: nextCategories,
    teams: nextTeams,
    createdNode,
    addedCount,
  };
}
