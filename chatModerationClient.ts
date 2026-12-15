import {
  ChatGroup,
  ChatGroupType,
  ChatPrivacyLevel,
  ChatScheduledAd,
  ModerationActionLevel,
  ModerationPolicyConfig,
} from '../types/dzsport';

export const CHAT_GROUP_TYPE_META: Record<
  ChatGroupType,
  {
    labelAr: string;
    labelLatin: string;
    defaultPrivacy: ChatPrivacyLevel;
    adminOnly?: boolean;
  }
> = {
  team: {
    labelAr: 'مجموعة خاصة بالفريق المفضل',
    labelLatin: 'Favorite Team Group',
    defaultPrivacy: 'open',
  },
  national: {
    labelAr: 'مجموعة خاصة بالمنتخبات',
    labelLatin: 'National Team Group',
    defaultPrivacy: 'open',
  },
  tournament: {
    labelAr: 'مجموعة خاصة بالبطولات',
    labelLatin: 'Tournament Group',
    defaultPrivacy: 'open',
  },
  admin_official: {
    labelAr: 'المجموعة الرسمية للإدارة',
    labelLatin: 'Official Admin Group',
    defaultPrivacy: 'private',
    adminOnly: true,
  },
};

export function isGroupSearchableByPublic(group: ChatGroup): boolean {
  if (group.groupType === 'admin_official' || group.privacyLevel === 'private') {
    return false;
  }
  return group.status !== 'suspended';
}

export function buildExternalJoinLink(groupId: string, inviteCode?: string): string {
  const base =
    typeof window !== 'undefined' && window.location
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://dzsport.dz/';
  const url = new URL(base);
  url.searchParams.set('joinGroup', groupId);
  if (inviteCode?.trim()) {
    url.searchParams.set('code', inviteCode.trim());
  }
  return url.toString();
}

export function parseExternalJoinLink(search: string): {
  groupId: string | null;
  code: string | null;
} {
  try {
    const params = new URLSearchParams(search || '');
    const groupId = params.get('joinGroup')?.trim() || null;
    const code = params.get('code')?.trim() || null;
    return { groupId, code };
  } catch {
    return { groupId: null, code: null };
  }
}

export function normalizeChatTextForCheck(raw: string): {
  normalizedText: string;
  compactText: string;
} {
  let s = (raw || '').normalize('NFKC').toLowerCase();
  s = s.replace(/[\u200B-\u200F\uFEFF\u0640\u064B-\u065F\u0670]/g, '');
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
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
  s = s.replace(/[@$!0134578]/g, (c) => leetMap[c] || c);
  const collapsed = s.replace(/(.)\1+/g, '$1');
  return {
    normalizedText: collapsed.replace(/\s+/g, ' ').trim(),
    compactText: collapsed.replace(/[\s._\-*|/\\~`^+,]+/g, ''),
  };
}

export const DEFAULT_CLIENT_MODERATION_POLICY: ModerationPolicyConfig = {
  strictness: 'medium',
  blockedWordsAr: ['كلب', 'حمار', 'تافه', 'حقير', 'قذر', 'ساقتلك', 'اذبحك', 'يلعن'],
  blockedWordsFr: ['connard', 'salope', 'putain', 'merde', 'encule', 'fdp', 'nique'],
  blockedWordsEn: ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'kys', 'kill you'],
  allowedDomains: [
    'dzsport.dz',
    'faf.dz',
    'cafonline.com',
    'fifa.com',
    'uefa.com',
    'youtube.com',
    'youtu.be',
  ],
  blockedDomains: ['bit.ly', 'tinyurl.com', 'grabify.link', 'iplogger.org'],
  exemptGroupIds: [],
  spamWindowSeconds: 15,
  spamMaxMessages: 5,
  blockPiiPatterns: true,
};

export interface ClientModerationOutcome {
  allowed: boolean;
  actionTaken: ModerationActionLevel;
  reasonAr?: string;
  category?: string;
}

const CLIENT_PROMO_AD_PATTERNS: RegExp[] = [
  /\b(free\s+money|crypto\s+giveaway|whatsapp\s+bet|1xbet|melbet|betwinner|linebet|aviator\s+hack|promo\s*code|subscribe\s+to\s+my|follow\s+my\s+page)\b/i,
  /(للإعلان|للاعلان|اشترك(?:وا)?\s+في\s+قنات|تابع(?:وا|وني)\s+(?:صفحتي|حسابي|قناتي)|تواصل\s+واتساب|تواصل\s+معي\s+خاص|بيع\s+حسابات|شحن\s+(?:شدات|جواهر|رصيد)|ربح\s+مضمون|اربح\s+المال|اربح\s+يوميا|مراهنات\s+مضمونة|كود\s+(?:هدية|خصم)|قناة\s+تليجرام|مجموعة\s+واتساب|عروض\s+تجارية)/i,
];

function extractAllUrlsAndDomains(raw: string): string[] {
  const found = new Set<string>();
  const urlMatches = raw.match(/(?:https?:\/\/|www\.)[^\s<>"']+/gi) || [];
  for (const m of urlMatches) {
    try {
      const host = new URL(m.startsWith('http') ? m : `https://${m}`).hostname
        .toLowerCase()
        .replace(/^www\./, '');
      if (host) found.add(host);
    } catch {
      found.add(m.toLowerCase());
    }
  }
  // Also catch bare domains & social shortlinks like t.me/abc, wa.me/123, bit.ly/xyz, domain.com
  const bareMatches =
    raw.match(
      /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|dz|fr|io|co|me|tv|gg|ly|info|live|xyz|shop|store|site|online|app|link|be)\b/gi
    ) || [];
  for (const bm of bareMatches) {
    found.add(bm.toLowerCase().replace(/^www\./, ''));
  }
  return Array.from(found);
}

/**
 * Shared synchronous auto-scanner blocking links, promotional ads, PII, and insults
 * in both Supporters Chat and News Comments (non-admin accounts).
 */
export function scanContentForLinksAndAds(params: {
  text: string;
  isAdminAuthor?: boolean;
  policy?: ModerationPolicyConfig;
  groupModeration?: ChatGroup['moderationConfig'];
  groupId?: string;
}): ClientModerationOutcome {
  if (params.isAdminAuthor) {
    return { allowed: true, actionTaken: 'allowed' };
  }

  const rawText = (params.text || '').trim();
  if (!rawText) {
    return { allowed: true, actionTaken: 'allowed' };
  }

  const policy = params.policy || DEFAULT_CLIENT_MODERATION_POLICY;

  const { normalizedText, compactText } = normalizeChatTextForCheck(rawText);

  // 1. Promotional / Ad spam patterns (Arabic / French / English)
  for (const re of CLIENT_PROMO_AD_PATTERNS) {
    if (re.test(rawText) || re.test(normalizedText)) {
      return {
        allowed: false,
        actionTaken: 'deleted',
        category: 'unapproved_ad',
        reasonAr: 'تم منع النشر آلياً لاحتوائه على محتوى إشهاري أو ترويجي غير مصرح به.',
      };
    }
  }

  // 2. Link & URL blocker (applies universally across all chats and comments)
  const hosts = extractAllUrlsAndDomains(rawText);
  if (hosts.length > 0) {
    const blockedDomains =
      Array.isArray(policy.blockedDomains) && policy.blockedDomains.length > 0
        ? policy.blockedDomains
        : DEFAULT_CLIENT_MODERATION_POLICY.blockedDomains;
    for (const host of hosts) {
      // Only allow internal dzsport.dz domain if ever referenced; block all external links/ads
      if (host === 'dzsport.dz' || host.endsWith('.dzsport.dz')) continue;
      const isBlacklisted = blockedDomains.some(
        (d) => host === d || host.endsWith(`.${d}`)
      );
      if (isBlacklisted) {
        return {
          allowed: false,
          actionTaken: 'deleted',
          category: 'phishing_link',
          reasonAr: `تم حظر النشر آلياً لاحتوائه على رابط محظور أو مشبوه (${host}).`,
        };
      }
      return {
        allowed: false,
        actionTaken: 'deleted',
        category: 'unapproved_ad',
        reasonAr: `تم منع النشر آلياً: يمنع إرسال الروابط والإشهارات (${host}).`,
      };
    }
  }

  // Catch obfuscated spaced links like "example . com" or "http ://"
  if (/(?:https?\s*:\s*\/\/|www\s*\.\s*[a-z0-9-]+|[a-z0-9-]+\s*\.\s*(?:com|net|org|dz|me|ly)\b)/i.test(rawText)) {
    return {
      allowed: false,
      actionTaken: 'deleted',
      category: 'unapproved_ad',
      reasonAr: 'تم منع النشر آلياً لاحتوائه على رابط مموّه أو إعلان.',
    };
  }

  // 3. PII protection (emails & phone numbers often used in ad spam)
  if (policy.blockPiiPatterns) {
    if (
      /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(rawText) ||
      /(?:\+?\d[\s\-().]*){9,14}\d/.test(rawText)
    ) {
      return {
        allowed: false,
        actionTaken: 'held',
        category: 'pii',
        reasonAr: 'لحماية خصوصيتك ومنع الإعلانات، يمنع نشر أرقام الهواتف أو البريد الإلكتروني.',
      };
    }
  }

  // 4. Blocked words
  const words = [
    ...policy.blockedWordsAr,
    ...policy.blockedWordsFr,
    ...policy.blockedWordsEn,
  ];
  for (const w of words) {
    const { normalizedText: nw, compactText: cw } = normalizeChatTextForCheck(w);
    if (!nw) continue;
    if (normalizedText.includes(nw) || (cw.length >= 4 && compactText.includes(cw))) {
      return {
        allowed: false,
        actionTaken: 'deleted',
        category: 'profanity',
        reasonAr: 'تحتوي الرسالة على كلمات مسيئة أو مخالفة لقواعد الاحترام.',
      };
    }
  }

  return { allowed: true, actionTaken: 'allowed' };
}

export async function moderateChatMessageWithBackendFallback(params: {
  groupId: string;
  text: string;
  authorName: string;
  isAdminAuthor: boolean;
  groupModeration?: ChatGroup['moderationConfig'];
  globalPolicy?: ModerationPolicyConfig;
  idToken?: string | null;
}): Promise<ClientModerationOutcome> {
  if (params.isAdminAuthor) {
    return { allowed: true, actionTaken: 'allowed' };
  }

  // Run strict client auto-scanner first so links & ads are blocked instantaneously even offline
  const preCheck = scanContentForLinksAndAds({
    text: params.text,
    isAdminAuthor: params.isAdminAuthor,
    policy: params.globalPolicy,
    groupModeration: params.groupModeration,
    groupId: params.groupId,
  });
  if (!preCheck.allowed) {
    return preCheck;
  }

  // Verify against real server moderation engine when Firebase ID token is present (catches spam rate/server policy)
  if (params.idToken) {
    try {
      const resp = await fetch('/api/chat/moderate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          groupId: params.groupId,
          authorName: params.authorName,
          text: params.text,
          isAdminAuthor: params.isAdminAuthor,
          groupModeration: params.groupModeration,
        }),
      });
      if (resp.ok) {
        return (await resp.json()) as ClientModerationOutcome;
      }
    } catch {
      // Fall back safely to preCheck which already passed
    }
  }

  return { allowed: true, actionTaken: 'allowed' };
}

export function getEligibleScheduledAdsForGroup(params: {
  ads: ChatScheduledAd[];
  group: ChatGroup;
  lastAdShownAtMs?: number;
  nowMs?: number;
}): ChatScheduledAd[] {
  const nowMs = params.nowMs ?? Date.now();
  return params.ads.filter((ad) => {
    if (!ad.active || !ad.approvedByAdmin) return false;
    if (ad.maxImpressions > 0 && ad.impressionsCount >= ad.maxImpressions) return false;

    const startMs = Date.parse(ad.startAt);
    const endMs = Date.parse(ad.endAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;

    if (ad.scheduledAt) {
      const schedMs = Date.parse(ad.scheduledAt);
      if (!Number.isNaN(schedMs) && nowMs < schedMs) return false;
    }

    if (params.lastAdShownAtMs && ad.minIntervalMinutes > 0) {
      if (nowMs - params.lastAdShownAtMs < ad.minIntervalMinutes * 60_000) {
        return false;
      }
    }

    if (ad.targetScope === 'all') return true;
    if (ad.targetScope === 'specific') {
      return Boolean(ad.targetGroupIds?.includes(params.group.id));
    }
    if (ad.targetScope === 'team') {
      return Boolean(
        ad.teamId &&
          (params.group.teamId === ad.teamId ||
            params.group.allowedTeamIds?.includes(ad.teamId))
      );
    }
    if (ad.targetScope === 'competition') {
      return Boolean(ad.competitionId && params.group.sportType === ad.competitionId);
    }
    return false;
  });
}
