import {
  CategoryNode,
  MatchItem,
  StandingManualAdjustment,
  Team,
} from '../types/dzsport';
import {
  ALGERIA_INTER_REGIONS_BRANCH_IDS,
  ALGERIA_INTER_REGIONS_GROUP_CONFIGS,
  ALGERIA_INTER_REGIONS_NODE_ID,
  ALGERIA_INTER_REGIONS_SEASON,
} from '../data/algeriaInterRegionsCatalog';
import { applyCuratedCoverageToCatalog } from '../data/curatedCountryCatalog';
import {
  SuppressionSettingsLike,
  isCategoryNodeBlocked,
} from './catalogSuppression';

export interface LirfDivisionMetaDto {
  lirfDivisionId: number;
  branchId: string;
  labelAr: string;
  labelLatin: string;
  totalRounds: number;
  currentCalendarRound: number;
  currentRankingRound: number;
}

export interface LirfClubDto {
  lirfId: number;
  branchId: string;
  nameAr: string;
  shortAr?: string;
  nameLatin: string;
  shortCode: string;
  logoUrl?: string;
  stadiumName?: string;
}

export interface LirfMatchDto {
  lirfMatchId: number;
  lirfDivisionId: number;
  branchId: string;
  season: string;
  roundNumber: number;
  roundLabelAr: string;
  date: string;
  dateDisplayAr?: string;
  time: string;
  timestamp: number;
  status: 'scheduled' | 'live' | 'finished' | 'postponed';
  liveTime?: string | null;
  homeLirfId: number;
  homeNameAr: string;
  homeNameLatin: string;
  homeShortCode: string;
  homeLogoUrl?: string;
  awayLirfId: number;
  awayNameAr: string;
  awayNameLatin: string;
  awayShortCode: string;
  awayLogoUrl?: string;
  homeScore: number | null;
  awayScore: number | null;
  venueName?: string;
  decision: string;
  forfeited?: boolean;
  noAudience?: boolean;
}

export interface LirfStandingDto {
  lirfId: number;
  branchId: string;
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
  isWithdrawn: boolean;
  noteAr?: string;
}

export interface LirfSyncPayload {
  seasonId: number;
  seasonLabel: string;
  divisions: LirfDivisionMetaDto[];
  clubs: LirfClubDto[];
  matches: LirfMatchDto[];
  standings: LirfStandingDto[];
  syncedRoundsByBranch: Record<string, number[]>;
  fetchedAt: string;
}

export interface LirfCalendarBrowsePayload {
  seasonId: number;
  seasonLabel: string;
  division: LirfDivisionMetaDto;
  selectedMatchday: number;
  rounds: { roundNumber: number; nameAr: string; isCurrent: boolean }[];
  matches: LirfMatchDto[];
  rankings: LirfStandingDto[];
  rankingMatchday: number;
  groups: {
    lirfDivisionId: number;
    branchId: string;
    labelAr: string;
    labelLatin: string;
    order: number;
  }[];
  fetchedAt: string;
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
      /\b(نادي|شباب|شبيبة|مولودية|اتحاد|إتحاد|وداد|وفاق|أمل|امل|رائد|جمعية|نجم|فوز|ترجي|سريع|هلال|مستقبل|جيل|أولمبي|اولمبي|أولمبيك|مثالية|صفاء|أكاديمية|اكاديمية|أهلي|ملعب|الرياضي|الرياضية|بلدية|ش|م|و|ا|إ|ن|أ|crb|cs|js|jsm|mc|mcb|us|usm|irb|ir|wb|wr|wbm|wa|wab|es|esf|sa|ca|rc|rcg|a|ab|mb|ss|as|hb|fcb|mj|os|is|am|jsr|scm|jse|nrb|om|o|usf|jb|nasr|cg|sc|ce|irm|cft|crft|cas|jsd)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

export function mergeLirfIntoCatalog(
  current: {
    categories: CategoryNode[];
    teams: Team[];
    matches: MatchItem[];
    adjustments: StandingManualAdjustment[];
  },
  payload: LirfSyncPayload,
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
  const season = payload.seasonLabel || ALGERIA_INTER_REGIONS_SEASON;

  // Guarantee folder + 7 branch nodes exist unless blocked by admin
  let nextCategories = current.categories;
  let nextTeams = [...current.teams];
  let nextAdjustments = [...current.adjustments];

  const hasAllBranches = ALGERIA_INTER_REGIONS_GROUP_CONFIGS.every((g) =>
    nextCategories.some((c) => c.id === g.branchId)
  );
  if (!hasAllBranches) {
    const ensured = applyCuratedCoverageToCatalog({
      categories: nextCategories,
      teams: nextTeams,
      adjustments: nextAdjustments,
      matches: current.matches,
      settings,
    });
    nextCategories = ensured.categories;
    nextTeams = ensured.teams;
    nextAdjustments = ensured.adjustments;
  }

  const allowedBranches = new Set<string>();
  for (const cfg of ALGERIA_INTER_REGIONS_GROUP_CONFIGS) {
    const cat = nextCategories.find((c) => c.id === cfg.branchId);
    if (cat && !isCategoryNodeBlocked(cat, settings, nextCategories)) {
      allowedBranches.add(cfg.branchId);
    }
  }

  // Index existing men football teams
  const teamIdxById = new Map<string, number>();
  const teamIdxByLirfId = new Map<number, number>();
  nextTeams.forEach((tm, idx) => {
    teamIdxById.set(tm.id, idx);
    const lid = tm.externalIds?.['lirf-id'];
    if (lid && /^\d+$/.test(lid) && tm.sportType === 'football' && tm.gender !== 'women') {
      teamIdxByLirfId.set(Number(lid), idx);
    }
  });

  const existingTeamIdSet = new Set(nextTeams.map((t) => t.id));
  let addedTeams = 0;
  let updatedTeams = 0;

  const resolveOrUpsertClub = (club: {
    lirfId: number;
    branchId: string;
    nameAr: string;
    nameLatin: string;
    shortCode: string;
    logoUrl?: string;
    stadiumName?: string;
  }): string | null => {
    if (!club.branchId || !allowedBranches.has(club.branchId)) return null;

    let matchIdx: number | undefined =
      club.lirfId > 0 ? teamIdxByLirfId.get(club.lirfId) : undefined;

    if (matchIdx === undefined) {
      const nAr = normFull(club.nameAr);
      const nLat = normFull(club.nameLatin);
      const sAr = normStem(club.nameAr);
      const sLat = normStem(club.nameLatin);
      const codeUp = (club.shortCode || '').toUpperCase();

      const branchCandidateIndices: number[] = [];
      nextTeams.forEach((tm, idx) => {
        if (
          tm.sportType === 'football' &&
          tm.gender !== 'women' &&
          (tm.nodeIds.includes(club.branchId) ||
            tm.nodeIds.some((nid) => ALGERIA_INTER_REGIONS_BRANCH_IDS.has(nid)) ||
            tm.country === 'Algeria')
        ) {
          branchCandidateIndices.push(idx);
        }
      });

      const priorityBranch = branchCandidateIndices.filter((idx) =>
        nextTeams[idx].nodeIds.includes(club.branchId)
      );
      const searchPool = priorityBranch.length > 0 ? priorityBranch : branchCandidateIndices;

      matchIdx =
        searchPool.find((idx) => codeUp && nextTeams[idx].shortCode?.toUpperCase() === codeUp) ??
        searchPool.find(
          (idx) =>
            (nAr && normFull(nextTeams[idx].nameAr) === nAr) ||
            (nLat && normFull(nextTeams[idx].nameLatin) === nLat)
        ) ??
        searchPool.find(
          (idx) =>
            (sAr && normStem(nextTeams[idx].nameAr) === sAr) ||
            (sLat && normStem(nextTeams[idx].nameLatin) === sLat)
        );
    }

    if (matchIdx !== undefined) {
      const prev = nextTeams[matchIdx];
      const missingBranch = !prev.nodeIds.includes(club.branchId);
      const prevLogoIsAuto = !prev.logoUrl || prev.logoUrl.startsWith('data:image/svg+xml');
      const wantsLogo = Boolean(club.logoUrl && (prevLogoIsAuto || !prev.logoUrl) && !prev.is_custom_edited);
      const wantsLirfId = Boolean(
        club.lirfId > 0 && prev.externalIds?.['lirf-id'] !== String(club.lirfId)
      );
      const wantsStadium = Boolean(club.stadiumName && !prev.stadiumAr && !prev.stadiumLatin);

      if (missingBranch || wantsLogo || wantsLirfId || wantsStadium) {
        nextTeams[matchIdx] = {
          ...prev,
          ...(missingBranch ? { nodeIds: [...prev.nodeIds, club.branchId] } : {}),
          ...(wantsLogo ? { logoUrl: club.logoUrl } : {}),
          ...(wantsLirfId
            ? { externalIds: { ...(prev.externalIds || {}), 'lirf-id': String(club.lirfId) } }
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
      if (club.lirfId > 0) {
        teamIdxByLirfId.set(club.lirfId, matchIdx);
      }
      return nextTeams[matchIdx].id;
    }

    const baseId =
      club.lirfId > 0
        ? `cur-fb-lirf-${club.lirfId}`
        : `cur-fb-lirf-${club.shortCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'club'}`;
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
      sportType: 'football',
      gender: 'men',
      country: 'Algeria',
      countryName: 'Algeria',
      nodeIds: [club.branchId],
      ...(club.lirfId > 0 ? { externalIds: { 'lirf-id': String(club.lirfId) } } : {}),
      ...(club.stadiumName
        ? {
            stadiumAr: club.stadiumName,
            stadiumNameAr: club.stadiumName,
            stadiumLatin: club.stadiumName,
            stadiumNameLatin: club.stadiumName,
          }
        : {}),
    };
    const nextIndex = nextTeams.length;
    nextTeams.push(created);
    teamIdxById.set(newId, nextIndex);
    if (club.lirfId > 0) teamIdxByLirfId.set(club.lirfId, nextIndex);
    addedTeams += 1;
    return newId;
  };

  for (const club of payload.clubs || []) {
    resolveOrUpsertClub(club);
  }

  // Merge matches by lirf externalIds.lirf or (branch, season, round, home, away)
  const nextMatches = [...current.matches];
  const matchIdxByExternalId = new Map<string, number>();
  const matchIdxByPairRound = new Map<string, number>();
  nextMatches.forEach((m, idx) => {
    const extLirf = m.externalIds?.lirf;
    if (extLirf) matchIdxByExternalId.set(extLirf, idx);
    matchIdxByPairRound.set(
      `${m.nodeId}::${m.season}::${m.round}::${m.homeTeamId}::${m.awayTeamId}`,
      idx
    );
  });

  let upsertedMatches = 0;
  for (const lm of payload.matches || []) {
    if (!allowedBranches.has(lm.branchId)) continue;
    const homeTeamId = resolveOrUpsertClub({
      lirfId: lm.homeLirfId,
      branchId: lm.branchId,
      nameAr: lm.homeNameAr,
      nameLatin: lm.homeNameLatin,
      shortCode: lm.homeShortCode,
      logoUrl: lm.homeLogoUrl,
      stadiumName: lm.venueName,
    });
    const awayTeamId = resolveOrUpsertClub({
      lirfId: lm.awayLirfId,
      branchId: lm.branchId,
      nameAr: lm.awayNameAr,
      nameLatin: lm.awayNameLatin,
      shortCode: lm.awayShortCode,
      logoUrl: lm.awayLogoUrl,
    });
    if (!homeTeamId || !awayTeamId || homeTeamId === awayTeamId) continue;

    const extId = `lirf:${lm.lirfMatchId}`;
    const roundLabel = lm.roundLabelAr || `الجولة ${lm.roundNumber}`;
    const pairKey = `${lm.branchId}::${season}::${roundLabel}::${homeTeamId}::${awayTeamId}`;
    const existingIdx = matchIdxByExternalId.get(extId) ?? matchIdxByPairRound.get(pairKey);

    if (existingIdx !== undefined) {
      const prev = nextMatches[existingIdx];
      const changed =
        prev.externalIds?.lirf !== extId ||
        prev.date !== lm.date ||
        prev.time !== lm.time ||
        prev.status !== lm.status ||
        prev.homeScore !== lm.homeScore ||
        prev.awayScore !== lm.awayScore ||
        (lm.venueName && prev.venueName !== lm.venueName) ||
        prev.round !== roundLabel;
      if (changed) {
        nextMatches[existingIdx] = {
          ...prev,
          externalIds: { ...(prev.externalIds || {}), lirf: extId },
          round: roundLabel,
          date: lm.date,
          time: lm.time,
          status: lm.status,
          homeScore: lm.homeScore,
          awayScore: lm.awayScore,
          ...(lm.venueName ? { venueName: lm.venueName } : {}),
        };
        upsertedMatches += 1;
      }
      matchIdxByExternalId.set(extId, existingIdx);
      matchIdxByPairRound.set(pairKey, existingIdx);
    } else {
      const createdMatch: MatchItem = {
        id: `lirf-m-${lm.lirfMatchId}`,
        externalIds: { lirf: extId },
        apiSport: 'football',
        nodeId: lm.branchId,
        season,
        round: roundLabel,
        date: lm.date,
        time: lm.time,
        status: lm.status,
        homeTeamId,
        awayTeamId,
        homeScore: lm.homeScore,
        awayScore: lm.awayScore,
        ...(lm.venueName ? { venueName: lm.venueName } : {}),
        events: [],
      };
      const newIdx = nextMatches.length;
      nextMatches.push(createdMatch);
      matchIdxByExternalId.set(extId, newIdx);
      matchIdxByPairRound.set(pairKey, newIdx);
      upsertedMatches += 1;
    }
  }

  // Merge official rankings into adjustments (using source='manual' so overridePoints stays authoritative without double deduction)
  const adjIdxByKey = new Map<string, number>();
  nextAdjustments.forEach((a, idx) => {
    adjIdxByKey.set(`${a.nodeId}::${a.season}::${a.teamId}`, idx);
  });

  let updatedStandings = 0;
  for (const st of payload.standings || []) {
    if (!allowedBranches.has(st.branchId)) continue;
    const teamId = resolveOrUpsertClub({
      lirfId: st.lirfId,
      branchId: st.branchId,
      nameAr: st.nameAr,
      nameLatin: st.nameLatin,
      shortCode: st.shortCode,
      logoUrl: st.logoUrl,
    });
    if (!teamId) continue;

    const adjKey = `${st.branchId}::${season}::${teamId}`;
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
          source: 'manual',
        };
        updatedStandings += 1;
      }
    } else {
      const adj: StandingManualAdjustment = {
        id: `adj-cur-dzir-${teamId}`,
        nodeId: st.branchId,
        season,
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
        source: 'manual',
      };
      adjIdxByKey.set(adjKey, nextAdjustments.length);
      nextAdjustments.push(adj);
      updatedStandings += 1;
    }
  }

  // Update folder & branch seasons if needed
  nextCategories = nextCategories.map((c) =>
    c.id === ALGERIA_INTER_REGIONS_NODE_ID || allowedBranches.has(c.id)
      ? c.season !== season && !c.is_custom_edited
        ? { ...c, season }
        : c
      : c
  );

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
