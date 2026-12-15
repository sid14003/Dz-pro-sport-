import type { CatalogBackupSnapshot } from '../types/dzsport';

function getSnapshotTimestampMs(snap: CatalogBackupSnapshot): number {
  const ms = snap?.createdAt ? new Date(snap.createdAt).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Sorts backup snapshots newest-first and retains ONLY the single latest version,
 * returning all older snapshot IDs for cleanup in Firestore/state.
 */
export function pruneSnapshotsKeepLatest(snapshots: CatalogBackupSnapshot[]): {
  kept: CatalogBackupSnapshot[];
  removedIds: string[];
} {
  if (!Array.isArray(snapshots) || snapshots.length === 0) {
    return { kept: [], removedIds: [] };
  }

  const deduped = new Map<string, CatalogBackupSnapshot>();
  for (const snap of snapshots) {
    if (!snap || typeof snap.id !== 'string' || !snap.id.trim()) continue;
    const prev = deduped.get(snap.id);
    if (!prev || getSnapshotTimestampMs(snap) >= getSnapshotTimestampMs(prev)) {
      deduped.set(snap.id, snap);
    }
  }

  const sorted = Array.from(deduped.values()).sort(
    (a, b) => getSnapshotTimestampMs(b) - getSnapshotTimestampMs(a)
  );
  if (sorted.length === 0) {
    return { kept: [], removedIds: [] };
  }

  return {
    kept: [sorted[0]],
    removedIds: sorted.slice(1).map((s) => s.id),
  };
}

/**
 * Given ordered document IDs (newest first), returns all older IDs to delete
 * while strictly preserving either `keepId` or the first (newest) document.
 */
export function collectSnapshotIdsToDelete(
  orderedDocIds: string[],
  keepId?: string
): string[] {
  const validIds = orderedDocIds.filter((id) => typeof id === 'string' && id.trim().length > 0);
  if (validIds.length === 0) return [];
  const effectiveKeepId = keepId && validIds.includes(keepId) ? keepId : validIds[0];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of validIds) {
    if (id === effectiveKeepId || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}
