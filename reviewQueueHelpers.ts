import { CatalogReviewStatus } from '../types/dzsport';

export interface ReviewableCatalogItem {
  id: string;
  reviewStatus?: CatalogReviewStatus;
  createdByUid?: string;
  createdByName?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
}

export interface CatalogActorContext {
  isAdmin?: boolean;
  uid?: string;
  name?: string;
}

export function isCatalogItemVisibleToUser(
  item: { reviewStatus?: CatalogReviewStatus; createdByUid?: string },
  viewer: { isAdmin?: boolean; uid?: string }
): boolean {
  if (viewer.isAdmin) return true;
  const status = item.reviewStatus;
  if (!status || status === 'approved') return true;
  if (status === 'pending_review' && viewer.uid && item.createdByUid === viewer.uid) {
    return true;
  }
  return false;
}

export function canDeleteCatalogItem(
  item: { createdByUid?: string },
  actor: { isAdmin?: boolean; uid?: string }
): boolean {
  if (actor.isAdmin) return true;
  if (!actor.uid) return false;
  return Boolean(item.createdByUid && item.createdByUid === actor.uid);
}

export function reconcileActorCatalogWrite<T extends ReviewableCatalogItem>(
  prevItems: T[],
  nextItems: T[],
  actor: CatalogActorContext
): {
  items: T[];
  blockedDeletesCount: number;
  stampedPendingCount: number;
} {
  if (actor.isAdmin) {
    return { items: nextItems, blockedDeletesCount: 0, stampedPendingCount: 0 };
  }

  const prevById = new Map(prevItems.map((item) => [item.id, item]));
  const nextIds = new Set(nextItems.map((item) => item.id));
  const actorUid = (actor.uid || '').trim() || undefined;
  const actorName = (actor.name || '').trim() || 'مدوّن نتائج';

  let blockedDeletesCount = 0;
  let stampedPendingCount = 0;

  const processed: T[] = nextItems.map((item) => {
    const prev = prevById.get(item.id);
    if (!prev) {
      stampedPendingCount += 1;
      return {
        ...item,
        reviewStatus: 'pending_review' as CatalogReviewStatus,
        ...(actorUid ? { createdByUid: item.createdByUid || actorUid } : {}),
        createdByName: item.createdByName || actorName,
      };
    }

    // Preserve prior creator metadata & never let non-admin self-approve a pending/rejected item
    return {
      ...item,
      ...(prev.reviewStatus ? { reviewStatus: prev.reviewStatus } : {}),
      ...(prev.createdByUid ? { createdByUid: prev.createdByUid } : {}),
      ...(prev.createdByName ? { createdByName: prev.createdByName } : {}),
      ...(prev.reviewedByUid ? { reviewedByUid: prev.reviewedByUid } : {}),
      ...(prev.reviewedAt ? { reviewedAt: prev.reviewedAt } : {}),
    };
  });

  // Restore any non-owned items that a scorekeeper/editor attempted to remove
  for (const prev of prevItems) {
    if (!nextIds.has(prev.id) && !canDeleteCatalogItem(prev, actor)) {
      blockedDeletesCount += 1;
      processed.push(prev);
    }
  }

  return {
    items: processed,
    blockedDeletesCount,
    stampedPendingCount,
  };
}

export function approveCatalogItems<T extends ReviewableCatalogItem>(
  items: T[],
  ids: Set<string>,
  adminUid: string
): T[] {
  const nowIso = new Date().toISOString();
  return items.map((item) =>
    ids.has(item.id)
      ? {
          ...item,
          reviewStatus: 'approved',
          reviewedByUid: adminUid,
          reviewedAt: nowIso,
        }
      : item
  );
}

export function rejectCatalogItems<T extends ReviewableCatalogItem>(
  items: T[],
  ids: Set<string>,
  mode: 'reject' | 'delete',
  adminUid: string
): T[] {
  if (mode === 'delete') {
    return items.filter((item) => !ids.has(item.id));
  }
  const nowIso = new Date().toISOString();
  return items.map((item) =>
    ids.has(item.id)
      ? {
          ...item,
          reviewStatus: 'rejected',
          reviewedByUid: adminUid,
          reviewedAt: nowIso,
        }
      : item
  );
}
