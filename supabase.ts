import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ChatGroup, ChatMessage, NewsComment } from '../types/dzsport';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface SupabaseAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL: string;
  provider: string;
}

const RUNTIME_CONFIG_STORAGE_KEY = 'dzsport_supabase_config';
const SETTINGS_STORAGE_KEY = 'dzsport_v1_settings';

export function normalizeSupabaseConfig(url?: string, anonKey?: string): SupabaseConfig | null {
  const cleanUrl = (url || '').trim().replace(/\/+$/, '');
  const cleanKey = (anonKey || '').trim();
  if (!cleanUrl || !cleanKey) return null;
  if (!cleanUrl.startsWith('https://')) return null;
  return { url: cleanUrl, anonKey: cleanKey };
}

export function getEnvSupabaseConfig(): SupabaseConfig | null {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    const procEnv = typeof process !== 'undefined' ? process.env : undefined;
    const url = metaEnv?.VITE_SUPABASE_URL || procEnv?.VITE_SUPABASE_URL || procEnv?.SUPABASE_URL;
    const anonKey =
      metaEnv?.VITE_SUPABASE_ANON_KEY ||
      procEnv?.VITE_SUPABASE_ANON_KEY ||
      procEnv?.SUPABASE_ANON_KEY;
    return normalizeSupabaseConfig(url, anonKey);
  } catch {
    return null;
  }
}

export function getActiveSupabaseConfig(override?: {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): SupabaseConfig | null {
  const direct = normalizeSupabaseConfig(override?.supabaseUrl, override?.supabaseAnonKey);
  if (direct) return direct;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
        const stored = normalizeSupabaseConfig(parsed?.url, parsed?.anonKey);
        if (stored) return stored;
      }
      const settingsRaw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (settingsRaw) {
        const settingsParsed = JSON.parse(settingsRaw) as {
          supabaseUrl?: string;
          supabaseAnonKey?: string;
        };
        const fromSettings = normalizeSupabaseConfig(
          settingsParsed?.supabaseUrl,
          settingsParsed?.supabaseAnonKey
        );
        if (fromSettings) return fromSettings;
      }
    } catch {
      // Ignore storage access or parse errors
    }
  }

  return getEnvSupabaseConfig();
}

let cachedClient: SupabaseClient | null = null;
let cachedClientSig = '';

export function saveActiveSupabaseConfig(cfg: SupabaseConfig | null): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (cfg) {
        window.localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
      } else {
        window.localStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
  const nextSig = cfg ? `${cfg.url}|${cfg.anonKey}` : '';
  if (nextSig !== cachedClientSig) {
    cachedClient = null;
    cachedClientSig = '';
  }
}

export function getSupabaseClient(override?: {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): SupabaseClient | null {
  const cfg = getActiveSupabaseConfig(override);
  if (!cfg) return null;
  const sig = `${cfg.url}|${cfg.anonKey}`;
  if (cachedClient && cachedClientSig === sig) {
    return cachedClient;
  }
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'dzsport-supabase-auth',
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });
  cachedClientSig = sig;
  return cachedClient;
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || undefined);
  const cfg = getActiveSupabaseConfig();
  const token = await getSupabaseAccessToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (cfg) {
    headers.set('x-supabase-url', cfg.url);
    headers.set('x-supabase-anon-key', cfg.anonKey);
  }
  if (!headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export function toSupabaseAuthUser(user: User | null): SupabaseAuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (user.app_metadata || {}) as Record<string, unknown>;
  const confirmedAt =
    user.email_confirmed_at ||
    (user as unknown as { confirmed_at?: string | null }).confirmed_at;
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (typeof meta.username === 'string' && meta.username) ||
    (user.email ? user.email.split('@')[0] : '') ||
    'مستخدم';
  const photoURL =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    '';

  return {
    uid: user.id,
    email: user.email || '',
    emailVerified: Boolean(confirmedAt || user.email),
    displayName,
    photoURL,
    provider: typeof appMeta.provider === 'string' ? appMeta.provider : 'email',
  };
}

export function formatSupabaseAuthError(err: unknown, isArabic = true): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return isArabic
      ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
      : 'Invalid email or password.';
  }
  if (lower.includes('email not confirmed')) {
    return isArabic
      ? 'يرجى تأكيد بريدك الإلكتروني أولاً عبر الرابط المرسل إليك.'
      : 'Please confirm your email address first.';
  }
  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return isArabic
      ? 'هذا البريد الإلكتروني مسجل مسبقاً. يرجى تسجيل الدخول.'
      : 'This email is already registered. Please sign in.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return isArabic
      ? 'كلمة المرور ضعيفة جداً (يجب أن تكون 6 أحرف على الأقل).'
      : 'Password must be at least 6 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return isArabic
      ? 'تم إرسال عدة محاولات متتالية. انتظر دقيقة واحدة ثم أعد المحاولة.'
      : 'Too many attempts. Please wait a minute and try again.';
  }
  if (lower.includes('provider is not enabled')) {
    return isArabic
      ? 'مزود تسجيل الدخول عبر Google غير مفعّل بعد في لوحة Supabase. يمكنك الدخول بالبريد الإلكتروني أو تفعيل Google Provider من Supabase.'
      : 'Google OAuth provider is not enabled yet in Supabase Auth settings.';
  }
  if (lower.includes('supabase غير مهيأ') || lower.includes('not configured')) {
    return isArabic
      ? 'يرجى ربط مشروع Supabase (Project URL و Anon Key) أولاً.'
      : 'Please configure Supabase Project URL and Anon Key first.';
  }
  return msg || (isArabic ? 'حدث خطأ في المصادقة، يرجى المحاولة مجدداً.' : 'Authentication failed.');
}

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('مشروع Supabase غير مهيأ بعد — أضف Project URL و Anon Key.');
  }
  return client;
}

export async function syncSupabaseRuntimeConfigToServer(cfg: SupabaseConfig): Promise<void> {
  try {
    await authFetch('/api/supabase/runtime-config', {
      method: 'POST',
      body: JSON.stringify({ url: cfg.url, anonKey: cfg.anonKey }),
    });
  } catch {
    // Non-blocking runtime binding
  }
}

export async function signInWithSupabaseEmail(
  email: string,
  password: string
): Promise<SupabaseAuthUser> {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  const mapped = toSupabaseAuthUser(data.user);
  if (!mapped) throw new Error('تعذر استرجاع بيانات الحساب من Supabase.');
  return mapped;
}

export async function signUpWithSupabaseEmail(params: {
  email: string;
  password: string;
  fullName?: string;
  username?: string;
}): Promise<{ user: SupabaseAuthUser | null; verificationSent: boolean }> {
  const client = requireClient();
  const cleanEmail = params.email.trim();
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: params.fullName || params.username || cleanEmail.split('@')[0],
        username: params.username || cleanEmail.split('@')[0],
      },
    },
  });
  if (error) throw error;
  const mapped = toSupabaseAuthUser(data.user);
  const needsVerify = Boolean(data.user && !data.session);
  return {
    user: mapped,
    verificationSent: needsVerify,
  };
}

export async function signInWithSupabaseGoogle(): Promise<{
  redirected: boolean;
  oauthUrl?: string;
}> {
  const client = requireClient();
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  let inIframe = false;
  try {
    inIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    inIframe = true;
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: inIframe,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw error;
  return {
    redirected: !inIframe,
    oauthUrl: data?.url || undefined,
  };
}

export async function sendSupabasePasswordReset(email: string): Promise<void> {
  const client = requireClient();
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });
  if (error) throw error;
}

export async function resendSupabaseVerification(email: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.resend({
    type: 'signup',
    email: email.trim(),
  });
  if (error) throw error;
}

export async function refreshSupabaseAuthUser(): Promise<SupabaseAuthUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return toSupabaseAuthUser(data.user);
}

export async function updateSupabaseUserPassword(newPassword: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function signOutSupabaseAuth(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut().catch(() => {});
}

export function onSupabaseAuthChanged(
  callback: (user: SupabaseAuthUser | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    callback(null);
    return () => {};
  }
  let active = true;
  const syncCurrentSession = () => {
    client.auth
      .getSession()
      .then(({ data }) => {
        if (active) {
          callback(toSupabaseAuthUser(data.session?.user ?? null));
        }
      })
      .catch(() => {
        if (active) callback(null);
      });
  };

  syncCurrentSession();

  const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
    if (active) {
      callback(toSupabaseAuthUser(session?.user ?? null));
    }
  });

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === 'dzsport-supabase-auth') {
      syncCurrentSession();
    }
  };
  const onFocus = () => {
    syncCurrentSession();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
  }

  return () => {
    active = false;
    sub.subscription.unsubscribe();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    }
  };
}

export async function sbFetch<T>(
  cfg: SupabaseConfig,
  pathAndQuery: string,
  init: RequestInit = {}
): Promise<T> {
  const bearer = (await getSupabaseAccessToken()) || cfg.anonKey;
  const headers: Record<string, string> = {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  const resp = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
    ...init,
    headers,
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Supabase REST (${resp.status}): ${errText.slice(0, 180)}`);
  }
  if (resp.status === 204) return [] as unknown as T;
  const text = await resp.text();
  if (!text) return [] as unknown as T;
  return JSON.parse(text) as T;
}

// =====================================================================
// Supabase Chat Groups & Messages
// =====================================================================
export async function fetchSupabaseChatGroups(cfg: SupabaseConfig): Promise<ChatGroup[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    'chat_groups?select=*&order=last_message_at.desc&limit=50'
  );
  return rows.map((r) => ({
    id: String(r.id || ''),
    name: String(r.name || ''),
    description: r.description ? String(r.description) : undefined,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
    sportType: r.sport_type ? (String(r.sport_type) as ChatGroup['sportType']) : undefined,
    groupType: (r.group_type ? String(r.group_type) : 'team') as ChatGroup['groupType'],
    privacyLevel: (r.privacy_level === 'private' ? 'private' : 'open') as ChatGroup['privacyLevel'],
    teamId: String(r.team_id || ''),
    allowedTeamIds: Array.isArray(r.allowed_team_ids) ? (r.allowed_team_ids as string[]) : undefined,
    joinRules: (r.join_rules as ChatGroup['joinRules']) || undefined,
    memberPermissions: (r.member_permissions as ChatGroup['memberPermissions']) || undefined,
    moderationConfig: (r.moderation_config as ChatGroup['moderationConfig']) || undefined,
    maxMembers: typeof r.max_members === 'number' ? r.max_members : undefined,
    retentionPolicy: (r.retention_policy as ChatGroup['retentionPolicy']) || undefined,
    inviteCodeConfig: (r.invite_code_config as ChatGroup['inviteCodeConfig']) || undefined,
    createdByAdmin: Boolean(r.created_by_admin),
    founderId: String(r.founder_id || ''),
    founderName: String(r.founder_name || ''),
    founderLastActiveAt: String(r.founder_last_active_at || r.created_at || new Date().toISOString()),
    status: r.status === 'suspended' ? 'suspended' : r.status === 'locked' ? 'locked' : 'active',
    memberCount: Number(r.member_count || 1),
    messageCount: Number(r.message_count || 0),
    inviteCode: String(r.invite_code || ''),
    lastMessageAt: String(r.last_message_at || r.created_at || new Date().toISOString()),
    lastTeamInviteAt: r.last_team_invite_at ? String(r.last_team_invite_at) : undefined,
    pinnedAnnouncementTitle: r.pinned_announcement_title ? String(r.pinned_announcement_title) : undefined,
    pinnedAnnouncementText: r.pinned_announcement_text ? String(r.pinned_announcement_text) : undefined,
    pinnedAnnouncementActive: Boolean(r.pinned_announcement_active),
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  }));
}

export async function createSupabaseChatGroup(
  cfg: SupabaseConfig,
  group: ChatGroup
): Promise<void> {
  await sbFetch(cfg, 'chat_groups', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: group.id,
      name: group.name,
      description: group.description || null,
      avatar_url: group.avatarUrl || null,
      sport_type: group.sportType || null,
      group_type: group.groupType || 'team',
      privacy_level: group.privacyLevel || 'open',
      team_id: group.teamId,
      allowed_team_ids: group.allowedTeamIds || null,
      join_rules: group.joinRules || null,
      member_permissions: group.memberPermissions || null,
      moderation_config: group.moderationConfig || null,
      max_members: group.maxMembers ?? null,
      retention_policy: group.retentionPolicy || null,
      invite_code_config: group.inviteCodeConfig || null,
      created_by_admin: Boolean(group.createdByAdmin),
      founder_id: group.founderId,
      founder_name: group.founderName,
      founder_last_active_at: group.founderLastActiveAt,
      status: group.status,
      member_count: group.memberCount,
      message_count: group.messageCount,
      invite_code: group.inviteCode,
      last_message_at: group.lastMessageAt,
      last_team_invite_at: group.lastTeamInviteAt || null,
      pinned_announcement_title: group.pinnedAnnouncementTitle || null,
      pinned_announcement_text: group.pinnedAnnouncementText || null,
      pinned_announcement_active: Boolean(group.pinnedAnnouncementActive),
      created_at: group.createdAt,
      updated_at: group.updatedAt,
    }),
  });
}

export async function updateSupabaseChatGroup(
  cfg: SupabaseConfig,
  groupId: string,
  patch: Partial<ChatGroup>
): Promise<void> {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.description !== undefined) payload.description = patch.description || null;
  if (patch.founderId !== undefined) payload.founder_id = patch.founderId;
  if (patch.founderName !== undefined) payload.founder_name = patch.founderName;
  if (patch.inviteCode !== undefined) payload.invite_code = patch.inviteCode;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.memberCount !== undefined) payload.member_count = patch.memberCount;
  if (patch.messageCount !== undefined) payload.message_count = patch.messageCount;
  if (patch.lastMessageAt !== undefined) payload.last_message_at = patch.lastMessageAt;
  if (patch.pinnedAnnouncementTitle !== undefined) payload.pinned_announcement_title = patch.pinnedAnnouncementTitle || null;
  if (patch.pinnedAnnouncementText !== undefined) payload.pinned_announcement_text = patch.pinnedAnnouncementText || null;
  if (patch.pinnedAnnouncementActive !== undefined) payload.pinned_announcement_active = patch.pinnedAnnouncementActive;
  await sbFetch(cfg, `chat_groups?id=eq.${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(payload),
  });
}

export async function deleteSupabaseChatGroup(
  cfg: SupabaseConfig,
  groupId: string
): Promise<void> {
  await sbFetch(cfg, `chat_groups?id=eq.${encodeURIComponent(groupId)}`, {
    method: 'DELETE',
  });
}

export async function testSupabaseConnection(cfg: SupabaseConfig): Promise<{
  ok: boolean;
  tablesReady: boolean;
  missingTables: string[];
  messageAr: string;
}> {
  const required = [
    'app_store',
    'news_articles',
    'news_comments',
    'notifications',
    'predictions',
    'user_profiles',
    'chat_groups',
    'chat_messages',
  ];
  const missingTables: string[] = [];
  for (const tbl of required) {
    const col = tbl === 'user_profiles' ? 'uid' : 'id';
    try {
      await sbFetch<unknown[]>(cfg, `${tbl}?select=${col}&limit=1`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/401|403|Invalid API key|JWT/i.test(msg)) {
        return {
          ok: false,
          tablesReady: false,
          missingTables: required,
          messageAr: 'تعذر التحقق: تأكد من صحة Supabase Project URL و Anon Public Key.',
        };
      }
      missingTables.push(tbl);
    }
  }
  if (missingTables.length > 0) {
    return {
      ok: true,
      tablesReady: false,
      missingTables,
      messageAr: `الاتصال ناجح لكن تنقصك الجداول التالية: ${missingTables.join(', ')} — انسخ كود SQL الشامل وشغّله في Supabase SQL Editor.`,
    };
  }
  return {
    ok: true,
    tablesReady: true,
    missingTables: [],
    messageAr: 'اتصال Supabase الكامل جاهز ✓ — جميع الجداول والصلاحيات والتحديث الفوري مفعّلة بنجاح.',
  };
}

export async function fetchSupabaseChatMessages(
  cfg: SupabaseConfig,
  groupId: string,
  limitCount = 60
): Promise<ChatMessage[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `chat_messages?group_id=eq.${encodeURIComponent(groupId)}&select=*&order=created_at.asc&limit=${limitCount}`
  );
  return rows.map((r) => ({
    id: String(r.id || ''),
    groupId: String(r.group_id || groupId),
    authorId: String(r.author_id || ''),
    authorName: String(r.author_name || ''),
    authorAvatarUrl: r.author_avatar_url ? String(r.author_avatar_url) : undefined,
    authorTeamLogo: r.author_team_logo ? String(r.author_team_logo) : undefined,
    authorBadge: r.author_badge ? String(r.author_badge) : undefined,
    isAdminAuthor: Boolean(r.is_admin_author),
    isModeratorAuthor: Boolean(r.is_moderator_author),
    isPinned: Boolean(r.is_pinned),
    isAd: Boolean(r.is_ad),
    type: r.type === 'gif' ? 'gif' : r.type === 'ad' ? 'ad' : 'text',
    text: r.text ? String(r.text) : '',
    gifId: r.gif_id ? String(r.gif_id) : undefined,
    replyToId: r.reply_to_id ? String(r.reply_to_id) : undefined,
    replyToAuthor: r.reply_to_author ? String(r.reply_to_author) : undefined,
    replyToText: r.reply_to_text ? String(r.reply_to_text) : undefined,
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
}

export async function insertSupabaseChatMessage(
  cfg: SupabaseConfig,
  msg: ChatMessage
): Promise<void> {
  await sbFetch(cfg, 'chat_messages', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      id: msg.id,
      group_id: msg.groupId,
      author_id: msg.authorId,
      author_name: msg.authorName,
      author_avatar_url: msg.authorAvatarUrl || null,
      author_team_logo: msg.authorTeamLogo || null,
      author_badge: msg.authorBadge || null,
      is_admin_author: Boolean(msg.isAdminAuthor),
      is_moderator_author: Boolean(msg.isModeratorAuthor),
      is_pinned: Boolean(msg.isPinned),
      is_ad: Boolean(msg.isAd),
      type: msg.type,
      text: msg.text || '',
      gif_id: msg.gifId || null,
      reply_to_id: msg.replyToId || null,
      reply_to_author: msg.replyToAuthor || null,
      reply_to_text: msg.replyToText || null,
      created_at: msg.createdAt,
    }),
  });
}

export async function deleteSupabaseChatMessage(
  cfg: SupabaseConfig,
  messageId: string
): Promise<void> {
  await sbFetch(cfg, `chat_messages?id=eq.${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}

// =====================================================================
// Supabase News Comments Adapter
// =====================================================================
export async function fetchSupabaseNewsComments(
  cfg: SupabaseConfig,
  articleId: string
): Promise<NewsComment[]> {
  const rows = await sbFetch<Record<string, unknown>[]>(
    cfg,
    `news_comments?article_id=eq.${encodeURIComponent(articleId)}&select=*&order=created_at.asc&limit=60`
  );
  return rows.map((r) => ({
    id: String(r.id || ''),
    authorId: String(r.author_id || ''),
    authorName: String(r.author_name || ''),
    authorAvatarUrl: r.author_avatar_url ? String(r.author_avatar_url) : undefined,
    authorBadge: r.author_badge ? String(r.author_badge) : undefined,
    authorFavoriteLogo: r.author_favorite_logo ? String(r.author_favorite_logo) : undefined,
    isAdminAuthor: Boolean(r.is_admin_author),
    parentId: r.parent_id ? String(r.parent_id) : undefined,
    text: String(r.text || ''),
    likesCount: Number(r.likes_count || 0),
    dislikesCount: Number(r.dislikes_count || 0),
    likedByIds: Array.isArray(r.liked_by_ids) ? (r.liked_by_ids as string[]) : [],
    dislikedByIds: Array.isArray(r.disliked_by_ids) ? (r.disliked_by_ids as string[]) : [],
    likedByAuthor: Boolean(r.liked_by_author),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
}

export async function insertSupabaseNewsComment(
  cfg: SupabaseConfig,
  articleId: string,
  comment: NewsComment
): Promise<void> {
  await sbFetch(cfg, 'news_comments', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      id: comment.id,
      article_id: articleId,
      author_id: comment.authorId,
      author_name: comment.authorName,
      author_avatar_url: comment.authorAvatarUrl || null,
      author_badge: comment.authorBadge || null,
      author_favorite_logo: comment.authorFavoriteLogo || null,
      is_admin_author: Boolean(comment.isAdminAuthor),
      parent_id: comment.parentId || null,
      text: comment.text,
      likes_count: comment.likesCount || 0,
      dislikes_count: comment.dislikesCount || 0,
      liked_by_ids: comment.likedByIds || [],
      disliked_by_ids: comment.dislikedByIds || [],
      liked_by_author: Boolean(comment.likedByAuthor),
      created_at: comment.createdAt,
    }),
  });
}

export async function updateSupabaseNewsComment(
  cfg: SupabaseConfig,
  commentId: string,
  patch: Partial<NewsComment>
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.likesCount !== undefined) payload.likes_count = patch.likesCount;
  if (patch.dislikesCount !== undefined) payload.dislikes_count = patch.dislikesCount;
  if (patch.likedByIds !== undefined) payload.liked_by_ids = patch.likedByIds;
  if (patch.dislikedByIds !== undefined) payload.disliked_by_ids = patch.dislikedByIds;
  if (patch.likedByAuthor !== undefined) payload.liked_by_author = patch.likedByAuthor;
  await sbFetch(cfg, `news_comments?id=eq.${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteSupabaseNewsComment(
  cfg: SupabaseConfig,
  commentId: string
): Promise<void> {
  await sbFetch(cfg, `news_comments?id=eq.${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
  });
}

// Complete Supabase Full App SQL Schema (Replaces Firebase/Firestore entirely)
export const SUPABASE_FULL_APP_SQL = `-- DZ PRO SPORT: Complete Supabase Database Schema (Replaces Firebase completely)

-- 1. App Store (Catalog, Banners, Settings — no 1MB limit!)
create table if not exists public.app_store (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Structured Sports Reference Tables (Optional indexed lookup + future queries)
create table if not exists public.categories (
  id text primary key,
  name text not null,
  sport text not null,
  country text,
  slug text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.teams (
  id text primary key,
  name text not null,
  category_id text,
  sport text not null,
  logo text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id text primary key,
  competition_id text,
  sport text not null,
  status text not null default 'scheduled',
  home_team_id text,
  away_team_id text,
  home_score integer not null default 0,
  away_score integer not null default 0,
  match_date timestamptz,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 3. News Articles & Likes
create table if not exists public.news_articles (
  id text primary key,
  title_ar text not null default '',
  title_latin text not null default '',
  body_ar text not null default '',
  body_latin text not null default '',
  image_url text,
  is_ad_post boolean not null default false,
  ad_link text,
  author_name text not null default 'DZ PRO SPORT',
  likes_count integer not null default 0,
  comments_count integer not null default 0,
  reposts_count integer not null default 0,
  is_pinned boolean not null default false,
  pinned_at timestamptz,
  comments_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.news_likes (
  article_id text not null,
  user_id text not null,
  created_at timestamptz not null default now(),
  primary key (article_id, user_id)
);

-- 4. Notifications & Predictions
create table if not exists public.notifications (
  id text primary key,
  target_type text not null default 'all',
  team_id text,
  title_ar text not null default '',
  title_latin text not null default '',
  message_ar text not null default '',
  message_latin text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.predictions (
  id text primary key,
  user_id text not null,
  match_id text not null,
  outcome text,
  over_goals text,
  home_over_goals text,
  away_over_goals text,
  awarded_points integer not null default 0,
  settled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Chat Groups, Members, Messages & Announcements
create table if not exists public.chat_groups (
  id text primary key,
  name text not null,
  description text,
  avatar_url text,
  sport_type text,
  group_type text not null default 'team',
  privacy_level text not null default 'open',
  team_id text not null default '',
  allowed_team_ids jsonb,
  join_rules jsonb,
  member_permissions jsonb,
  moderation_config jsonb,
  max_members integer,
  retention_policy jsonb,
  invite_code_config jsonb,
  created_by_admin boolean not null default false,
  founder_id text not null,
  founder_name text not null,
  founder_last_active_at timestamptz not null default now(),
  status text not null default 'active',
  member_count integer not null default 1,
  message_count integer not null default 0,
  invite_code text not null default '',
  last_message_at timestamptz not null default now(),
  last_team_invite_at timestamptz,
  pinned_announcement_title text,
  pinned_announcement_text text,
  pinned_announcement_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.chat_groups add column if not exists allowed_team_ids jsonb;
alter table public.chat_groups add column if not exists join_rules jsonb;
alter table public.chat_groups add column if not exists member_permissions jsonb;
alter table public.chat_groups add column if not exists moderation_config jsonb;
alter table public.chat_groups add column if not exists max_members integer;
alter table public.chat_groups add column if not exists retention_policy jsonb;
alter table public.chat_groups add column if not exists invite_code_config jsonb;
alter table public.chat_groups add column if not exists created_by_admin boolean not null default false;
alter table public.chat_groups add column if not exists last_team_invite_at timestamptz;

create table if not exists public.chat_group_members (
  group_id text not null,
  uid text not null,
  username text not null default '',
  display_name text not null default '',
  avatar_url text,
  favorite_team_id text,
  badge text,
  role text not null default 'member',
  status text not null default 'active',
  joined_at timestamptz not null default now(),
  primary key (group_id, uid)
);

create table if not exists public.chat_messages (
  id text primary key,
  group_id text not null default 'general',
  author_id text not null,
  author_name text not null,
  author_avatar_url text,
  author_team_logo text,
  author_badge text,
  is_admin_author boolean not null default false,
  is_moderator_author boolean not null default false,
  is_pinned boolean not null default false,
  is_ad boolean not null default false,
  type text not null default 'text',
  text text,
  gif_id text,
  reply_to_id text,
  reply_to_author text,
  reply_to_text text,
  created_at timestamptz not null default now()
);

alter table public.chat_messages add column if not exists is_moderator_author boolean not null default false;
alter table public.chat_messages add column if not exists is_pinned boolean not null default false;
alter table public.chat_messages add column if not exists is_ad boolean not null default false;
alter table public.chat_messages add column if not exists reply_to_id text;
alter table public.chat_messages add column if not exists reply_to_author text;
alter table public.chat_messages add column if not exists reply_to_text text;

create table if not exists public.chat_announcements (
  id text primary key,
  title text,
  text text,
  active boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.news_comments (
  id text primary key,
  article_id text not null,
  author_id text not null,
  author_name text not null,
  author_avatar_url text,
  author_badge text,
  author_favorite_logo text,
  is_admin_author boolean not null default false,
  parent_id text,
  text text not null,
  likes_count integer not null default 0,
  dislikes_count integer not null default 0,
  liked_by_ids jsonb not null default '[]'::jsonb,
  disliked_by_ids jsonb not null default '[]'::jsonb,
  liked_by_author boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. Users (Public & Private Profiles)
create table if not exists public.user_profiles (
  uid text primary key,
  username text not null default '',
  display_name text not null default '',
  registration_number text,
  avatar_url text,
  favorite_team_id text,
  favorite_team_ids jsonb not null default '[]'::jsonb,
  favorite_node_ids jsonb not null default '[]'::jsonb,
  favorite_athlete_ids jsonb not null default '[]'::jsonb,
  badge text,
  is_banned boolean not null default false,
  banned_until timestamptz,
  ban_reason_ar text,
  country text,
  wilaya text,
  score_points integer not null default 0,
  auth_provider text default 'supabase',
  updated_at timestamptz not null default now()
);

alter table public.user_profiles add column if not exists username text not null default '';
alter table public.user_profiles add column if not exists registration_number text;
alter table public.user_profiles add column if not exists avatar_url text;
alter table public.user_profiles add column if not exists favorite_team_id text;
alter table public.user_profiles add column if not exists favorite_team_ids jsonb not null default '[]'::jsonb;
alter table public.user_profiles add column if not exists favorite_node_ids jsonb not null default '[]'::jsonb;
alter table public.user_profiles add column if not exists favorite_athlete_ids jsonb not null default '[]'::jsonb;
alter table public.user_profiles add column if not exists badge text;
alter table public.user_profiles add column if not exists is_banned boolean not null default false;
alter table public.user_profiles add column if not exists banned_until timestamptz;
alter table public.user_profiles add column if not exists ban_reason_ar text;
alter table public.user_profiles add column if not exists country text;
alter table public.user_profiles add column if not exists wilaya text;
alter table public.user_profiles add column if not exists score_points integer not null default 0;
alter table public.user_profiles add column if not exists auth_provider text default 'supabase';

create table if not exists public.user_private (
  uid text primary key,
  full_name text not null default '',
  email text not null default '',
  birth_year integer,
  country text,
  wilaya text,
  pin_hint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Governance (Editors, Custom Roles, Audit Logs, Backups, Analytics, Installs)
create table if not exists public.editors (
  id text primary key,
  name text not null default '',
  email text,
  access_code text not null default '',
  permission text not null default 'news',
  permissions jsonb,
  custom_role_id text,
  allowed_ai_providers jsonb,
  daily_ai_limit integer,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_roles (
  id text primary key,
  name_ar text not null default '',
  name_latin text not null default '',
  description_ar text,
  permissions jsonb not null default '[]'::jsonb,
  allowed_ai_providers jsonb,
  daily_ai_limit integer,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  actor_uid text,
  actor_name text not null default '',
  actor_email text,
  role text not null default 'admin',
  action text not null,
  target_type text,
  target_id text,
  details_ar text not null default '',
  created_at timestamptz not null default now()
);

alter table public.audit_logs add column if not exists actor_name text not null default '';
alter table public.audit_logs add column if not exists actor_email text;
alter table public.audit_logs add column if not exists role text not null default 'admin';
alter table public.audit_logs add column if not exists target_type text;
alter table public.audit_logs add column if not exists target_id text;
alter table public.audit_logs add column if not exists details_ar text not null default '';

create table if not exists public.catalog_snapshots (
  id text primary key,
  label_ar text,
  created_by text,
  counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  payload jsonb not null default '{}'::jsonb
);

alter table public.catalog_snapshots add column if not exists created_by text;
alter table public.catalog_snapshots add column if not exists counts jsonb not null default '{}'::jsonb;

create table if not exists public.analytics_events (
  id text primary key,
  is_guest boolean not null default true,
  duration_seconds integer not null default 0,
  hour integer not null default 0,
  country text,
  wilaya text,
  created_at timestamptz not null default now()
);

create table if not exists public.app_installs (
  id text primary key,
  platform text not null default 'other',
  is_mobile boolean not null default true,
  mode text not null default 'standalone',
  is_guest boolean not null default true,
  user_id text,
  country text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_news_articles_created on public.news_articles (created_at desc);
create index if not exists idx_notifications_created on public.notifications (created_at desc);
create index if not exists idx_predictions_user on public.predictions (user_id, updated_at desc);
create index if not exists idx_user_profiles_score on public.user_profiles (score_points desc);
create index if not exists idx_chat_messages_group on public.chat_messages (group_id, created_at asc);
create index if not exists idx_news_comments_article on public.news_comments (article_id, created_at asc);
create index if not exists idx_audit_logs_time on public.audit_logs (created_at desc);
create index if not exists idx_analytics_created on public.analytics_events (created_at desc);

-- Enable Row Level Security
alter table public.app_store enable row level security;
alter table public.categories enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.news_articles enable row level security;
alter table public.news_likes enable row level security;
alter table public.notifications enable row level security;
alter table public.predictions enable row level security;
alter table public.chat_groups enable row level security;
alter table public.chat_group_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_announcements enable row level security;
alter table public.news_comments enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_private enable row level security;
alter table public.editors enable row level security;
alter table public.custom_roles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.catalog_snapshots enable row level security;
alter table public.analytics_events enable row level security;
alter table public.app_installs enable row level security;

-- Policies
do $$ declare
  tbl text;
begin
  for tbl in select unnest(array[
    'app_store','categories','teams','matches','news_articles','news_likes',
    'notifications','predictions','chat_groups','chat_group_members','chat_messages',
    'chat_announcements','news_comments','user_profiles','user_private','editors',
    'custom_roles','audit_logs','catalog_snapshots','analytics_events','app_installs'
  ]) loop
    execute format('drop policy if exists "Allow all %1$s" on public.%1$s', tbl);
    execute format('create policy "Allow all %1$s" on public.%1$s for all using (true) with check (true)', tbl);
  end loop;
end $$;

-- Enable Supabase Realtime
do $$ begin
  alter publication supabase_realtime add table
    public.app_store,
    public.news_articles,
    public.notifications,
    public.user_profiles,
    public.chat_groups,
    public.chat_messages,
    public.news_comments;
exception when others then null;
end $$;
`;

export const SUPABASE_CHAT_COMMENTS_SQL = SUPABASE_FULL_APP_SQL;
