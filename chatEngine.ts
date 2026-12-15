import crypto from 'crypto';
import { timingSafeCompare } from './security.ts';

export interface ServerInviteCodeState {
  code: string;
  maxUses: number;
  usesCount: number;
  expiresAt?: string;
  autoRotate?: boolean;
  failedAttempts?: number;
  lockedUntil?: string;
  revoked?: boolean;
}

export interface InviteVerificationResult {
  valid: boolean;
  reason?: 'revoked' | 'expired' | 'max_uses' | 'locked_out' | 'mismatch';
  messageAr?: string;
  updatedState: ServerInviteCodeState;
  rotatedCode?: string;
}

export function generateSixDigitInviteCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function verifyInviteCodeAttempt(params: {
  providedCode: string;
  state: ServerInviteCodeState;
  nowMs?: number;
  maxFailedAttempts?: number;
  lockoutMinutes?: number;
}): InviteVerificationResult {
  const nowMs = params.nowMs ?? Date.now();
  const maxFailed = params.maxFailedAttempts ?? 5;
  const lockoutMinutes = params.lockoutMinutes ?? 15;
  const current: ServerInviteCodeState = {
    ...params.state,
    failedAttempts: params.state.failedAttempts ?? 0,
    usesCount: params.state.usesCount ?? 0,
  };

  if (current.revoked) {
    return {
      valid: false,
      reason: 'revoked',
      messageAr: 'تم إلغاء صلاحية رمز الدعوة من طرف مؤسس المجموعة.',
      updatedState: current,
    };
  }

  if (current.lockedUntil) {
    const lockMs = Date.parse(current.lockedUntil);
    if (!Number.isNaN(lockMs) && nowMs < lockMs) {
      return {
        valid: false,
        reason: 'locked_out',
        messageAr: 'تم قفل التحقق مؤقتاً بسبب محاولات متكررة غير صحيحة.',
        updatedState: current,
      };
    }
    current.lockedUntil = undefined;
    current.failedAttempts = 0;
  }

  if (current.expiresAt) {
    const expMs = Date.parse(current.expiresAt);
    if (!Number.isNaN(expMs) && nowMs > expMs) {
      return {
        valid: false,
        reason: 'expired',
        messageAr: 'انتهت صلاحية رمز الدعوة.',
        updatedState: current,
      };
    }
  }

  if (current.maxUses > 0 && current.usesCount >= current.maxUses) {
    return {
      valid: false,
      reason: 'max_uses',
      messageAr: 'بلغ رمز الدعوة الحد الأقصى من الاستخدامات.',
      updatedState: current,
    };
  }

  const cleanProvided = (params.providedCode || '').trim().toUpperCase();
  const cleanExpected = (current.code || '').trim().toUpperCase();

  if (!timingSafeCompare(cleanProvided, cleanExpected)) {
    const nextFailed = (current.failedAttempts || 0) + 1;
    current.failedAttempts = nextFailed;
    if (nextFailed >= maxFailed) {
      current.lockedUntil = new Date(nowMs + lockoutMinutes * 60_000).toISOString();
    }
    return {
      valid: false,
      reason: nextFailed >= maxFailed ? 'locked_out' : 'mismatch',
      messageAr:
        nextFailed >= maxFailed
          ? 'تم إيقاف محاولات الإدخال مؤقتاً لمدة 15 دقيقة حمايةً للمجموعة.'
          : 'رمز الدعوة غير صحيح.',
      updatedState: current,
    };
  }

  current.failedAttempts = 0;
  current.lockedUntil = undefined;
  current.usesCount += 1;

  // Group invite code is permanent and never regenerated automatically
  return {
    valid: true,
    updatedState: {
      ...current,
      autoRotate: false,
    },
  };
}

export interface MonthlyTeamInvitePlanInput {
  groupId: string;
  teamId: string;
  lastTeamInviteAt?: string;
  cooldownDays?: number;
  maxBatchSize?: number;
  nowMs?: number;
  teamFollowers: Array<{ uid: string; isBanned?: boolean }>;
  existingMemberUids: string[];
  declinedOrBlockedUids: string[];
}

export interface MonthlyTeamInvitePlanResult {
  allowed: boolean;
  reasonAr?: string;
  nextAllowedAt?: string;
  recipientUids: string[];
  skippedMembersCount: number;
  skippedOptOutCount: number;
  monthKey: string;
}

export function buildMonthlyTeamInviteBatch(
  input: MonthlyTeamInvitePlanInput
): MonthlyTeamInvitePlanResult {
  const nowMs = input.nowMs ?? Date.now();
  const cooldownDays = Math.max(1, Math.min(90, input.cooldownDays ?? 30));
  const maxBatchSize = Math.max(1, Math.min(500, input.maxBatchSize ?? 200));
  const nowDate = new Date(nowMs);
  const monthKey = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;

  if (input.lastTeamInviteAt) {
    const lastMs = Date.parse(input.lastTeamInviteAt);
    if (!Number.isNaN(lastMs)) {
      const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
      if (nowMs - lastMs < cooldownMs) {
        return {
          allowed: false,
          reasonAr: `يمكن إرسال دعوة جماعية لمشجعي الفريق مرة واحدة كل ${cooldownDays} يوماً.`,
          nextAllowedAt: new Date(lastMs + cooldownMs).toISOString(),
          recipientUids: [],
          skippedMembersCount: 0,
          skippedOptOutCount: 0,
          monthKey,
        };
      }
    }
  }

  const memberSet = new Set(input.existingMemberUids);
  const optOutSet = new Set(input.declinedOrBlockedUids);
  const recipientUids: string[] = [];
  let skippedMembersCount = 0;
  let skippedOptOutCount = 0;

  for (const fan of input.teamFollowers) {
    if (fan.isBanned) continue;
    if (memberSet.has(fan.uid)) {
      skippedMembersCount += 1;
      continue;
    }
    if (optOutSet.has(fan.uid)) {
      skippedOptOutCount += 1;
      continue;
    }
    if (recipientUids.length < maxBatchSize) {
      recipientUids.push(fan.uid);
    }
  }

  return {
    allowed: true,
    recipientUids,
    skippedMembersCount,
    skippedOptOutCount,
    monthKey,
  };
}

export interface RetentionMessageLike {
  id: string;
  isPinned?: boolean;
  isAd?: boolean;
  createdAt: string;
  [key: string]: unknown;
}

export interface RetentionPolicyInput {
  maxMessages?: number;
  mode?: 'delete' | 'archive';
  retentionDays?: number;
  exemptPinned?: boolean;
  exemptActiveAds?: boolean;
}

export function evaluateMessageRetentionCleanup<T extends RetentionMessageLike>(params: {
  groupId: string;
  messages: T[];
  policy?: RetentionPolicyInput;
  nowMs?: number;
}): {
  kept: T[];
  removed: T[];
  archivedBatch: {
    id: string;
    groupId: string;
    archivedAt: string;
    count: number;
    reason: string;
    messages: T[];
  } | null;
  notifyFounderOrAdmin: boolean;
} {
  const nowMs = params.nowMs ?? Date.now();
  const maxMessages = Math.max(50, Math.min(5000, params.policy?.maxMessages ?? 1000));
  const mode = params.policy?.mode ?? 'archive';
  const retentionDays = params.policy?.retentionDays ?? 0;
  const exemptPinned = params.policy?.exemptPinned ?? true;
  const exemptActiveAds = params.policy?.exemptActiveAds ?? true;

  const sorted = [...params.messages].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  const isExempt = (m: T) =>
    (exemptPinned && Boolean(m.isPinned)) || (exemptActiveAds && Boolean(m.isAd));

  const cutoffMs = retentionDays > 0 ? nowMs - retentionDays * 86_400_000 : null;
  const nonExempt: T[] = [];
  const exemptMsgs: T[] = [];

  for (const m of sorted) {
    if (isExempt(m)) exemptMsgs.push(m);
    else nonExempt.push(m);
  }

  const removed: T[] = [];
  const keptRegular: T[] = [];

  for (const m of nonExempt) {
    const msgMs = Date.parse(m.createdAt);
    if (cutoffMs !== null && !Number.isNaN(msgMs) && msgMs < cutoffMs) {
      removed.push(m);
    } else {
      keptRegular.push(m);
    }
  }

  if (keptRegular.length > maxMessages) {
    const overflow = keptRegular.length - maxMessages;
    removed.push(...keptRegular.slice(0, overflow));
    keptRegular.splice(0, overflow);
  }

  const kept = [...exemptMsgs, ...keptRegular].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  const archivedBatch =
    mode === 'archive' && removed.length > 0
      ? {
          id: `arch_${params.groupId}_${nowMs}`,
          groupId: params.groupId,
          archivedAt: new Date(nowMs).toISOString(),
          count: removed.length,
          reason:
            keptRegular.length >= maxMessages
              ? `تجاوز حد الاحتفاظ (${maxMessages} رسالة)`
              : `انتهاء مدة الاحتفاظ (${retentionDays} يوم)`,
          messages: removed,
        }
      : null;

  return {
    kept,
    removed,
    archivedBatch,
    notifyFounderOrAdmin: removed.length >= 50,
  };
}
