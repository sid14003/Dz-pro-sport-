import type { CategoryNode, MatchItem, SportType, Team } from '../types/dzsport';
import { getCategoryBreadcrumb } from './standingsEngine';

/**
 * Incrementally compacts ONLY changed or newly added matches when `handleUpdateMatches`
 * runs in App.tsx, avoiding O(N) deep-cloning & compaction across thousands of untouched
 * matches on every single manual score, lineup, or status edit.
 */
export function compactChangedMatches<T extends MatchItem>(
  prevMatches: T[],
  nextMatches: T[],
  compactFn: (m: T) => T,
  updatedOrBatch?: T | T[]
): T[] {
  const prevById = new Map<string, T>();
  for (let i = 0; i < prevMatches.length; i++) {
    prevById.set(prevMatches[i].id, prevMatches[i]);
  }

  let explicitChangedIds: Set<string> | null = null;
  if (Array.isArray(updatedOrBatch) && updatedOrBatch.length > 0) {
    explicitChangedIds = new Set(updatedOrBatch.map((m) => m.id));
  } else if (updatedOrBatch && !Array.isArray(updatedOrBatch)) {
    explicitChangedIds = new Set([updatedOrBatch.id]);
  }

  const out: T[] = new Array(nextMatches.length);
  for (let i = 0; i < nextMatches.length; i++) {
    const item = nextMatches[i];
    const prevItem = prevById.get(item.id);
    if (explicitChangedIds) {
      out[i] = explicitChangedIds.has(item.id) || prevItem !== item ? compactFn(item) : item;
    } else {
      out[i] = prevItem !== item ? compactFn(item) : item;
    }
  }
  return out;
}

/**
 * Precomputes category breadcrumb strings in a single O(Nodes * Depth) pass
 * so table filters, section headers, and icon managers perform O(1) Map lookups
 * instead of walking parent pointers per item on every keystroke.
 */
export function buildCategoryBreadcrumbMap(
  categories: CategoryNode[],
  lang: 'ar' | 'fr' | 'en' = 'ar'
): Map<string, string> {
  const map = new Map<string, string>();
  for (let i = 0; i < categories.length; i++) {
    const node = categories[i];
    map.set(node.id, getCategoryBreadcrumb(node.id, categories, lang));
  }
  return map;
}

/**
 * Precomputes a Map from nodeId -> sorted Teams and collects unassigned teams
 * within a sport in O(Teams + PlayableNodes) instead of O(PlayableNodes * Teams).
 */
export function buildTeamsByNodeIdMap(
  sportTeams: Team[],
  playableNodes: CategoryNode[]
): {
  teamsByNodeId: Map<string, Team[]>;
  unassignedTeams: Team[];
} {
  const validIds = new Set<string>();
  const teamsByNodeId = new Map<string, Team[]>();
  for (let i = 0; i < playableNodes.length; i++) {
    const id = playableNodes[i].id;
    validIds.add(id);
    teamsByNodeId.set(id, []);
  }

  const unassignedTeams: Team[] = [];
  for (let i = 0; i < sportTeams.length; i++) {
    const tm = sportTeams[i];
    let assignedToValid = false;
    for (let j = 0; j < tm.nodeIds.length; j++) {
      const nid = tm.nodeIds[j];
      const bucket = teamsByNodeId.get(nid);
      if (bucket) {
        bucket.push(tm);
        assignedToValid = true;
      }
    }
    if (!assignedToValid && !tm.nodeIds.some((nid) => validIds.has(nid))) {
      unassignedTeams.push(tm);
    }
  }

  const byArabicName = (a: Team, b: Team) =>
    (a.nameAr || a.nameLatin).localeCompare(b.nameAr || b.nameLatin, 'ar');

  for (const list of teamsByNodeId.values()) {
    if (list.length > 1) list.sort(byArabicName);
  }
  if (unassignedTeams.length > 1) {
    unassignedTeams.sort(byArabicName);
  }

  return { teamsByNodeId, unassignedTeams };
}

export function buildTeamCountBySportMap(teams: Team[]): Map<SportType, number> {
  const map = new Map<SportType, number>();
  for (let i = 0; i < teams.length; i++) {
    const sp = teams[i].sportType;
    map.set(sp, (map.get(sp) || 0) + 1);
  }
  return map;
}
