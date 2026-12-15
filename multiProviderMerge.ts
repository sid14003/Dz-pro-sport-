import {
  CategoryNode,
  MatchItem,
  SportType,
  StandingManualAdjustment,
  Team,
} from '../types/dzsport';
import { applyCuratedCoverageToCatalog } from '../data/curatedCountryCatalog';
import {
  SuppressionSettingsLike,
  isCategoryNodeBlocked,
  isCountryBlocked,
} from './catalogSuppression';

export type MultiProviderSourceId =
  | 'lnfa'
  | 'elheddaf'
  | 'lnff'
  | 'lrf_ouargla'
  | 'lrf_alger'
  | 'lrf_blida'
  | 'lrf_batna'
  | 'lrf_annaba'
  | 'lrf_oran'
  | 'lrf_saida'
  | 'fabb'
  | 'volleyball_post';

export interface ProviderDivisionDto {
  divisionKey: string;
  targetNodeId: string;
  labelAr: string;
  labelLatin: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
}

export interface ProviderSourceCatalogDto {
  sourceId: MultiProviderSourceId;
  nameAr: string;
  nameLatin: string;
  sportType: SportType;
  websiteUrl: string;
  adapterKind: string;
  helperNoteAr?: string;
  divisions: ProviderDivisionDto[];
}

export interface NormalizedProviderClubDto {
  externalId: string;
  externalNamespace: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  stadiumName?: string;
  pointsAdjustment?: number;
}

export interface NormalizedProviderMatchDto {
  externalId: string;
  externalNamespace: string;
  sourceId: MultiProviderSourceId;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
  roundNumber: number;
  roundLabelAr: string;
  date: string;
  time: string;
  status: 'scheduled' | 'live' | 'finished' | 'postponed';
  homeExternalId?: string;
  awayExternalId?: string;
  homeNameAr: string;
  homeNameLatin: string;
  homeShortCode: string;
  homeLogoUrl?: string;
  awayNameAr: string;
  awayNameLatin: string;
  awayShortCode: string;
  awayLogoUrl?: string;
  homeScore: number | null;
  awayScore: number | null;
  venueName?: string;
  noteAr?: string;
}

export interface NormalizedProviderStandingRowDto {
  externalId?: string;
  externalNamespace?: string;
  targetNodeId: string;
  sportType: SportType;
  gender: 'men' | 'women';
  season: string;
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
  noteAr?: string;
}

export interface ProviderBulletinDto {
  id: string;
  titleAr: string;
  url: string;
  publishedAt: string;
  pdfLinks: string[];
  excerpt?: string;
}

export interface ProviderDiagnosticWarningDto {
  sourceId: MultiProviderSourceId;
  code: 'login_wall' | 'upstream_timeout' | 'partial_data' | 'empty_feed';
  messageAr: string;
}

export interface ProviderBrowsePayload {
  sourceId: MultiProviderSourceId;
  sourceNameAr: string;
  division: ProviderDivisionDto;
  rounds: { roundNumber: number; labelAr: string; isCurrent: boolean }[];
  selectedRound: number;
  matches: NormalizedProviderMatchDto[];
  standings: NormalizedProviderStandingRowDto[];
  clubs: NormalizedProviderClubDto[];
  bulletins?: ProviderBulletinDto[];
  warnings: ProviderDiagnosticWarningDto[];
  fetchedAt: string;
}

export interface MultiProviderSyncPayload {
  syncedSources: MultiProviderSourceId[];
  clubs: NormalizedProviderClubDto[];
  matches: NormalizedProviderMatchDto[];
  standings: NormalizedProviderStandingRowDto[];
  bulletins: ProviderBulletinDto[];
  warnings: ProviderDiagnosticWarningDto[];
  fetchedAt: string;
}

export interface ExtractedPostPayload {
  matches: NormalizedProviderMatchDto[];
  standings: NormalizedProviderStandingRowDto[];
  clubs: NormalizedProviderClubDto[];
  warnings: string[];
  aiUsed?: string;
}

function normFull(s?: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/['’.\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normStem(s?: string): string {
  return normFull(s)
    .replace(
      /\b(نادي|شباب|شبيبة|مولودية|اتحاد|إتحاد|وداد|وفاق|أمل|امل|رائد|جمعية|نجم|فوز|ترجي|سريع|هلال|مستقبل|جيل|أولمبي|اولمبي|أولمبيك|مثالية|صفاء|أكاديمية|اكاديمية|أهلي|ملعب|الرياضي|الرياضية|بلدية|سيدات|نسوي|النسوي|سلة|طائرة|يد|crb|cs|js|jsm|mc|mcb|us|usm|irb|ir|wb|wr|wbm|wa|wab|es|esf|sa|ca|rc|rcg|a|ab|mb|ss|as|hb|fcb|mj|os|is|am|jsr|scm|jse|nrb|om|o|usf|jb|nasr|cg|sc|ce|irm|cft|crft|cas|jsd|cf|fc|afak|ase|cv|ar|jl|club|women|dames|basketball|volleyball|handball)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function mergeMultiProviderIntoCatalog(
  current: {
    categories: CategoryNode[];
    teams: Team[];
    matches: MatchItem[];
    adjustments: StandingManualAdjustment[];
  },
  payload: {
    clubs?: NormalizedProviderClubDto[];
    matches?: NormalizedProviderMatchDto[];
    standings?: NormalizedProviderStandingRowDto[];
  },
  settings?: SuppressionSettingsLike
): {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  addedTeams: number;
  updatedTeams: number;
  upsertedMatches: number;
  updatedStandings: number;
} {
  let nextCategories = current.categories;
  let nextTeams = [...current.teams];
  let nextMatches = [...current.matches];
  let nextAdjustments = [...current.adjustments];

  const referencedNodeIds = new Set<string>();
  for (const c of payload.clubs || []) referencedNodeIds.add(c.targetNodeId);
  for (const m of payload.matches || []) referencedNodeIds.add(m.targetNodeId);
  for (const s of payload.standings || []) referencedNodeIds.add(s.targetNodeId);

  const missingAnyNode = Array.from(referencedNodeIds).some(
    (nid) => !nextCategories.some((c) => c.id === nid)
  );
  if (missingAnyNode) {
    const ensured = applyCuratedCoverageToCatalog({
      categories: nextCategories,
      teams: nextTeams,
      adjustments: nextAdjustments,
      matches: nextMatches,
      settings,
    });
    nextCategories = ensured.categories;
    nextTeams = ensured.teams;
    nextMatches = ensured.matches;
    nextAdjustments = ensured.adjustments;
  }

  const categoryById = new Map<string, CategoryNode>();
  nextCategories.forEach((c) => categoryById.set(c.id, c));

  const algeriaBlocked = isCountryBlocked('Algeria', settings);
  const allowedNodeIds = new Set<string>();
  for (const nid of referencedNodeIds) {
    const cat = categoryById.get(nid);
    if (!cat) continue;
    if (algeriaBlocked && (cat.country || 'Algeria') === 'Algeria') continue;
    if (isCategoryNodeBlocked(cat, settings, nextCategories)) continue;
    allowedNodeIds.add(nid);
  }

  const extTeamKey = (sport: SportType, gender: 'men' | 'women', ns: string, val: string) =>
    `${sport}::${gender}::${ns}::${val}`;

  const teamIdxByExt = new Map<string, number>();
  const existingTeamIdSet = new Set<string>();
  nextTeams.forEach((tm, idx) => {
    existingTeamIdSet.add(tm.id);
    const tmGender: 'men' | 'women' = tm.gender === 'women' ? 'women' : 'men';
    if (tm.externalIds) {
      for (const [ns, val] of Object.entries(tm.externalIds)) {
        if (val) {
          teamIdxByExt.set(extTeamKey(tm.sportType, tmGender, ns, val), idx);
        }
      }
    }
  });

  let addedTeams = 0;
  let updatedTeams = 0;

  const resolveOrUpsertClub = (club: {
    externalId?: string;
    externalNamespace?: string;
    targetNodeId: string;
    sportType: SportType;
    gender: 'men' | 'women';
    nameAr: string;
    nameLatin: string;
    shortCode: string;
    logoUrl?: string;
    stadiumName?: string;
  }): string | null => {
    if (!club.targetNodeId || !allowedNodeIds.has(club.targetNodeId)) return null;
    const clubGender: 'men' | 'women' = club.gender === 'women' ? 'women' : 'men';

    let matchIdx: number | undefined;
    if (club.externalId && club.externalNamespace) {
      matchIdx = teamIdxByExt.get(
        extTeamKey(club.sportType, clubGender, club.externalNamespace, club.externalId)
      );
    }

    if (matchIdx === undefined) {
      const nAr = normFull(club.nameAr);
      const nLat = normFull(club.nameLatin);
      const sAr = normStem(club.nameAr);
      const sLat = normStem(club.nameLatin);
      const codeUp = (club.shortCode || '').trim().toUpperCase();

      // Strict sport + gender filter prevents men/women or cross-sport merges
      const sameSportGenderIndices: number[] = [];
      nextTeams.forEach((tm, idx) => {
        const tmGender: 'men' | 'women' = tm.gender === 'women' ? 'women' : 'men';
        if (tm.sportType === club.sportType && tmGender === clubGender) {
          sameSportGenderIndices.push(idx);
        }
      });

      const inTargetBranch = sameSportGenderIndices.filter((idx) =>
        nextTeams[idx].nodeIds.includes(club.targetNodeId)
      );
      const algeriaSameSportGender = sameSportGenderIndices.filter(
        (idx) => nextTeams[idx].country === 'Algeria'
      );

      // 1) Try target branch first (exact name -> stem -> shortCode)
      matchIdx =
        inTargetBranch.find(
          (idx) =>
            (nAr && normFull(nextTeams[idx].nameAr) === nAr) ||
            (nLat && normFull(nextTeams[idx].nameLatin) === nLat)
        ) ??
        inTargetBranch.find(
          (idx) =>
            (sAr && sAr.length >= 3 && normStem(nextTeams[idx].nameAr) === sAr) ||
            (sLat && sLat.length >= 3 && normStem(nextTeams[idx].nameLatin) === sLat)
        ) ??
        inTargetBranch.find(
          (idx) => codeUp.length >= 2 && nextTeams[idx].shortCode?.toUpperCase() === codeUp
        );

      // 2) If not in branch yet, match exact full name across Algerian clubs of same sport & gender
      if (matchIdx === undefined) {
        matchIdx = algeriaSameSportGender.find(
          (idx) =>
            (nAr && normFull(nextTeams[idx].nameAr) === nAr) ||
            (nLat && normFull(nextTeams[idx].nameLatin) === nLat)
        );
      }
    }

    if (matchIdx !== undefined) {
      const prev = nextTeams[matchIdx];
      const missingNode = !prev.nodeIds.includes(club.targetNodeId);
      const prevLogoIsAuto = !prev.logoUrl || prev.logoUrl.startsWith('data:image/svg+xml');
      const wantsLogo = Boolean(
        club.logoUrl && (prevLogoIsAuto || !prev.logoUrl) && !prev.is_custom_edited
      );
      const wantsExt = Boolean(
        club.externalId &&
          club.externalNamespace &&
          prev.externalIds?.[club.externalNamespace] !== club.externalId
      );
      const wantsStadium = Boolean(club.stadiumName && !prev.stadiumAr && !prev.stadiumLatin);

      if (missingNode || wantsLogo || wantsExt || wantsStadium) {
        nextTeams[matchIdx] = {
          ...prev,
          ...(missingNode ? { nodeIds: [...prev.nodeIds, club.targetNodeId] } : {}),
          ...(wantsLogo ? { logoUrl: club.logoUrl } : {}),
          ...(wantsExt && club.externalNamespace && club.externalId
            ? {
                externalIds: {
                  ...(prev.externalIds || {}),
                  [club.externalNamespace]: club.externalId,
                },
              }
            : {}),
          ...(wantsStadium
            ? {
                stadiumAr: club.stadiumName,
                stadiumNameAr: club.stadiumName,
                stadiumLatin: club.stadiumName,
                stadiumNameLatin: club.stadiumName,
              }
            : {}),
        };
        updatedTeams += 1;
      }
      if (club.externalId && club.externalNamespace) {
        teamIdxByExt.set(
          extTeamKey(club.sportType, clubGender, club.externalNamespace, club.externalId),
          matchIdx
        );
      }
      return nextTeams[matchIdx].id;
    }

    const safeSlug = (club.externalId || club.shortCode || club.nameLatin || 'club')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28);
    const baseId = `mp-${club.sportType.slice(0, 2)}${clubGender === 'women' ? 'w' : 'm'}-${
      safeSlug || 'club'
    }`;
    let newId = baseId;
    let suffix = 2;
    while (existingTeamIdSet.has(newId)) {
      newId = `${baseId}-${suffix++}`;
    }
    existingTeamIdSet.add(newId);

    const created: Team = {
      id: newId,
      nameAr: club.nameAr || club.nameLatin,
      nameLatin: club.nameLatin || club.nameAr,
      shortCode: club.shortCode || 'DZ',
      ...(club.logoUrl ? { logoUrl: club.logoUrl } : {}),
      colorHex: '#066839',
      sportType: club.sportType,
      gender: clubGender,
      country: 'Algeria',
      countryName: 'Algeria',
      nodeIds: [club.targetNodeId],
      ...(club.externalId && club.externalNamespace
        ? { externalIds: { [club.externalNamespace]: club.externalId } }
        : {}),
      ...(club.stadiumName
        ? {
            stadiumAr: club.stadiumName,
            stadiumNameAr: club.stadiumName,
            stadiumLatin: club.stadiumName,
            stadiumNameLatin: club.stadiumName,
          }
        : {}),
    };
    const nextIdx = nextTeams.length;
    nextTeams.push(created);
    if (club.externalId && club.externalNamespace) {
      teamIdxByExt.set(
        extTeamKey(club.sportType, clubGender, club.externalNamespace, club.externalId),
        nextIdx
      );
    }
    addedTeams += 1;
    return newId;
  };

  for (const club of payload.clubs || []) {
    resolveOrUpsertClub(club);
  }

  // Index existing matches by externalIds and by (nodeId, season, round, homeTeamId, awayTeamId)
  const matchIdxByExt = new Map<string, number>();
  const matchIdxByPairRound = new Map<string, number>();
  const matchIdxByPairRoundAnySeason = new Map<string, number>();
  nextMatches.forEach((m, idx) => {
    if (m.externalIds) {
      for (const [ns, val] of Object.entries(m.externalIds)) {
        if (val) matchIdxByExt.set(`${ns}::${val}`, idx);
      }
    }
    matchIdxByPairRound.set(
      `${m.nodeId}::${m.season}::${m.round}::${m.homeTeamId}::${m.awayTeamId}`,
      idx
    );
    matchIdxByPairRoundAnySeason.set(
      `${m.nodeId}::${m.round}::${m.homeTeamId}::${m.awayTeamId}`,
      idx
    );
  });

  let upsertedMatches = 0;
  for (const pm of payload.matches || []) {
    if (!allowedNodeIds.has(pm.targetNodeId)) continue;
    const nodeSeason = pm.season || categoryById.get(pm.targetNodeId)?.season || '2026/2027';
    const clubNs =
      pm.sourceId === 'lnff'
        ? 'lnff-id'
        : pm.sourceId === 'elheddaf'
        ? 'elheddaf-id'
        : `${pm.sourceId}-club`;

    const homeTeamId = resolveOrUpsertClub({
      externalId: pm.homeExternalId,
      externalNamespace: pm.homeExternalId ? clubNs : undefined,
      targetNodeId: pm.targetNodeId,
      sportType: pm.sportType,
      gender: pm.gender,
      nameAr: pm.homeNameAr,
      nameLatin: pm.homeNameLatin,
      shortCode: pm.homeShortCode,
      logoUrl: pm.homeLogoUrl,
      stadiumName: pm.venueName,
    });
    const awayTeamId = resolveOrUpsertClub({
      externalId: pm.awayExternalId,
      externalNamespace: pm.awayExternalId ? clubNs : undefined,
      targetNodeId: pm.targetNodeId,
      sportType: pm.sportType,
      gender: pm.gender,
      nameAr: pm.awayNameAr,
      nameLatin: pm.awayNameLatin,
      shortCode: pm.awayShortCode,
      logoUrl: pm.awayLogoUrl,
    });
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) continue;

    const roundLabel = pm.roundLabelAr || `الجولة ${pm.roundNumber}`;
    const extKey = `${pm.externalNamespace}::${pm.externalId}`;
    const pairKey = `${pm.targetNodeId}::${nodeSeason}::${roundLabel}::${homeTeamId}::${awayTeamId}`;
    const pairAnySeasonKey = `${pm.targetNodeId}::${roundLabel}::${homeTeamId}::${awayTeamId}`;

    const existingIdx =
      matchIdxByExt.get(extKey) ??
      matchIdxByPairRound.get(pairKey) ??
      matchIdxByPairRoundAnySeason.get(pairAnySeasonKey);

    if (existingIdx !== undefined) {
      const prev = nextMatches[existingIdx];
      if (prev.dataPriorityPolicy === 'admin_override') continue;
      // Never downgrade an already finished match back to scheduled placeholder
      if (prev.status === 'finished' && pm.status === 'scheduled') continue;

      const changed =
        prev.externalIds?.[pm.externalNamespace] !== pm.externalId ||
        prev.date !== pm.date ||
        prev.time !== pm.time ||
        prev.status !== pm.status ||
        prev.homeScore !== pm.homeScore ||
        prev.awayScore !== pm.awayScore ||
        (pm.venueName && prev.venueName !== pm.venueName) ||
        prev.round !== roundLabel;

      if (changed) {
        nextMatches[existingIdx] = {
          ...prev,
          externalIds: {
            ...(prev.externalIds || {}),
            [pm.externalNamespace]: pm.externalId,
          },
          round: roundLabel,
          date: pm.date || prev.date,
          time: pm.time || prev.time,
          status: pm.status,
          homeScore: pm.homeScore,
          awayScore: pm.awayScore,
          ...(pm.venueName ? { venueName: pm.venueName } : {}),
        };
        upsertedMatches += 1;
      }
      matchIdxByExt.set(extKey, existingIdx);
      matchIdxByPairRound.set(pairKey, existingIdx);
      matchIdxByPairRoundAnySeason.set(pairAnySeasonKey, existingIdx);
    } else {
      const slugId = `mp-m-${pm.externalId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48)}`;
      const created: MatchItem = {
        id: slugId,
        externalIds: { [pm.externalNamespace]: pm.externalId },
        apiSport: pm.sportType,
        dataSourceName: pm.sourceId,
        nodeId: pm.targetNodeId,
        season: nodeSeason,
        round: roundLabel,
        date: pm.date,
        time: pm.time,
        status: pm.status,
        homeTeamId,
        awayTeamId,
        homeScore: pm.homeScore,
        awayScore: pm.awayScore,
        ...(pm.venueName ? { venueName: pm.venueName } : {}),
      };
      const newIdx = nextMatches.length;
      nextMatches.push(created);
      matchIdxByExt.set(extKey, newIdx);
      matchIdxByPairRound.set(pairKey, newIdx);
      matchIdxByPairRoundAnySeason.set(pairAnySeasonKey, newIdx);
      upsertedMatches += 1;
    }
  }

  // Merge standings rows into StandingManualAdjustment
  const adjIdxByKey = new Map<string, number>();
  nextAdjustments.forEach((a, idx) => {
    adjIdxByKey.set(`${a.nodeId}::${a.season}::${a.teamId}`, idx);
  });

  let updatedStandings = 0;
  for (const st of payload.standings || []) {
    if (!allowedNodeIds.has(st.targetNodeId)) continue;
    const nodeSeason = st.season || categoryById.get(st.targetNodeId)?.season || '2026/2027';
    const teamId = resolveOrUpsertClub({
      externalId: st.externalId,
      externalNamespace: st.externalNamespace,
      targetNodeId: st.targetNodeId,
      sportType: st.sportType,
      gender: st.gender,
      nameAr: st.nameAr,
      nameLatin: st.nameLatin,
      shortCode: st.shortCode,
      logoUrl: st.logoUrl,
    });
    if (!teamId) continue;

    const adjKey = `${st.targetNodeId}::${nodeSeason}::${teamId}`;
    const existingIdx = adjIdxByKey.get(adjKey);
    if (existingIdx !== undefined) {
      const prev = nextAdjustments[existingIdx];
      if (prev.is_custom_edited) continue;
      const changed =
        prev.manualOrder !== st.rank ||
        prev.overridePlayed !== st.played ||
        prev.overrideWon !== st.won ||
        prev.overrideDrawn !== st.drawn ||
        prev.overrideLost !== st.lost ||
        prev.overrideScored !== st.scored ||
        prev.overrideConceded !== st.conceded ||
        prev.overrideDiff !== st.diff ||
        prev.overridePoints !== st.points ||
        prev.pointsDelta !== st.pointsDelta;

      if (changed) {
        nextAdjustments[existingIdx] = {
          ...prev,
          manualOrder: st.rank,
          pointsDelta: st.pointsDelta,
          overridePlayed: st.played,
          overrideWon: st.won,
          overrideDrawn: st.drawn,
          overrideLost: st.lost,
          overrideScored: st.scored,
          overrideConceded: st.conceded,
          overrideDiff: st.diff,
          overridePoints: st.points,
          source: 'api_import',
        };
        updatedStandings += 1;
      }
    } else {
      const adj: StandingManualAdjustment = {
        id: `adj-mp-${st.targetNodeId}-${teamId}`.slice(0, 72),
        nodeId: st.targetNodeId,
        season: nodeSeason,
        teamId,
        pointsDelta: st.pointsDelta,
        manualOrder: st.rank,
        overridePlayed: st.played,
        overrideWon: st.won,
        overrideDrawn: st.drawn,
        overrideLost: st.lost,
        overrideScored: st.scored,
        overrideConceded: st.conceded,
        overrideDiff: st.diff,
        overridePoints: st.points,
        source: 'api_import',
      };
      adjIdxByKey.set(adjKey, nextAdjustments.length);
      nextAdjustments.push(adj);
      updatedStandings += 1;
    }
  }

  // Auto-generate / update standings from full finished catalog matches whenever official feed supplied no standings rows
  const officialStandingsBuckets = new Set<string>();
  for (const st of payload.standings || []) {
    if (st.played > 0 && allowedNodeIds.has(st.targetNodeId)) {
      const ssn = st.season || categoryById.get(st.targetNodeId)?.season || '2026/2027';
      officialStandingsBuckets.add(`${st.targetNodeId}::${ssn}`);
    }
  }
  const touchedMatchBuckets = new Set<string>();
  for (const pm of payload.matches || []) {
    if (!allowedNodeIds.has(pm.targetNodeId)) continue;
    const ssn = pm.season || categoryById.get(pm.targetNodeId)?.season || '2026/2027';
    if (!officialStandingsBuckets.has(`${pm.targetNodeId}::${ssn}`)) {
      touchedMatchBuckets.add(`${pm.targetNodeId}::${ssn}`);
    }
  }

  if (touchedMatchBuckets.size > 0) {
    const teamNameById = new Map<string, string>();
    nextTeams.forEach((tm) => teamNameById.set(tm.id, tm.nameAr || tm.nameLatin || tm.id));

    for (const bucketKey of touchedMatchBuckets) {
      const sepIdx = bucketKey.indexOf('::');
      const nodeId = bucketKey.slice(0, sepIdx);
      const season = bucketKey.slice(sepIdx + 2);
      const node = categoryById.get(nodeId);
      if (!node) continue;

      const computed = computeStandingsAdjustmentsFromCatalogMatches({
        nodeId,
        season,
        sportType: node.sportType,
        matches: nextMatches,
        teams: nextTeams,
        existingAdjustments: nextAdjustments,
      });
      if (computed.length === 0) continue;

      const maxComputedPlayed = computed.reduce((mx, r) => Math.max(mx, r.overridePlayed || 0), 0);
      const existingAutoMaxPlayed = nextAdjustments.reduce((mx, a) => {
        if (a.nodeId === nodeId && a.season === season && !a.is_custom_edited) {
          return Math.max(mx, a.overridePlayed || 0);
        }
        return mx;
      }, 0);

      // Refresh if no auto rows exist yet, or finished match count increased
      if (existingAutoMaxPlayed <= maxComputedPlayed) {
        for (const adj of computed) {
          const k = `${adj.nodeId}::${adj.season}::${adj.teamId}`;
          const existingIdx = adjIdxByKey.get(k);
          if (existingIdx !== undefined) {
            const prev = nextAdjustments[existingIdx];
            if (prev.is_custom_edited) continue;
            const changed =
              prev.manualOrder !== adj.manualOrder ||
              prev.overridePlayed !== adj.overridePlayed ||
              prev.overrideWon !== adj.overrideWon ||
              prev.overrideDrawn !== adj.overrideDrawn ||
              prev.overrideLost !== adj.overrideLost ||
              prev.overrideScored !== adj.overrideScored ||
              prev.overrideConceded !== adj.overrideConceded ||
              prev.overrideDiff !== adj.overrideDiff ||
              prev.overridePoints !== adj.overridePoints;
            if (changed) {
              nextAdjustments[existingIdx] = {
                ...prev,
                manualOrder: adj.manualOrder,
                overridePlayed: adj.overridePlayed,
                overrideWon: adj.overrideWon,
                overrideDrawn: adj.overrideDrawn,
                overrideLost: adj.overrideLost,
                overrideScored: adj.overrideScored,
                overrideConceded: adj.overrideConceded,
                overrideDiff: adj.overrideDiff,
                overridePoints: adj.overridePoints,
                source: 'api_import',
              };
              updatedStandings += 1;
            }
          } else {
            adjIdxByKey.set(k, nextAdjustments.length);
            nextAdjustments.push(adj);
            updatedStandings += 1;
          }
        }
      }
    }
  }

  return {
    categories: nextCategories,
    teams: nextTeams,
    matches: nextMatches,
    adjustments: nextAdjustments,
    addedTeams,
    updatedTeams,
    upsertedMatches,
    updatedStandings,
  };
}

export function computeStandingsAdjustmentsFromCatalogMatches(params: {
  nodeId: string;
  season: string;
  sportType: SportType;
  matches: readonly MatchItem[];
  teams: readonly Team[];
  existingAdjustments?: readonly StandingManualAdjustment[];
}): StandingManualAdjustment[] {
  const allowDraw = params.sportType !== 'basketball' && params.sportType !== 'volleyball';
  const deltaByTeam = new Map<string, number>();
  if (params.existingAdjustments) {
    for (const adj of params.existingAdjustments) {
      if (adj.nodeId === params.nodeId && adj.season === params.season) {
        deltaByTeam.set(adj.teamId, adj.pointsDelta || 0);
      }
    }
  }

  type Acc = {
    teamId: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scored: number;
    conceded: number;
    computedPoints: number;
  };
  const accMap = new Map<string, Acc>();
  const ensure = (teamId: string): Acc => {
    let entry = accMap.get(teamId);
    if (!entry) {
      entry = {
        teamId,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        scored: 0,
        conceded: 0,
        computedPoints: 0,
      };
      accMap.set(teamId, entry);
    }
    return entry;
  };

  for (const tm of params.teams) {
    if (tm.nodeIds.includes(params.nodeId)) {
      ensure(tm.id);
    }
  }

  let finishedCount = 0;
  for (const m of params.matches) {
    if (m.nodeId !== params.nodeId || m.season !== params.season) continue;
    if (m.status !== 'finished' || m.homeScore === null || m.awayScore === null) continue;
    finishedCount += 1;
    const h = ensure(m.homeTeamId);
    const a = ensure(m.awayTeamId);
    h.played += 1;
    a.played += 1;
    h.scored += m.homeScore;
    h.conceded += m.awayScore;
    a.scored += m.awayScore;
    a.conceded += m.homeScore;

    if (m.homeScore > m.awayScore) {
      h.won += 1;
      a.lost += 1;
      if (params.sportType === 'basketball') {
        h.computedPoints += 2;
        a.computedPoints += 1;
      } else if (params.sportType === 'handball') {
        h.computedPoints += 2;
      } else if (params.sportType === 'volleyball') {
        const isFiveSet = m.homeScore === 3 && m.awayScore === 2;
        h.computedPoints += isFiveSet ? 2 : 3;
        a.computedPoints += isFiveSet ? 1 : 0;
      } else {
        h.computedPoints += 3;
      }
    } else if (m.homeScore < m.awayScore) {
      a.won += 1;
      h.lost += 1;
      if (params.sportType === 'basketball') {
        a.computedPoints += 2;
        h.computedPoints += 1;
      } else if (params.sportType === 'handball') {
        a.computedPoints += 2;
      } else if (params.sportType === 'volleyball') {
        const isFiveSet = m.awayScore === 3 && m.homeScore === 2;
        a.computedPoints += isFiveSet ? 2 : 3;
        h.computedPoints += isFiveSet ? 1 : 0;
      } else {
        a.computedPoints += 3;
      }
    } else if (allowDraw) {
      h.drawn += 1;
      a.drawn += 1;
      h.computedPoints += 1;
      a.computedPoints += 1;
    }
  }

  if (finishedCount === 0) return [];

  const nameById = new Map<string, string>();
  params.teams.forEach((tm) => nameById.set(tm.id, tm.nameAr || tm.nameLatin || tm.id));

  const sorted = Array.from(accMap.values())
    .map((r) => ({
      ...r,
      diff: r.scored - r.conceded,
      points: r.computedPoints + (deltaByTeam.get(r.teamId) || 0),
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.diff !== a.diff) return b.diff - a.diff;
      if (b.scored !== a.scored) return b.scored - a.scored;
      return (nameById.get(a.teamId) || '').localeCompare(nameById.get(b.teamId) || '');
    });

  return sorted.map((row, idx) => ({
    id: `adj-mp-${params.nodeId}-${row.teamId}`.slice(0, 72),
    nodeId: params.nodeId,
    season: params.season,
    teamId: row.teamId,
    pointsDelta: deltaByTeam.get(row.teamId) || 0,
    manualOrder: idx + 1,
    overridePlayed: row.played,
    overrideWon: row.won,
    overrideDrawn: row.drawn,
    overrideLost: row.lost,
    overrideScored: row.scored,
    overrideConceded: row.conceded,
    overrideDiff: row.diff,
    overridePoints: row.points,
    source: 'api_import',
  }));
}
