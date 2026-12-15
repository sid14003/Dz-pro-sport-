import dns from 'dns/promises';
import net from 'net';
import { GoogleGenAI, type Schema } from '@google/genai';

export type ServerAiProviderId = 'gemini' | 'grok';

export interface AiImageInput {
  mimeType: string;
  data: string; // raw base64 without data: prefix
}

export interface AiAttemptRecord {
  provider: ServerAiProviderId;
  model: string;
  ok: boolean;
  latencyMs: number;
  error?: string;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AiGenerateOptions {
  preferredProvider?: string;
  modelOverride?: string;
  fallbackOrder?: ServerAiProviderId[];
  allowedProviders?: string[];
  actorUid?: string;
  operation?: string;
  systemInstruction?: string;
  chatHistory?: AiChatTurn[];
  promptText: string;
  images?: AiImageInput[];
  documents?: AiImageInput[];
  geminiSchema?: Schema;
  expectJson?: boolean;
}

export interface AiProviderPublicStatus {
  id: ServerAiProviderId;
  labelAr: string;
  labelLatin: string;
  configured: boolean;
  defaultModel: string;
  supportsVision: boolean;
  supportsWebGrounding: boolean;
  enabledByPolicy: boolean;
}

export interface AiUsageRecord {
  id: string;
  timestamp: string;
  provider: ServerAiProviderId;
  model: string;
  operation: string;
  actorUid: string;
  ok: boolean;
  latencyMs: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number;
  error?: string;
}

export interface ServerAiPolicy {
  defaultProvider?: ServerAiProviderId;
  fallbackOrder: ServerAiProviderId[];
  disabledProviders: ServerAiProviderId[];
  perUserDailyLimit: number;
  preferredModels?: Partial<Record<ServerAiProviderId, string>>;
}

const PROVIDER_COST_PER_1K_TOKENS_USD: Record<ServerAiProviderId, number> = {
  gemini: 0.00035,
  grok: 0.0003,
};

let serverAiPolicy: ServerAiPolicy = {
  fallbackOrder: ['gemini', 'grok'],
  disabledProviders: [],
  perUserDailyLimit: 250,
};

const aiUsageHistory: AiUsageRecord[] = [];
const userDailyCounter = new Map<string, { day: string; count: number }>();

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil((text || '').length / 3.8));
}

function recordAiUsage(entry: Omit<AiUsageRecord, 'id' | 'timestamp'>): void {
  aiUsageHistory.unshift({
    id: `aiu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (aiUsageHistory.length > 80) {
    aiUsageHistory.length = 80;
  }
}

const INVALID_MODEL_LITERALS = new Set([
  'true',
  'false',
  'yes',
  'no',
  'on',
  'off',
  '1',
  '0',
  'null',
  'undefined',
  'none',
  'default',
  'enabled',
  'disabled',
]);

export function looksLikeApiKeyOrSecret(raw: string): boolean {
  const cleaned = (raw || '').trim();
  if (!cleaned) return false;
  if (/^(gsk_|xai-|sk-|AIza|ghp_|gho_|ya29\.|Bearer\s)/i.test(cleaned)) return true;
  if (/^https?:\/\//i.test(cleaned)) return true;
  if (cleaned.length > 48 && !cleaned.includes('/')) return true;
  return false;
}

export function sanitizeModelEnv(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned || cleaned.length < 2) return fallback;
  if (INVALID_MODEL_LITERALS.has(cleaned.toLowerCase())) return fallback;
  if (looksLikeApiKeyOrSecret(cleaned)) return fallback;
  if (/\s/.test(cleaned) && !cleaned.includes('/')) return fallback;
  return cleaned;
}

export function getServerAiPolicy(): ServerAiPolicy {
  return {
    ...serverAiPolicy,
    fallbackOrder: [...serverAiPolicy.fallbackOrder],
    disabledProviders: [...serverAiPolicy.disabledProviders],
    preferredModels: serverAiPolicy.preferredModels ? { ...serverAiPolicy.preferredModels } : undefined,
  };
}

export function updateServerAiPolicy(next: Partial<ServerAiPolicy>): ServerAiPolicy {
  const validIds: ServerAiProviderId[] = ['gemini', 'grok'];
  if (next.defaultProvider && validIds.includes(next.defaultProvider)) {
    serverAiPolicy.defaultProvider = next.defaultProvider;
  }
  if (Array.isArray(next.fallbackOrder)) {
    const cleaned = next.fallbackOrder.filter((id): id is ServerAiProviderId =>
      validIds.includes(id)
    );
    if (cleaned.length > 0) {
      serverAiPolicy.fallbackOrder = Array.from(new Set(cleaned));
    }
  }
  if (Array.isArray(next.disabledProviders)) {
    serverAiPolicy.disabledProviders = Array.from(
      new Set(next.disabledProviders.filter((id): id is ServerAiProviderId => validIds.includes(id)))
    );
  }
  if (
    typeof next.perUserDailyLimit === 'number' &&
    Number.isFinite(next.perUserDailyLimit) &&
    next.perUserDailyLimit >= 1 &&
    next.perUserDailyLimit <= 5000
  ) {
    serverAiPolicy.perUserDailyLimit = Math.floor(next.perUserDailyLimit);
  }
  if (next.preferredModels && typeof next.preferredModels === 'object') {
    const cleanedModels: Partial<Record<ServerAiProviderId, string>> = {};
    for (const id of validIds) {
      const candidate = sanitizeModelEnv(next.preferredModels[id], '');
      if (candidate) cleanedModels[id] = candidate;
    }
    serverAiPolicy.preferredModels = cleanedModels;
  }
  return getServerAiPolicy();
}

export function getAiUsageMetrics(): {
  policy: ServerAiPolicy;
  totals: {
    requests: number;
    successCount: number;
    failureCount: number;
    estimatedTokens: number;
    estimatedCostUsd: number;
  };
  byProvider: Record<string, { requests: number; success: number; tokens: number; costUsd: number }>;
  recentHistory: AiUsageRecord[];
} {
  const byProvider: Record<string, { requests: number; success: number; tokens: number; costUsd: number }> = {};
  let successCount = 0;
  let failureCount = 0;
  let estimatedTokens = 0;
  let estimatedCostUsd = 0;

  for (const r of aiUsageHistory) {
    if (r.ok) successCount++;
    else failureCount++;
    const tok = r.estimatedInputTokens + r.estimatedOutputTokens;
    estimatedTokens += tok;
    estimatedCostUsd += r.estimatedCostUsd;
    if (!byProvider[r.provider]) {
      byProvider[r.provider] = { requests: 0, success: 0, tokens: 0, costUsd: 0 };
    }
    byProvider[r.provider].requests++;
    if (r.ok) byProvider[r.provider].success++;
    byProvider[r.provider].tokens += tok;
    byProvider[r.provider].costUsd =
      Math.round((byProvider[r.provider].costUsd + r.estimatedCostUsd) * 100000) / 100000;
  }

  return {
    policy: getServerAiPolicy(),
    totals: {
      requests: aiUsageHistory.length,
      successCount,
      failureCount,
      estimatedTokens,
      estimatedCostUsd: Math.round(estimatedCostUsd * 100000) / 100000,
    },
    byProvider,
    recentHistory: aiUsageHistory.slice(0, 60),
  };
}

function checkAndIncrementDailyQuota(actorUid?: string, customLimit?: number): void {
  const uid = (actorUid || '').trim();
  if (!uid || uid === 'system') return;
  const limit = customLimit || serverAiPolicy.perUserDailyLimit;
  const today = new Date().toISOString().slice(0, 10);
  if (userDailyCounter.size > 300) {
    pruneAiProviderCaches(today);
  }
  const existing = userDailyCounter.get(uid);
  if (!existing || existing.day !== today) {
    userDailyCounter.set(uid, { day: today, count: 1 });
    return;
  }
  if (existing.count >= limit) {
    throw new Error(`تم بلوغ الحد اليومي المسموح لاستخدام الذكاء الاصطناعي (${limit} طلب).`);
  }
  existing.count++;
}

export function pruneAiProviderCaches(today = new Date().toISOString().slice(0, 10)): void {
  for (const [k, v] of userDailyCounter.entries()) {
    if (v.day !== today) userDailyCounter.delete(k);
  }
  while (userDailyCounter.size > 300) {
    const firstKey = userDailyCounter.keys().next().value;
    if (!firstKey) break;
    userDailyCounter.delete(firstKey);
  }
}

// =====================================================================
// Hardened SSRF & DNS Rebinding Protection
// =====================================================================
function isPrivateIpv4Tuple(parts: number[]): boolean {
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Cloud metadata / link-local
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

export function isPrivateIpAddress(ip: string): boolean {
  const clean = (ip || '').trim().toLowerCase().split('%')[0];
  const ipVer = net.isIP(clean);
  if (ipVer === 4) {
    return isPrivateIpv4Tuple(clean.split('.').map(Number));
  }
  if (ipVer === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateIpv4Tuple(mapped.split('.').map(Number));
      }
      // Hex IPv4-mapped IPv6 such as ::ffff:7f00:1
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          return isPrivateIpv4Tuple([(hi >> 8) & 255, hi & 255, (lo >> 8) & 255, lo & 255]);
        }
      }
      return true;
    }
    return false;
  }
  return true;
}

export function isPrivateOrLocalHost(hostname: string): boolean {
  const h = (hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }

  // Catch numeric / hex / octal IPv4 encodings (e.g., 2130706433, 0x7f000001, 0177.0.0.1)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) {
    const num = Number(h);
    if (!Number.isFinite(num) || num < 0 || num > 0xffffffff) return true;
    return isPrivateIpv4Tuple([
      (num >>> 24) & 255,
      (num >>> 16) & 255,
      (num >>> 8) & 255,
      num & 255,
    ]);
  }
  if (/^[0-7.]+$/.test(h) && h.includes('.')) {
    const octParts = h.split('.').map((p) => parseInt(p, p.startsWith('0') && p.length > 1 ? 8 : 10));
    if (octParts.length === 4) {
      return isPrivateIpv4Tuple(octParts);
    }
  }

  if (net.isIP(h)) {
    return isPrivateIpAddress(h);
  }

  return false;
}

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

export async function assertSafePublicUrl(
  rawUrl: string,
  options: { lookupFn?: DnsLookupFn; allowLocalIfConfigured?: boolean } = {}
): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Blocked non-HTTP(S) URL.');
  }
  if (options.allowLocalIfConfigured) {
    return parsed;
  }
  if (isPrivateOrLocalHost(parsed.hostname)) {
    throw new Error('Blocked private or invalid external URL.');
  }

  if (!net.isIP(parsed.hostname.replace(/^\[|\]$/g, ''))) {
    const lookupFn =
      options.lookupFn || ((host: string) => dns.lookup(host, { all: true }));
    let records: Array<{ address: string; family: number }>;
    try {
      records = await lookupFn(parsed.hostname);
    } catch {
      throw new Error('Could not safely resolve target hostname.');
    }
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('No DNS records returned for hostname.');
    }
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        throw new Error('Blocked DNS resolution to private/internal IP address.');
      }
    }
  }

  return parsed;
}

export async function safeFetchExternalUrl(
  rawUrl: string,
  options: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    maxBytes?: number;
    lookupFn?: DnsLookupFn;
  } = {}
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = await assertSafePublicUrl(rawUrl, { lookupFn: options.lookupFn });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 10000);
  try {
    for (let hop = 0; hop < 4; hop++) {
      const upstream = await fetch(currentUrl.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: options.headers,
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl);
        currentUrl = await assertSafePublicUrl(nextUrl.toString(), {
          lookupFn: options.lookupFn,
        });
        continue;
      }
      return { response: upstream, finalUrl: currentUrl.toString() };
    }
    throw new Error('Too many redirects from target URL.');
  } finally {
    clearTimeout(timeout);
  }
}

// =====================================================================
// Provider Configuration Readers (Server Environment Only)
// =====================================================================
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isInvalidSecretPlaceholder(raw: string): boolean {
  const cleaned = (raw || '').trim();
  if (!cleaned || cleaned.length < 8) return true;
  if (INVALID_MODEL_LITERALS.has(cleaned.toLowerCase())) return true;
  if (/^(MY_GROK_API_KEY|MY_XAI_API_KEY|GROK_API_KEY|XAI_API_KEY|YOUR_KEY)$/i.test(cleaned)) {
    return true;
  }
  return false;
}

export function resolveGrokRuntimeConfig(options?: {
  modelOverride?: string;
  hasImages?: boolean;
}): {
  apiKey: string;
  baseUrl: string;
  model: string;
  isGroqBackend: boolean;
} {
  const prefModel = serverAiPolicy.preferredModels?.grok;
  const rawKeyA = (process.env.GROK_API_KEY || '').trim();
  const rawKeyB = (process.env.XAI_API_KEY || '').trim();
  const rawModelA = (process.env.GROK_MODEL || '').trim();
  const rawModelB = (process.env.XAI_MODEL || '').trim();

  let apiKey =
    (!isInvalidSecretPlaceholder(rawKeyA) && looksLikeApiKeyOrSecret(rawKeyA) ? rawKeyA : '') ||
    (!isInvalidSecretPlaceholder(rawKeyB) && looksLikeApiKeyOrSecret(rawKeyB) ? rawKeyB : '') ||
    (!isInvalidSecretPlaceholder(rawKeyA) ? rawKeyA : '') ||
    (!isInvalidSecretPlaceholder(rawKeyB) ? rawKeyB : '');

  // Rescue swapped env configuration (e.g. API key pasted into GROK_MODEL / XAI_MODEL)
  if (!apiKey || !looksLikeApiKeyOrSecret(apiKey)) {
    if (looksLikeApiKeyOrSecret(rawModelA) && !/^https?:/i.test(rawModelA)) {
      apiKey = rawModelA;
    } else if (looksLikeApiKeyOrSecret(rawModelB) && !/^https?:/i.test(rawModelB)) {
      apiKey = rawModelB;
    }
  }

  const isGroqBackend = apiKey.startsWith('gsk_');
  const envBase = (process.env.XAI_BASE_URL || '').trim();
  const baseUrl =
    isGroqBackend && (!envBase || /api\.x\.ai/i.test(envBase))
      ? 'https://api.groq.com/openai/v1'
      : envBase || 'https://api.x.ai/v1';

  const fallbackTextModel = isGroqBackend ? 'llama-3.3-70b-versatile' : 'grok-3-mini';
  let model = sanitizeModelEnv(
    options?.modelOverride,
    sanitizeModelEnv(
      prefModel,
      sanitizeModelEnv(rawModelA || rawModelB, fallbackTextModel)
    )
  );

  if (isGroqBackend && /^grok-/i.test(model)) {
    model = fallbackTextModel;
  }

  if (options?.hasImages) {
    if (isGroqBackend && !/vision|scout|maverick/i.test(model)) {
      model = 'meta-llama/llama-4-scout-17b-16e-instruct';
    } else if (!isGroqBackend && /^grok-3(-mini|-fast)?$/i.test(model)) {
      model = 'grok-2-vision-1212';
    }
  }

  return { apiKey, baseUrl, model, isGroqBackend };
}

function getConfiguredGrokKey(): string {
  return resolveGrokRuntimeConfig().apiKey;
}

export function getAiProvidersPublicStatus(): {
  defaultProvider: ServerAiProviderId;
  fallbackOrder: ServerAiProviderId[];
  providers: AiProviderPublicStatus[];
} {
  const disabledSet = new Set(serverAiPolicy.disabledProviders);
  const pref = serverAiPolicy.preferredModels || {};
  const grokCfg = resolveGrokRuntimeConfig();

  const providers: AiProviderPublicStatus[] = [
    {
      id: 'gemini',
      labelAr: 'Gemini Flash',
      labelLatin: 'Gemini Flash',
      configured: Boolean(getGeminiClient()),
      defaultModel: sanitizeModelEnv(pref.gemini, 'gemini-4-hydrogen'),
      supportsVision: true,
      supportsWebGrounding: true,
      enabledByPolicy: !disabledSet.has('gemini'),
    },
    {
      id: 'grok',
      labelAr: grokCfg.isGroqBackend ? 'Grok / Groq (Llama 3.3)' : 'Grok (xAI)',
      labelLatin: grokCfg.isGroqBackend ? 'Grok / Groq' : 'Grok (xAI)',
      configured: Boolean(grokCfg.apiKey),
      defaultModel: grokCfg.model,
      supportsVision: true,
      supportsWebGrounding: false,
      enabledByPolicy: !disabledSet.has('grok'),
    },
  ];

  const envDefault = (process.env.AI_PROVIDER || '').trim().toLowerCase() as ServerAiProviderId;
  const policyDefault = serverAiPolicy.defaultProvider;
  const firstConfigured =
    providers.find((p) => p.configured && p.enabledByPolicy)?.id ||
    providers.find((p) => p.configured)?.id ||
    'gemini';

  const defaultProvider =
    policyDefault && providers.some((p) => p.id === policyDefault && p.configured && p.enabledByPolicy)
      ? policyDefault
      : providers.some((p) => p.id === envDefault && p.configured && p.enabledByPolicy)
      ? envDefault
      : firstConfigured;

  return {
    defaultProvider,
    fallbackOrder: [...serverAiPolicy.fallbackOrder],
    providers,
  };
}

export function extractJsonFromAiText<T = unknown>(rawText: string): T {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) return {} as T;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    const startIdx =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
        ? firstBrace
        : Math.min(firstBrace, firstBracket);
    if (startIdx >= 0) {
      const endChar = cleaned[startIdx] === '[' ? ']' : '}';
      const lastIdx = cleaned.lastIndexOf(endChar);
      if (lastIdx > startIdx) {
        return JSON.parse(cleaned.slice(startIdx, lastIdx + 1)) as T;
      }
    }
    throw new Error('AI response did not contain valid JSON.');
  }
}

async function callOpenAiCompatible(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemInstruction?: string;
  chatHistory?: AiChatTurn[];
  promptText: string;
  images?: AiImageInput[];
  expectJson?: boolean;
  extraHeaders?: Record<string, string>;
  omitJsonFormat?: boolean;
}): Promise<string> {
  const userContent: Array<
    { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
  > = [];

  const onlyImages = (params.images || []).filter((img) =>
    (img.mimeType || 'image/jpeg').startsWith('image/')
  );
  if (onlyImages.length > 0) {
    for (const img of onlyImages) {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${img.mimeType || 'image/jpeg'};base64,${img.data}`,
        },
      });
    }
  }
  userContent.push({
    type: 'text',
    text: params.expectJson
      ? `${params.promptText}\n\nIMPORTANT: Return ONLY a valid raw JSON object/array matching the requested schema.`
      : params.promptText,
  });

  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string | typeof userContent }> = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  if (Array.isArray(params.chatHistory)) {
    for (const turn of params.chatHistory.slice(-14)) {
      if (!turn?.text?.trim()) continue;
      messages.push({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: turn.text.slice(0, 6000),
      });
    }
  }
  messages.push({
    role: 'user',
    content: userContent.length === 1 && userContent[0].type === 'text' ? userContent[0].text : userContent,
  });

  const endpoint = `${params.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const isReasoningModel = /^(o1|o3|o4|gpt-5)/i.test(params.model);

  const sendRequest = async (useJsonFormat: boolean) => {
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        'Content-Type': 'application/json',
        ...(params.extraHeaders || {}),
      },
      body: JSON.stringify({
        model: params.model,
        messages,
        ...(!isReasoningModel ? { temperature: 0.2 } : {}),
        ...(useJsonFormat ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(45000),
    });
  };

  const wantJsonFormat = Boolean(params.expectJson && !params.omitJsonFormat && onlyImages.length === 0);
  let resp = await sendRequest(wantJsonFormat);

  if (!resp.ok && wantJsonFormat && resp.status === 400) {
    // Fallback without response_format if specific model/endpoint rejects json_object
    resp = await sendRequest(false);
  }

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`OpenAI-compatible API error (${resp.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
        reasoning_content?: string;
      };
    }>;
  };
  const rawContent = data.choices?.[0]?.message?.content;
  if (typeof rawContent === 'string') {
    return rawContent;
  }
  if (Array.isArray(rawContent)) {
    return rawContent.map((part) => part?.text || '').join('\n').trim();
  }
  return data.choices?.[0]?.message?.reasoning_content || '';
}

async function executeSingleProvider(
  providerId: ServerAiProviderId,
  options: AiGenerateOptions
): Promise<{ text: string; model: string }> {
  const pref = serverAiPolicy.preferredModels || {};
  if (providerId === 'gemini') {
    const ai = getGeminiClient();
    if (!ai) throw new Error('GEMINI_API_KEY is not configured in server secrets.');
    const model = sanitizeModelEnv(options.modelOverride, sanitizeModelEnv(pref.gemini, 'gemini-4-hydrogen'));
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (options.documents && options.documents.length > 0) {
      for (const doc of options.documents) {
        if (!doc.data) continue;
        parts.push({
          inlineData: {
            mimeType: doc.mimeType || 'application/pdf',
            data: doc.data,
          },
        });
      }
    }
    if (options.images && options.images.length > 0) {
      for (const img of options.images) {
        if (!img.data) continue;
        parts.push({
          inlineData: {
            mimeType: img.mimeType || 'image/jpeg',
            data: img.data,
          },
        });
      }
    }
    parts.push({ text: options.promptText });

    const history = (options.chatHistory || []).filter((t) => t?.text?.trim()).slice(-14);
    const contents =
      history.length > 0
        ? [
            ...history.map((turn) => ({
              role: (turn.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
              parts: [{ text: turn.text.slice(0, 6000) }],
            })),
            { role: 'user' as const, parts },
          ]
        : parts.length > 1
        ? { parts }
        : options.promptText;

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
        ...(options.expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(options.geminiSchema ? { responseSchema: options.geminiSchema } : {}),
      },
    });
    return { model, text: (response.text ?? '').trim() };
  }

  const grokCfg = resolveGrokRuntimeConfig({
    modelOverride: options.modelOverride,
    hasImages: Boolean(options.images && options.images.length > 0),
  });
  if (!grokCfg.apiKey) {
    throw new Error('GROK_API_KEY / XAI_API_KEY is not configured in server secrets.');
  }
  const text = await callOpenAiCompatible({
    baseUrl: grokCfg.baseUrl,
    apiKey: grokCfg.apiKey,
    model: grokCfg.model,
    systemInstruction: options.systemInstruction,
    chatHistory: options.chatHistory,
    promptText: options.promptText,
    images: options.images,
    expectJson: options.expectJson,
    omitJsonFormat: false,
  });
  return { model: grokCfg.model, text };
}

export async function generateWithConfiguredAi(options: AiGenerateOptions): Promise<{
  providerUsed: ServerAiProviderId;
  modelUsed: string;
  text: string;
  attempts: AiAttemptRecord[];
}> {
  checkAndIncrementDailyQuota(options.actorUid);
  const status = getAiProvidersPublicStatus();
  const requested = (options.preferredProvider || '').trim().toLowerCase() as ServerAiProviderId;

  const allowedSet =
    Array.isArray(options.allowedProviders) && options.allowedProviders.length > 0
      ? new Set(options.allowedProviders)
      : null;

  const configuredProviders = status.providers.filter(
    (p) => p.configured && p.enabledByPolicy && (!allowedSet || allowedSet.has(p.id))
  );

  if (configuredProviders.length === 0) {
    throw new Error(
      'لم يتم ضبط أي مفتاح ذكاء اصطناعي متاح في أسرار الخادم (GEMINI_API_KEY أو XAI_API_KEY / GROK_API_KEY).'
    );
  }

  // Build ordered candidate chain (requested -> default -> failover list)
  const rawOrder: ServerAiProviderId[] = [
    ...(requested ? [requested] : []),
    status.defaultProvider,
    ...(options.fallbackOrder || serverAiPolicy.fallbackOrder),
  ];

  const configuredMap = new Map(configuredProviders.map((p) => [p.id, p]));
  const chain: ServerAiProviderId[] = [];
  for (const id of rawOrder) {
    if (configuredMap.has(id) && !chain.includes(id)) {
      // Skip Perplexity when images are uploaded (no vision) if a vision provider is available
      if (options.images && options.images.length > 0 && !configuredMap.get(id)?.supportsVision) {
        continue;
      }
      chain.push(id);
    }
  }
  if (chain.length === 0) {
    chain.push(configuredProviders[0].id);
  }

  const attempts: AiAttemptRecord[] = [];
  let lastError: unknown;

  for (let i = 0; i < chain.length; i++) {
    const providerId = chain[i];
    const started = Date.now();
    // Apply custom modelOverride only on the primary candidate
    const attemptOpts = i === 0 ? options : { ...options, modelOverride: undefined };
    const defaultModel = configuredMap.get(providerId)?.defaultModel || 'unknown';
    const inTokens = estimateTokens(`${options.systemInstruction || ''}\n${options.promptText}`);

    try {
      const result = await executeSingleProvider(providerId, attemptOpts);
      const latencyMs = Date.now() - started;
      const outTokens = estimateTokens(result.text);
      const costUsd =
        ((inTokens + outTokens) / 1000) * (PROVIDER_COST_PER_1K_TOKENS_USD[providerId] ?? 0.0005);

      attempts.push({
        provider: providerId,
        model: result.model,
        ok: true,
        latencyMs,
      });

      recordAiUsage({
        provider: providerId,
        model: result.model,
        operation: options.operation || 'generate',
        actorUid: options.actorUid || 'system',
        ok: true,
        latencyMs,
        estimatedInputTokens: inTokens,
        estimatedOutputTokens: outTokens,
        estimatedCostUsd: Math.round(costUsd * 100000) / 100000,
      });

      return {
        providerUsed: providerId,
        modelUsed: result.model,
        text: result.text,
        attempts,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      const errMsg = err instanceof Error ? err.message : 'Upstream provider error';
      lastError = err;
      attempts.push({
        provider: providerId,
        model: defaultModel,
        ok: false,
        latencyMs,
        error: errMsg.slice(0, 180),
      });

      recordAiUsage({
        provider: providerId,
        model: defaultModel,
        operation: options.operation || 'generate',
        actorUid: options.actorUid || 'system',
        ok: false,
        latencyMs,
        estimatedInputTokens: inTokens,
        estimatedOutputTokens: 0,
        estimatedCostUsd: 0,
        error: errMsg.slice(0, 180),
      });
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('فشلت جميع مزودات الذكاء الاصطناعي في سلسلة البدائل.');
}

export async function testAiProviderConnection(
  providerId: ServerAiProviderId,
  modelOverride?: string
): Promise<{
  provider: ServerAiProviderId;
  model: string;
  ok: boolean;
  latencyMs: number;
  replyPreview?: string;
  error?: string;
}> {
  const started = Date.now();
  try {
    const out = await executeSingleProvider(providerId, {
      modelOverride,
      promptText: 'Reply strictly with: OK',
      expectJson: false,
    });
    return {
      provider: providerId,
      model: out.model,
      ok: true,
      latencyMs: Date.now() - started,
      replyPreview: out.text.slice(0, 80),
    };
  } catch (err) {
    return {
      provider: providerId,
      model: modelOverride || 'default',
      ok: false,
      latencyMs: Date.now() - started,
      error: err instanceof Error ? err.message.slice(0, 200) : 'Connection failed',
    };
  }
}

export async function compareAiProviders(params: {
  providers: ServerAiProviderId[];
  promptText: string;
  systemInstruction?: string;
  expectJson?: boolean;
  actorUid?: string;
}): Promise<{
  results: Array<{
    provider: ServerAiProviderId;
    model: string;
    ok: boolean;
    latencyMs: number;
    text?: string;
    parsedJson?: unknown;
    error?: string;
  }>;
  consensusSummaryAr: string;
}> {
  checkAndIncrementDailyQuota(params.actorUid);
  const status = getAiProvidersPublicStatus();
  const configuredSet = new Set(status.providers.filter((p) => p.configured).map((p) => p.id));
  const selected = params.providers.filter((p) => configuredSet.has(p)).slice(0, 4);

  if (selected.length === 0) {
    throw new Error('لم يتم اختيار أي مزود مهيأ للمقارنة.');
  }

  const settled = await Promise.allSettled(
    selected.map(async (provider) => {
      const started = Date.now();
      const res = await executeSingleProvider(provider, {
        promptText: params.promptText,
        systemInstruction: params.systemInstruction,
        expectJson: params.expectJson,
      });
      const latencyMs = Date.now() - started;
      let parsedJson: unknown;
      if (params.expectJson) {
        try {
          parsedJson = extractJsonFromAiText(res.text);
        } catch {
          parsedJson = undefined;
        }
      }
      return {
        provider,
        model: res.model,
        ok: true as const,
        latencyMs,
        text: res.text,
        parsedJson,
      };
    })
  );

  const results = settled.map((item, idx) => {
    const provider = selected[idx];
    if (item.status === 'fulfilled') return item.value;
    return {
      provider,
      model: status.providers.find((p) => p.id === provider)?.defaultModel || 'default',
      ok: false as const,
      latencyMs: 0,
      error: item.reason instanceof Error ? item.reason.message : 'Request failed',
    };
  });

  const okResults = results.filter((r): r is Extract<typeof r, { ok: true }> => r.ok);
  let consensusSummaryAr = `نجح ${okResults.length} من أصل ${results.length} مزودات في الاستجابة.`;
  if (okResults.length >= 2) {
    const fastest = [...okResults].sort((a, b) => a.latencyMs - b.latencyMs)[0];
    const firstJson = 'parsedJson' in okResults[0] ? okResults[0].parsedJson : undefined;
    const identicalJson =
      params.expectJson &&
      okResults.every(
        (r) => JSON.stringify('parsedJson' in r ? r.parsedJson : undefined) === JSON.stringify(firstJson)
      );
    consensusSummaryAr += identicalJson
      ? ` تطابق تام في البنية المستخرجة، وأسرع مزود كان ${fastest.provider} (${fastest.latencyMs}ms).`
      : ` توجد فروق طفيفة في الصياغة أو التفاصيل بين النماذج؛ الأسرع كان ${fastest.provider} (${fastest.latencyMs}ms).`;
  }

  return { results, consensusSummaryAr };
}

export interface GoogleExtractedTeamSeed {
  nameAr: string;
  nameLatin: string;
  shortCode: string;
  primaryColorHex?: string;
  country?: string;
  stadiumAr?: string;
  stadiumLatin?: string;
  stadiumCity?: string;
  groupLabel?: string;
  foundedYear?: number;
  titlesCount?: number;
}

export interface GoogleCompetitionExtractResult {
  summaryAr: string;
  competition: {
    nameAr: string;
    nameLatin: string;
    country?: string;
    sportType: string;
    gender: 'men' | 'women';
    season?: string;
    format: 'league' | 'cup' | 'groups_knockout' | 'league_knockout';
    teamCount?: number;
    promotionCount?: number;
    relegationCount?: number;
    officialFormatSummaryAr?: string;
  };
  teams: GoogleExtractedTeamSeed[];
  standings: Array<{
    rank: number;
    teamNameAr: string;
    teamNameLatin: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    diff: number;
    points: number;
    groupLabel?: string;
  }>;
  sources: Array<{ title: string; url: string }>;
  modelUsed: string;
}

export async function extractTournamentWithGoogleGrounding(params: {
  query: string;
  competitionName?: string;
  country?: string;
  sportType?: string;
  gender?: 'men' | 'women' | 'all';
  season?: string;
  actorUid?: string;
}): Promise<GoogleCompetitionExtractResult> {
  checkAndIncrementDailyQuota(params.actorUid);
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('مفتاح GEMINI_API_KEY غير مضبوط على الخادم لتشغيل البحث عبر Google.');
  }

  const pref = serverAiPolicy.preferredModels || {};
  const model = sanitizeModelEnv(pref.gemini, 'gemini-4-hydrogen');
  const started = Date.now();
  const promptText = `Use Google Search to retrieve verified, up-to-date official facts about this sports competition, ALL of its participating clubs/national teams, and their official home stadiums:
Query: ${params.query}
Competition hint: ${params.competitionName || 'auto-detect'}
Country hint: ${params.country || 'auto-detect'}
Sport: ${params.sportType || 'football'}
Gender category: ${params.gender && params.gender !== 'all' ? params.gender : 'auto-detect'}
Season: ${params.season || '2025/2026 or 2026'}

Return ONLY a single raw JSON object (no markdown fences, no commentary) with this exact structure:
{
  "summaryAr": "ملخص واضح بالعربية للمعلومات المستخرجة من Google",
  "competition": {
    "nameAr": "الاسم الرسمي باللغة العربية",
    "nameLatin": "Official Latin/English name",
    "country": "Canonical English country name or empty if continental/international",
    "sportType": "${params.sportType || 'football'}",
    "gender": "men",
    "season": "2025/2026",
    "format": "league | cup | groups_knockout | league_knockout",
    "teamCount": 16,
    "promotionCount": 2,
    "relegationCount": 2,
    "officialFormatSummaryAr": "وصف مختصر لنظام البطولة والصعود والهبوط والتأهل"
  },
  "teams": [
    {
      "nameAr": "اسم الفريق الرسمي بالعربية",
      "nameLatin": "Official team name in Latin",
      "shortCode": "3-4 letter uppercase code",
      "primaryColorHex": "#056839",
      "country": "Canonical English country name",
      "stadiumAr": "اسم الملعب الرسمي بالعربية",
      "stadiumLatin": "Official home stadium name in Latin",
      "stadiumCity": "Home city name",
      "groupLabel": "Optional group e.g. A, B, Zona A, Eastern Conference",
      "foundedYear": 1962,
      "titlesCount": 5
    }
  ],
  "standings": [
    {
      "rank": 1,
      "teamNameAr": "اسم الفريق",
      "teamNameLatin": "Team Latin",
      "played": 0,
      "won": 0,
      "drawn": 0,
      "lost": 0,
      "goalsFor": 0,
      "goalsAgainst": 0,
      "diff": 0,
      "points": 0,
      "groupLabel": ""
    }
  ]
}

CRITICAL RULES:
- Include EVERY verified participating club or national team in "teams" (for example all 16, 18, 20, 24, 30, or 32 clubs/teams across every group or zone), even when club crests/logos are unavailable.
- Provide each team's verified home stadium ("stadiumAr", "stadiumLatin", "stadiumCity") and primary kit color ("primaryColorHex") whenever found via Google Search.
- For multi-zone or multi-group leagues (e.g. Argentina Liga Profesional Zona A / Zona B, MLS Eastern / Western, continental group phases), always populate "groupLabel" accurately for every team.
- Never invent fictional clubs. Rely on Google Search results for complete rosters, league size, group structure, promotion/relegation rules, and official stadiums.`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: promptText,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
    const rawText = (response.text ?? '').trim();
    const parsed = extractJsonFromAiText<Partial<GoogleCompetitionExtractResult>>(rawText);

    const sources: Array<{ title: string; url: string }> = [];
    const seenUrls = new Set<string>();
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (Array.isArray(chunks)) {
      for (const ch of chunks) {
        const uri = ch?.web?.uri;
        if (uri && /^https?:\/\//i.test(uri) && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          sources.push({
            title: (ch?.web?.title || uri).slice(0, 120),
            url: uri,
          });
        }
      }
    }

    const rawFormat = String(parsed.competition?.format || 'league').toLowerCase();
    const normalizedFormat: GoogleCompetitionExtractResult['competition']['format'] =
      rawFormat === 'cup' || rawFormat === 'groups_knockout' || rawFormat === 'league_knockout'
        ? rawFormat
        : 'league';

    const cleanTeams: GoogleExtractedTeamSeed[] = Array.isArray(parsed.teams)
      ? parsed.teams
          .filter((tm) => tm && (tm.nameAr || tm.nameLatin))
          .map((tm) => {
            const nameLatin = String(tm.nameLatin || tm.nameAr || '').trim();
            const nameAr = String(tm.nameAr || tm.nameLatin || '').trim();
            const rawCode = String(tm.shortCode || nameLatin.replace(/[^A-Za-z0-9]/g, '').slice(0, 3) || 'TM').toUpperCase();
            const rawHex = typeof tm.primaryColorHex === 'string' ? tm.primaryColorHex.trim() : '';
            const safeHex = /^#[0-9A-Fa-f]{6}$/.test(rawHex) ? rawHex : undefined;
            return {
              nameAr,
              nameLatin,
              shortCode: rawCode.slice(0, 4) || 'TM',
              ...(safeHex ? { primaryColorHex: safeHex } : {}),
              ...(tm.country ? { country: String(tm.country).trim() } : {}),
              ...(tm.stadiumAr ? { stadiumAr: String(tm.stadiumAr).trim() } : {}),
              ...(tm.stadiumLatin ? { stadiumLatin: String(tm.stadiumLatin).trim() } : {}),
              ...(tm.stadiumCity ? { stadiumCity: String(tm.stadiumCity).trim() } : {}),
              ...(tm.groupLabel ? { groupLabel: String(tm.groupLabel).trim() } : {}),
              ...(typeof tm.foundedYear === 'number' && tm.foundedYear > 1850 ? { foundedYear: tm.foundedYear } : {}),
              ...(typeof tm.titlesCount === 'number' && tm.titlesCount >= 0 ? { titlesCount: tm.titlesCount } : {}),
            };
          })
      : [];

    const latencyMs = Date.now() - started;
    const inTok = estimateTokens(promptText);
    const outTok = estimateTokens(rawText);
    recordAiUsage({
      provider: 'gemini',
      model,
      operation: 'google-extract',
      actorUid: params.actorUid || 'system',
      ok: true,
      latencyMs,
      estimatedInputTokens: inTok,
      estimatedOutputTokens: outTok,
      estimatedCostUsd: Math.round((((inTok + outTok) / 1000) * PROVIDER_COST_PER_1K_TOKENS_USD.gemini) * 100000) / 100000,
    });

    return {
      summaryAr:
        parsed.summaryAr ||
        `تم استخراج ${cleanTeams.length} فريقاً عبر بحث Google لبطولة ${parsed.competition?.nameAr || params.competitionName || params.query}.`,
      competition: {
        nameAr: String(parsed.competition?.nameAr || params.competitionName || params.query).trim(),
        nameLatin: String(parsed.competition?.nameLatin || params.competitionName || params.query).trim(),
        ...(parsed.competition?.country || params.country
          ? { country: String(parsed.competition?.country || params.country).trim() }
          : {}),
        sportType: String(parsed.competition?.sportType || params.sportType || 'football').trim(),
        gender: parsed.competition?.gender === 'women' ? 'women' : 'men',
        ...(parsed.competition?.season || params.season
          ? { season: String(parsed.competition?.season || params.season).trim() }
          : {}),
        format: normalizedFormat,
        ...(typeof parsed.competition?.teamCount === 'number' ? { teamCount: parsed.competition.teamCount } : {}),
        ...(typeof parsed.competition?.promotionCount === 'number'
          ? { promotionCount: parsed.competition.promotionCount }
          : {}),
        ...(typeof parsed.competition?.relegationCount === 'number'
          ? { relegationCount: parsed.competition.relegationCount }
          : {}),
        ...(parsed.competition?.officialFormatSummaryAr
          ? { officialFormatSummaryAr: String(parsed.competition.officialFormatSummaryAr).trim() }
          : {}),
      },
      teams: cleanTeams,
      standings: Array.isArray(parsed.standings) ? parsed.standings : [],
      sources: sources.slice(0, 8),
      modelUsed: model,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const msg = err instanceof Error ? err.message : 'Google Search extraction failed';
    recordAiUsage({
      provider: 'gemini',
      model,
      operation: 'google-extract',
      actorUid: params.actorUid || 'system',
      ok: false,
      latencyMs,
      estimatedInputTokens: estimateTokens(promptText),
      estimatedOutputTokens: 0,
      estimatedCostUsd: 0,
      error: msg.slice(0, 180),
    });
    throw err;
  }
}

export interface GoogleBatchItemRequest {
  nodeId?: string;
  query: string;
  competitionName?: string;
  country?: string;
  sportType?: string;
  gender?: 'men' | 'women' | 'all';
  season?: string;
}

export interface GoogleBatchItemResult {
  nodeId?: string;
  competitionName?: string;
  ok: boolean;
  data?: GoogleCompetitionExtractResult;
  error?: string;
}

export async function extractCompetitionBatchWithGoogleGrounding(params: {
  items: GoogleBatchItemRequest[];
  actorUid?: string;
}): Promise<{
  results: GoogleBatchItemResult[];
  totalTeamsExtracted: number;
  succeededCount: number;
}> {
  const safeItems = Array.isArray(params.items)
    ? params.items.filter((it) => it && (it.query || it.competitionName)).slice(0, 6)
    : [];

  const results: GoogleBatchItemResult[] = new Array(safeItems.length);
  const concurrency = 2;
  let cursor = 0;

  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= safeItems.length) break;
      const item = safeItems[idx];
      try {
        const extracted = await extractTournamentWithGoogleGrounding({
          query: (item.query || item.competitionName || '').trim(),
          competitionName: item.competitionName?.trim(),
          country: item.country?.trim(),
          sportType: item.sportType?.trim(),
          gender: item.gender,
          season: item.season?.trim(),
          actorUid: params.actorUid,
        });
        results[idx] = {
          nodeId: item.nodeId,
          competitionName: extracted.competition.nameAr || item.competitionName,
          ok: true,
          data: extracted,
        };
      } catch (err) {
        results[idx] = {
          nodeId: item.nodeId,
          competitionName: item.competitionName,
          ok: false,
          error: err instanceof Error ? err.message : 'Extraction failed',
        };
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, safeItems.length)) }, () => worker())
  );

  let totalTeamsExtracted = 0;
  let succeededCount = 0;
  for (const r of results) {
    if (r?.ok && r.data) {
      succeededCount += 1;
      totalTeamsExtracted += r.data.teams.length;
    }
  }

  return { results, totalTeamsExtracted, succeededCount };
}
