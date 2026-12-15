import type {
  AthleteItem,
  CategoryNode,
  CustomSportConfig,
  MatchItem,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
} from '../types/dzsport';

export const FIRESTORE_SAFE_CATALOG_BYTES = 920_000;

export interface CloudCatalogPayload {
  [key: string]: unknown;
  catalogVersion: number;
  sports: CustomSportConfig[];
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes: AthleteItem[];
  adjustments: StandingManualAdjustment[];
  topScorers?: TopScorerItem[];
}

function stripSyntheticSvgLogo<T extends { logoUrl?: string }>(item: T): T {
  const logo = item.logoUrl;
  if (typeof logo === 'string' && logo.startsWith('data:image/svg+xml')) {
    const rest = { ...item };
    delete rest.logoUrl;
    return rest;
  }
  return item;
}

function isDefaultSportRulesConfig(
  sportType: CategoryNode['sportType'],
  rc: CategoryNode['rulesConfig']
): boolean {
  if (!rc) return true;
  if (sportType === 'basketball') {
    return (
      rc.pointsWin === 2 &&
      rc.pointsDraw === 0 &&
      rc.pointsLoss === 1 &&
      rc.winPoints === 2 &&
      rc.drawPoints === 0 &&
      rc.lossPoints === 1 &&
      rc.allowDraws === false
    );
  }
  if (sportType === 'handball') {
    return (
      rc.pointsWin === 2 &&
      rc.pointsDraw === 1 &&
      rc.pointsLoss === 0 &&
      rc.winPoints === 2 &&
      rc.drawPoints === 1 &&
      rc.lossPoints === 0 &&
      rc.allowDraws === true
    );
  }
  if (sportType === 'volleyball') {
    return (
      rc.pointsWin === 3 &&
      rc.pointsDraw === 0 &&
      rc.pointsLoss === 0 &&
      rc.winPoints === 3 &&
      rc.drawPoints === 0 &&
      rc.lossPoints === 0 &&
      rc.allowDraws === false
    );
  }
  return (
    rc.pointsWin === 3 &&
    rc.pointsDraw === 1 &&
    rc.pointsLoss === 0 &&
    rc.winPoints === 3 &&
    rc.drawPoints === 1 &&
    rc.lossPoints === 0 &&
    rc.allowDraws === true
  );
}

export function compactCategoryForCloud(cat: CategoryNode): CategoryNode {
  const base = stripSyntheticSvgLogo(cat);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined) continue;
    if (k === 'genderCategory' && v === base.gender) continue;
    if (
      k === 'rulesConfig' &&
      !base.is_custom_edited &&
      isDefaultSportRulesConfig(base.sportType, base.rulesConfig)
    ) {
      continue;
    }
    if (Array.isArray(v) && v.length === 0) continue;
    if (
      (k === 'teamGroupMap' || k === 'seasonTeamGroupMap' || k === 'seasonZones' || k === 'externalIds') &&
      v &&
      typeof v === 'object' &&
      Object.keys(v).length === 0
    ) {
      continue;
    }
    out[k] = v;
  }
  return out as unknown as CategoryNode;
}

export function compactTeamForCloud(team: Team): Team {
  const base = stripSyntheticSvgLogo(team);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined || v === '') continue;
    if (k === 'stadiumNameAr' && v === base.stadiumAr) continue;
    if (k === 'stadiumNameLatin' && v === base.stadiumLatin) continue;
    if (k === 'countryName' && v === base.country) continue;
    if (k !== 'nodeIds' && Array.isArray(v) && v.length === 0) continue;
    if (k === 'externalIds' && v && typeof v === 'object' && Object.keys(v).length === 0) continue;
    out[k] = v;
  }
  return out as unknown as Team;
}

export function compactMatchForCloud(m: MatchItem): MatchItem {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(m)) {
    if (v === undefined || v === '') continue;
    if (k === 'events' && Array.isArray(v) && v.length === 0) continue;
    if (k === 'externalIds' && v && typeof v === 'object' && Object.keys(v).length === 0) continue;
    out[k] = v;
  }
  return out as unknown as MatchItem;
}

export function compactAdjustmentForCloud(
  adj: StandingManualAdjustment
): StandingManualAdjustment {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(adj)) {
    if (v === undefined || v === '') continue;
    out[k] = v;
  }
  return out as unknown as StandingManualAdjustment;
}

function isUneditedBaselineSeedMatch(m: MatchItem): boolean {
  const isBaselinePrefix =
    m.id.startsWith('seed-fabb-') ||
    m.id.startsWith('seed-reg-') ||
    m.id.startsWith('seed-bhv-') ||
    m.id.startsWith('cur-');
  if (!isBaselinePrefix) return false;
  if (m.is_custom_edited || m.dataPriorityPolicy === 'admin_override') return false;
  const extEntries = m.externalIds
    ? Object.entries(m.externalIds).filter(([, val]) => Boolean(val))
    : [];
  const hasNonSeedExternalId = extEntries.some(
    ([ns]) => ns !== 'seedSnapshot' && ns !== 'seedRef'
  );
  return !hasNonSeedExternalId;
}

function isUneditedBaselineAdjustment(a: StandingManualAdjustment): boolean {
  return (
    (a.id.startsWith('adj-cur-') || a.id.startsWith('adj-seed-')) &&
    !a.is_custom_edited &&
    a.source !== 'api_import'
  );
}

function isUneditedBaselineTeam(t: Team, keepTeamIds: Set<string>): boolean {
  return (
    (t.id.startsWith('cur-') || t.id.startsWith('seed-')) &&
    !t.is_custom_edited &&
    !keepTeamIds.has(t.id)
  );
}

function trimHeavyMatchTelemetryForArchive(m: MatchItem): MatchItem {
  const out = { ...m };
  delete out.lineupHomeDetails;
  delete out.lineupAwayDetails;
  delete out.subsHome;
  delete out.subsAway;
  delete out.stats;
  if (Array.isArray(out.events) && out.events.length > 0) {
    out.events = out.events.filter(
      (ev) =>
        ev.type === 'goal' ||
        ev.type === 'penalty_goal' ||
        ev.type === 'own_goal' ||
        ev.type === 'et_goal' ||
        ev.type === 'red'
    );
    if (out.events.length === 0) delete out.events;
  }
  return out;
}

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return unescape(encodeURIComponent(text)).length;
}

/**
 * Prepares the sports_data/catalog payload for Firestore persistence by stripping
 * deterministic inline SVG placeholders, compacting empty/default fields, and omitting
 * un-edited static baseline seed entities (re-hydrated deterministically on client load)
 * so the serialized payload stays well beneath Firestore's 1 MiB document cap.
 */
export function prepareCatalogForCloudStorage(input: CloudCatalogPayload | Record<string, unknown>): {
  payload: CloudCatalogPayload;
  byteLength: number;
  trimmedArchivedMatches: boolean;
  withinSafeLimit: boolean;
} {
  const sports = Array.isArray(input.sports) ? (input.sports as CustomSportConfig[]) : [];
  const categories = Array.isArray(input.categories) ? (input.categories as CategoryNode[]) : [];
  const teams = Array.isArray(input.teams) ? (input.teams as Team[]) : [];
  const matches = Array.isArray(input.matches) ? (input.matches as MatchItem[]) : [];
  const athletes = Array.isArray(input.athletes) ? (input.athletes as AthleteItem[]) : [];
  const adjustments = Array.isArray(input.adjustments)
    ? (input.adjustments as StandingManualAdjustment[])
    : [];
  const topScorers = Array.isArray(input.topScorers)
    ? (input.topScorers as TopScorerItem[])
    : undefined;

  const compactPayload: CloudCatalogPayload = {
    catalogVersion: typeof input.catalogVersion === 'number' ? input.catalogVersion : 1,
    sports,
    categories: categories.map(compactCategoryForCloud),
    teams: teams.map(compactTeamForCloud),
    matches: matches.map(compactMatchForCloud),
    athletes,
    adjustments: adjustments.map(compactAdjustmentForCloud),
    ...(topScorers && topScorers.length > 0 ? { topScorers } : {}),
  };

  let jsonStr = JSON.stringify(compactPayload);
  let byteLength = utf8ByteLength(jsonStr);
  let trimmedArchivedMatches = false;

  if (byteLength > 700_000 && compactPayload.matches.some(isUneditedBaselineSeedMatch)) {
    compactPayload.matches = compactPayload.matches.filter(
      (m) => !isUneditedBaselineSeedMatch(m)
    );
    trimmedArchivedMatches = true;
    jsonStr = JSON.stringify(compactPayload);
    byteLength = utf8ByteLength(jsonStr);
  }

  if (byteLength > 760_000 && compactPayload.adjustments.some(isUneditedBaselineAdjustment)) {
    compactPayload.adjustments = compactPayload.adjustments.filter(
      (a) => !isUneditedBaselineAdjustment(a)
    );
    trimmedArchivedMatches = true;
    jsonStr = JSON.stringify(compactPayload);
    byteLength = utf8ByteLength(jsonStr);
  }

  if (byteLength > 820_000) {
    const referencedTeamIds = new Set<string>();
    for (const m of compactPayload.matches) {
      if (m.homeTeamId) referencedTeamIds.add(m.homeTeamId);
      if (m.awayTeamId) referencedTeamIds.add(m.awayTeamId);
    }
    for (const a of compactPayload.adjustments) {
      if (a.teamId) referencedTeamIds.add(a.teamId);
    }
    for (const ts of compactPayload.topScorers || []) {
      if (ts.teamId) referencedTeamIds.add(ts.teamId);
    }
    if (compactPayload.teams.some((t) => isUneditedBaselineTeam(t, referencedTeamIds))) {
      compactPayload.teams = compactPayload.teams.filter(
        (t) => !isUneditedBaselineTeam(t, referencedTeamIds)
      );
      trimmedArchivedMatches = true;
      jsonStr = JSON.stringify(compactPayload);
      byteLength = utf8ByteLength(jsonStr);
    }
  }

  if (byteLength > FIRESTORE_SAFE_CATALOG_BYTES && compactPayload.matches.length > 0) {
    const cutoffIso = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    compactPayload.matches = compactPayload.matches.map((m) =>
      m.date < cutoffIso ? trimHeavyMatchTelemetryForArchive(m) : m
    );
    trimmedArchivedMatches = true;
    jsonStr = JSON.stringify(compactPayload);
    byteLength = utf8ByteLength(jsonStr);
  }

  return {
    payload: compactPayload,
    byteLength,
    trimmedArchivedMatches,
    withinSafeLimit: byteLength <= FIRESTORE_SAFE_CATALOG_BYTES,
  };
}
