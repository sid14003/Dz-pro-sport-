import { AppSettings } from '../types/dzsport';

export type AdPlacementTarget =
  | 'home'
  | 'matches'
  | 'standings'
  | 'favorites'
  | 'chatGeneral'
  | 'chatPublicGroups'
  | 'chatPrivateGroups';

export const ALL_AD_PLACEMENT_KEYS: readonly AdPlacementTarget[] = [
  'home',
  'matches',
  'standings',
  'favorites',
  'chatGeneral',
  'chatPublicGroups',
  'chatPrivateGroups',
] as const;

export function isFixedAdVisibleForTarget(
  settings: AppSettings | undefined,
  target: AdPlacementTarget,
  canViewRoom = true
): boolean {
  if (settings?.adBannerVisible === false) return false;
  if (!canViewRoom) return false;
  const pageFlag = settings?.adBannerPages?.[target];
  return pageFlag !== false;
}

export function buildAllAdBannerPagesMap(value: boolean): NonNullable<AppSettings['adBannerPages']> {
  return {
    home: value,
    matches: value,
    standings: value,
    favorites: value,
    chatGeneral: value,
    chatPublicGroups: value,
    chatPrivateGroups: value,
  };
}
