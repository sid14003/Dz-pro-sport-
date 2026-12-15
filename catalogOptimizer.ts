import {
  AthleteItem,
  CategoryNode,
  MatchEvent,
  MatchItem,
  OddsApiDiscoveredSport,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
} from '../types/dzsport';
import { getCanonicalClubKey, isFinishedMatchStatus, isLiveMatchStatus, normalizeArabicText } from './standingsEngine';
import {
  areTeamCountriesCompatible,
  inferClubCountryFromFederationAndName,
  inferNodeCountryAndFederation,
  isPureCountryEntityName,
  makeCountryFlagDataUrl,
  resolveCountryMeta,
  resolveTeamCountryMeta,
} from './countryFlags';
import {
  inferAccurateGender,
  resolveClubHistoricalHonors,
  resolveCompetitionIntelligence,
} from './competitionIntelligence';
import {
  applySuppressionFilterToCatalog,
  type SuppressionSettingsLike,
} from './catalogSuppression';

export interface CatalogOptimizationStats {
  mergedTeams: number;
  removedMatches: number;
  removedEvents: number;
  compactedFields: number;
  splitConflictTeams?: number;
}

export function deduplicateMatchEvents(events?: MatchEvent[]): {
  events: MatchEvent[] | undefined;
  removedCount: number;
} {
  if (!Array.isArray(events) || events.length === 0) {
    return { events: undefined, removedCount: 0 };
  }

  const seen = new Map<string, MatchEvent>();
  let removedCount = 0;

  for (const ev of events) {
    if (!ev || (!ev.playerAr?.trim() && !ev.playerLatin?.trim())) {
      removedCount += 1;
      continue;
    }
    const cleanPlayer = normalizeArabicText(ev.playerLatin || ev.playerAr || '');
    const cleanMin = String(ev.minute || '').replace(/'/g, '').trim();
    const key = `${ev.side}|${ev.type}|${cleanMin}|${cleanPlayer}`;
    const prev = seen.get(key);
    if (!prev) {
      seen.set(key, ev);
    } else {
      removedCount += 1;
      // Keep the richer copy (with assist, period, or playerNumber)
      seen.set(key, {
        ...prev,
        ...ev,
        assistAr: ev.assistAr || prev.assistAr,
        assistLatin: ev.assistLatin || prev.assistLatin,
        playerOutAr: ev.playerOutAr || prev.playerOutAr,
        playerOutLatin: ev.playerOutLatin || prev.playerOutLatin,
        period: ev.period || prev.period,
        playerNumber: ev.playerNumber ?? prev.playerNumber,
      });
    }
  }

  const list = Array.from(seen.values());
  return {
    events: list.length > 0 ? list : undefined,
    removedCount,
  };
}

export function compactMatchItem(match: MatchItem): {
  match: MatchItem;
  removedEvents: number;
  compacted: boolean;
} {
  const { events: cleanEvents, removedCount: removedEvents } = deduplicateMatchEvents(match.events);
  let compacted = removedEvents > 0;

  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(match)) {
    if (value === undefined) {
      compacted = true;
      continue;
    }
    if (key === 'events') {
      if (cleanEvents && cleanEvents.length > 0) {
        cleaned.events = cleanEvents;
      } else {
        compacted = true;
      }
      continue;
    }
    if (Array.isArray(value) && value.length === 0) {
      compacted = true;
      continue;
    }
    if (typeof value === 'string' && value.trim() === '' && key !== 'round') {
      compacted = true;
      continue;
    }
    if (
      (key === 'penaltyHomeScore' ||
        key === 'penaltyAwayScore' ||
        key === 'regularHomeScore' ||
        key === 'regularAwayScore' ||
        key === 'extraTimeHomeScore' ||
        key === 'extraTimeAwayScore') &&
      value === null
    ) {
      compacted = true;
      continue;
    }
    cleaned[key] = value;
  }

  return {
    match: cleaned as unknown as MatchItem,
    removedEvents,
    compacted,
  };
}

function teamQualityScore(t: Team): number {
  let score = 0;
  if (t.apiTeamId || t.externalIds?.['football-data']) score += 4;
  if (t.logoUrl && !t.logoUrl.startsWith('data:image/svg+xml')) score += 3;
  if (t.stadiumAr || t.stadiumLatin || t.stadiumNameAr || t.stadiumNameLatin) score += 2;
  if (t.coachName) score += 1;
  score += Math.min(5, t.nodeIds?.length || 0);
  return score;
}

export function deduplicateTeamsList(
  teams: Team[],
  validCategoryIds?: Set<string>,
  categories: CategoryNode[] = []
): {
  teams: Team[];
  idRedirectMap: Map<string, string>;
  mergedCount: number;
} {
  const resultTeams: Team[] = [];
  const indexById = new Map<string, number>();
  const indicesByFdKey = new Map<string, number[]>();
  const indicesByClubKey = new Map<string, number[]>();
  const genderByIndex = new Map<number, 'W' | 'M'>();
  const nodeSetByIndex = new Map<number, Set<string>>();
  const idRedirectMap = new Map<string, string>();
  let mergedCount = 0;

  const mergeTwoTeams = (primary: Team, secondary: Team): Team => {
    const mergedNodes = Array.from(
      new Set([...(primary.nodeIds || []), ...(secondary.nodeIds || [])])
    ).filter((nid) => !validCategoryIds || validCategoryIds.has(nid));

    const mergedAltNames = Array.from(
      new Set([
        ...(primary.alternativeNames || []),
        ...(secondary.alternativeNames || []),
        secondary.nameAr,
        secondary.nameLatin,
      ].filter((x): x is string => Boolean(x && x.trim())))
    );

    const cleanCountry =
      resolveCountryMeta(primary.country)?.canonical ||
      resolveCountryMeta(secondary.country)?.canonical ||
      resolveTeamCountryMeta(primary, categories)?.canonical ||
      resolveTeamCountryMeta(secondary, categories)?.canonical;

    const historicalPreset = resolveClubHistoricalHonors(
      primary.nameLatin || secondary.nameLatin,
      primary.nameAr || secondary.nameAr
    );
    const mergedHonors =
      primary.honors && primary.honors.length > 0
        ? primary.honors
        : secondary.honors && secondary.honors.length > 0
        ? secondary.honors
        : historicalPreset?.honors;
    const mergedTitlesCount =
      typeof primary.titlesCount === 'number'
        ? primary.titlesCount
        : typeof secondary.titlesCount === 'number'
        ? secondary.titlesCount
        : historicalPreset?.titlesCount;

    return {
      ...secondary,
      ...primary,
      nameAr: primary.nameAr || secondary.nameAr,
      nameLatin: primary.nameLatin || secondary.nameLatin,
      gender: primary.gender || secondary.gender,
      foundedYear: primary.foundedYear ?? secondary.foundedYear,
      coachName: primary.coachName || secondary.coachName,
      stadiumAr: primary.stadiumAr || secondary.stadiumAr,
      stadiumLatin: primary.stadiumLatin || secondary.stadiumLatin,
      stadiumNameAr: primary.stadiumNameAr || secondary.stadiumNameAr,
      stadiumNameLatin: primary.stadiumNameLatin || secondary.stadiumNameLatin,
      stadiumCity: primary.stadiumCity || secondary.stadiumCity,
      ...(mergedHonors ? { honors: mergedHonors } : {}),
      ...(typeof mergedTitlesCount === 'number' ? { titlesCount: mergedTitlesCount } : {}),
      ...(cleanCountry ? { country: cleanCountry, countryName: cleanCountry } : {}),
      logoUrl:
        primary.logoUrl && !primary.logoUrl.startsWith('data:image/svg+xml')
          ? primary.logoUrl
          : secondary.logoUrl || primary.logoUrl,
      nodeIds: mergedNodes,
      ...(mergedAltNames.length > 0 ? { alternativeNames: mergedAltNames } : {}),
      externalIds: {
        ...(secondary.externalIds || {}),
        ...(primary.externalIds || {}),
      },
    };
  };

  for (const raw of teams) {
    if (!raw || !raw.id) continue;
    const cleanNodeIds = Array.from(
      new Set((raw.nodeIds || []).filter((nid) => !validCategoryIds || validCategoryIds.has(nid)))
    );
    const cleanedExplicitCountry = resolveCountryMeta(raw.country)?.canonical;
    const inferredGender =
      raw.gender === 'women' ||
      inferAccurateGender({
        id: `${raw.id} ${cleanNodeIds.join(' ')}`,
        nameAr: raw.nameAr,
        nameLatin: raw.nameLatin,
        gender: raw.gender,
      }) === 'women'
        ? 'women'
        : raw.gender;
    const historicalPreset =
      typeof raw.titlesCount !== 'number' && (!raw.honors || raw.honors.length === 0)
        ? resolveClubHistoricalHonors(raw.nameLatin, raw.nameAr)
        : undefined;
    const tm: Team = {
      ...raw,
      nodeIds: cleanNodeIds,
      ...(inferredGender ? { gender: inferredGender } : {}),
      country: cleanedExplicitCountry,
      countryName: resolveCountryMeta(raw.countryName)?.canonical || cleanedExplicitCountry,
      ...(historicalPreset
        ? {
            titlesCount: historicalPreset.titlesCount,
            honors: historicalPreset.honors,
          }
        : {}),
    };

    const fdId = tm.externalIds?.['football-data'] || (tm.apiTeamId ? String(tm.apiTeamId) : '');
    const genderTag: 'W' | 'M' = tm.gender === 'women' ? 'W' : 'M';

    let targetIdx: number | undefined = indexById.get(tm.id);

    if (targetIdx === undefined && fdId) {
      const fdKey = `fd:${tm.sportType}:${genderTag}:${fdId}`;
      const list = indicesByFdKey.get(fdKey) || [];
      for (const exIdx of list) {
        if (areTeamCountriesCompatible(resultTeams[exIdx], tm, categories)) {
          targetIdx = exIdx;
          break;
        }
      }
    }
    if (targetIdx === undefined) {
      const pureCountry = isPureCountryEntityName(tm.nameAr, tm.nameLatin);
      const clubKey = pureCountry
        ? `nation:${pureCountry.canonical.toLowerCase()}`
        : getCanonicalClubKey(tm);
      if (clubKey.length >= 3) {
        const ck = `${tm.sportType}:${genderTag}:${clubKey}`;
        const list = indicesByClubKey.get(ck) || [];
        const firstNode = cleanNodeIds[0] || '';
        for (const exIdx of list) {
          if (genderByIndex.get(exIdx) !== genderTag) continue;
          const ex = resultTeams[exIdx];
          if (firstNode && !pureCountry) {
            const exNodes = nodeSetByIndex.get(exIdx);
            const sharesNode = cleanNodeIds.some((nid) => exNodes?.has(nid));
            const bothSameResolvedCountry =
              Boolean(tm.country) && Boolean(ex.country) && tm.country === ex.country;
            if (!sharesNode && !bothSameResolvedCountry) continue;
          }
          if (!areTeamCountriesCompatible(ex, tm, categories)) continue;
          targetIdx = exIdx;
          break;
        }
      }
    }

    if (targetIdx !== undefined) {
      mergedCount += 1;
      const existing = resultTeams[targetIdx];
      let merged: Team;
      if (teamQualityScore(tm) > teamQualityScore(existing) && !existing.id.startsWith('fd-t-')) {
        idRedirectMap.set(existing.id, tm.id);
        merged = mergeTwoTeams(tm, existing);
        indexById.set(tm.id, targetIdx);
      } else {
        idRedirectMap.set(tm.id, existing.id);
        merged = mergeTwoTeams(existing, tm);
      }
      resultTeams[targetIdx] = merged;
      nodeSetByIndex.set(targetIdx, new Set(merged.nodeIds));
      continue;
    }

    const newIdx = resultTeams.length;
    resultTeams.push(tm);
    indexById.set(tm.id, newIdx);
    genderByIndex.set(newIdx, genderTag);
    nodeSetByIndex.set(newIdx, new Set(cleanNodeIds));

    if (fdId) {
      const fdKey = `fd:${tm.sportType}:${genderTag}:${fdId}`;
      const arr = indicesByFdKey.get(fdKey) || [];
      arr.push(newIdx);
      indicesByFdKey.set(fdKey, arr);
    }
    const pureCountryInsert = isPureCountryEntityName(tm.nameAr, tm.nameLatin);
    const clubKey = pureCountryInsert
      ? `nation:${pureCountryInsert.canonical.toLowerCase()}`
      : getCanonicalClubKey(tm);
    if (clubKey.length >= 3) {
      const ck = `${tm.sportType}:${genderTag}:${clubKey}`;
      const arr = indicesByClubKey.get(ck) || [];
      arr.push(newIdx);
      indicesByClubKey.set(ck, arr);
    }
  }

  return {
    teams: resultTeams,
    idRedirectMap,
    mergedCount,
  };
}

export function classifyMatchFormat(match: MatchItem, node?: CategoryNode): MatchItem {
  if (!node) return match;
  const roundAr = normalizeArabicText(match.round || '');
  const roundRaw = (match.round || '').toLowerCase();
  const isKnockoutRound =
    typeof match.cupStageIndex === 'number' ||
    roundAr.includes(normalizeArabicText('نهائي')) ||
    roundAr.includes(normalizeArabicText('نصف النهائي')) ||
    roundAr.includes(normalizeArabicText('ربع النهائي')) ||
    roundAr.includes(normalizeArabicText('ثمن النهائي')) ||
    roundAr.includes('دور 16') ||
    roundAr.includes('دور ال 16') ||
    roundAr.includes('دور 32') ||
    roundAr.includes(normalizeArabicText('الملحق')) ||
    /\b(final|semi|quarter|round of 16|last 16|playoff|knockout)\b/.test(roundRaw);

  const shouldBeCupMatch =
    node.kind === 'cup' ||
    (node.competitionFormat === 'groups_knockout' && isKnockoutRound) ||
    (node.competitionFormat === 'league_knockout' && isKnockoutRound);

  if (shouldBeCupMatch && !match.isCupMatch) {
    return { ...match, isCupMatch: true };
  }
  return match;
}

function matchRichnessScore(m: MatchItem): number {
  let score = 0;
  if (m.dataPriorityPolicy === 'admin_override') score += 1000;
  if (isFinishedMatchStatus(m.status)) score += 100;
  else if (isLiveMatchStatus(m.status)) score += 80;
  if (m.homeScore !== null && m.awayScore !== null) score += 20;
  if (typeof m.penaltyHomeScore === 'number') score += 10;
  score += Math.min(20, m.events?.length || 0);
  if (m.stats) score += 5;
  if (m.lineupHome?.length || m.lineupHomeDetails?.length) score += 6;
  if (m.venueName) score += 2;
  if (m.apiFixtureId) score += 3;
  return score;
}

function mergeDuplicateMatchPair(primary: MatchItem, secondary: MatchItem): MatchItem {
  const { events } = deduplicateMatchEvents([
    ...(primary.events || []),
    ...(secondary.events || []),
  ]);
  return {
    ...secondary,
    ...primary,
    venueName: primary.venueName || secondary.venueName,
    referee: primary.referee || secondary.referee,
    ...(events && events.length > 0 ? { events } : {}),
    stats: primary.stats || secondary.stats
      ? { ...(secondary.stats || {}), ...(primary.stats || {}) }
      : undefined,
    lineupHome: primary.lineupHome?.length ? primary.lineupHome : secondary.lineupHome,
    lineupAway: primary.lineupAway?.length ? primary.lineupAway : secondary.lineupAway,
    lineupHomeDetails: primary.lineupHomeDetails?.length
      ? primary.lineupHomeDetails
      : secondary.lineupHomeDetails,
    lineupAwayDetails: primary.lineupAwayDetails?.length
      ? primary.lineupAwayDetails
      : secondary.lineupAwayDetails,
    subsHome: primary.subsHome?.length ? primary.subsHome : secondary.subsHome,
    subsAway: primary.subsAway?.length ? primary.subsAway : secondary.subsAway,
    coachHome: primary.coachHome || secondary.coachHome,
    coachAway: primary.coachAway || secondary.coachAway,
    formationHome: primary.formationHome || secondary.formationHome,
    formationAway: primary.formationAway || secondary.formationAway,
    groupLabel: primary.groupLabel || secondary.groupLabel,
    isCupMatch: primary.isCupMatch ?? secondary.isCupMatch,
    cupStageIndex: primary.cupStageIndex ?? secondary.cupStageIndex,
    cupMatchIndex: primary.cupMatchIndex ?? secondary.cupMatchIndex,
    regularHomeScore: primary.regularHomeScore ?? secondary.regularHomeScore,
    regularAwayScore: primary.regularAwayScore ?? secondary.regularAwayScore,
    extraTimeHomeScore: primary.extraTimeHomeScore ?? secondary.extraTimeHomeScore,
    extraTimeAwayScore: primary.extraTimeAwayScore ?? secondary.extraTimeAwayScore,
    penaltyHomeScore: primary.penaltyHomeScore ?? secondary.penaltyHomeScore,
    penaltyAwayScore: primary.penaltyAwayScore ?? secondary.penaltyAwayScore,
  };
}

export function deduplicateMatchesList(
  matches: MatchItem[],
  categories: CategoryNode[]
): {
  matches: MatchItem[];
  removedCount: number;
  removedEvents: number;
} {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const byKey = new Map<string, MatchItem>();
  let removedCount = 0;
  let removedEvents = 0;

  for (const raw of matches) {
    if (!raw || !raw.id || !raw.homeTeamId || !raw.awayTeamId) {
      removedCount += 1;
      continue;
    }
    const classified = classifyMatchFormat(raw, catMap.get(raw.nodeId));
    const compacted = compactMatchItem(classified);
    removedEvents += compacted.removedEvents;
    const m = compacted.match;

    const apiKey = m.apiFixtureId
      ? `fd:${m.apiFixtureId}`
      : m.externalIds?.['football-data']
      ? `fd:${m.externalIds['football-data']}`
      : '';
    const pairKey = `${m.nodeId}|${m.season || ''}|${m.homeTeamId}|${m.awayTeamId}|${m.date || m.round}`;
    const canonicalKey = apiKey || pairKey;

    const existing = byKey.get(canonicalKey) || (apiKey ? byKey.get(pairKey) : undefined);
    if (!existing) {
      byKey.set(canonicalKey, m);
      if (apiKey) byKey.set(pairKey, m);
    } else {
      removedCount += 1;
      const merged =
        matchRichnessScore(m) > matchRichnessScore(existing)
          ? mergeDuplicateMatchPair(m, existing)
          : mergeDuplicateMatchPair(existing, m);
      byKey.set(canonicalKey, merged);
      if (apiKey) byKey.set(pairKey, merged);
    }
  }

  // Deduplicate map entries because apiKey + pairKey may point to same merged object
  const uniqueById = new Map<string, MatchItem>();
  for (const m of byKey.values()) {
    uniqueById.set(m.id, m);
  }

  return {
    matches: Array.from(uniqueById.values()),
    removedCount,
    removedEvents,
  };
}

/**
 * Detects and separates any club record whose competitions / matches span incompatible countries
 * or continental federations (e.g., Liverpool England in Premier League / UEFA CL merged with
 * Liverpool Uruguay in Copa Libertadores), preserving match links and transferring contaminated venue/coach data.
 */
export function repairCrossCountryTeamConflicts(params: {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
}): {
  teams: Team[];
  matches: MatchItem[];
  splitCount: number;
} {
  const { categories } = params;
  const catById = new Map(categories.map((c) => [c.id, c]));

  const workingTeams: Team[] = params.teams.map((t) => {
    const pureNation = isPureCountryEntityName(t.nameAr, t.nameLatin);
    const cleanExplicit = pureNation?.canonical || resolveCountryMeta(t.country)?.canonical;
    // If all valid nodeIds of this team were reclassified to another sport (e.g. ice_hockey / rugby), update team.sportType
    let effectiveSportType = t.sportType;
    const nodeSports = new Set<string>();
    for (const nid of t.nodeIds || []) {
      const cat = catById.get(nid);
      if (cat && cat.kind !== 'folder') {
        nodeSports.add(cat.sportType);
      }
    }
    if (nodeSports.size === 1) {
      const soleSport = Array.from(nodeSports)[0];
      if (soleSport && soleSport !== t.sportType) {
        effectiveSportType = soleSport;
      }
    }
    return {
      ...t,
      sportType: effectiveSportType,
      ...(cleanExplicit
        ? {
            country: cleanExplicit,
            countryName: pureNation?.canonical || resolveCountryMeta(t.countryName)?.canonical || cleanExplicit,
          }
        : { country: undefined, countryName: resolveCountryMeta(t.countryName)?.canonical }),
    };
  });

  const workingMatches = [...params.matches];
  const matchesByTeamId = new Map<string, number[]>();
  for (let mi = 0; mi < workingMatches.length; mi++) {
    const m = workingMatches[mi];
    if (m.homeTeamId) {
      const hArr = matchesByTeamId.get(m.homeTeamId) || [];
      hArr.push(mi);
      matchesByTeamId.set(m.homeTeamId, hArr);
    }
    if (m.awayTeamId && m.awayTeamId !== m.homeTeamId) {
      const aArr = matchesByTeamId.get(m.awayTeamId) || [];
      aArr.push(mi);
      matchesByTeamId.set(m.awayTeamId, aArr);
    }
  }

  let splitCount = 0;

  interface NodeBucket {
    bucketKey: string;
    countryCanonical?: string;
    federation?: string;
    nodeIds: Set<string>;
    isDomestic: boolean;
    score: number;
  }

  const classifyNodeForTeam = (
    tm: Team,
    nid: string
  ): { bucketKey: string; countryCanonical?: string; federation?: string; isDomestic: boolean } | null => {
    const info = inferNodeCountryAndFederation(nid, categories);
    if (info.isDomestic && info.country) {
      return {
        bucketKey: `c:${info.country.canonical}`,
        countryCanonical: info.country.canonical,
        federation: info.country.federation,
        isDomestic: true,
      };
    }
    if (info.federation) {
      const compCodeMatch = nid.match(/^fd-([a-z0-9-]+)$/i);
      const compCode = compCodeMatch ? compCodeMatch[1].toUpperCase() : undefined;
      const byClub = inferClubCountryFromFederationAndName(
        `${tm.nameLatin || ''} ${tm.nameAr || ''}`,
        info.federation,
        compCode
      );
      if (byClub) {
        return {
          bucketKey: `c:${byClub.canonical}`,
          countryCanonical: byClub.canonical,
          federation: byClub.federation,
          isDomestic: false,
        };
      }
      return {
        bucketKey: `f:${info.federation}`,
        federation: info.federation,
        isDomestic: false,
      };
    }
    return null;
  };

  const addedTeams: Team[] = [];
  const usedIds = new Set(workingTeams.map((t) => t.id));
  const initialCount = workingTeams.length;
  const indicesBySportClubKey = new Map<string, number[]>();
  for (let ti = 0; ti < initialCount; ti++) {
    const wt = workingTeams[ti];
    if (!wt || wt.sportType !== 'football') continue;
    const ck = getCanonicalClubKey(wt);
    if (ck.length >= 2) {
      const bk = `${wt.sportType}::${ck}`;
      const arr = indicesBySportClubKey.get(bk) || [];
      arr.push(ti);
      indicesBySportClubKey.set(bk, arr);
    }
  }

  for (let i = 0; i < initialCount; i++) {
    const tm = workingTeams[i];
    if (!tm || tm.sportType !== 'football') continue;

    const teamMatchIndices = matchesByTeamId.get(tm.id) || [];
    const matchNodeIds = new Set<string>();
    const matchCountByNode = new Map<string, number>();
    for (const mi of teamMatchIndices) {
      const m = workingMatches[mi];
      matchNodeIds.add(m.nodeId);
      matchCountByNode.set(m.nodeId, (matchCountByNode.get(m.nodeId) || 0) + 1);
    }

    const allNodes = Array.from(new Set([...(tm.nodeIds || []), ...matchNodeIds]));
    const buckets = new Map<string, NodeBucket>();
    const unclassifiedNodes = new Set<string>();

    for (const nid of allNodes) {
      const cls = classifyNodeForTeam(tm, nid);
      if (!cls) {
        unclassifiedNodes.add(nid);
        continue;
      }
      const existing = buckets.get(cls.bucketKey);
      const nodeWeight =
        (cls.isDomestic ? 4 : 2) +
        (matchCountByNode.get(nid) || 0) +
        (cls.countryCanonical && cls.countryCanonical === tm.country ? 3 : 0);
      if (existing) {
        existing.nodeIds.add(nid);
        existing.isDomestic = existing.isDomestic || cls.isDomestic;
        existing.score += nodeWeight;
      } else {
        buckets.set(cls.bucketKey, {
          bucketKey: cls.bucketKey,
          countryCanonical: cls.countryCanonical,
          federation: cls.federation,
          nodeIds: new Set([nid]),
          isDomestic: cls.isDomestic,
          score: nodeWeight,
        });
      }
    }

    const bucketList = Array.from(buckets.values());
    if (bucketList.length <= 1) {
      const resolved = resolveTeamCountryMeta(tm, categories)?.canonical;
      if (resolved && !tm.country) {
        workingTeams[i] = { ...tm, country: resolved, countryName: resolved };
      }
      continue;
    }

    const distinctCountries = new Set(bucketList.map((b) => b.countryCanonical).filter(Boolean));
    const distinctFeds = new Set(bucketList.map((b) => b.federation).filter(Boolean));
    const hasConflict = distinctCountries.size > 1 || distinctFeds.size > 1;
    if (!hasConflict) {
      const resolved = Array.from(distinctCountries)[0] || resolveTeamCountryMeta(tm, categories)?.canonical;
      if (resolved && !tm.country) {
        workingTeams[i] = { ...tm, country: resolved, countryName: resolved };
      }
      continue;
    }

    bucketList.sort((a, b) => b.score - a.score);
    const primaryBucket = bucketList[0];
    const secondaryBuckets = bucketList.slice(1);

    const primaryNodeSet = new Set([...primaryBucket.nodeIds, ...unclassifiedNodes]);
    const secondaryNodeToTeamId = new Map<string, string>();
    const currentStadium = (tm.stadiumLatin || tm.stadiumNameLatin || tm.stadiumAr || '').trim();
    let stadiumBelongsToSecondary = false;
    const primaryHomeHasStadium = Boolean(
      currentStadium &&
        teamMatchIndices.some((mi) => {
          const m = workingMatches[mi];
          return (
            primaryNodeSet.has(m.nodeId) &&
            m.homeTeamId === tm.id &&
            m.venueName?.trim().toLowerCase() === currentStadium.toLowerCase()
          );
        })
    );

    const tmClubKey = getCanonicalClubKey(tm);
    for (const sec of secondaryBuckets) {
      const secNodeIds = Array.from(sec.nodeIds);
      const secCountry = sec.countryCanonical;

      let secHomeVenueMatch: MatchItem | undefined;
      let secHomeCoachMatch: MatchItem | undefined;
      for (const mi of teamMatchIndices) {
        const m = workingMatches[mi];
        if (!sec.nodeIds.has(m.nodeId) || m.homeTeamId !== tm.id) continue;
        if (!secHomeVenueMatch && m.venueName?.trim()) secHomeVenueMatch = m;
        if (!secHomeCoachMatch && m.coachHome?.trim()) secHomeCoachMatch = m;
      }

      const secStadiumMatchesCurrent = Boolean(
        currentStadium &&
          !primaryHomeHasStadium &&
          (secHomeVenueMatch?.venueName?.trim().toLowerCase() === currentStadium.toLowerCase() ||
            (primaryBucket.countryCanonical === 'England' &&
              secCountry === 'Uruguay' &&
              /belvedere/i.test(currentStadium)))
      );
      if (secStadiumMatchesCurrent) {
        stadiumBelongsToSecondary = true;
      }
      const secCoachToTransfer =
        (secHomeCoachMatch?.coachHome && secHomeCoachMatch.coachHome === tm.coachName) ||
        (secStadiumMatchesCurrent &&
          primaryBucket.countryCanonical === 'England' &&
          secCountry === 'Uruguay' &&
          /fossati/i.test(tm.coachName || ''))
          ? tm.coachName
          : undefined;

      let existingSplitIdx = -1;
      if (secCountry && tmClubKey.length >= 2) {
        const splitCands = indicesBySportClubKey.get(`${tm.sportType}::${tmClubKey}`) || [];
        for (const cIdx of splitCands) {
          if (cIdx === i) continue;
          const cand = workingTeams[cIdx];
          if (resolveTeamCountryMeta(cand, categories)?.canonical === secCountry) {
            existingSplitIdx = cIdx;
            break;
          }
        }
      }

      let splitTeamId: string;
      if (existingSplitIdx >= 0) {
        const ex = workingTeams[existingSplitIdx];
        splitTeamId = ex.id;
        workingTeams[existingSplitIdx] = {
          ...ex,
          nodeIds: Array.from(new Set([...(ex.nodeIds || []), ...secNodeIds])),
          ...(secCountry ? { country: secCountry, countryName: secCountry } : {}),
          ...(secStadiumMatchesCurrent && !ex.stadiumLatin
            ? { stadiumLatin: currentStadium, stadiumNameLatin: currentStadium }
            : {}),
          ...(secCoachToTransfer && !ex.coachName ? { coachName: secCoachToTransfer } : {}),
        };
      } else {
        const slug = (secCountry || sec.federation || 'alt')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '');
        splitTeamId = `${tm.id}-sep-${slug}`;
        while (usedIds.has(splitTeamId)) {
          splitTeamId = `${splitTeamId}-x`;
        }
        usedIds.add(splitTeamId);
        const splitTeam: Team = {
          id: splitTeamId,
          nameAr: tm.nameAr,
          nameLatin: tm.nameLatin,
          shortCode: tm.shortCode,
          colorHex: tm.colorHex,
          sportType: tm.sportType,
          nodeIds: secNodeIds,
          ...(secCountry ? { country: secCountry, countryName: secCountry } : {}),
          ...(secStadiumMatchesCurrent
            ? { stadiumLatin: currentStadium, stadiumNameLatin: currentStadium }
            : secHomeVenueMatch?.venueName
            ? { stadiumLatin: secHomeVenueMatch.venueName, stadiumNameLatin: secHomeVenueMatch.venueName }
            : {}),
          ...(secCoachToTransfer ? { coachName: secCoachToTransfer } : {}),
        };
        addedTeams.push(splitTeam);
      }

      for (const snid of secNodeIds) {
        secondaryNodeToTeamId.set(snid, splitTeamId);
      }
      if (secCoachToTransfer && tm.coachName === secCoachToTransfer) {
        workingTeams[i] = { ...workingTeams[i], coachName: undefined };
      }
      splitCount += 1;
    }

    const updatedPrimary: Team = {
      ...workingTeams[i],
      nodeIds: (workingTeams[i].nodeIds || []).filter((nid) => primaryNodeSet.has(nid)),
      ...(primaryBucket.countryCanonical
        ? {
            country: primaryBucket.countryCanonical,
            countryName: primaryBucket.countryCanonical,
          }
        : {}),
    };
    if (stadiumBelongsToSecondary) {
      delete updatedPrimary.stadiumAr;
      delete updatedPrimary.stadiumNameAr;
      delete updatedPrimary.stadiumLatin;
      delete updatedPrimary.stadiumNameLatin;
      delete updatedPrimary.stadiumCity;
      delete updatedPrimary.stadiumCapacity;
    }
    workingTeams[i] = updatedPrimary;

    // Only update matches belonging to THIS team (O(deg(team)) instead of scanning entire match array)
    for (const mi of teamMatchIndices) {
      const m = workingMatches[mi];
      const targetSplitId = secondaryNodeToTeamId.get(m.nodeId);
      if (!targetSplitId) continue;
      const nextHome = m.homeTeamId === tm.id ? targetSplitId : m.homeTeamId;
      const nextAway = m.awayTeamId === tm.id ? targetSplitId : m.awayTeamId;
      if (nextHome !== m.homeTeamId || nextAway !== m.awayTeamId) {
        workingMatches[mi] = { ...m, homeTeamId: nextHome, awayTeamId: nextAway };
      }
    }
  }

  return {
    teams: [...workingTeams, ...addedTeams],
    matches: workingMatches,
    splitCount,
  };
}

function remapGroupRecordIds(
  groupMap: Record<string, string> | undefined,
  idRedirectMap: Map<string, string>
): { map: Record<string, string> | undefined; changed: boolean } {
  if (!groupMap || idRedirectMap.size === 0) return { map: groupMap, changed: false };
  const next: Record<string, string> = {};
  let changed = false;
  for (const [tid, lbl] of Object.entries(groupMap)) {
    const targetTid = idRedirectMap.get(tid) || tid;
    if (targetTid !== tid) changed = true;
    if (!next[targetTid] || targetTid === tid) {
      next[targetTid] = lbl;
    }
  }
  return { map: changed ? next : groupMap, changed };
}

function categoryRichnessScore(c: CategoryNode, childCount: number): number {
  let score = 0;
  if (c.is_custom_edited) score += 20;
  if (c.id.startsWith('fd-') || c.id.startsWith('curated-')) score += 6;
  if (c.externalIds?.['football-data-code']) score += 4;
  if (c.externalIds?.['the-odds-api']) score += 3;
  if (c.logoUrl && !c.logoUrl.startsWith('data:image/svg+xml')) score += 3;
  score += Math.min(10, childCount);
  if (/[\u0600-\u06FF]/.test(c.nameAr || '')) score += 2;
  return score;
}

function normalizeCompetitionTitleKey(nameLatin?: string, nameAr?: string): string {
  const lat = (nameLatin || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (lat.length >= 3) return lat;
  return normalizeArabicText(nameAr || '');
}

/**
 * Merges duplicate sibling country folders (e.g. fb-country-usa + fb-country-united-states)
 * and duplicate sibling competitions sharing the same (sportType, parentId, canonicalCountry/code/name),
 * redirecting all child parentIds, team.nodeIds, match.nodeId, adjustments.nodeId, and topScorers.nodeId.
 */
export function deduplicateCategoryNodes(params: {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes?: AthleteItem[];
  adjustments?: StandingManualAdjustment[];
  topScorers?: TopScorerItem[];
}): {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes: AthleteItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  catRedirectMap: Map<string, string>;
  mergedCount: number;
} {
  const rawCats = params.categories || [];
  const childCounts = new Map<string, number>();
  for (const c of rawCats) {
    if (c.parentId) childCounts.set(c.parentId, (childCounts.get(c.parentId) || 0) + 1);
  }

  // Pass 1: Merge duplicate country folders sharing (sportType, parentId, canonicalCountry)
  const folderBuckets = new Map<string, CategoryNode[]>();
  const nonGroupedFolders: CategoryNode[] = [];
  for (const c of rawCats) {
    if (c.kind !== 'folder') continue;
    const isCountryParent =
      c.parentId === 'fb-countries' ||
      Boolean(c.parentId && c.parentId.endsWith('-countries')) ||
      c.id.includes('-country-');
    const cMeta = isCountryParent
      ? resolveCountryMeta(c.country || c.nameLatin || c.nameAr)
      : undefined;
    if (cMeta) {
      const fk = `${c.sportType}::${c.parentId || 'ROOT'}::${cMeta.canonical}`;
      const arr = folderBuckets.get(fk) || [];
      arr.push(c);
      folderBuckets.set(fk, arr);
    } else {
      nonGroupedFolders.push(c);
    }
  }

  const catRedirectMap = new Map<string, string>();
  const mergedFolders: CategoryNode[] = [...nonGroupedFolders];
  let mergedCount = 0;

  for (const group of folderBuckets.values()) {
    if (group.length === 1) {
      const f = group[0];
      const meta = resolveCountryMeta(f.country || f.nameLatin || f.nameAr);
      mergedFolders.push(
        meta && !f.is_custom_edited
          ? {
              ...f,
              nameAr: f.nameAr || meta.nameAr,
              nameLatin: meta.canonical,
              country: meta.canonical,
              logoUrl:
                f.logoUrl && !f.logoUrl.startsWith('data:image/svg+xml')
                  ? f.logoUrl
                  : makeCountryFlagDataUrl(meta.code, meta.canonical),
            }
          : f
      );
      continue;
    }
    const meta = resolveCountryMeta(group[0].country || group[0].nameLatin || group[0].nameAr);
    const canonicalSlug = (meta?.canonical || group[0].nameLatin || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');

    const sorted = [...group].sort((a, b) => {
      const aCanonicalId = a.id.endsWith(`-country-${canonicalSlug}`) ? 1 : 0;
      const bCanonicalId = b.id.endsWith(`-country-${canonicalSlug}`) ? 1 : 0;
      if (aCanonicalId !== bCanonicalId) return bCanonicalId - aCanonicalId;
      return (
        categoryRichnessScore(b, childCounts.get(b.id) || 0) -
        categoryRichnessScore(a, childCounts.get(a.id) || 0)
      );
    });
    const winner = sorted[0];
    const mergedWinner: CategoryNode = {
      ...winner,
      nameAr: meta?.nameAr || winner.nameAr,
      nameLatin: meta?.canonical || winner.nameLatin,
      country: meta?.canonical || winner.country,
      logoUrl:
        winner.logoUrl && !winner.logoUrl.startsWith('data:image/svg+xml')
          ? winner.logoUrl
          : meta
          ? makeCountryFlagDataUrl(meta.code, meta.canonical)
          : winner.logoUrl,
      order: Math.min(...group.map((g) => g.order || 999)),
    };
    mergedFolders.push(mergedWinner);
    for (let i = 1; i < sorted.length; i++) {
      catRedirectMap.set(sorted[i].id, mergedWinner.id);
      mergedCount += 1;
    }
  }

  // Pass 2: Remap parentId of all leaf/sub categories & deduplicate sibling leaves sharing code/oddsKey/title
  const leafBuckets = new Map<string, CategoryNode[]>();
  const leaves: CategoryNode[] = [];
  for (const c of rawCats) {
    if (c.kind === 'folder') continue;
    const remappedParent = c.parentId ? catRedirectMap.get(c.parentId) || c.parentId : null;
    const node = remappedParent !== c.parentId ? { ...c, parentId: remappedParent } : c;
    leaves.push(node);
  }

  for (const leaf of leaves) {
    const genderTag = leaf.gender === 'women' || leaf.genderCategory === 'women' ? 'W' : 'M';
    const fdCode = (leaf.externalIds?.['football-data-code'] || '').trim().toUpperCase();
    const oddsKey = (leaf.externalIds?.['the-odds-api'] || '').trim().toLowerCase();
    const dzSource = (leaf.externalIds?.['dz-source'] || '').trim().toLowerCase();
    const dzDivision = (leaf.externalIds?.['dz-division'] || '').trim().toLowerCase();
    const titleKey = normalizeCompetitionTitleKey(leaf.nameLatin, leaf.nameAr);
    const parentBucket = leaf.parentId || 'ROOT';
    const dedupKey = fdCode
      ? `${leaf.sportType}::${parentBucket}::${genderTag}::fd:${fdCode}`
      : oddsKey
      ? `${leaf.sportType}::${parentBucket}::${genderTag}::odds:${oddsKey}`
      : dzSource
      ? `${leaf.sportType}::${parentBucket}::${leaf.kind}::${genderTag}::dz:${dzSource}:${dzDivision || leaf.id}`
      : leaf.id.startsWith('dz-lrf-')
      ? `${leaf.sportType}::${parentBucket}::${leaf.kind}::${genderTag}::id:${leaf.id}`
      : `${leaf.sportType}::${parentBucket}::${leaf.kind}::${genderTag}::name:${titleKey || leaf.id}`;
    const arr = leafBuckets.get(dedupKey) || [];
    arr.push(leaf);
    leafBuckets.set(dedupKey, arr);
  }

  const mergedLeaves: CategoryNode[] = [];
  for (const group of leafBuckets.values()) {
    if (group.length === 1) {
      mergedLeaves.push(group[0]);
      continue;
    }
    const sorted = [...group].sort(
      (a, b) =>
        categoryRichnessScore(b, childCounts.get(b.id) || 0) -
        categoryRichnessScore(a, childCounts.get(a.id) || 0)
    );
    const winner = sorted[0];
    let mergedExternalIds = { ...(winner.externalIds || {}) };
    let mergedUpcoming = [...(winner.upcomingSeasons || [])];
    let mergedArchived = [...(winner.archivedSeasons || [])];
    let mergedTeamGroupMap = { ...(winner.teamGroupMap || {}) };
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      catRedirectMap.set(dup.id, winner.id);
      mergedCount += 1;
      mergedExternalIds = { ...(dup.externalIds || {}), ...mergedExternalIds };
      if (dup.upcomingSeasons) mergedUpcoming.push(...dup.upcomingSeasons);
      if (dup.archivedSeasons) mergedArchived.push(...dup.archivedSeasons);
      if (dup.teamGroupMap) mergedTeamGroupMap = { ...dup.teamGroupMap, ...mergedTeamGroupMap };
    }
    mergedLeaves.push({
      ...winner,
      ...(Object.keys(mergedExternalIds).length > 0 ? { externalIds: mergedExternalIds } : {}),
      ...(mergedUpcoming.length > 0 ? { upcomingSeasons: Array.from(new Set(mergedUpcoming)) } : {}),
      ...(mergedArchived.length > 0 ? { archivedSeasons: Array.from(new Set(mergedArchived)) } : {}),
      ...(Object.keys(mergedTeamGroupMap).length > 0 ? { teamGroupMap: mergedTeamGroupMap } : {}),
    });
  }

  // Deduplicate exact IDs if any slipped through
  const seenIds = new Set<string>();
  const finalCategories: CategoryNode[] = [];
  for (const c of [...mergedFolders, ...mergedLeaves]) {
    if (seenIds.has(c.id)) continue;
    seenIds.add(c.id);
    finalCategories.push(c);
  }

  if (catRedirectMap.size === 0) {
    return {
      categories: finalCategories,
      teams: params.teams,
      matches: params.matches,
      athletes: params.athletes || [],
      adjustments: params.adjustments || [],
      topScorers: params.topScorers || [],
      catRedirectMap,
      mergedCount,
    };
  }

  const nextTeams = params.teams.map((tm) => {
    let changed = false;
    const mapped = (tm.nodeIds || []).map((nid) => {
      const target = catRedirectMap.get(nid);
      if (target && target !== nid) {
        changed = true;
        return target;
      }
      return nid;
    });
    return changed ? { ...tm, nodeIds: Array.from(new Set(mapped)) } : tm;
  });

  const nextMatches = params.matches.map((m) => {
    const target = catRedirectMap.get(m.nodeId);
    return target && target !== m.nodeId ? { ...m, nodeId: target } : m;
  });

  const nextAthletes = (params.athletes || []).map((a) => {
    if (!a.nodeId) return a;
    const target = catRedirectMap.get(a.nodeId);
    return target && target !== a.nodeId ? { ...a, nodeId: target } : a;
  });

  const nextAdjustments = (params.adjustments || []).map((adj) => {
    const target = catRedirectMap.get(adj.nodeId);
    return target && target !== adj.nodeId ? { ...adj, nodeId: target } : adj;
  });

  const nextScorers = (params.topScorers || []).map((sc) => {
    const target = catRedirectMap.get(sc.nodeId);
    return target && target !== sc.nodeId ? { ...sc, nodeId: target } : sc;
  });

  return {
    categories: finalCategories,
    teams: nextTeams,
    matches: nextMatches,
    athletes: nextAthletes,
    adjustments: nextAdjustments,
    topScorers: nextScorers,
    catRedirectMap,
    mergedCount,
  };
}

export function compactAndClassifyCatalog(params: {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments?: StandingManualAdjustment[];
  topScorers?: TopScorerItem[];
  settings?: SuppressionSettingsLike | null;
}): {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  idRedirectMap: Map<string, string>;
  stats: CatalogOptimizationStats;
} {
  const suppressed = params.settings
    ? applySuppressionFilterToCatalog({
        categories: params.categories,
        teams: params.teams,
        matches: params.matches,
        adjustments: params.adjustments,
        topScorers: params.topScorers,
        settings: params.settings,
      })
    : {
        categories: params.categories,
        teams: params.teams,
        matches: params.matches,
        adjustments: params.adjustments || [],
        topScorers: params.topScorers || [],
      };

  const catDeduped = deduplicateCategoryNodes({
    categories: suppressed.categories,
    teams: suppressed.teams,
    matches: suppressed.matches,
    adjustments: suppressed.adjustments,
    topScorers: suppressed.topScorers,
  });

  const repaired = repairCrossCountryTeamConflicts({
    categories: catDeduped.categories,
    teams: catDeduped.teams,
    matches: catDeduped.matches,
  });

  const validCatIds = new Set(catDeduped.categories.map((c) => c.id));
  const { teams: dedupTeams, idRedirectMap, mergedCount } = deduplicateTeamsList(
    repaired.teams,
    validCatIds,
    catDeduped.categories
  );

  // Follow transitive redirects just in case a -> b -> c occurred
  if (idRedirectMap.size > 0) {
    for (const [fromId, toId] of Array.from(idRedirectMap.entries())) {
      let cur = toId;
      const seen = new Set<string>([fromId]);
      while (idRedirectMap.has(cur) && !seen.has(cur)) {
        seen.add(cur);
        cur = idRedirectMap.get(cur)!;
      }
      idRedirectMap.set(fromId, cur);
    }
  }

  const remappedCategories =
    idRedirectMap.size === 0
      ? catDeduped.categories
      : catDeduped.categories.map((cat) => {
          if (!cat.teamGroupMap && !cat.seasonTeamGroupMap) return cat;
          const mainMap = remapGroupRecordIds(cat.teamGroupMap, idRedirectMap);
          let seasonalChanged = false;
          let nextSeasonGroupMap = cat.seasonTeamGroupMap;
          if (cat.seasonTeamGroupMap) {
            const draft: Record<string, Record<string, string>> = {};
            for (const [sKey, sMap] of Object.entries(cat.seasonTeamGroupMap)) {
              const res = remapGroupRecordIds(sMap, idRedirectMap);
              if (res.changed) seasonalChanged = true;
              if (res.map) draft[sKey] = res.map;
            }
            if (seasonalChanged) nextSeasonGroupMap = draft;
          }
          if (!mainMap.changed && !seasonalChanged) return cat;
          return {
            ...cat,
            ...(mainMap.map ? { teamGroupMap: mainMap.map } : {}),
            ...(nextSeasonGroupMap ? { seasonTeamGroupMap: nextSeasonGroupMap } : {}),
          };
        });

  const nextCategories = remappedCategories.map((cat) => {
    if (cat.kind === 'folder') {
      const folderGender = inferAccurateGender(cat);
      if (folderGender === 'women' && cat.gender !== 'women') {
        return { ...cat, gender: 'women' as const, genderCategory: 'women' as const };
      }
      return cat;
    }
    const intel = resolveCompetitionIntelligence(cat, remappedCategories);
    const nextGender: 'men' | 'women' | 'open' | undefined =
      cat.gender === 'women' || cat.genderCategory === 'women' || intel.gender === 'women'
        ? 'women'
        : cat.gender;
    const nextGenderCategory: 'men' | 'women' | undefined =
      nextGender === 'women' ? 'women' : nextGender === 'men' ? 'men' : undefined;
    if (cat.is_custom_edited) {
      if (nextGender === 'women' && (cat.gender !== 'women' || cat.genderCategory !== 'women')) {
        return { ...cat, gender: 'women' as const, genderCategory: 'women' as const };
      }
      return cat;
    }
    if (!intel.matchedKey) {
      if (nextGender === 'women' && (cat.gender !== 'women' || cat.genderCategory !== 'women')) {
        return { ...cat, gender: 'women' as const, genderCategory: 'women' as const };
      }
      return cat;
    }
    const hasAssignedGroups =
      cat.competitionFormat === 'groups_knockout' &&
      (Object.keys(cat.teamGroupMap || {}).length > 0 ||
        Object.keys(cat.seasonTeamGroupMap || {}).length > 0);
    const effectiveFormat =
      hasAssignedGroups && intel.competitionFormat === 'league'
        ? 'groups_knockout'
        : intel.competitionFormat;
    return {
      ...cat,
      kind: intel.kind,
      competitionFormat: effectiveFormat,
      competitionScope: intel.competitionScope,
      ...(nextGender ? { gender: nextGender } : {}),
      ...(nextGenderCategory ? { genderCategory: nextGenderCategory } : {}),
      ...(intel.country && !cat.country ? { country: intel.country } : {}),
      ...(intel.federation && !cat.federation ? { federation: String(intel.federation) } : {}),
      ...(typeof intel.teamCount === 'number' ? { teamCount: intel.teamCount } : {}),
      ...(intel.continentalZonePreset ? { continentalZonePreset: intel.continentalZonePreset } : {}),
      ...(intel.continentalLabelAr ? { continentalLabelAr: intel.continentalLabelAr } : {}),
      ...(intel.continentalLabelLatin ? { continentalLabelLatin: intel.continentalLabelLatin } : {}),
      ...(typeof intel.africanCompCount === 'number' ? { africanCompCount: intel.africanCompCount } : {}),
      ...(intel.secondaryContinentalPreset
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
      ...(typeof intel.promotionCount === 'number' ? { promotionCount: intel.promotionCount } : {}),
      ...(typeof intel.relegationCount === 'number' ? { relegationCount: intel.relegationCount } : {}),
    };
  });

  const remappedMatches = repaired.matches.map((m) => {
    const nextHome = idRedirectMap.get(m.homeTeamId) || m.homeTeamId;
    const nextAway = idRedirectMap.get(m.awayTeamId) || m.awayTeamId;
    if (nextHome === m.homeTeamId && nextAway === m.awayTeamId) return m;
    return { ...m, homeTeamId: nextHome, awayTeamId: nextAway };
  });

  const {
    matches: dedupMatches,
    removedCount,
    removedEvents,
  } = deduplicateMatchesList(remappedMatches, nextCategories);

  const adjByKey = new Map<string, StandingManualAdjustment>();
  for (const adj of catDeduped.adjustments || []) {
    if (!adj || !adj.nodeId || !adj.teamId) continue;
    const targetTeamId = idRedirectMap.get(adj.teamId) || adj.teamId;
    const key = `${adj.nodeId}::${adj.season || ''}::${targetTeamId}`;
    const existing = adjByKey.get(key);
    if (!existing) {
      adjByKey.set(key, targetTeamId === adj.teamId ? adj : { ...adj, teamId: targetTeamId });
    } else {
      const existingIsManual = existing.source && existing.source !== 'api_import';
      const candIsManual = adj.source && adj.source !== 'api_import';
      const candPlayed = adj.overridePlayed ?? -1;
      const existingPlayed = existing.overridePlayed ?? -1;
      if ((candIsManual && !existingIsManual) || (!existingIsManual && candPlayed > existingPlayed)) {
        adjByKey.set(key, targetTeamId === adj.teamId ? adj : { ...adj, teamId: targetTeamId });
      }
    }
  }

  const remappedScorers = (catDeduped.topScorers || []).map((sc) => {
    if (!sc.teamId) return sc;
    const targetTeamId = idRedirectMap.get(sc.teamId) || sc.teamId;
    return targetTeamId === sc.teamId ? sc : { ...sc, teamId: targetTeamId };
  });

  return {
    categories: nextCategories,
    teams: dedupTeams,
    matches: dedupMatches,
    adjustments: Array.from(adjByKey.values()),
    topScorers: remappedScorers,
    idRedirectMap,
    stats: {
      mergedTeams: mergedCount,
      removedMatches: removedCount,
      removedEvents,
      compactedFields: removedCount + removedEvents + mergedCount + repaired.splitCount,
      splitConflictTeams: repaired.splitCount,
    },
  };
}

export function compactOddsSyncConfigForStorage(
  discoveredSports?: OddsApiDiscoveredSport[]
): OddsApiDiscoveredSport[] {
  if (!Array.isArray(discoveredSports) || discoveredSports.length === 0) return [];
  return discoveredSports.map((s) => ({
    key: s.key,
    group: s.group,
    title: s.title,
    active: Boolean(s.active),
    sportType: s.sportType,
    ...(s.suggestedFdCode ? { suggestedFdCode: s.suggestedFdCode } : {}),
    ...(s.inferredCountry ? { inferredCountry: s.inferredCountry } : {}),
    ...(s.competitionScope ? { competitionScope: s.competitionScope } : {}),
    ...(s.kind ? { kind: s.kind } : {}),
  }));
}
