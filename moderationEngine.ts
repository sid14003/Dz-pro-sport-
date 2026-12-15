import crypto from 'crypto';

export type ModerationActionLevel =
  | 'allowed'
  | 'warned'
  | 'held'
  | 'deleted'
  | 'muted'
  | 'suspended'
  | 'escalated_mod'
  | 'escalated_admin';

export type ModerationCategory =
  | 'profanity'
  | 'harassment'
  | 'threat'
  | 'hate'
  | 'spam'
  | 'duplicate'
  | 'phishing_link'
  | 'unapproved_ad'
  | 'pii'
  | 'rule_violation';

export interface ServerModerationPolicy {
  strictness: 'low' | 'medium' | 'high';
  blockedWordsAr: string[];
  blockedWordsFr: string[];
  blockedWordsEn: string[];
  allowedDomains: string[];
  blockedDomains: string[];
  exemptGroupIds: string[];
  spamWindowSeconds: number;
  spamMaxMessages: number;
  blockPiiPatterns: boolean;
}

export interface ModerationContextInput {
  groupId: string;
  authorId: string;
  authorName?: string;
  text: string;
  isAdminAuthor?: boolean;
  groupModeration?: {
    strictness?: 'low' | 'medium' | 'high';
    blockLinks?: boolean;
    allowTrustedLinks?: boolean;
    autoMuteMinutes?: number;
  };
  policyOverride?: Partial<ServerModerationPolicy>;
}

export interface ModerationEvaluationResult {
  allowed: boolean;
  actionTaken: ModerationActionLevel;
  category?: ModerationCategory;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  reasonAr?: string;
  matchedSignals: string[];
  normalizedPreview: string;
  incidentId?: string;
}

export interface ServerModerationIncident {
  id: string;
  groupId: string;
  authorId: string;
  authorName: string;
  content: string;
  category: ModerationCategory;
  severity: 'low' | 'medium' | 'high' | 'critical';
  actionTaken: ModerationActionLevel;
  reasonAr: string;
  status: 'pending' | 'republished' | 'confirmed_deleted' | 'resolved';
  reviewedBy?: string;
  createdAt: string;
}

const DEFAULT_BLOCKED_AR = [
  'كلب',
  'حمار',
  'تافه',
  'غبي',
  'حقير',
  'قذر',
  'لعنة',
  'يلعن',
  'ساقط',
  'منحط',
  'اقتل',
  'ساقتلك',
  'اذبح',
  'دمارك',
];

const DEFAULT_BLOCKED_FR = [
  'connard',
  'salope',
  'putain',
  'merde',
  'encule',
  'batard',
  'fdp',
  'nique',
  'tuer',
  'crever',
];

const DEFAULT_BLOCKED_EN = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'retard',
  'kys',
  'kill you',
  'slur',
];

const THREAT_PATTERNS: RegExp[] = [
  /\b(kill|murder|shoot|stab|bomb)\s+(you|him|her|them|everyone)\b/i,
  /\b(je vais te tuer|mort a)\b/i,
  /(سأقتلك|ساقتلك|اذبحك|أقتلك|سأضربك|انتقم منك)/i,
];

const HATE_PATTERNS: RegExp[] = [
  /\b(racist|nazi|terrorist|subhuman)\b/i,
  /(عنصري قذر|ارهابي)/i,
];

const AD_SCAM_PATTERNS: RegExp[] = [
  /\b(free\s+money|crypto\s+giveaway|whatsapp\s+bet|1xbet|melbet|betwinner|linebet|aviator\s+hack|promo\s*code|subscribe\s+to\s+my|follow\s+my\s+page)\b/i,
  /(للإعلان|للاعلان|اشترك(?:وا)?\s+في\s+قنات|تابع(?:وا|وني)\s+(?:صفحتي|حسابي|قناتي)|تواصل\s+واتساب|بيع\s+حسابات|شحن\s+(?:شدات|جواهر|رصيد)|ربح\s+مضمون|كود\s+(?:هدية|خصم)|مراهنات\s+مضمونة|اربح\s+يوميا|قناة\s+تليجرام|مجموعة\s+واتساب)/i,
];

const PII_EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PII_PHONE_REGEX = /(?:\+?\d[\s\-().]*){9,14}\d/;

const DEFAULT_ALLOWED_DOMAINS = [
  'dzsport.dz',
  'faf.dz',
  'cafonline.com',
  'fifa.com',
  'uefa.com',
  'fiba.basketball',
  'ihf.info',
  'fivb.com',
  'youtube.com',
  'youtu.be',
];

const DEFAULT_BLOCKED_DOMAINS = [
  'bit.ly',
  'tinyurl.com',
  'grabify.link',
  'iplogger.org',
  'shorturl.at',
];

let runtimePolicy: ServerModerationPolicy = {
  strictness: 'medium',
  blockedWordsAr: [...DEFAULT_BLOCKED_AR],
  blockedWordsFr: [...DEFAULT_BLOCKED_FR],
  blockedWordsEn: [...DEFAULT_BLOCKED_EN],
  allowedDomains: [...DEFAULT_ALLOWED_DOMAINS],
  blockedDomains: [...DEFAULT_BLOCKED_DOMAINS],
  exemptGroupIds: [],
  spamWindowSeconds: 15,
  spamMaxMessages: 5,
  blockPiiPatterns: true,
};

const recentUserMessages = new Map<string, Array<{ ts: number; normText: string }>>();
const recentIncidents: ServerModerationIncident[] = [];
const offenseCounts = new Map<string, number>();

interface CompiledBlockedWord {
  rawWord: string;
  compactWord: string;
  tokenRegex: RegExp;
}

function compileWordMatchers(words: string[]): CompiledBlockedWord[] {
  const compiled: CompiledBlockedWord[] = [];
  for (const rawWord of words) {
    const { normalizedText: normWord, compactText: compactWord } = normalizeForModeration(rawWord);
    if (!normWord || normWord.length < 2) continue;
    compiled.push({
      rawWord,
      compactWord,
      tokenRegex: new RegExp(`(^|[\\s،,.!?])${escapeRegex(normWord)}($|[\\s،,.!?])`, 'i'),
    });
  }
  return compiled;
}

let cachedCompiledLexicon: CompiledBlockedWord[] | null = null;

function getRuntimeCompiledLexicon(): CompiledBlockedWord[] {
  if (!cachedCompiledLexicon) {
    cachedCompiledLexicon = compileWordMatchers([
      ...runtimePolicy.blockedWordsAr,
      ...runtimePolicy.blockedWordsFr,
      ...runtimePolicy.blockedWordsEn,
    ]);
  }
  return cachedCompiledLexicon;
}

export function getServerModerationPolicy(): ServerModerationPolicy {
  return {
    ...runtimePolicy,
    blockedWordsAr: [...runtimePolicy.blockedWordsAr],
    blockedWordsFr: [...runtimePolicy.blockedWordsFr],
    blockedWordsEn: [...runtimePolicy.blockedWordsEn],
    allowedDomains: [...runtimePolicy.allowedDomains],
    blockedDomains: [...runtimePolicy.blockedDomains],
    exemptGroupIds: [...runtimePolicy.exemptGroupIds],
  };
}

export function updateServerModerationPolicy(
  patch: Partial<ServerModerationPolicy>
): ServerModerationPolicy {
  const cleanList = (arr: unknown, fallback: string[]) =>
    Array.isArray(arr)
      ? Array.from(
          new Set(
            arr
              .map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : ''))
              .filter(Boolean)
          )
        ).slice(0, 300)
      : fallback;

  runtimePolicy = {
    strictness:
      patch.strictness === 'low' || patch.strictness === 'medium' || patch.strictness === 'high'
        ? patch.strictness
        : runtimePolicy.strictness,
    blockedWordsAr: cleanList(patch.blockedWordsAr, runtimePolicy.blockedWordsAr),
    blockedWordsFr: cleanList(patch.blockedWordsFr, runtimePolicy.blockedWordsFr),
    blockedWordsEn: cleanList(patch.blockedWordsEn, runtimePolicy.blockedWordsEn),
    allowedDomains: cleanList(patch.allowedDomains, runtimePolicy.allowedDomains),
    blockedDomains: cleanList(patch.blockedDomains, runtimePolicy.blockedDomains),
    // Dictionary and link rules always apply to every chat room without exemptions
    exemptGroupIds: [],
    spamWindowSeconds:
      typeof patch.spamWindowSeconds === 'number' &&
      patch.spamWindowSeconds >= 5 &&
      patch.spamWindowSeconds <= 120
        ? Math.floor(patch.spamWindowSeconds)
        : runtimePolicy.spamWindowSeconds,
    spamMaxMessages:
      typeof patch.spamMaxMessages === 'number' &&
      patch.spamMaxMessages >= 2 &&
      patch.spamMaxMessages <= 30
        ? Math.floor(patch.spamMaxMessages)
        : runtimePolicy.spamMaxMessages,
    blockPiiPatterns:
      typeof patch.blockPiiPatterns === 'boolean'
        ? patch.blockPiiPatterns
        : runtimePolicy.blockPiiPatterns,
  };
  cachedCompiledLexicon = null;
  return getServerModerationPolicy();
}

export function normalizeForModeration(raw: string): {
  normalizedText: string;
  compactText: string;
} {
  let s = (raw || '').normalize('NFKC').toLowerCase();
  // Strip zero-width joiners/spaces and Arabic tatweel + diacritics
  s = s.replace(/[\u200B-\u200F\uFEFF\u0640\u064B-\u065F\u0670]/g, '');
  // Normalize Arabic letters
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

  // Leetspeak & Arabizi evasion normalization inside mixed tokens
  const leetMap: Record<string, string> = {
    '@': 'a',
    '$': 's',
    '!': 'i',
    '0': 'o',
    '1': 'i',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '8': 'b',
  };
  s = s.replace(/[@$!0134578]/g, (ch) => leetMap[ch] || ch);
  // Collapse stretched characters: "fuuuuck" -> "fuck", "كلبببب" -> "كلب"
  s = s.replace(/(.)\1{2,}/g, '$1$1');
  const collapsed = s.replace(/(.)\1+/g, '$1');

  // Compact separates obfuscated words like "f.u.c.k" or "ك_ل_ب"
  const compactText = collapsed.replace(/[\s._\-*|/\\~`^+,]+/g, '');
  const normalizedText = collapsed.replace(/\s+/g, ' ').trim();
  return { normalizedText, compactText };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractDomainsFromText(raw: string): Array<{ url: string; domain: string }> {
  const found: Array<{ url: string; domain: string }> = [];
  const urlMatches = raw.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
  for (const m of urlMatches) {
    try {
      const normalized = m.startsWith('http') ? m : `https://${m}`;
      const u = new URL(normalized);
      found.push({ url: m, domain: u.hostname.toLowerCase().replace(/^www\./, '') });
    } catch {
      found.push({ url: m, domain: m.toLowerCase() });
    }
  }
  const bareMatches =
    raw.match(/\b[a-z0-9-]+\.(?:com|net|org|dz|fr|io|co|me|tk|xyz|gg|ly|info|live)\b/gi) || [];
  for (const bm of bareMatches) {
    const clean = bm.toLowerCase().replace(/^www\./, '');
    if (!found.some((f) => f.domain === clean)) {
      found.push({ url: bm, domain: clean });
    }
  }
  return found;
}

export function evaluateMessageModeration(
  input: ModerationContextInput,
  nowMs = Date.now()
): ModerationEvaluationResult {
  const effectivePolicy: ServerModerationPolicy = {
    ...runtimePolicy,
    ...(input.policyOverride || {}),
  };
  const strictness = input.groupModeration?.strictness || effectivePolicy.strictness;

  if (input.isAdminAuthor) {
    return {
      allowed: true,
      actionTaken: 'allowed',
      matchedSignals: [],
      normalizedPreview: (input.text || '').trim().slice(0, 120),
    };
  }

  const rawText = (input.text || '').trim();
  const { normalizedText, compactText } = normalizeForModeration(rawText);
  const signals: string[] = [];

  const pushIncident = (
    category: ModerationCategory,
    severity: 'low' | 'medium' | 'high' | 'critical',
    actionTaken: ModerationActionLevel,
    reasonAr: string
  ): ModerationEvaluationResult => {
    const incidentId = `mod_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
    const inc: ServerModerationIncident = {
      id: incidentId,
      groupId: input.groupId,
      authorId: input.authorId,
      authorName: input.authorName || input.authorId,
      content: rawText.slice(0, 500),
      category,
      severity,
      actionTaken,
      reasonAr,
      status: actionTaken === 'held' ? 'pending' : 'resolved',
      createdAt: new Date(nowMs).toISOString(),
    };
    recentIncidents.unshift(inc);
    if (recentIncidents.length > 100) recentIncidents.length = 100;

    return {
      allowed: actionTaken === 'allowed' || actionTaken === 'warned',
      actionTaken,
      category,
      severity,
      reasonAr,
      matchedSignals: signals,
      normalizedPreview: normalizedText.slice(0, 120),
      incidentId,
    };
  };

  // 1. Threats & Hate speech (critical -> delete + escalate_admin)
  for (const re of THREAT_PATTERNS) {
    if (re.test(rawText) || re.test(normalizedText)) {
      signals.push('threat_pattern');
      return pushIncident(
        'threat',
        'critical',
        'escalated_admin',
        'تم حجب الرسالة وتصعيدها للإدارة لاحتوائها على تهديد صريح.'
      );
    }
  }
  for (const re of HATE_PATTERNS) {
    if (re.test(rawText) || re.test(normalizedText)) {
      signals.push('hate_pattern');
      return pushIncident(
        'hate',
        'critical',
        'suspended',
        'تم إيقاف الرسالة لاحتوائها على خطاب كراهية أو تمييز.'
      );
    }
  }

  // 2. Scam / Unapproved Ad patterns
  for (const re of AD_SCAM_PATTERNS) {
    if (re.test(rawText) || re.test(normalizedText)) {
      signals.push('ad_scam_pattern');
      return pushIncident(
        'unapproved_ad',
        'high',
        'deleted',
        'ممنوع نشر إعلانات مراهنات أو عروض تجارية غير مصرح بها.'
      );
    }
  }

  // 3. Domain & URL Evaluation (universal across all conversations)
  const domains = extractDomainsFromText(rawText);
  if (domains.length > 0) {
    const groupAllowTrusted = input.groupModeration?.allowTrustedLinks ?? true;
    for (const d of domains) {
      const isBlockedDomain = effectivePolicy.blockedDomains.some(
        (b) => d.domain === b || d.domain.endsWith(`.${b}`)
      );
      if (isBlockedDomain) {
        signals.push(`blocked_domain:${d.domain}`);
        return pushIncident(
          'phishing_link',
          'high',
          'escalated_admin',
          `تم حجب رابط من نطاق محظور أو مشبوه (${d.domain}).`
        );
      }
      const isTrusted = effectivePolicy.allowedDomains.some(
        (a) => d.domain === a || d.domain.endsWith(`.${a}`)
      );
      if (!isTrusted) {
        signals.push(`unapproved_link:${d.domain}`);
        return pushIncident(
          'unapproved_ad',
          'medium',
          strictness === 'high' ? 'deleted' : 'held',
          `تم تعليق الرسالة للمراجعة لأن النطاق (${d.domain}) غير مدرج في قائمة الروابط الموثوقة.`
        );
      }
      if (isTrusted && !groupAllowTrusted) {
        signals.push(`links_disabled:${d.domain}`);
        return pushIncident(
          'rule_violation',
          'low',
          'warned',
          'الروابط مقيدة في إعدادات هذه المجموعة.'
        );
      }
    }
  }

  // 4. PII Leak Detection (emails / phone numbers)
  if (effectivePolicy.blockPiiPatterns && (PII_EMAIL_REGEX.test(rawText) || PII_PHONE_REGEX.test(rawText))) {
    signals.push('pii_detected');
    return pushIncident(
      'pii',
      'medium',
      strictness === 'low' ? 'warned' : 'held',
      'لحماية خصوصيتك، يرجى عدم مشاركة أرقام الهواتف أو البريد الإلكتروني في الدردشة.'
    );
  }

  // 5. Multilingual Profanity / Insult checks (normalized + precompiled regexes)
  const hasCustomOverrideWords = Boolean(
    input.policyOverride?.blockedWordsAr ||
      input.policyOverride?.blockedWordsFr ||
      input.policyOverride?.blockedWordsEn
  );
  const compiledLexicon = hasCustomOverrideWords
    ? compileWordMatchers([
        ...effectivePolicy.blockedWordsAr,
        ...effectivePolicy.blockedWordsFr,
        ...effectivePolicy.blockedWordsEn,
      ])
    : getRuntimeCompiledLexicon();

  for (const { rawWord, compactWord, tokenRegex } of compiledLexicon) {
    const matchesToken = tokenRegex.test(normalizedText);
    const matchesCompact = compactWord.length >= 4 && compactText.includes(compactWord);

    if (matchesToken || matchesCompact) {
      signals.push(`lexicon:${rawWord}`);
      const key = `${input.groupId}:${input.authorId}`;
      const priorOffenses = (offenseCounts.get(key) || 0) + 1;
      offenseCounts.set(key, priorOffenses);

      let action: ModerationActionLevel = 'deleted';
      if (strictness === 'low' && priorOffenses === 1) {
        action = 'held';
      } else if (priorOffenses >= 3 || strictness === 'high') {
        action = priorOffenses >= 4 ? 'muted' : 'escalated_mod';
      }

      return pushIncident(
        'profanity',
        priorOffenses >= 3 ? 'high' : 'medium',
        action,
        priorOffenses >= 4
          ? 'تم كتم العضو مؤقتاً لتكرار المخالفات اللفظية.'
          : 'تحتوي الرسالة على ألفاظ غير لائقة أو مخالفة لقواعد الاحترام الرياضي.'
      );
    }
  }

  // 6. Spam & Duplicate flood detection per user in group
  const spamKey = `${input.groupId}:${input.authorId}`;
  const windowMs = effectivePolicy.spamWindowSeconds * 1000;
  const history = (recentUserMessages.get(spamKey) || []).filter(
    (entry) => nowMs - entry.ts <= windowMs
  );

  const duplicateCount = history.filter((entry) => entry.normText === normalizedText).length;
  history.push({ ts: nowMs, normText: normalizedText });
  recentUserMessages.set(spamKey, history);

  if (duplicateCount >= 2) {
    signals.push('duplicate_flood');
    return pushIncident(
      'duplicate',
      'low',
      strictness === 'high' ? 'muted' : 'deleted',
      'يرجى عدم تكرار نفس الرسالة بشكل متتابع.'
    );
  }

  if (history.length > effectivePolicy.spamMaxMessages) {
    signals.push('rate_spam');
    return pushIncident(
      'spam',
      'medium',
      'muted',
      'تم تقييد الإرسال مؤقتاً بسبب إرسال رسائل متلاحقة بسرعة زائدة (Spam).'
    );
  }

  return {
    allowed: true,
    actionTaken: 'allowed',
    matchedSignals: [],
    normalizedPreview: normalizedText.slice(0, 120),
  };
}

export function listModerationIncidents(groupId?: string): ServerModerationIncident[] {
  if (!groupId) return [...recentIncidents];
  return recentIncidents.filter((i) => i.groupId === groupId);
}

export function resolveModerationIncident(params: {
  incidentId: string;
  decision: 'republish' | 'confirm_delete' | 'resolve';
  reviewerUid: string;
}): ServerModerationIncident | null {
  const target = recentIncidents.find((i) => i.id === params.incidentId);
  if (!target) return null;
  target.reviewedBy = params.reviewerUid;
  target.status =
    params.decision === 'republish'
      ? 'republished'
      : params.decision === 'confirm_delete'
      ? 'confirmed_deleted'
      : 'resolved';
  return { ...target };
}

export function pruneModerationCaches(nowMs = Date.now()): void {
  const staleCutoff = Math.max(effectiveWindowMs(), 5 * 60_000);
  for (const [k, entries] of recentUserMessages.entries()) {
    const fresh = entries.filter((e) => nowMs - e.ts <= staleCutoff);
    if (fresh.length === 0) recentUserMessages.delete(k);
    else if (fresh.length !== entries.length) recentUserMessages.set(k, fresh);
  }
  while (recentUserMessages.size > 300) {
    const firstKey = recentUserMessages.keys().next().value;
    if (!firstKey) break;
    recentUserMessages.delete(firstKey);
  }
  while (offenseCounts.size > 300) {
    const firstKey = offenseCounts.keys().next().value;
    if (!firstKey) break;
    offenseCounts.delete(firstKey);
  }
}

function effectiveWindowMs(): number {
  return (runtimePolicy.spamWindowSeconds || 15) * 1000;
}

export function resetModerationStateForTests(): void {
  recentUserMessages.clear();
  offenseCounts.clear();
  recentIncidents.length = 0;
}
