import crypto from 'crypto';
import type express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ADMIN_EMAIL = 'kharroubisidahmed@gmail.com';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RUNTIME_SUPABASE_FILE = path.resolve(__dirname, '..', '.dzsport-supabase.json');

export interface ServerSupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'runtime';
}

let runtimeBoundSupabase: { url: string; anonKey: string } | null = null;

/**
 * Strict allowlist for Supabase project URLs to prevent SSRF / arbitrary host redirection.
 */
export function isAllowedSupabaseUrl(rawUrl: string): boolean {
  const clean = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password || parsed.port) return false;
    if (parsed.pathname !== '/' && parsed.pathname !== '') return false;
    return /^[a-z0-9-]{4,64}\.supabase\.(co|in|net)$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function normalizeServerSupabasePair(
  url?: string,
  anonKey?: string
): { url: string; anonKey: string } | null {
  const cleanUrl = (url || '').trim().replace(/\/+$/, '');
  const cleanKey = (anonKey || '').trim();
  if (!cleanUrl || !cleanKey || cleanKey.length < 20) return null;
  if (!isAllowedSupabaseUrl(cleanUrl)) return null;
  return { url: cleanUrl, anonKey: cleanKey };
}

function loadPersistedRuntimeSupabase(): { url: string; anonKey: string } | null {
  if (runtimeBoundSupabase) return runtimeBoundSupabase;
  try {
    if (fs.existsSync(RUNTIME_SUPABASE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RUNTIME_SUPABASE_FILE, 'utf8')) as {
        url?: string;
        anonKey?: string;
      };
      const normalized = normalizeServerSupabasePair(parsed.url, parsed.anonKey);
      if (normalized) {
        runtimeBoundSupabase = normalized;
        return normalized;
      }
    }
  } catch {
    // Ignore invalid file
  }
  return null;
}

export function saveRuntimeSupabaseConfig(cfg: { url: string; anonKey: string }): void {
  runtimeBoundSupabase = cfg;
  try {
    fs.writeFileSync(
      RUNTIME_SUPABASE_FILE,
      JSON.stringify({ url: cfg.url, anonKey: cfg.anonKey, boundAt: new Date().toISOString() }, null, 2),
      'utf8'
    );
  } catch {
    // Keep in-memory binding even if filesystem is read-only
  }
}

export function getEnvServerSupabaseConfig(): ServerSupabaseConfig | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const normalized = normalizeServerSupabasePair(url, anonKey);
  if (!normalized) return null;
  return { ...normalized, source: 'env' };
}

export function getBoundSupabaseConfig(req?: express.Request): ServerSupabaseConfig | null {
  const fromEnv = getEnvServerSupabaseConfig();
  if (fromEnv) return fromEnv;

  const persisted = loadPersistedRuntimeSupabase();
  if (persisted) {
    return { ...persisted, source: 'runtime' };
  }

  // First-run bind from validated header only if not bound yet
  if (req) {
    const hdrUrl = String(req.headers['x-supabase-url'] || '');
    const hdrKey = String(req.headers['x-supabase-anon-key'] || '');
    const normalized = normalizeServerSupabasePair(hdrUrl, hdrKey);
    if (normalized) {
      saveRuntimeSupabaseConfig(normalized);
      return { ...normalized, source: 'runtime' };
    }
  }

  return null;
}

export function getPublicSupabaseConfigStatus(): {
  bound: boolean;
  url: string | null;
  source: 'env' | 'runtime' | 'none';
} {
  const bound = getBoundSupabaseConfig();
  if (!bound) return { bound: false, url: null, source: 'none' };
  return { bound: true, url: bound.url, source: bound.source };
}

/**
 * Constant-time string comparison using SHA-256 digests so lengths never leak timing.
 */
export function timingSafeCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) {
    return false;
  }
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/**
 * Safe API error formatter (prevents leaking stack traces or internal system paths in production).
 */
export function toSafeApiError(err: unknown, fallbackAr: string): string {
  if (!(err instanceof Error)) return fallbackAr;
  const msg = (err.message || '').trim();
  if (!msg) return fallbackAr;
  // Never expose bot tokens or upstream /bot<token> URLs in client error strings
  if (/\b\d{5,16}:[A-Za-z0-9_-]{20,}\b|\/bot\d{5,16}:/i.test(msg)) {
    return fallbackAr;
  }
  // Preserve explicit user-facing / Arabic validation errors, strip stack/filepath internals
  if (/\/(app|usr|home|var|etc)\b|node_modules|at\s+\S+\s+\(/i.test(msg)) {
    return fallbackAr;
  }
  return msg.slice(0, 260);
}

/**
 * In-memory sliding-window Express rate limiter with bounded bucket cleanup.
 */
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  messageAr?: string;
  keyFn?: (req: express.Request) => string;
}): express.RequestHandler {
  const buckets = new Map<string, number[]>();
  const maxBuckets = 400;

  return (req, res, next) => {
    const now = Date.now();
    const rawKey = options.keyFn
      ? options.keyFn(req)
      : req.ip ||
        String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
        'unknown';
    const key = `${options.keyPrefix}:${rawKey}`;

    if (buckets.size > maxBuckets) {
      const cutoff = now - options.windowMs;
      for (const [k, stamps] of buckets.entries()) {
        if (stamps.length === 0 || stamps[stamps.length - 1] < cutoff) {
          buckets.delete(k);
        }
      }
      while (buckets.size > maxBuckets) {
        const firstKey = buckets.keys().next().value;
        if (!firstKey) break;
        buckets.delete(firstKey);
      }
    }

    const cutoff = now - options.windowMs;
    const recent = (buckets.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error:
          options.messageAr ||
          'تم تجاوز الحد المسموح من الطلبات مؤقتاً. يرجى الانتظار قليلاً والمحاولة مجدداً.',
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    return next();
  };
}

// =====================================================================
// Privacy-Safe Server Diagnostics, Audit & Error Ring Buffers
// =====================================================================
export interface ServerErrorRecord {
  id: string;
  timestamp: string;
  scope: string;
  status: number;
  message: string;
}

export interface ServerAuditRecord {
  id: string;
  timestamp: string;
  action: string;
  actorUid: string;
  role: 'admin' | 'editor';
  ok: boolean;
  detail?: string;
}

const serverErrors: ServerErrorRecord[] = [];
const serverAudits: ServerAuditRecord[] = [];
const SERVER_STARTED_AT = new Date().toISOString();

export function recordServerError(scope: string, status: number, err: unknown): void {
  const msg = toSafeApiError(err, 'Internal server error');
  serverErrors.unshift({
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    scope,
    status,
    message: msg.slice(0, 220),
  });
  if (serverErrors.length > 40) serverErrors.length = 40;
}

export function recordServerAuditEvent(entry: Omit<ServerAuditRecord, 'id' | 'timestamp'>): void {
  serverAudits.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (serverAudits.length > 60) serverAudits.length = 60;
}

export function getServerDiagnostics(): {
  startedAt: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryMb: { rss: number; heapUsed: number; heapTotal: number };
  recentErrors: ServerErrorRecord[];
  recentAudits: ServerAuditRecord[];
  supabase: { bound: boolean; url: string | null; source: 'env' | 'runtime' | 'none' };
} {
  const mem = process.memoryUsage();
  return {
    startedAt: SERVER_STARTED_AT,
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    memoryMb: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
    },
    recentErrors: serverErrors.slice(0, 40),
    recentAudits: serverAudits.slice(0, 60),
    supabase: getPublicSupabaseConfigStatus(),
  };
}

// =====================================================================
// RBAC & Supabase Caller Verification
// =====================================================================
interface SupabaseEditorRow {
  id?: string;
  email?: string;
  active?: boolean;
  permission?: string;
  permissions?: string[];
  custom_role_id?: string;
  allowed_ai_providers?: string[];
  daily_ai_limit?: number;
}

async function fetchSupabaseRestRows<T>(
  cfg: ServerSupabaseConfig,
  pathAndQuery: string,
  bearerToken: string
): Promise<T[]> {
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const authBearer = serviceKey || bearerToken;
  const apiKey = serviceKey || cfg.anonKey;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
      signal: controller.signal,
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${authBearer}`,
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifySupabaseUserToken(req: express.Request): Promise<
  | { ok: true; uid: string; email: string; emailVerified: boolean; token: string; cfg: ServerSupabaseConfig }
  | { ok: false; status: number; error: string }
> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'يجب تسجيل الدخول لتنفيذ هذا الإجراء.' };
  }

  const cfg = getBoundSupabaseConfig(req);
  if (!cfg) {
    return {
      ok: false,
      status: 401,
      error: 'مشروع Supabase غير مربوط على الخادم بعد. يرجى حفظ رابط ومفتاح Supabase في الإعدادات.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      signal: controller.signal,
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      return { ok: false, status: 401, error: 'تعذر التحقق من جلسة المصادقة عبر Supabase.' };
    }
    const user = (await res.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      confirmed_at?: string | null;
    };
    if (!user?.id) {
      return { ok: false, status: 401, error: 'بيانات جلسة المستخدم غير مكتملة.' };
    }
    const email = (user.email || '').trim().toLowerCase();
    return {
      ok: true,
      uid: user.id,
      email,
      emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at || email),
      token,
      cfg,
    };
  } catch {
    return { ok: false, status: 401, error: 'تعذر الاتصال بخدمة المصادقة في Supabase.' };
  } finally {
    clearTimeout(timeout);
  }
}

export interface VerifiedCallerContext {
  ok: true;
  uid: string;
  email: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  permissions: string[];
  allowedAiProviders?: string[];
  dailyAiLimit?: number;
}

export async function verifyCallerAccess(
  req: express.Request,
  requiredPermissions: string[] = ['all'],
  requireAdminOnly = false
): Promise<VerifiedCallerContext | { ok: false; status: number; error: string }> {
  const auth = await verifySupabaseUserToken(req);
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const isSuperAdmin = auth.email === ADMIN_EMAIL.toLowerCase();
  if (isSuperAdmin) {
    return {
      ok: true,
      uid: auth.uid,
      email: auth.email,
      isAdmin: true,
      isSuperAdmin: true,
      permissions: ['all'],
    };
  }

  if (requireAdminOnly) {
    return { ok: false, status: 403, error: 'هذا الإجراء متاح للمدير العام فقط.' };
  }

  const encodedUid = encodeURIComponent(auth.uid);
  let rows = await fetchSupabaseRestRows<SupabaseEditorRow>(
    auth.cfg,
    `editors?id=eq.${encodedUid}&select=*&limit=1`,
    auth.token
  );
  if (rows.length === 0 && auth.email) {
    rows = await fetchSupabaseRestRows<SupabaseEditorRow>(
      auth.cfg,
      `editors?email=ilike.${encodeURIComponent(auth.email)}&select=*&limit=1`,
      auth.token
    );
  }

  const editor = rows[0];
  if (editor) {
    const isActive = Boolean(editor.active);
    const permission = editor.permission || '';
    const permList = Array.isArray(editor.permissions) ? editor.permissions.filter(Boolean) : [];
    const effective = new Set<string>([...permList, ...(permission ? [permission] : [])]);

    if (editor.custom_role_id && effective.size === 0) {
      const roleRows = await fetchSupabaseRestRows<{
        permissions?: string[];
        allowed_ai_providers?: string[];
        daily_ai_limit?: number;
      }>(
        auth.cfg,
        `custom_roles?id=eq.${encodeURIComponent(editor.custom_role_id)}&select=*&limit=1`,
        auth.token
      );
      if (roleRows[0]?.permissions) {
        roleRows[0].permissions.forEach((p) => effective.add(p));
      }
    }

    if (effective.has('both')) {
      effective.add('news');
      effective.add('results');
    }

    const allowed =
      isActive &&
      (effective.has('all') || requiredPermissions.some((reqP) => effective.has(reqP)));

    if (allowed) {
      const allowedAiProviders = Array.isArray(editor.allowed_ai_providers)
        ? editor.allowed_ai_providers.filter(Boolean)
        : [];
      const dailyAiLimit =
        typeof editor.daily_ai_limit === 'number' ? editor.daily_ai_limit : undefined;
      return {
        ok: true,
        uid: auth.uid,
        email: auth.email,
        isAdmin: false,
        isSuperAdmin: false,
        permissions: Array.from(effective),
        allowedAiProviders: allowedAiProviders.length > 0 ? allowedAiProviders : undefined,
        dailyAiLimit: Number.isFinite(dailyAiLimit) ? dailyAiLimit : undefined,
      };
    }
  }

  return { ok: false, status: 403, error: 'ليست لديك الصلاحية المطلوبة لهذا الإجراء.' };
}

export async function resolveSupabaseUidByEmail(
  email: string,
  callerBearerToken?: string
): Promise<{
  uid: string | null;
  emailVerified?: boolean;
  reason?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { uid: null, reason: 'invalid_email' };
  }

  const cfg = getBoundSupabaseConfig();
  if (!cfg) {
    return { uid: null, reason: 'supabase_not_configured' };
  }

  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (serviceKey) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(`${cfg.url}/auth/v1/admin/users?page=1&per_page=200`, {
        signal: controller.signal,
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          users?: Array<{
            id: string;
            email?: string;
            email_confirmed_at?: string | null;
            confirmed_at?: string | null;
          }>;
        };
        const matched = (data.users || []).find(
          (u) => (u.email || '').trim().toLowerCase() === cleanEmail
        );
        if (matched) {
          return {
            uid: matched.id,
            emailVerified: Boolean(matched.email_confirmed_at || matched.confirmed_at || matched.email),
          };
        }
      }
    } catch {
      // Fallback to user_private table below
    } finally {
      clearTimeout(timeout);
    }
  }

  // Fallback: query public.user_private table for users who registered in the app
  const rows = await fetchSupabaseRestRows<{ uid?: string; email?: string }>(
    cfg,
    `user_private?email=ilike.${encodeURIComponent(cleanEmail)}&select=uid,email&limit=1`,
    callerBearerToken || cfg.anonKey
  );
  if (rows[0]?.uid) {
    return { uid: rows[0].uid, emailVerified: true };
  }

  return { uid: null, reason: 'user_not_found' };
}

export async function deleteSupabaseAuthUserByAdmin(uid: string): Promise<boolean> {
  const cfg = getBoundSupabaseConfig();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!cfg || !serviceKey || !uid) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${cfg.url}/auth/v1/admin/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
      signal: controller.signal,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
