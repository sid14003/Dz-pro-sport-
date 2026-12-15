import type {
  AppNotification,
  AuditLogEntry,
  CatalogBackupSnapshot,
  ChatGroupMember,
  CustomRoleTemplate,
  EditorAccess,
  MatchPrediction,
  NewsArticle,
  PrivateUserProfile,
  PublicUserProfile,
} from '../types/dzsport';
import { getSupabaseClient, sbFetch, type SupabaseConfig } from './supabase';

// =====================================================================
// App Store (Catalog, Banners, Settings)
// =====================================================================
export async function fetchSupabaseStoreDocs(
  cfg: SupabaseConfig,
  ids: string[] = ['catalog', 'banners', 'settings']
): Promise<Record<string, { payload: Record<string, unknown>; updatedAt: string }>> {
  const idList = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `app_store?id=in.(${encodeURIComponent(idList)})&select=id,payload,updated_at`
  );
  const out: Record<string, { payload: Record<string, unknown>; updatedAt: string }> = {};
  for (const r of rows) {
    const id = String(r.id || '');
    if (!id) continue;
    out[id] = {
      payload: (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<string, unknown>,
      updatedAt: String(r.updated_at || new Date().toISOString()),
    };
  }
  return out;
}

export async function upsertSupabaseStoreDoc(
  cfg: SupabaseConfig,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  await sbFetch(cfg, 'app_store?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id,
      payload,
      updated_at: new Date().toISOString(),
    }),
  });
}

// =====================================================================
// News Articles & Likes
// =====================================================================
function mapNewsArticleRow(r: Record<string, unknown>): NewsArticle {
  return {
    id: String(r.id || ''),
    titleAr: String(r.title_ar || ''),
    titleLatin: String(r.title_latin || r.title_ar || ''),
    bodyAr: String(r.body_ar || ''),
    bodyLatin: String(r.body_latin || ''),
    imageUrl: r.image_url ? String(r.image_url) : undefined,
    isAdPost: Boolean(r.is_ad_post),
    adLink: r.ad_link ? String(r.ad_link) : undefined,
    authorName: String(r.author_name || 'DZ PRO SPORT'),
    likesCount: Number(r.likes_count || 0),
    commentsCount: Number(r.comments_count || 0),
    repostsCount: Number(r.reposts_count || 0),
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: r.updated_at ? String(r.updated_at) : undefined,
    isPinned: Boolean(r.is_pinned),
    pinnedAt: r.pinned_at ? String(r.pinned_at) : undefined,
    commentsLocked: Boolean(r.comments_locked),
  };
}

export async function fetchSupabaseNewsArticles(
  cfg: SupabaseConfig,
  limitCount = 50
): Promise<NewsArticle[]> {
  const [latestRows, pinnedRows] = await Promise.all([
    sbFetch<Record<string, unknown>[]>(
      cfg,
      `news_articles?select=*&order=created_at.desc&limit=${limitCount}`
    ),
    sbFetch<Record<string, unknown>[]>(
      cfg,
      'news_articles?is_pinned=eq.true&select=*&limit=10'
    ).catch(() => []),
  ]);
  const byId = new Map<string, NewsArticle>();
  for (const r of latestRows) {
    const mapped = mapNewsArticleRow(r);
    if (mapped.id) byId.set(mapped.id, mapped);
  }
  for (const r of pinnedRows) {
    const mapped = mapNewsArticleRow(r);
    if (mapped.id) byId.set(mapped.id, mapped);
  }
  return Array.from(byId.values());
}

export async function upsertSupabaseNewsArticle(
  cfg: SupabaseConfig,
  article: NewsArticle
): Promise<void> {
  await sbFetch(cfg, 'news_articles?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: article.id,
      title_ar: article.titleAr,
      title_latin: article.titleLatin,
      body_ar: article.bodyAr,
      body_latin: article.bodyLatin,
      image_url: article.imageUrl || null,
      is_ad_post: Boolean(article.isAdPost),
      ad_link: article.adLink || null,
      author_name: article.authorName || 'DZ PRO SPORT',
      likes_count: Number(article.likesCount || 0),
      comments_count: Number(article.commentsCount || 0),
      reposts_count: Number(article.repostsCount || 0),
      is_pinned: Boolean(article.isPinned),
      pinned_at: article.isPinned ? article.pinnedAt || new Date().toISOString() : null,
      comments_locked: Boolean(article.commentsLocked),
      created_at: article.createdAt || new Date().toISOString(),
      updated_at: article.updatedAt || new Date().toISOString(),
    }),
  });
}

export async function patchSupabaseNewsArticle(
  cfg: SupabaseConfig,
  articleId: string,
  patch: Partial<{
    likesCount: number;
    commentsCount: number;
    repostsCount: number;
    isPinned: boolean;
    pinnedAt: string | null;
    commentsLocked: boolean;
  }>
): Promise<void> {
  const body: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.likesCount !== undefined) body.likes_count = patch.likesCount;
  if (patch.commentsCount !== undefined) body.comments_count = patch.commentsCount;
  if (patch.repostsCount !== undefined) body.reposts_count = patch.repostsCount;
  if (patch.isPinned !== undefined) body.is_pinned = patch.isPinned;
  if (patch.pinnedAt !== undefined) body.pinned_at = patch.pinnedAt;
  if (patch.commentsLocked !== undefined) body.comments_locked = patch.commentsLocked;
  await sbFetch(cfg, `news_articles?id=eq.${encodeURIComponent(articleId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(body),
  });
}

export async function deleteSupabaseNewsArticle(
  cfg: SupabaseConfig,
  articleId: string
): Promise<void> {
  await sbFetch(cfg, `news_articles?id=eq.${encodeURIComponent(articleId)}`, {
    method: 'DELETE',
  });
}

export async function setSupabaseNewsLike(
  cfg: SupabaseConfig,
  articleId: string,
  userId: string,
  liked: boolean
): Promise<void> {
  if (liked) {
    await sbFetch(cfg, 'news_likes?on_conflict=article_id,user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        article_id: articleId,
        user_id: userId,
        created_at: new Date().toISOString(),
      }),
    });
  } else {
    await sbFetch(
      cfg,
      `news_likes?article_id=eq.${encodeURIComponent(articleId)}&user_id=eq.${encodeURIComponent(
        userId
      )}`,
      { method: 'DELETE' }
    );
  }
}

// =====================================================================
// Notifications
// =====================================================================
function mapNotificationRow(r: Record<string, unknown>): AppNotification {
  return {
    id: String(r.id || ''),
    targetType: r.target_type === 'team' ? 'team' : 'all',
    teamId: r.team_id ? String(r.team_id) : undefined,
    titleAr: String(r.title_ar || ''),
    titleLatin: String(r.title_latin || r.title_ar || ''),
    messageAr: String(r.message_ar || ''),
    messageLatin: String(r.message_latin || r.message_ar || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

export async function fetchSupabaseNotifications(
  cfg: SupabaseConfig,
  limitCount = 30
): Promise<AppNotification[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `notifications?select=*&order=created_at.desc&limit=${limitCount}`
  );
  return rows.map(mapNotificationRow);
}

export async function insertSupabaseNotification(
  cfg: SupabaseConfig,
  notif: AppNotification
): Promise<void> {
  await sbFetch(cfg, 'notifications?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: notif.id,
      target_type: notif.targetType,
      team_id: notif.teamId || null,
      title_ar: notif.titleAr,
      title_latin: notif.titleLatin,
      message_ar: notif.messageAr,
      message_latin: notif.messageLatin,
      created_at: notif.createdAt,
    }),
  });
}

export async function deleteSupabaseNotification(
  cfg: SupabaseConfig,
  notifId: string
): Promise<void> {
  await sbFetch(cfg, `notifications?id=eq.${encodeURIComponent(notifId)}`, {
    method: 'DELETE',
  });
}

// =====================================================================
// Predictions
// =====================================================================
export async function fetchSupabaseUserPredictions(
  cfg: SupabaseConfig,
  userId: string
): Promise<MatchPrediction[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `predictions?user_id=eq.${encodeURIComponent(userId)}&select=*&limit=150`
  );
  return rows.map((r) => ({
    id: String(r.id || ''),
    userId: String(r.user_id || userId),
    matchId: String(r.match_id || ''),
    outcome: (r.outcome as MatchPrediction['outcome']) || undefined,
    overGoals: (r.over_goals as MatchPrediction['overGoals']) || undefined,
    homeOverGoals: (r.home_over_goals as MatchPrediction['homeOverGoals']) || undefined,
    awayOverGoals: (r.away_over_goals as MatchPrediction['awayOverGoals']) || undefined,
    awardedPoints: Number(r.awarded_points || 0),
    settled: Boolean(r.settled),
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  }));
}

export async function upsertSupabasePrediction(
  cfg: SupabaseConfig,
  pred: MatchPrediction
): Promise<void> {
  await sbFetch(cfg, 'predictions?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: pred.id,
      user_id: pred.userId,
      match_id: pred.matchId,
      outcome: pred.outcome || null,
      over_goals: pred.overGoals || null,
      home_over_goals: pred.homeOverGoals || null,
      away_over_goals: pred.awayOverGoals || null,
      awarded_points: Number(pred.awardedPoints || 0),
      settled: Boolean(pred.settled),
      created_at: pred.createdAt,
      updated_at: pred.updatedAt,
    }),
  });
}

export async function deleteSupabasePrediction(
  cfg: SupabaseConfig,
  predId: string
): Promise<void> {
  await sbFetch(cfg, `predictions?id=eq.${encodeURIComponent(predId)}`, {
    method: 'DELETE',
  });
}

// =====================================================================
// User Profiles (Public & Private)
// =====================================================================
export function mapSupabasePublicUserRow(r: Record<string, unknown>): PublicUserProfile {
  const bannedUntil = r.banned_until ? String(r.banned_until) : undefined;
  const banActive =
    Boolean(r.is_banned) && (!bannedUntil || new Date(bannedUntil).getTime() > Date.now());
  return {
    uid: String(r.uid || ''),
    username: String(r.username || 'dzfan'),
    displayName: String(r.display_name || r.username || 'مستخدم'),
    registrationNumber: r.registration_number ? String(r.registration_number) : undefined,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    favoriteTeamId: r.favorite_team_id ? String(r.favorite_team_id) : undefined,
    favoriteTeamIds: Array.isArray(r.favorite_team_ids) ? (r.favorite_team_ids as string[]) : [],
    favoriteNodeIds: Array.isArray(r.favorite_node_ids) ? (r.favorite_node_ids as string[]) : [],
    favoriteAthleteIds: Array.isArray(r.favorite_athlete_ids)
      ? (r.favorite_athlete_ids as string[])
      : [],
    badge: r.badge ? String(r.badge) : '',
    isBanned: banActive,
    bannedUntil: banActive ? bannedUntil : undefined,
    banReasonAr: banActive && r.ban_reason_ar ? String(r.ban_reason_ar) : undefined,
    country: r.country ? String(r.country) : undefined,
    wilaya: r.wilaya ? String(r.wilaya) : undefined,
    scorePoints: Number(r.score_points || 0),
    authProvider:
      r.auth_provider === 'telegram'
        ? 'telegram'
        : r.auth_provider === 'firebase'
        ? 'firebase'
        : 'supabase',
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export async function fetchSupabasePublicUser(
  cfg: SupabaseConfig,
  uid: string
): Promise<PublicUserProfile | null> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `user_profiles?uid=eq.${encodeURIComponent(uid)}&select=*&limit=1`
  );
  return rows[0] ? mapSupabasePublicUserRow(rows[0]) : null;
}

export async function fetchSupabasePublicUsers(
  cfg: SupabaseConfig,
  options: { limit?: number; orderByScore?: boolean } = {}
): Promise<PublicUserProfile[]> {
  const lim = options.limit ?? 350;
  const order = options.orderByScore ? '&order=score_points.desc' : '';
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `user_profiles?select=*${order}&limit=${lim}`
  );
  return rows.map(mapSupabasePublicUserRow);
}

export async function upsertSupabasePublicUser(
  cfg: SupabaseConfig,
  profile: PublicUserProfile
): Promise<void> {
  await sbFetch(cfg, 'user_profiles?on_conflict=uid', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      uid: profile.uid,
      username: profile.username,
      display_name: profile.displayName,
      registration_number: profile.registrationNumber || null,
      avatar_url: profile.avatarUrl || null,
      favorite_team_id: profile.favoriteTeamId || null,
      favorite_team_ids: profile.favoriteTeamIds || [],
      favorite_node_ids: profile.favoriteNodeIds || [],
      favorite_athlete_ids: profile.favoriteAthleteIds || [],
      badge: profile.badge || '',
      is_banned: Boolean(profile.isBanned),
      banned_until: profile.isBanned && profile.bannedUntil ? profile.bannedUntil : null,
      ban_reason_ar: profile.isBanned && profile.banReasonAr ? profile.banReasonAr : null,
      country: profile.country || null,
      wilaya: profile.wilaya || null,
      score_points: Number(profile.scorePoints || 0),
      auth_provider: profile.authProvider || 'supabase',
      updated_at: new Date().toISOString(),
    }),
  });
}

export async function patchSupabasePublicUser(
  cfg: SupabaseConfig,
  uid: string,
  patch: Partial<{
    username: string;
    displayName: string;
    registrationNumber: string;
    avatarUrl: string | null;
    favoriteTeamId: string | null;
    favoriteTeamIds: string[];
    favoriteNodeIds: string[];
    favoriteAthleteIds: string[];
    badge: string;
    isBanned: boolean;
    bannedUntil: string | null;
    banReasonAr: string | null;
    country: string | null;
    wilaya: string | null;
    scorePoints: number;
  }>
): Promise<void> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.username !== undefined) body.username = patch.username;
  if (patch.displayName !== undefined) body.display_name = patch.displayName;
  if (patch.registrationNumber !== undefined) body.registration_number = patch.registrationNumber;
  if (patch.avatarUrl !== undefined) body.avatar_url = patch.avatarUrl;
  if (patch.favoriteTeamId !== undefined) body.favorite_team_id = patch.favoriteTeamId;
  if (patch.favoriteTeamIds !== undefined) body.favorite_team_ids = patch.favoriteTeamIds;
  if (patch.favoriteNodeIds !== undefined) body.favorite_node_ids = patch.favoriteNodeIds;
  if (patch.favoriteAthleteIds !== undefined) body.favorite_athlete_ids = patch.favoriteAthleteIds;
  if (patch.badge !== undefined) body.badge = patch.badge;
  if (patch.isBanned !== undefined) body.is_banned = patch.isBanned;
  if (patch.bannedUntil !== undefined) body.banned_until = patch.bannedUntil;
  if (patch.banReasonAr !== undefined) body.ban_reason_ar = patch.banReasonAr;
  if (patch.country !== undefined) body.country = patch.country;
  if (patch.wilaya !== undefined) body.wilaya = patch.wilaya;
  if (patch.scorePoints !== undefined) body.score_points = patch.scorePoints;

  await sbFetch(cfg, `user_profiles?uid=eq.${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(body),
  });
}

export async function deleteSupabaseUserAccountRows(
  cfg: SupabaseConfig,
  uid: string
): Promise<void> {
  await Promise.all([
    sbFetch(cfg, `user_profiles?uid=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' }).catch(() => {}),
    sbFetch(cfg, `user_private?uid=eq.${encodeURIComponent(uid)}`, { method: 'DELETE' }).catch(() => {}),
  ]);
}

export async function fetchSupabasePrivateUser(
  cfg: SupabaseConfig,
  uid: string
): Promise<PrivateUserProfile | null> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `user_private?uid=eq.${encodeURIComponent(uid)}&select=*&limit=1`
  );
  const r = rows[0];
  if (!r) return null;
  return {
    uid: String(r.uid || uid),
    fullName: String(r.full_name || ''),
    email: String(r.email || ''),
    birthYear: typeof r.birth_year === 'number' ? r.birth_year : undefined,
    country: r.country ? String(r.country) : undefined,
    wilaya: r.wilaya ? String(r.wilaya) : undefined,
    pinHint: r.pin_hint ? String(r.pin_hint) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export async function upsertSupabasePrivateUser(
  cfg: SupabaseConfig,
  priv: PrivateUserProfile
): Promise<void> {
  await sbFetch(cfg, 'user_private?on_conflict=uid', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      uid: priv.uid,
      full_name: priv.fullName,
      email: priv.email,
      birth_year: priv.birthYear ?? null,
      country: priv.country || null,
      wilaya: priv.wilaya || null,
      pin_hint: priv.pinHint || null,
      created_at: priv.createdAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
  });
}

// =====================================================================
// Governance: Editors, Custom Roles, Audit Logs, Snapshots
// =====================================================================
function mapEditorRow(r: Record<string, unknown>): EditorAccess {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    email: r.email ? String(r.email) : undefined,
    accessCode: String(r.access_code || ''),
    permission: (String(r.permission || 'news') as EditorAccess['permission']),
    permissions: Array.isArray(r.permissions)
      ? (r.permissions as EditorAccess['permissions'])
      : undefined,
    customRoleId: r.custom_role_id ? String(r.custom_role_id) : undefined,
    allowedAiProviders: Array.isArray(r.allowed_ai_providers)
      ? (r.allowed_ai_providers as EditorAccess['allowedAiProviders'])
      : undefined,
    dailyAiLimit: typeof r.daily_ai_limit === 'number' ? r.daily_ai_limit : undefined,
    active: Boolean(r.active),
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

export async function fetchSupabaseEditorByUidOrEmail(
  cfg: SupabaseConfig,
  uid: string,
  email?: string
): Promise<EditorAccess | null> {
  const byUid = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `editors?id=eq.${encodeURIComponent(uid)}&select=*&limit=1`
  ).catch(() => []);
  if (byUid[0]) return mapEditorRow(byUid[0]);
  if (email) {
    const byEmail = await sbFetch<Record<string, unknown>[]>(
      cfg,
      `editors?email=ilike.${encodeURIComponent(email.trim())}&select=*&limit=1`
    ).catch(() => []);
    if (byEmail[0]) return mapEditorRow(byEmail[0]);
  }
  return null;
}

export async function fetchSupabaseEditors(cfg: SupabaseConfig): Promise<EditorAccess[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(cfg, 'editors?select=*');
  return rows.map(mapEditorRow);
}

export async function upsertSupabaseEditor(cfg: SupabaseConfig, ed: EditorAccess): Promise<void> {
  await sbFetch(cfg, 'editors?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: ed.id,
      name: ed.name,
      email: ed.email || null,
      access_code: ed.accessCode,
      permission: ed.permission,
      permissions: ed.permissions || null,
      custom_role_id: ed.customRoleId || null,
      allowed_ai_providers: ed.allowedAiProviders || null,
      daily_ai_limit: ed.dailyAiLimit ?? null,
      active: Boolean(ed.active),
      created_at: ed.createdAt || new Date().toISOString(),
    }),
  });
}

export async function deleteSupabaseEditor(cfg: SupabaseConfig, id: string): Promise<void> {
  await sbFetch(cfg, `editors?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchSupabaseCustomRoles(
  cfg: SupabaseConfig
): Promise<CustomRoleTemplate[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(cfg, 'custom_roles?select=*');
  return rows.map((r) => ({
    id: String(r.id || ''),
    nameAr: String(r.name_ar || ''),
    nameLatin: String(r.name_latin || r.name_ar || ''),
    descriptionAr: r.description_ar ? String(r.description_ar) : undefined,
    permissions: Array.isArray(r.permissions)
      ? (r.permissions as CustomRoleTemplate['permissions'])
      : [],
    allowedAiProviders: Array.isArray(r.allowed_ai_providers)
      ? (r.allowed_ai_providers as CustomRoleTemplate['allowedAiProviders'])
      : undefined,
    dailyAiLimit: typeof r.daily_ai_limit === 'number' ? r.daily_ai_limit : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
}

export async function upsertSupabaseCustomRole(
  cfg: SupabaseConfig,
  role: CustomRoleTemplate
): Promise<void> {
  await sbFetch(cfg, 'custom_roles?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: role.id,
      name_ar: role.nameAr,
      name_latin: role.nameLatin || role.nameAr,
      description_ar: role.descriptionAr || null,
      permissions: role.permissions || [],
      allowed_ai_providers: role.allowedAiProviders || null,
      daily_ai_limit: role.dailyAiLimit ?? null,
      created_at: role.createdAt || new Date().toISOString(),
    }),
  });
}

export async function deleteSupabaseCustomRole(cfg: SupabaseConfig, id: string): Promise<void> {
  await sbFetch(cfg, `custom_roles?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchSupabaseAuditLogs(
  cfg: SupabaseConfig,
  limitCount = 40
): Promise<AuditLogEntry[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `audit_logs?select=*&order=created_at.desc&limit=${limitCount}`
  );
  return rows.map((r) => ({
    id: String(r.id || ''),
    actorUid: String(r.actor_uid || ''),
    actorName: String(r.actor_name || ''),
    actorEmail: r.actor_email ? String(r.actor_email) : undefined,
    role:
      r.role === 'editor' ? 'editor' : r.role === 'system' ? 'system' : 'admin',
    action: String(r.action || ''),
    targetType: r.target_type ? String(r.target_type) : undefined,
    targetId: r.target_id ? String(r.target_id) : undefined,
    detailsAr: String(r.details_ar || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
}

export async function insertSupabaseAuditLog(
  cfg: SupabaseConfig,
  entry: AuditLogEntry
): Promise<void> {
  await sbFetch(cfg, 'audit_logs', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      id: entry.id,
      actor_uid: entry.actorUid,
      actor_name: entry.actorName,
      actor_email: entry.actorEmail || null,
      role: entry.role,
      action: entry.action,
      target_type: entry.targetType || null,
      target_id: entry.targetId || null,
      details_ar: entry.detailsAr,
      created_at: entry.createdAt,
    }),
  });
}

export async function deleteSupabaseAuditLogsByIds(
  cfg: SupabaseConfig,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  await sbFetch(cfg, 'audit_logs?id=neq.__none__', { method: 'DELETE' });
}

export async function fetchSupabaseSnapshots(
  cfg: SupabaseConfig,
  limitCount = 3
): Promise<CatalogBackupSnapshot[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `catalog_snapshots?select=*&order=created_at.desc&limit=${limitCount}`
  );
  return rows.map((r) => {
    const payload = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Record<
      string,
      unknown
    >;
    const cats = Array.isArray(payload.categories) ? payload.categories : [];
    const tms = Array.isArray(payload.teams) ? payload.teams : [];
    const mts = Array.isArray(payload.matches) ? payload.matches : [];
    const scs = Array.isArray(payload.topScorers) ? payload.topScorers : [];
    const aths = Array.isArray(payload.athletes) ? payload.athletes : [];
    const rawCounts = (r.counts && typeof r.counts === 'object' ? r.counts : {}) as Record<
      string,
      number
    >;
    return {
      id: String(r.id || ''),
      labelAr: String(r.label_ar || 'لقطة محفوظة'),
      createdBy: String(r.created_by || ''),
      createdAt: String(r.created_at || new Date().toISOString()),
      counts: {
        categories: rawCounts.categories ?? cats.length,
        teams: rawCounts.teams ?? tms.length,
        matches: rawCounts.matches ?? mts.length,
        topScorers: rawCounts.topScorers ?? scs.length,
        athletes: rawCounts.athletes ?? aths.length,
      },
      categories: cats as CatalogBackupSnapshot['categories'],
      teams: tms as CatalogBackupSnapshot['teams'],
      matches: mts as CatalogBackupSnapshot['matches'],
      topScorers: scs as CatalogBackupSnapshot['topScorers'],
      athletes: aths as CatalogBackupSnapshot['athletes'],
    };
  });
}

export async function upsertSupabaseSnapshot(
  cfg: SupabaseConfig,
  snap: CatalogBackupSnapshot
): Promise<void> {
  await sbFetch(cfg, 'catalog_snapshots?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: snap.id,
      label_ar: snap.labelAr,
      created_by: snap.createdBy,
      counts: snap.counts,
      created_at: snap.createdAt,
      payload: {
        categories: snap.categories || [],
        teams: snap.teams || [],
        matches: snap.matches || [],
        topScorers: snap.topScorers || [],
        athletes: snap.athletes || [],
      },
    }),
  });
}

export async function deleteSupabaseSnapshot(cfg: SupabaseConfig, id: string): Promise<void> {
  await sbFetch(cfg, `catalog_snapshots?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// =====================================================================
// Analytics & App Installs
// =====================================================================
export async function recordSupabaseAnalyticsEvent(
  cfg: SupabaseConfig,
  ev: {
    id: string;
    isGuest: boolean;
    durationSeconds: number;
    hour: number;
    country?: string;
    wilaya?: string;
  }
): Promise<void> {
  await sbFetch(cfg, 'analytics_events?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: ev.id,
      is_guest: ev.isGuest,
      duration_seconds: ev.durationSeconds,
      hour: ev.hour,
      country: ev.country || null,
      wilaya: ev.wilaya || null,
      created_at: new Date().toISOString(),
    }),
  });
}

export async function recordSupabaseAppInstall(
  cfg: SupabaseConfig,
  install: {
    id: string;
    platform: string;
    isMobile: boolean;
    mode: string;
    isGuest: boolean;
    userId?: string;
    country?: string;
  }
): Promise<void> {
  await sbFetch(cfg, 'app_installs?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: install.id,
      platform: install.platform,
      is_mobile: install.isMobile,
      mode: install.mode,
      is_guest: install.isGuest,
      user_id: install.userId || null,
      country: install.country || null,
      updated_at: new Date().toISOString(),
    }),
  });
}

export async function fetchSupabaseAnalyticsAndInstalls(cfg: SupabaseConfig): Promise<{
  analyticsRows: Array<{ id: string; data: () => Record<string, unknown> }>;
  installRows: Array<{ id: string; data: () => Record<string, unknown> }>;
}> {
  const [aRows, iRows] = await Promise.all([
    sbFetch<Record<string, unknown>[]>(
      cfg,
      'analytics_events?select=*&order=created_at.desc&limit=600'
    ).catch(() => []),
    sbFetch<Record<string, unknown>[]>(cfg, 'app_installs?select=*&limit=1000').catch(() => []),
  ]);

  return {
    analyticsRows: aRows.map((r) => ({
      id: String(r.id || ''),
      data: () => ({
        id: r.id,
        isGuest: r.is_guest,
        durationSeconds: r.duration_seconds,
        hour: r.hour,
        country: r.country,
        wilaya: r.wilaya,
        createdAt: r.created_at,
      }),
    })),
    installRows: iRows.map((r) => ({
      id: String(r.id || ''),
      data: () => ({
        id: r.id,
        platform: r.platform,
        isMobile: r.is_mobile,
        mode: r.mode,
        isGuest: r.is_guest,
        userId: r.user_id,
        country: r.country,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }),
    })),
  };
}

// =====================================================================
// Chat Announcements & Group Members
// =====================================================================
export async function fetchSupabaseChatAnnouncement(
  cfg: SupabaseConfig
): Promise<{ title?: string; text: string; active: boolean } | null> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    'chat_announcements?id=eq.general&select=*&limit=1'
  ).catch(() => []);
  const r = rows[0];
  if (!r || !r.active || !r.text) return null;
  return {
    title: r.title ? String(r.title) : undefined,
    text: String(r.text),
    active: Boolean(r.active),
  };
}

export async function fetchSupabaseChatGroupMembers(
  cfg: SupabaseConfig,
  groupId: string
): Promise<ChatGroupMember[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `chat_group_members?group_id=eq.${encodeURIComponent(groupId)}&select=*&limit=300`
  ).catch(() => []);
  return rows.map((r) => ({
    uid: String(r.uid || ''),
    username: String(r.username || ''),
    displayName: String(r.display_name || r.username || ''),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    favoriteTeamId: r.favorite_team_id ? String(r.favorite_team_id) : undefined,
    badge: r.badge ? String(r.badge) : undefined,
    role: (r.role === 'founder' || r.role === 'moderator' ? r.role : 'member'),
    status: (r.status === 'muted' || r.status === 'banned' ? r.status : 'active'),
    joinedAt: String(r.joined_at || new Date().toISOString()),
  }));
}

export async function upsertSupabaseChatGroupMember(
  cfg: SupabaseConfig,
  groupId: string,
  member: ChatGroupMember
): Promise<void> {
  await sbFetch(cfg, 'chat_group_members?on_conflict=group_id,uid', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      group_id: groupId,
      uid: member.uid,
      username: member.username,
      display_name: member.displayName,
      avatar_url: member.avatarUrl || null,
      favorite_team_id: member.favoriteTeamId || null,
      badge: member.badge || null,
      role: member.role,
      status: member.status,
      joined_at: member.joinedAt || new Date().toISOString(),
    }),
  });
}

export async function patchSupabaseChatGroupMember(
  cfg: SupabaseConfig,
  groupId: string,
  uid: string,
  patch: Partial<{ role: string; status: string }>
): Promise<void> {
  await sbFetch(
    cfg,
    `chat_group_members?group_id=eq.${encodeURIComponent(groupId)}&uid=eq.${encodeURIComponent(uid)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    }
  );
}

export async function deleteSupabaseChatGroupMember(
  cfg: SupabaseConfig,
  groupId: string,
  uid: string
): Promise<void> {
  await sbFetch(
    cfg,
    `chat_group_members?group_id=eq.${encodeURIComponent(groupId)}&uid=eq.${encodeURIComponent(uid)}`,
    { method: 'DELETE' }
  );
}

// =====================================================================
// Realtime Subscriptions Helper
// =====================================================================
export function subscribeSupabaseLiveUpdates(
  cfg: SupabaseConfig,
  handlers: {
    onAppStoreChange?: (id: string, payload: Record<string, unknown>, updatedAt: string) => void;
    onNewsChange?: () => void;
    onNotificationsChange?: () => void;
    liveUserUid?: string;
    onUserProfileChange?: (profile: PublicUserProfile) => void;
  }
): () => void {
  const client = getSupabaseClient({
    supabaseUrl: cfg.url,
    supabaseAnonKey: cfg.anonKey,
  });
  if (!client) return () => {};

  const channel = client.channel(`dzsport-live-${Date.now()}`);

  if (handlers.onAppStoreChange) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_store' },
      (payload) => {
        const rec = (payload.new || {}) as Record<string, unknown>;
        const id = String(rec.id || '');
        if (!id || !rec.payload || typeof rec.payload !== 'object') return;
        handlers.onAppStoreChange?.(
          id,
          rec.payload as Record<string, unknown>,
          String(rec.updated_at || new Date().toISOString())
        );
      }
    );
  }

  if (handlers.onNewsChange) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'news_articles' },
      () => {
        handlers.onNewsChange?.();
      }
    );
  }

  if (handlers.onNotificationsChange) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications' },
      () => {
        handlers.onNotificationsChange?.();
      }
    );
  }

  if (handlers.liveUserUid && handlers.onUserProfileChange) {
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_profiles',
        filter: `uid=eq.${handlers.liveUserUid}`,
      },
      (payload) => {
        const rec = (payload.new || {}) as Record<string, unknown>;
        if (!rec.uid) return;
        handlers.onUserProfileChange?.(mapSupabasePublicUserRow(rec));
      }
    );
  }

  channel.subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}
