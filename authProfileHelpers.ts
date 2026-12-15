import type { PrivateUserProfile, PublicUserProfile } from '../types/dzsport';

export interface FirebaseAuthUserLike {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

export interface PendingSignupProfile {
  fullName?: string;
  username?: string;
  birthYear?: number;
  country?: string;
  wilaya?: string;
}

export function cleanAuthIdList(arr: unknown, cap: number): string[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(
    new Set(
      arr.filter(
        (id): id is string =>
          typeof id === 'string' && id.trim().length > 0 && id.length <= 128
      )
    )
  ).slice(0, cap);
}

/**
 * Generates a deterministic registration badge number like DZ-482193 from a UID.
 */
export function buildRegistrationNumber(uid: string): string {
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i++) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = 100000 + (Math.abs(hash) % 900000);
  return `DZ-${num}`;
}

/**
 * Resolves a safe initial PublicUserProfile synchronously from Firebase Auth user +
 * any cached local profile or guest favorites, guaranteeing `currentUser` is never null
 * right after sign-in while Firestore sync completes in the background.
 */
export function buildImmediatePublicProfile(params: {
  user: FirebaseAuthUserLike;
  cachedProfile?: PublicUserProfile | null;
  existingListProfile?: PublicUserProfile | null;
  pending?: PendingSignupProfile | null;
  guestFavoriteTeams?: string[];
  guestFavoriteNodes?: string[];
  guestFavoriteAthletes?: string[];
  guestPrimaryTeamId?: string;
}): PublicUserProfile {
  const {
    user,
    cachedProfile,
    existingListProfile,
    pending,
    guestFavoriteTeams = [],
    guestFavoriteNodes = [],
    guestFavoriteAthletes = [],
    guestPrimaryTeamId = '',
  } = params;

  const seedProfile =
    cachedProfile?.uid === user.uid
      ? cachedProfile
      : existingListProfile?.uid === user.uid
      ? existingListProfile
      : null;

  const rawBase =
    (pending?.username ||
      seedProfile?.username ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'dzfan')
      .replace(/\s+/g, '_')
      .slice(0, 32) || 'dzfan';
  const defaultUsername =
    rawBase.length >= 2 ? rawBase : `${rawBase}dz`.slice(0, 32);

  const resolvedDisplayName = (
    pending?.fullName ||
    seedProfile?.displayName ||
    user.displayName ||
    defaultUsername
  )
    .trim()
    .slice(0, 80) || defaultUsername;

  const safePhoto =
    user.photoURL && user.photoURL.length <= 24576 ? user.photoURL : undefined;
  const resolvedAvatar = seedProfile?.avatarUrl || safePhoto;

  const favTeams =
    seedProfile?.favoriteTeamIds && seedProfile.favoriteTeamIds.length > 0
      ? cleanAuthIdList(seedProfile.favoriteTeamIds, 30)
      : cleanAuthIdList(guestFavoriteTeams, 30);
  const favNodes =
    seedProfile?.favoriteNodeIds && seedProfile.favoriteNodeIds.length > 0
      ? cleanAuthIdList(seedProfile.favoriteNodeIds, 30)
      : cleanAuthIdList(guestFavoriteNodes, 30);
  const favAthletes =
    seedProfile?.favoriteAthleteIds && seedProfile.favoriteAthleteIds.length > 0
      ? cleanAuthIdList(seedProfile.favoriteAthleteIds, 50)
      : cleanAuthIdList(guestFavoriteAthletes, 50);

  const resolvedPrimaryTeam =
    seedProfile?.favoriteTeamId ||
    (guestPrimaryTeamId && favTeams.includes(guestPrimaryTeamId)
      ? guestPrimaryTeamId
      : undefined);

  return {
    uid: user.uid,
    username: defaultUsername,
    displayName: resolvedDisplayName,
    registrationNumber:
      seedProfile?.registrationNumber || buildRegistrationNumber(user.uid),
    ...(resolvedAvatar ? { avatarUrl: resolvedAvatar } : {}),
    ...(resolvedPrimaryTeam ? { favoriteTeamId: resolvedPrimaryTeam } : {}),
    favoriteTeamIds: favTeams,
    favoriteNodeIds: favNodes,
    favoriteAthleteIds: favAthletes,
    ...(seedProfile?.badge ? { badge: seedProfile.badge } : {}),
    isBanned: Boolean(seedProfile?.isBanned),
    bannedUntil: seedProfile?.bannedUntil,
    banReasonAr: seedProfile?.banReasonAr,
    country: (pending?.country || seedProfile?.country || 'الجزائر').slice(0, 60),
    wilaya: (pending?.wilaya || seedProfile?.wilaya || 'الجزائر').slice(0, 60),
    scorePoints: seedProfile?.scorePoints ?? 0,
    updatedAt: seedProfile?.updatedAt || new Date().toISOString(),
  };
}

export function buildImmediatePrivateProfile(params: {
  user: FirebaseAuthUserLike;
  displayName: string;
  cachedPrivate?: PrivateUserProfile | null;
  pending?: PendingSignupProfile | null;
}): PrivateUserProfile | null {
  const { user, displayName, cachedPrivate, pending } = params;
  const email = (cachedPrivate?.email || user.email || '').trim().slice(0, 160);
  if (!email) return null;

  const rawBirthYear = pending?.birthYear ?? cachedPrivate?.birthYear;
  const safeBirthYear =
    typeof rawBirthYear === 'number' &&
    Number.isFinite(rawBirthYear) &&
    rawBirthYear >= 1920 &&
    rawBirthYear <= 2025
      ? Math.round(rawBirthYear)
      : undefined;

  return {
    uid: user.uid,
    fullName: (pending?.fullName || cachedPrivate?.fullName || displayName).slice(0, 100),
    email,
    ...(safeBirthYear !== undefined ? { birthYear: safeBirthYear } : {}),
    country: (pending?.country || cachedPrivate?.country || 'الجزائر').slice(0, 60),
    wilaya: (pending?.wilaya || cachedPrivate?.wilaya || 'الجزائر').slice(0, 60),
    pinHint: cachedPrivate?.pinHint,
    createdAt: cachedPrivate?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
