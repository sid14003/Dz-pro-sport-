import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { timingSafeCompare } from './security.ts';

export interface TelegramVerifiedUser {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  telegramId: number;
}

interface StoredTelegramAccount extends TelegramVerifiedUser {
  phoneNumber?: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
}

interface PendingCodeEntry {
  code: string;
  createdAt: number;
  verifiedUser?: TelegramVerifiedUser;
}

interface PhoneOtpChallenge {
  challengeId: string;
  otpCode: string;
  targetPhone?: string;
  targetIdentifier?: string;
  verifiedUser?: TelegramVerifiedUser;
  codeSentToTelegram: boolean;
  attempts: number;
  createdAt: number;
}

const pendingCodes = new Map<string, PendingCodeEntry>();
const phoneOtpChallenges = new Map<string, PhoneOtpChallenge>();
const telegramAccounts = new Map<string, StoredTelegramAccount>();
const CODE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_CHALLENGE_ENTRIES = 150;
const TG_STORE_FILE = path.resolve(process.cwd(), 'server', '.data', 'telegram_users.json');

function loadTelegramAccountsFromDisk(): void {
  try {
    if (!fs.existsSync(TG_STORE_FILE)) return;
    const raw = fs.readFileSync(TG_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.uid === 'string') {
          telegramAccounts.set(item.uid, item as StoredTelegramAccount);
        }
      }
    }
  } catch {
    // Fallback cleanly to in-memory store
  }
}

function saveTelegramAccountsToDisk(): void {
  if (process.env.NODE_ENV === 'test') return;
  try {
    const dir = path.dirname(TG_STORE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(
      TG_STORE_FILE,
      JSON.stringify(Array.from(telegramAccounts.values()), null, 2),
      'utf8'
    );
  } catch {
    // Non-fatal in read-only filesystems
  }
}

loadTelegramAccountsFromDisk();

export function pruneTelegramBotState(): void {
  const now = Date.now();
  for (const [k, v] of pendingCodes.entries()) {
    if (now - v.createdAt > CODE_TTL_MS) {
      pendingCodes.delete(k);
    }
  }
  while (pendingCodes.size > MAX_CHALLENGE_ENTRIES) {
    const firstKey = pendingCodes.keys().next().value;
    if (!firstKey) break;
    pendingCodes.delete(firstKey);
  }

  for (const [k, v] of phoneOtpChallenges.entries()) {
    if (now - v.createdAt > CODE_TTL_MS) {
      phoneOtpChallenges.delete(k);
    }
  }
  while (phoneOtpChallenges.size > MAX_CHALLENGE_ENTRIES) {
    const firstKey = phoneOtpChallenges.keys().next().value;
    if (!firstKey) break;
    phoneOtpChallenges.delete(firstKey);
  }
}

export function normalizePhone(raw?: string): string {
  const cleaned = String(raw || '').replace(/[\s\-().]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('00')) {
    return `+${cleaned.slice(2).replace(/\D/g, '')}`;
  }
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  return digits;
}

function looksLikePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('@') || /[a-zA-Z\u0600-\u06FF]/.test(trimmed)) {
    return false;
  }
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 16;
}

export function phonesMatch(a?: string, b?: string): boolean {
  const dA = normalizePhone(a).replace(/\D/g, '');
  const dB = normalizePhone(b).replace(/\D/g, '');
  if (dA.length < 8 || dB.length < 8) return false;
  if (dA === dB) return true;
  if (dA.startsWith('0') && dA.length === 10 && dB === `213${dA.slice(1)}`) return true;
  if (dB.startsWith('0') && dB.length === 10 && dA === `213${dB.slice(1)}`) return true;
  if (dA.startsWith('00') && dA.slice(2) === dB) return true;
  if (dB.startsWith('00') && dB.slice(2) === dA) return true;
  return false;
}

let cachedResolvedBotUsername: {
  tokenHash: string;
  username: string;
  expiresAt: number;
} | null = null;

export function isValidTelegramBotUsername(raw: string): boolean {
  const clean = String(raw || '').trim().replace(/^@/, '');
  if (!clean || clean.includes(':') || clean.length < 4 || clean.length > 32) {
    return false;
  }
  return /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(clean);
}

export function isValidTelegramBotToken(raw: string): boolean {
  const clean = String(raw || '').trim();
  return /^\d{5,16}:[A-Za-z0-9_-]{20,120}$/.test(clean);
}

export function getTelegramBotCreds(): {
  botUsername: string;
  botToken: string;
  configured: boolean;
} {
  const rawUsernameEnv = (process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');
  const rawTokenEnv = (process.env.TELEGRAM_BOT_TOKEN || '').trim();

  // Recover cleanly without leaking if env vars were swapped or if a token was pasted into TELEGRAM_BOT_USERNAME
  const botToken = isValidTelegramBotToken(rawTokenEnv)
    ? rawTokenEnv
    : isValidTelegramBotToken(rawUsernameEnv)
    ? rawUsernameEnv
    : rawTokenEnv && !isValidTelegramBotUsername(rawTokenEnv) && rawTokenEnv.includes(':')
    ? rawTokenEnv
    : '';

  let botUsername = isValidTelegramBotUsername(rawUsernameEnv)
    ? rawUsernameEnv
    : isValidTelegramBotUsername(rawTokenEnv)
    ? rawTokenEnv
    : '';

  if (!botUsername && botToken && cachedResolvedBotUsername) {
    const tokenHash = crypto.createHash('sha256').update(botToken).digest('hex');
    if (
      cachedResolvedBotUsername.tokenHash === tokenHash &&
      Date.now() < cachedResolvedBotUsername.expiresAt &&
      isValidTelegramBotUsername(cachedResolvedBotUsername.username)
    ) {
      botUsername = cachedResolvedBotUsername.username;
    }
  }

  return {
    botUsername,
    botToken,
    configured: Boolean(botUsername && botToken),
  };
}

export async function resolveTelegramBotCredsAsync(): Promise<{
  botUsername: string;
  botToken: string;
  configured: boolean;
}> {
  const base = getTelegramBotCreds();
  if (!base.botToken) {
    return { botUsername: '', botToken: '', configured: false };
  }
  if (base.botUsername) {
    return base;
  }

  const tokenHash = crypto.createHash('sha256').update(base.botToken).digest('hex');
  if (
    cachedResolvedBotUsername &&
    cachedResolvedBotUsername.tokenHash === tokenHash &&
    Date.now() < cachedResolvedBotUsername.expiresAt
  ) {
    return {
      botUsername: cachedResolvedBotUsername.username,
      botToken: base.botToken,
      configured: Boolean(cachedResolvedBotUsername.username),
    };
  }

  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(base.botToken)}/getMe`,
      { signal: AbortSignal.timeout(4500) }
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        ok?: boolean;
        result?: { username?: string };
      };
      const resolvedName = String(json?.result?.username || '').trim().replace(/^@/, '');
      if (json?.ok && isValidTelegramBotUsername(resolvedName)) {
        cachedResolvedBotUsername = {
          tokenHash,
          username: resolvedName,
          expiresAt: Date.now() + 60 * 60 * 1000,
        };
        return {
          botUsername: resolvedName,
          botToken: base.botToken,
          configured: true,
        };
      }
    }
  } catch {
    // Fallback cleanly without exposing token
  }

  // Short negative cache so failed /getMe does not hammer upstream
  cachedResolvedBotUsername = {
    tokenHash,
    username: '',
    expiresAt: Date.now() + 30 * 1000,
  };
  return {
    botUsername: '',
    botToken: base.botToken,
    configured: false,
  };
}

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(botToken: string): string {
  const configuredSecret =
    (process.env.TELEGRAM_SESSION_SECRET || '').trim() ||
    botToken ||
    (process.env.ADMIN_ACCESS_CODE || '').trim() ||
    EPHEMERAL_SESSION_SECRET;
  return crypto
    .createHash('sha256')
    .update(`dzprosport-tg-${configuredSecret}`)
    .digest('hex');
}

export function recordVerifiedTelegramUser(
  user: TelegramVerifiedUser,
  extraPhone?: string
): StoredTelegramAccount {
  const existing = telegramAccounts.get(user.uid);
  const now = new Date().toISOString();
  const cleanPhone = extraPhone ? normalizePhone(extraPhone) : '';
  const next: StoredTelegramAccount = {
    ...(existing || {}),
    ...user,
    phoneNumber: cleanPhone || existing?.phoneNumber,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  telegramAccounts.set(user.uid, next);
  saveTelegramAccountsToDisk();
  return next;
}

export function createTelegramSessionToken(uid: string): string {
  const { botToken } = getTelegramBotCreds();
  const exp = Date.now() + SESSION_TTL_MS;
  const sig = crypto
    .createHmac('sha256', getSigningSecret(botToken))
    .update(`sess.${uid}.${exp}`)
    .digest('hex');
  return `${uid}.${exp}.${sig}`;
}

export function verifyTelegramSessionToken(token: string): { valid: boolean; uid?: string } {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return { valid: false };
  const [uid, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!uid || !Number.isFinite(exp) || Date.now() > exp) return { valid: false };
  const { botToken } = getTelegramBotCreds();
  const expected = crypto
    .createHmac('sha256', getSigningSecret(botToken))
    .update(`sess.${uid}.${exp}`)
    .digest('hex');
  if (!timingSafeCompare(sig, expected)) return { valid: false };
  return { valid: true, uid };
}

export function setTelegramUserPassword(uid: string, newPassword: string): { ok: boolean; error?: string } {
  const acc = telegramAccounts.get(uid);
  if (!acc) {
    return { ok: false, error: 'لم يتم العثور على حساب تيليغرام مفعل.' };
  }
  const cleanPass = String(newPassword || '');
  if (cleanPass.length < 6 || cleanPass.length > 128) {
    return { ok: false, error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(cleanPass, salt, 64).toString('hex');
  acc.passwordSalt = salt;
  acc.passwordHash = hash;
  acc.updatedAt = new Date().toISOString();
  telegramAccounts.set(uid, acc);
  saveTelegramAccountsToDisk();
  return { ok: true };
}

export function authenticateTelegramPassword(
  identifier: string,
  password: string
): { ok: boolean; user?: TelegramVerifiedUser; sessionToken?: string; error?: string } {
  const cleanId = String(identifier || '').trim().replace(/^@/, '').toLowerCase();
  const cleanPass = String(password || '');
  if (!cleanId || !cleanPass) {
    return { ok: false, error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };
  }
  let target: StoredTelegramAccount | undefined;
  for (const acc of telegramAccounts.values()) {
    if (acc.uid.toLowerCase() === cleanId || acc.username.toLowerCase() === cleanId) {
      target = acc;
      break;
    }
  }
  if (!target || !target.passwordSalt || !target.passwordHash) {
    return { ok: false, error: 'الحساب غير مسجل بكلمة مرور أو اسم المستخدم غير صحيح.' };
  }
  const computed = crypto.scryptSync(cleanPass, target.passwordSalt, 64).toString('hex');
  if (!timingSafeCompare(computed, target.passwordHash)) {
    return { ok: false, error: 'كلمة المرور غير صحيحة.' };
  }
  const user: TelegramVerifiedUser = {
    uid: target.uid,
    username: target.username,
    displayName: target.displayName,
    avatarUrl: target.avatarUrl,
    telegramId: target.telegramId,
  };
  return { ok: true, user, sessionToken: createTelegramSessionToken(target.uid) };
}

export function listTelegramUsersPublic(): Array<{
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}> {
  // Never expose phoneNumber or password fields in public/admin listings
  return Array.from(telegramAccounts.values()).map((acc) => ({
    uid: acc.uid,
    username: acc.username,
    displayName: acc.displayName,
    avatarUrl: acc.avatarUrl,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  }));
}

export async function createTelegramCodeChallenge(): Promise<{
  configured: boolean;
  botUsername: string | null;
  code: string;
  deepLink: string | null;
  pollToken: string;
}> {
  pruneTelegramBotState();
  const { botUsername, botToken, configured } = await resolveTelegramBotCredsAsync();
  const code = `verify_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

  pendingCodes.set(code, {
    code,
    createdAt: Date.now(),
  });

  const exp = Date.now() + CODE_TTL_MS;
  const sig = botToken
    ? crypto
        .createHmac('sha256', getSigningSecret(botToken))
        .update(`${code}.${exp}`)
        .digest('hex')
    : 'unconfigured';
  const pollToken = `${code}.${exp}.${sig}`;

  return {
    configured,
    botUsername: botUsername || null,
    code,
    deepLink: botUsername ? `https://t.me/${botUsername}?start=${code}` : null,
    pollToken,
  };
}

export function verifyPollToken(pollToken: string): { valid: boolean; code?: string } {
  const parts = (pollToken || '').split('.');
  if (parts.length !== 3) return { valid: false };
  const [code, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!code || !Number.isFinite(exp) || Date.now() > exp) {
    return { valid: false };
  }
  const { botToken } = getTelegramBotCreds();
  if (!botToken) return { valid: false };
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret(botToken))
    .update(`${code}.${exp}`)
    .digest('hex');
  if (!timingSafeCompare(sig, expectedSig)) return { valid: false };
  return { valid: true, code };
}

export interface TelegramUpdateMessage {
  chat?: { id?: number };
  from?: {
    id?: number;
    username?: string;
    first_name?: string;
    last_name?: string;
  };
  contact?: {
    phone_number?: string;
    user_id?: number;
  };
  text?: string;
}

function buildUserFromMessage(msg: TelegramUpdateMessage): TelegramVerifiedUser | null {
  if (!msg?.from?.id || !Number.isFinite(Number(msg.from.id))) return null;
  const firstName = String(msg.from.first_name || '').trim().slice(0, 40);
  const lastName = String(msg.from.last_name || '').trim().slice(0, 40);
  const displayName = (
    [firstName, lastName].filter(Boolean).join(' ') ||
    String(msg.from.username || `TG_${msg.from.id}`)
  ).slice(0, 64);

  return {
    uid: `tg_${msg.from.id}`,
    telegramId: Number(msg.from.id),
    username: String(msg.from.username || `tg_${msg.from.id}`).slice(0, 32),
    displayName,
  };
}

export function recordTelegramBotMessage(msg?: TelegramUpdateMessage): string | null {
  if (!msg?.from?.id) return null;
  const user = buildUserFromMessage(msg);
  if (!user) return null;

  const sharedContactPhone =
    msg.contact?.phone_number &&
    (!msg.contact.user_id || msg.contact.user_id === msg.from.id)
      ? normalizePhone(msg.contact.phone_number)
      : '';

  recordVerifiedTelegramUser(user, sharedContactPhone || undefined);

  const text = (msg.text || '').trim();
  if (!text) return null;

  // Match /start otp_<challengeId> or otp_<challengeId>
  const otpMatch =
    text.match(/^\/start(?:@\S+)?\s+otp_([a-f0-9]+)$/i) || text.match(/^otp_([a-f0-9]+)$/i);
  if (otpMatch) {
    const challengeId = otpMatch[1].toLowerCase();
    const challenge = phoneOtpChallenges.get(challengeId);
    if (challenge && Date.now() - challenge.createdAt <= CODE_TTL_MS) {
      challenge.verifiedUser = user;
      if (!challenge.codeSentToTelegram && msg.chat?.id) {
        challenge.codeSentToTelegram = true;
        void sendTelegramOtpReply(msg.chat.id, challenge.otpCode, !telegramAccounts.get(user.uid)?.phoneNumber);
      }
    }
    return `otp_${challengeId}`;
  }

  // Legacy verify_<CODE> challenge
  const match =
    text.match(/^\/start(?:@\S+)?\s+(verify_[A-Z0-9]+)$/i) || text.match(/^(verify_[A-Z0-9]+)$/i);
  if (!match) return null;
  const code = match[1].toUpperCase().replace(/^VERIFY_/, 'verify_');

  const entry = pendingCodes.get(code);
  if (entry) {
    entry.verifiedUser = user;
  } else {
    pendingCodes.set(code, {
      code,
      createdAt: Date.now(),
      verifiedUser: user,
    });
  }
  return code;
}

async function syncTelegramUpdates(): Promise<Array<{ update_id?: number; message?: TelegramUpdateMessage }>> {
  const { botToken } = getTelegramBotCreds();
  if (!botToken) return [];
  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?limit=50&allowed_updates=["message"]`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      ok?: boolean;
      result?: Array<{ update_id?: number; message?: TelegramUpdateMessage }>;
    };
    if (!json.ok || !Array.isArray(json.result)) return [];
    for (const upd of json.result) {
      recordTelegramBotMessage(upd.message);
    }
    return json.result;
  } catch {
    return [];
  }
}

export async function checkTelegramCodeVerification(pollToken: string): Promise<{
  verified: boolean;
  user?: TelegramVerifiedUser;
  sessionToken?: string;
}> {
  pruneTelegramBotState();
  const verifiedToken = verifyPollToken(pollToken);
  if (!verifiedToken.valid || !verifiedToken.code) {
    throw new Error('انتهت صلاحية رمز التحقق أو الرمز غير صالح.');
  }
  const code = verifiedToken.code;
  const cached = pendingCodes.get(code);
  if (cached?.verifiedUser) {
    recordVerifiedTelegramUser(cached.verifiedUser);
    return {
      verified: true,
      user: cached.verifiedUser,
      sessionToken: createTelegramSessionToken(cached.verifiedUser.uid),
    };
  }

  const { botToken } = getTelegramBotCreds();
  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN غير مضبوط على الخادم.');
  }

  const updates = await syncTelegramUpdates();
  for (const upd of updates) {
    const matchedCode = recordTelegramBotMessage(upd.message);
    if (matchedCode && matchedCode === code && upd.message?.chat?.id) {
      void sendTelegramBotMessage(
        upd.message.chat.id,
        '✅ تم التحقق من حسابك في تطبيق DZ PRO SPORT بنجاح! يمكنك العودة للتطبيق الآن.'
      );
    }
  }

  const after = pendingCodes.get(code);
  if (after?.verifiedUser) {
    recordVerifiedTelegramUser(after.verifiedUser);
    return {
      verified: true,
      user: after.verifiedUser,
      sessionToken: createTelegramSessionToken(after.verifiedUser.uid),
    };
  }
  return { verified: false };
}

export async function sendTelegramBotMessage(chatId: string | number, text: string): Promise<boolean> {
  const { botToken } = getTelegramBotCreds();
  if (!botToken) return false;
  const resp = await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(6000),
    }
  ).catch(() => null);
  return Boolean(resp && resp.ok);
}

async function sendTelegramOtpReply(
  chatId: string | number,
  otpCode: string,
  askContactLink: boolean
): Promise<boolean> {
  const { botToken } = getTelegramBotCreds();
  if (!botToken) return false;
  const text =
    `🔐 كود الدخول السري الخاص بك في DZ PRO SPORT هو:\n\n` +
    `${otpCode}\n\n` +
    `⏳ صالح لمدة 10 دقائق. لا تشارك هذا الكود مع أي شخص.`;
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
  };
  if (askContactLink) {
    payload.reply_markup = {
      keyboard: [[{ text: '📱 ربط رقم الهاتف للدخول السريع مستقبلاً', request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    };
  }
  const resp = await fetch(
    `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    }
  ).catch(() => null);
  return Boolean(resp && resp.ok);
}

function signOtpToken(challengeId: string, exp: number, botToken: string): string {
  const sig = crypto
    .createHmac('sha256', getSigningSecret(botToken))
    .update(`otp.${challengeId}.${exp}`)
    .digest('hex');
  return `otp.${challengeId}.${exp}.${sig}`;
}

export function verifyOtpToken(otpToken: string): { valid: boolean; challengeId?: string } {
  const parts = String(otpToken || '').split('.');
  if (parts.length !== 4 || parts[0] !== 'otp') return { valid: false };
  const [, challengeId, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!challengeId || !Number.isFinite(exp) || Date.now() > exp) {
    return { valid: false };
  }
  const { botToken } = getTelegramBotCreds();
  if (!botToken) return { valid: false };
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret(botToken))
    .update(`otp.${challengeId}.${exp}`)
    .digest('hex');
  if (!timingSafeCompare(sig, expectedSig)) return { valid: false };
  return { valid: true, challengeId };
}

/**
 * Initiates a 4-digit secret OTP login via Telegram Bot.
 * Matches an existing Telegram account by phone number, @username, or Telegram numeric ID,
 * or yields a 1-tap deepLink so first-time users start the bot and receive their 4-digit code instantly.
 * NEVER returns the 4-digit code in the HTTP payload.
 */
export async function requestTelegramFourDigitOtp(identifierRaw: string): Promise<{
  status: 'sent' | 'needs_bot_start';
  otpToken: string;
  botUsername: string;
  deepLink: string;
  maskedTarget: string;
}> {
  pruneTelegramBotState();
  const { botUsername, botToken, configured } = await resolveTelegramBotCredsAsync();
  if (!configured || !isValidTelegramBotUsername(botUsername)) {
    throw new Error('لم يتم ضبط اسم مستخدم بوت تيليغرام الصحيح أو التوكن على الخادم بعد.');
  }

  const raw = String(identifierRaw || '').trim();
  if (raw.length < 3 || raw.length > 64) {
    throw new Error('يرجى إدخال رقم الهاتف أو اسم مستخدم تيليغرام بشكل صحيح.');
  }

  // Pull latest /start or shared contact updates before matching
  await syncTelegramUpdates();

  const isPhoneInput = looksLikePhone(raw);
  const normPhone = isPhoneInput ? normalizePhone(raw) : '';
  const cleanHandle = raw.replace(/^@/, '').toLowerCase();

  let matched: StoredTelegramAccount | undefined;
  for (const acc of telegramAccounts.values()) {
    if (isPhoneInput) {
      if (acc.phoneNumber && phonesMatch(acc.phoneNumber, normPhone)) {
        matched = acc;
        break;
      }
    } else if (
      acc.username.toLowerCase() === cleanHandle ||
      acc.uid.toLowerCase() === cleanHandle ||
      String(acc.telegramId) === cleanHandle
    ) {
      matched = acc;
      break;
    }
  }

  const challengeId = crypto.randomBytes(6).toString('hex');
  const otpCode = String(crypto.randomInt(1000, 10000));
  const exp = Date.now() + CODE_TTL_MS;
  const otpToken = signOtpToken(challengeId, exp, botToken);
  const deepLink = `https://t.me/${botUsername}?start=otp_${challengeId}`;

  const challenge: PhoneOtpChallenge = {
    challengeId,
    otpCode,
    targetPhone: isPhoneInput ? normPhone : undefined,
    targetIdentifier: raw,
    verifiedUser: matched
      ? {
          uid: matched.uid,
          username: matched.username,
          displayName: matched.displayName,
          avatarUrl: matched.avatarUrl,
          telegramId: matched.telegramId,
        }
      : undefined,
    codeSentToTelegram: false,
    attempts: 0,
    createdAt: Date.now(),
  };

  if (matched?.telegramId) {
    const sent = await sendTelegramOtpReply(
      matched.telegramId,
      otpCode,
      isPhoneInput && !matched.phoneNumber
    );
    challenge.codeSentToTelegram = sent;
  }

  phoneOtpChallenges.set(challengeId, challenge);

  const maskedTarget = isPhoneInput
    ? `${normPhone.slice(0, 4)}****${normPhone.slice(-2)}`
    : `@${cleanHandle}`;

  return {
    status: challenge.codeSentToTelegram ? 'sent' : 'needs_bot_start',
    otpToken,
    botUsername,
    deepLink,
    maskedTarget,
  };
}

export async function checkTelegramOtpDelivery(otpToken: string): Promise<{
  delivered: boolean;
  needsBotStart: boolean;
}> {
  pruneTelegramBotState();
  const parsed = verifyOtpToken(otpToken);
  if (!parsed.valid || !parsed.challengeId) {
    throw new Error('انتهت صلاحية جلسة التحقق.');
  }
  const challenge = phoneOtpChallenges.get(parsed.challengeId);
  if (!challenge) {
    throw new Error('انتهت صلاحية رمز التحقق، اطلب رمزاً جديداً.');
  }
  if (challenge.codeSentToTelegram) {
    return { delivered: true, needsBotStart: false };
  }

  await syncTelegramUpdates();
  const refreshed = phoneOtpChallenges.get(parsed.challengeId);
  if (refreshed?.verifiedUser && !refreshed.codeSentToTelegram) {
    const sent = await sendTelegramOtpReply(
      refreshed.verifiedUser.telegramId,
      refreshed.otpCode,
      true
    );
    refreshed.codeSentToTelegram = sent;
  }

  return {
    delivered: Boolean(refreshed?.codeSentToTelegram),
    needsBotStart: !refreshed?.codeSentToTelegram,
  };
}

export async function verifyTelegramFourDigitOtp(
  otpToken: string,
  codeInput: string
): Promise<{
  verified: boolean;
  user: TelegramVerifiedUser;
  sessionToken: string;
}> {
  pruneTelegramBotState();
  const parsed = verifyOtpToken(otpToken);
  if (!parsed.valid || !parsed.challengeId) {
    throw new Error('انتهت صلاحية التحقق، يرجى طلب كود جديد.');
  }

  const challenge = phoneOtpChallenges.get(parsed.challengeId);
  if (!challenge) {
    throw new Error('انتهت صلاحية الكود أو تم استخدامه مسبقاً.');
  }

  const cleanCode = String(codeInput || '').replace(/\s+/g, '');
  if (!/^\d{4}$/.test(cleanCode)) {
    throw new Error('يجب إدخال كود سري مكون من 4 أرقام.');
  }

  if (challenge.attempts >= 5) {
    phoneOtpChallenges.delete(parsed.challengeId);
    throw new Error('تم تجاوز عدد المحاولات المسموحة. اطلب كوداً جديداً.');
  }

  challenge.attempts += 1;

  if (!timingSafeCompare(cleanCode, challenge.otpCode)) {
    throw new Error('الكود السري غير صحيح، تأكد من الرسالة الواردة من البوت.');
  }

  if (!challenge.verifiedUser) {
    await syncTelegramUpdates();
  }

  if (!challenge.verifiedUser) {
    throw new Error('يرجى فتح البوت في تيليغرام والضغط على Start لتأكيد حسابك أولاً.');
  }

  const user = challenge.verifiedUser;
  // Consume challenge so OTP cannot be reused
  phoneOtpChallenges.delete(parsed.challengeId);
  // Only bind targetPhone after the 4-digit secret code from Telegram has been verified
  recordVerifiedTelegramUser(user, challenge.targetPhone);

  return {
    verified: true,
    user,
    sessionToken: createTelegramSessionToken(user.uid),
  };
}
