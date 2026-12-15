import React, { startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ExternalLink,
  Home,
  LayoutGrid,
  Menu,
  MessageCircle,
  Search,
  Shield,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import {
  AdBannerItem,
  AnalyticsStats,
  AppLanguage,
  AppNotification,
  AppSettings,
  AthleteItem,
  AuditLogEntry,
  CatalogBackupSnapshot,
  CategoryNode,
  CustomRoleTemplate,
  CustomSportConfig,
  EditorAccess,
  EditorPermission,
  ImportHistoryRecord,
  MainTab,
  MatchItem,
  MatchPrediction,
  NewsArticle,
  NewsComment,
  OddsApiDiscoveredSport,
  PredictionOutcome,
  PredictionOverGoals,
  PrivateUserProfile,
  PublicUserProfile,
  ShareTemplateConfig,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
} from './types/dzsport';
import {
  BASE_TRANSLATIONS,
  detectDeviceLanguageCode,
  getLocalizedText,
  resolveBaseLanguage,
  TranslationDict,
} from './i18n/translations';
import {
  filterValidSeasons,
  filterVisibleCategories,
  formatBanRemaining,
  getCategoryBreadcrumb,
  getTeamClubAliasIds,
  isUserCurrentlyBanned,
  normalizeArabicText,
} from './utils/standingsEngine';
import {
  CATALOG_SCHEMA_VERSION,
  INITIAL_ANALYTICS,
  INITIAL_ATHLETES,
  INITIAL_BANNERS,
  INITIAL_CATEGORIES,
  INITIAL_EDITORS,
  INITIAL_MATCHES,
  INITIAL_NEWS,
  INITIAL_NOTIFICATIONS,
  INITIAL_SETTINGS,
  INITIAL_SPORTS,
  INITIAL_TEAMS,
  reconcileAthletesWithV8,
  reconcileCategoriesWithV2,
  reconcileMatchesWithV5,
  reconcileSportsWithV2,
  reconcileTeamsWithV5,
} from './data/seedCatalog';
import { applyCuratedCoverageToCatalog } from './data/curatedCountryCatalog';
import { compactChangedMatches } from './utils/adminPerformanceHelpers';
import {
  authFetch,
  deleteSupabaseNewsComment,
  fetchSupabaseNewsComments,
  formatSupabaseAuthError,
  getActiveSupabaseConfig,
  insertSupabaseNewsComment,
  normalizeSupabaseConfig,
  onSupabaseAuthChanged,
  refreshSupabaseAuthUser,
  resendSupabaseVerification,
  saveActiveSupabaseConfig,
  sendSupabasePasswordReset,
  signInWithSupabaseEmail,
  signInWithSupabaseGoogle,
  signOutSupabaseAuth,
  signUpWithSupabaseEmail,
  SupabaseAuthUser,
  SupabaseConfig,
  syncSupabaseRuntimeConfigToServer,
  testSupabaseConnection,
  updateSupabaseNewsComment,
  updateSupabaseUserPassword,
} from './lib/supabase';
import {
  deleteSupabaseAuditLogsByIds,
  deleteSupabaseCustomRole,
  deleteSupabaseEditor,
  deleteSupabaseNewsArticle,
  deleteSupabaseNotification,
  deleteSupabasePrediction,
  deleteSupabaseSnapshot,
  deleteSupabaseUserAccountRows,
  fetchSupabaseAnalyticsAndInstalls,
  fetchSupabaseAuditLogs,
  fetchSupabaseCustomRoles,
  fetchSupabaseEditorByUidOrEmail,
  fetchSupabaseEditors,
  fetchSupabaseNewsArticles,
  fetchSupabaseNotifications,
  fetchSupabasePrivateUser,
  fetchSupabasePublicUser,
  fetchSupabasePublicUsers,
  fetchSupabaseSnapshots,
  fetchSupabaseStoreDocs,
  fetchSupabaseUserPredictions,
  insertSupabaseAuditLog,
  insertSupabaseNotification,
  patchSupabaseNewsArticle,
  patchSupabasePublicUser,
  recordSupabaseAnalyticsEvent,
  recordSupabaseAppInstall,
  setSupabaseNewsLike,
  subscribeSupabaseLiveUpdates,
  upsertSupabaseCustomRole,
  upsertSupabaseEditor,
  upsertSupabaseNewsArticle,
  upsertSupabasePrediction,
  upsertSupabasePrivateUser,
  upsertSupabasePublicUser,
  upsertSupabaseSnapshot,
  upsertSupabaseStoreDoc,
} from './lib/supabaseStore';
import { NewsView } from './components/NewsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { lazyWithRetry, preloadLazyModule } from './utils/lazyWithRetry';
import {
  isCatalogItemVisibleToUser,
  reconcileActorCatalogWrite,
} from './utils/reviewQueueHelpers';
const loadMatchesView = () =>
  import('./components/MatchesView').then((m) => ({ default: m.MatchesView }));
const loadStandingsView = () =>
  import('./components/StandingsView').then((m) => ({ default: m.StandingsView }));
const loadFavoritesView = () =>
  import('./components/FavoritesView').then((m) => ({ default: m.FavoritesView }));
const loadAdminPanel = () =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }));

const MatchesView = lazyWithRetry(loadMatchesView, 'MatchesView');
const StandingsView = lazyWithRetry(loadStandingsView, 'StandingsView');
const FavoritesView = lazyWithRetry(loadFavoritesView, 'FavoritesView');
const MemoNewsView = React.memo(NewsView);
const MemoMatchesView = React.memo(MatchesView);
const MemoStandingsView = React.memo(StandingsView);
const MemoFavoritesView = React.memo(FavoritesView);
const MatchDetailsModal = lazyWithRetry(
  () => import('./components/MatchDetailsModal').then((m) => ({ default: m.MatchDetailsModal })),
  'MatchDetailsModal'
);
const AuthAndProfileDrawer = lazyWithRetry(
  () => import('./components/AuthAndProfileDrawer').then((m) => ({ default: m.AuthAndProfileDrawer })),
  'AuthAndProfileDrawer'
);
const AdminPanel = lazyWithRetry(loadAdminPanel, 'AdminPanel');
const ShareCardModal = lazyWithRetry(
  () => import('./components/ShareCardModal').then((m) => ({ default: m.ShareCardModal })),
  'ShareCardModal'
);
const StandingsImageDesignerModal = lazyWithRetry(
  () =>
    import('./components/StandingsImageDesignerModal').then((m) => ({
      default: m.StandingsImageDesignerModal,
    })),
  'StandingsImageDesignerModal'
);
const MatchesImageDesignerModal = lazyWithRetry(
  () =>
    import('./components/MatchesImageDesignerModal').then((m) => ({
      default: m.MatchesImageDesignerModal,
    })),
  'MatchesImageDesignerModal'
);
const SupportersChatModal = lazyWithRetry(
  () => import('./components/SupportersChatModal').then((m) => ({ default: m.SupportersChatModal })),
  'SupportersChatModal'
);
const LirfLiveCalendarModal = lazyWithRetry(
  () => import('./components/LirfLiveCalendarModal').then((m) => ({ default: m.LirfLiveCalendarModal })),
  'LirfLiveCalendarModal'
);
import { FootballDataSyncRuntimeState } from './components/FootballDataSyncPanel';
import { OddsApiSyncRuntimeState } from './components/OddsApiSyncPanel';
import { LirfSyncRuntimeState, LirfSyncTriggerOptions } from './components/LirfSyncPanel';
import {
  MultiProviderSyncRuntimeState,
  MultiProviderSyncTriggerOptions,
} from './components/UnifiedProviderSyncPanel';
import {
  compactAndClassifyCatalog,
  compactMatchItem,
  compactOddsSyncConfigForStorage,
} from './utils/catalogOptimizer';
import {
  compactCategoryForCloud,
  compactMatchForCloud,
  compactTeamForCloud,
  prepareCatalogForCloudStorage,
} from './utils/catalogSerializer';
import {
  FootballDataCompetitionDto,
  FootballDataMatchDto,
  FootballDataTeamDto,
  mergeFootballDataIntoCatalog,
} from './utils/footballDataMerge';
import {
  LirfSyncPayload,
  mergeLirfIntoCatalog,
} from './utils/lirfMerge';
import {
  ExtractedPostPayload,
  mergeMultiProviderIntoCatalog,
  MultiProviderSyncPayload,
} from './utils/multiProviderMerge';
import {
  applyOddsApiTournamentVisibility,
  evaluateOddsScheduleDue,
  IncomingOddsMatchDto,
  IncomingOddsStandingDto,
  IncomingOddsTeamDto,
  matchOddsSportToExistingNode,
  mergeOddsApiMatchesIntoCatalog,
} from './utils/oddsApiMerge';
import { ensureDiscoveredSportsInConfig } from './utils/sportHierarchy';
import { ShareCardPayload } from './utils/shareImageGenerator';
import {
  detectInstallEnvironment,
  getOrCreateInstallDeviceId,
  MobileWebInstallStrip,
  OfflineIndicator,
} from './components/PWAInstallButton';
import { TeamLogo } from './components/TeamLogo';
import { TeamCountryFlag } from './components/TeamCountryFlag';
const TeamDetailsModal = lazyWithRetry(
  () => import('./components/TeamDetailsModal').then((m) => ({ default: m.TeamDetailsModal })),
  'TeamDetailsModal'
);
import { BrandHeaderLogo } from './components/BrandHeaderLogo';
import { AdBannerStrip } from './components/AdBannerStrip';
import { safeExternalHref } from './utils/urlSafety';
import {
  buildPredictionDocId,
  buildPredictionLeaderboard,
  evaluateMatchPrediction,
  isMatchPredictionOpen,
  isNoGoalsPredictionSport,
} from './utils/predictionsEngine';
import { scanContentForLinksAndAds } from './utils/chatModerationClient';
import {
  buildImmediatePrivateProfile,
  buildImmediatePublicProfile,
  PendingSignupProfile,
} from './utils/authProfileHelpers';
import {
  collectSnapshotIdsToDelete,
  pruneSnapshotsKeepLatest,
} from './utils/snapshotRetention';

function editorHasPermission(
  editor: EditorAccess | null | undefined,
  perm: EditorPermission
): boolean {
  if (!editor?.active) return false;
  if (editor.permission === perm) return true;
  if (editor.permission === 'both' && (perm === 'news' || perm === 'results')) return true;
  if (Array.isArray(editor.permissions)) {
    return (
      (editor.permissions.includes('both') && (perm === 'news' || perm === 'results')) ||
      editor.permissions.includes(perm)
    );
  }
  return false;
}

function generateRegistrationNumber(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const num = ((h >>> 0) % 900000) + 100000;
  return `DZ-${num}`;
}

const DEFAULT_CUSTOM_ROLES: CustomRoleTemplate[] = [
  {
    id: 'role-news-mod',
    nameAr: 'محرر أخبار وإشراف',
    nameLatin: 'News & Moderation Editor',
    descriptionAr: 'نشر الأخبار، إدارة التعليقات، وحظر المخالفين',
    permissions: ['news', 'moderation'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-match-ops',
    nameAr: 'منسق المباريات والترتيب',
    nameLatin: 'Matches & Standings Ops',
    descriptionAr: 'تحديث النتائج، جداول الترتيب، الأقسام والفرق',
    permissions: ['results', 'standings', 'competitions'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'role-data-ai',
    nameAr: 'مسؤول الاستيراد والذكاء',
    nameLatin: 'Data Import & AI Lead',
    descriptionAr: 'استيراد الجداول والملفات، استخدام AI، والنسخ الاحتياطي',
    permissions: ['import', 'export', 'ai_use', 'backups', 'results'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const ADMIN_EMAIL = 'kharroubisidahmed@gmail.com';
const STORAGE_PREFIX = 'dzsport_v1_';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (
      typeof fallback === 'object' &&
      fallback !== null &&
      !Array.isArray(fallback) &&
      (typeof parsed !== 'object' || Array.isArray(parsed))
    ) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

const LOCAL_ARRAY_CAPS: Record<string, number> = {
  notifications: 40,
  auditLogs: 50,
  importHistory: 20,
  publicUsers: 60,
  predictions: 100,
  articles: 40,
  matches: 600,
};

const EVICTABLE_HEAVY_LOCAL_KEYS = [
  'snapshots',
  'matches',
  'teams',
  'categories',
  'articles',
  'publicUsers',
  'auditLogs',
  'importHistory',
];

function saveLocal<T>(key: string, value: T): void {
  // Never store multi-megabyte full-catalog snapshots in 5 MB localStorage
  if (key === 'snapshots') {
    try {
      localStorage.removeItem(`${STORAGE_PREFIX}snapshots`);
    } catch {
      // Ignore storage access errors
    }
    return;
  }

  try {
    let payload: unknown = value;
    if (key === 'categories' && Array.isArray(value)) {
      payload = (value as CategoryNode[]).map(compactCategoryForCloud);
    } else if (key === 'teams' && Array.isArray(value)) {
      payload = (value as Team[]).map(compactTeamForCloud);
    }
    if (key === 'matches' && Array.isArray(payload)) {
      const cap = LOCAL_ARRAY_CAPS.matches || 600;
      const arr = payload as MatchItem[];
      const ordered =
        arr.length > cap
          ? [
              ...arr.filter(
                (m) =>
                  m.is_custom_edited ||
                  m.dataPriorityPolicy === 'admin_override' ||
                  (!m.id.startsWith('seed-fabb-') &&
                    !m.id.startsWith('seed-reg-') &&
                    !m.id.startsWith('seed-bhv-'))
              ),
              ...arr.filter(
                (m) =>
                  !m.is_custom_edited &&
                  m.dataPriorityPolicy !== 'admin_override' &&
                  (m.id.startsWith('seed-fabb-') ||
                    m.id.startsWith('seed-reg-') ||
                    m.id.startsWith('seed-bhv-'))
              ),
            ].slice(0, cap)
          : arr;
      payload = ordered.map(compactMatchForCloud);
    } else {
      const cap = LOCAL_ARRAY_CAPS[key];
      if (cap && Array.isArray(payload) && payload.length > cap) {
        payload = payload.slice(0, cap);
      }
    }
    const serialized = JSON.stringify(payload);
    // Keep any single key well under 900k chars so browser WebStorage & Firestore stay healthy
    if (serialized.length > 900_000) return;

    try {
      localStorage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
    } catch {
      // On QuotaExceededError, evict lowest-priority bulky caches and retry once for non-heavy keys
      for (const heavyKey of EVICTABLE_HEAVY_LOCAL_KEYS) {
        if (heavyKey !== key) {
          localStorage.removeItem(`${STORAGE_PREFIX}${heavyKey}`);
        }
      }
      if (!EVICTABLE_HEAVY_LOCAL_KEYS.includes(key)) {
        localStorage.setItem(`${STORAGE_PREFIX}${key}`, serialized);
      }
    }
  } catch {
    // Ignore storage quota issues gracefully
  }
}

const PENDING_LOCAL_SAVES = new Map<string, unknown>();
let pendingLocalTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSliceTimer: ReturnType<typeof setTimeout> | null = null;

function flushNextPendingLocalSaveSlice(): void {
  pendingSliceTimer = null;
  const nextEntry = PENDING_LOCAL_SAVES.entries().next().value as [string, unknown] | undefined;
  if (!nextEntry) return;
  const [k, v] = nextEntry;
  PENDING_LOCAL_SAVES.delete(k);
  saveLocal(k, v);
  if (PENDING_LOCAL_SAVES.size > 0) {
    pendingSliceTimer = setTimeout(flushNextPendingLocalSaveSlice, 24);
  }
}

function flushScheduledLocalSaves(): void {
  if (pendingLocalTimer) {
    clearTimeout(pendingLocalTimer);
    pendingLocalTimer = null;
  }
  if (pendingSliceTimer) {
    clearTimeout(pendingSliceTimer);
    pendingSliceTimer = null;
  }
  if (PENDING_LOCAL_SAVES.size === 0) return;
  flushNextPendingLocalSaveSlice();
}

function scheduleSaveLocal<T>(key: string, value: T, delayMs = 950): void {
  PENDING_LOCAL_SAVES.set(key, value);
  if (pendingLocalTimer) clearTimeout(pendingLocalTimer);
  pendingLocalTimer = setTimeout(() => {
    flushScheduledLocalSaves();
  }, delayMs);
}

function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function sanitizePublicUsers(list: PublicUserProfile[]): PublicUserProfile[] {
  const byUid = new Map<string, PublicUserProfile>();
  for (const u of list) {
    if (!u || typeof u.uid !== 'string' || !u.uid.trim()) continue;
    const cleanUsername = String(u.username || '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    if (u.uid === 'tg_987654321' || cleanUsername === 'karim_dz') continue;
    const prev = byUid.get(u.uid);
    if (!prev || (u.updatedAt && (!prev.updatedAt || u.updatedAt > prev.updatedAt))) {
      byUid.set(u.uid, u);
    }
  }
  return Array.from(byUid.values());
}

function mergePublicUsersLists(
  incoming: PublicUserProfile[],
  prev: PublicUserProfile[]
): PublicUserProfile[] {
  const byUid = new Map<string, PublicUserProfile>();
  for (const u of prev) {
    if (u && typeof u.uid === 'string' && u.uid.trim()) {
      byUid.set(u.uid, u);
    }
  }
  for (const u of incoming) {
    if (!u || typeof u.uid !== 'string' || !u.uid.trim()) continue;
    const existing = byUid.get(u.uid);
    if (!existing) {
      byUid.set(u.uid, u);
    } else {
      byUid.set(u.uid, {
        ...existing,
        ...u,
        updatedAt:
          u.updatedAt && (!existing.updatedAt || u.updatedAt >= existing.updatedAt)
            ? u.updatedAt
            : existing.updatedAt,
      });
    }
  }
  return sanitizePublicUsers(Array.from(byUid.values()));
}

const TabPanelFallback: React.FC<{ isArabic: boolean }> = ({ isArabic }) => (
  <div className="space-y-3 py-2 animate-pulse" aria-busy="true">
    <div className="dz-card p-4 space-y-3">
      <div className="h-5 w-40 rounded-lg bg-slate-200 dark:bg-emerald-900/50" />
      <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-emerald-950/60" />
    </div>
    <div className="dz-card p-4 space-y-2.5">
      <div className="h-4 w-3/4 rounded-lg bg-slate-200 dark:bg-emerald-900/50" />
      <div className="h-4 w-1/2 rounded-lg bg-slate-100 dark:bg-emerald-950/60" />
      <p className="pt-1 text-xs font-semibold text-slate-400 dark:text-emerald-300/70">
        {isArabic ? 'جاري تجهيز القسم...' : 'Loading section...'}
      </p>
    </div>
  </div>
);

const AdminWorkspaceFallback: React.FC<{
  isArabic: boolean;
  onCancel: () => void;
  onRetry: () => void;
}> = ({ isArabic, onCancel, onRetry }) => {
  const [slowNetwork, setSlowNetwork] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlowNetwork(true), 3500);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#04140D] text-emerald-50">
      <div className="max-w-sm w-full rounded-2xl border border-[#D4AF37]/40 bg-[#072116] p-6 text-center space-y-4 shadow-2xl">
        <div className="mx-auto h-11 w-11 rounded-full border-2 border-[#D4AF37]/30 border-t-[#F4D06F] animate-spin" />
        <div className="space-y-1.5">
          <p className="font-display text-base font-bold text-[#F4D06F]">
            {isArabic ? 'جاري فتح لوحة الإدارة...' : 'Loading Admin Panel...'}
          </p>
          <p className="text-xs text-emerald-100/75 leading-relaxed">
            {slowNetwork
              ? isArabic
                ? 'الاتصال بطيء نسبياً، يمكنك الانتظار أو إعادة المحاولة أو العودة للتطبيق.'
                : 'Connection is slow. You can keep waiting, retry, or return to the app.'
              : isArabic
              ? 'يتم الآن تحميل وحدات الإدارة والأدوات الاحترافية...'
              : 'Loading admin modules and workspace tools...'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors"
          >
            {isArabic ? 'العودة للتطبيق' : 'Back to App'}
          </button>
          {slowNetwork && (
            <>
              <button
                type="button"
                onClick={onRetry}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#066839] hover:bg-[#088047] border border-[#D4AF37] text-xs font-bold text-white transition-colors"
              >
                {isArabic ? 'إعادة المحاولة' : 'Retry'}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-[#D4AF37]/50 text-xs font-semibold text-[#F4D06F] transition-colors"
              >
                {isArabic ? 'تحديث الصفحة' : 'Reload Page'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default function App() {
  // Fast session-aware splash screen (skips on repeat opens within session, tap anywhere to dismiss)
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('dzsport_splash_seen') !== '1';
    } catch {
      return true;
    }
  });
  const [splashFading, setSplashFading] = useState(false);

  // Navigation & UI Preferences (supports PWA ?tab= shortcuts)
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (
        tabParam === 'home' ||
        tabParam === 'matches' ||
        tabParam === 'standings' ||
        tabParam === 'favorites'
      ) {
        return tabParam;
      }
    } catch {
      // Ignore invalid URL context
    }
    return 'home';
  });
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminPanelAttempt, setAdminPanelAttempt] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  useEffect(() => {
    if (drawerOpen) setDrawerMounted(true);
  }, [drawerOpen]);
  const [chatOpen, setChatOpen] = useState(false);
  const [shareCardPayload, setShareCardPayload] = useState<ShareCardPayload | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [headerSearchOpen, setHeaderSearchOpen] = useState(false);
  const [headerSelectedTeamContext, setHeaderSelectedTeamContext] = useState<{
    team: Team;
    nodeId?: string;
    season?: string;
  } | null>(null);
  const headerSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => loadLocal('dark', false));
  const [langPref, setLangPref] = useState<AppLanguage>(() => loadLocal('lang', 'auto'));
  const [autoDict, setAutoDict] = useState<TranslationDict | null>(null);

  // Resolved language & translation dictionary
  const resolvedLang = useMemo(() => resolveBaseLanguage(langPref), [langPref]);
  const deviceCode = useMemo(() => detectDeviceLanguageCode(), []);
  const t: TranslationDict = useMemo(() => {
    if (langPref === 'auto' && autoDict && !['ar', 'en', 'fr', 'es'].includes(deviceCode)) {
      return autoDict;
    }
    return BASE_TRANSLATIONS[resolvedLang];
  }, [langPref, autoDict, deviceCode, resolvedLang]);

  // Core Sports & App Data (instant localStorage boot + cross-country auto-repair + Firestore sync)
  const initialCatalogBootRef = useRef<{
    categories: CategoryNode[];
    teams: Team[];
    matches: MatchItem[];
    adjustments: StandingManualAdjustment[];
    topScorers: TopScorerItem[];
  } | null>(null);
  if (!initialCatalogBootRef.current) {
    const bootVer = loadLocal<number>('catalogVersion', 1);
    const bootSettings = loadLocal('settings', INITIAL_SETTINGS);
    const bootCats = reconcileCategoriesWithV2(
      loadLocal('categories', INITIAL_CATEGORIES),
      bootVer,
      bootSettings
    );
    const bootTeamsRaw = reconcileTeamsWithV5(loadLocal('teams', INITIAL_TEAMS), bootVer);
    const bootMatchesRaw = reconcileMatchesWithV5(loadLocal('matches', INITIAL_MATCHES), bootVer);
    const bootAdjRaw =
      bootVer < CATALOG_SCHEMA_VERSION ? [] : loadLocal<StandingManualAdjustment[]>('adjustments', []);
    const bootScorersRaw =
      bootVer < CATALOG_SCHEMA_VERSION ? [] : loadLocal<TopScorerItem[]>('topScorers', []);
    const bootRepaired = compactAndClassifyCatalog({
      categories: bootCats,
      teams: bootTeamsRaw,
      matches: bootMatchesRaw,
      adjustments: bootAdjRaw,
      topScorers: bootScorersRaw,
      settings: bootSettings,
    });
    const bootCurated = applyCuratedCoverageToCatalog({
      categories: bootRepaired.categories,
      teams: bootRepaired.teams,
      adjustments: bootRepaired.adjustments,
      matches: bootRepaired.matches,
      topScorers: bootRepaired.topScorers,
      settings: bootSettings,
      pruneNonCuratedFootballCountries: true,
    });
    initialCatalogBootRef.current = {
      categories: bootCurated.categories,
      teams: bootCurated.teams,
      matches: bootCurated.matches,
      adjustments: bootCurated.adjustments,
      topScorers: bootCurated.topScorers,
    };
  }

  const [sports, setSports] = useState<CustomSportConfig[]>(() =>
    ensureDiscoveredSportsInConfig(
      reconcileSportsWithV2(loadLocal('sports', INITIAL_SPORTS)),
      initialCatalogBootRef.current!.categories
    )
  );
  const [categories, setCategories] = useState<CategoryNode[]>(
    () => initialCatalogBootRef.current!.categories
  );
  const [teams, setTeams] = useState<Team[]>(() => initialCatalogBootRef.current!.teams);
  const [matches, setMatches] = useState<MatchItem[]>(() => initialCatalogBootRef.current!.matches);
  const [athletes, setAthletes] = useState<AthleteItem[]>(() =>
    reconcileAthletesWithV8(
      loadLocal('athletes', INITIAL_ATHLETES),
      loadLocal<number>('catalogVersion', 1)
    )
  );
  const [adjustments, setAdjustments] = useState<StandingManualAdjustment[]>(
    () => initialCatalogBootRef.current!.adjustments
  );
  const [topScorers, setTopScorers] = useState<TopScorerItem[]>(
    () => initialCatalogBootRef.current!.topScorers
  );
  const [articles, setArticles] = useState<NewsArticle[]>(() =>
    loadLocal('articles', INITIAL_NEWS)
  );
  const [commentsByArticle, setCommentsByArticle] = useState<Record<string, NewsComment[]>>(() =>
    loadLocal('comments', {})
  );
  const [likedIds, setLikedIds] = useState<string[]>(() => loadLocal('likedIds', []));
  const [banners, setBanners] = useState<AdBannerItem[]>(() =>
    loadLocal('banners', INITIAL_BANNERS)
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    const loaded = loadLocal('notifications', INITIAL_NOTIFICATIONS);
    if (loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION) {
      return loaded.filter((n) => n.id !== 'notif-1');
    }
    return loaded;
  });
  const [editors, setEditors] = useState<EditorAccess[]>(() =>
    loadLocal('editors', INITIAL_EDITORS)
  );
  const [customRoles, setCustomRoles] = useState<CustomRoleTemplate[]>(() =>
    loadLocal('customRoles', DEFAULT_CUSTOM_ROLES)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    loadLocal('auditLogs', [])
  );
  const [snapshots, setSnapshots] = useState<CatalogBackupSnapshot[]>([]);
  const [importHistory, setImportHistory] = useState<ImportHistoryRecord[]>(() =>
    loadLocal('importHistory', [])
  );
  const [settings, setSettings] = useState<AppSettings>(() => {
    const loaded = loadLocal('settings', INITIAL_SETTINGS);
    const normalizedProvider = loaded.activeAiProvider === 'grok' ? 'grok' : 'gemini';
    return {
      ...loaded,
      activeAiProvider: normalizedProvider,
      ...(Array.isArray(loaded.customSeasons)
        ? { customSeasons: filterValidSeasons(loaded.customSeasons) }
        : {}),
    };
  });
  const [analytics, setAnalytics] = useState<AnalyticsStats>(() => {
    if (loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION) {
      return INITIAL_ANALYTICS;
    }
    const loaded = loadLocal('analytics', INITIAL_ANALYTICS);
    // Wipe legacy hardcoded seed metrics if still sitting in localStorage
    if (
      loaded.totalGuestVisits >= 1240 &&
      loaded.byCountry &&
      'الجزائر / Algeria' in loaded.byCountry
    ) {
      return INITIAL_ANALYTICS;
    }
    return loaded;
  });

  // Users & Auth (Supabase Auth + Optional Telegram)
  const [supabaseUser, setSupabaseUser] = useState<SupabaseAuthUser | null>(null);
  const lastPendingEmailRef = useRef<string>('');
  const [telegramUser, setTelegramUser] = useState<PublicUserProfile | null>(() =>
    loadLocal<PublicUserProfile | null>('telegramUser', null)
  );
  const [currentUser, setCurrentUser] = useState<PublicUserProfile | null>(() =>
    loadLocal<PublicUserProfile | null>('telegramUser', null)
  );
  const [privateUser, setPrivateUser] = useState<PrivateUserProfile | null>(null);
  const [publicUsers, setPublicUsers] = useState<PublicUserProfile[]>(() =>
    sanitizePublicUsers(loadLocal('publicUsers', []))
  );
  const [guestFavorites, setGuestFavorites] = useState<string[]>(() =>
    loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION
      ? []
      : loadLocal('guestFavorites', [])
  );
  const [guestPrimaryTeamId, setGuestPrimaryTeamId] = useState<string>(() =>
    loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION
      ? ''
      : loadLocal('guestPrimaryTeamId', '')
  );
  const [guestFavoriteNodes, setGuestFavoriteNodes] = useState<string[]>(() =>
    loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION
      ? []
      : loadLocal('guestFavoriteNodes', [])
  );
  const [guestFavoriteAthletes, setGuestFavoriteAthletes] = useState<string[]>(() =>
    loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION
      ? []
      : loadLocal('guestFavoriteAthletes', [])
  );
  const [predictions, setPredictions] = useState<MatchPrediction[]>(() =>
    loadLocal<number>('catalogVersion', 1) < CATALOG_SCHEMA_VERSION
      ? []
      : loadLocal('predictions', [])
  );
  const [predictionsEnabled, setPredictionsEnabled] = useState<boolean>(() =>
    loadLocal('predictionsEnabled', false)
  );
  const [predictionsManuallyOff, setPredictionsManuallyOff] = useState<boolean>(() =>
    loadLocal('predictionsManuallyOff', false)
  );
  const [favoriteGoalAlerts, setFavoriteGoalAlerts] = useState<boolean>(() =>
    loadLocal('favoriteGoalAlerts', true)
  );
  const [favoritesSelectedMatch, setFavoritesSelectedMatch] = useState<MatchItem | null>(null);
  const [activeEditor, setActiveEditor] = useState<EditorAccess | null>(null);
  const [footballDataSyncState, setFootballDataSyncState] = useState<FootballDataSyncRuntimeState>({
    busy: false,
    progressText: '',
    errorText: '',
    nextAutoSyncAt: null,
    serverConfigured: null,
  });
  const [oddsApiSyncState, setOddsApiSyncState] = useState<OddsApiSyncRuntimeState>({
    busySports: false,
    busyScores: false,
    progressText: '',
    errorText: '',
    nextAutoSyncAt: null,
    serverConfigured: null,
  });
  const [lirfSyncState, setLirfSyncState] = useState<LirfSyncRuntimeState>({
    busy: false,
    progressText: '',
    errorText: '',
    nextAutoSyncAt: null,
  });
  const [multiProviderSyncState, setMultiProviderSyncState] =
    useState<MultiProviderSyncRuntimeState>({
      busy: false,
      progressText: '',
      errorText: '',
      nextAutoSyncAt: null,
    });
  const [lirfCalendarModalState, setLirfCalendarModalState] = useState<{
    open: boolean;
    branchId?: string;
  }>({ open: false });

  const sbConfig = useMemo<SupabaseConfig | null>(
    () =>
      getActiveSupabaseConfig({
        supabaseUrl: settings.supabaseUrl,
        supabaseAnonKey: settings.supabaseAnonKey,
      }),
    [settings.supabaseUrl, settings.supabaseAnonKey]
  );
  const sbConfigKey = sbConfig ? `${sbConfig.url}|${sbConfig.anonKey}` : '';
  const sbConfigRef = useRef<SupabaseConfig | null>(sbConfig);
  sbConfigRef.current = sbConfig;

  const sessionStartRef = useRef<number>(Date.now());
  const supabaseReadyRef = useRef<boolean>(false);
  const remoteCatalogVersionRef = useRef<number | null>(null);
  const analyticsSentRef = useRef<boolean>(false);
  const localWriteAtRef = useRef<Record<string, number>>({});
  const initialCatalogSyncedRef = useRef<boolean>(false);
  const didBackfillStructuralCatalogRef = useRef<boolean>(false);
  const lastRemoteCatalogSigRef = useRef<string>('');
  const resolvedLangRef = useRef(resolvedLang);
  const canWriteResultsRef = useRef(false);
  const footballDataLockRef = useRef(false);
  const oddsApiLockRef = useRef(false);
  const lirfLockRef = useRef(false);
  const multiProviderLockRef = useRef(false);
  const sportsRef = useRef(sports);
  const categoriesRef = useRef(categories);
  const teamsRef = useRef(teams);
  const matchesRef = useRef(matches);
  const athletesRef = useRef(athletes);
  const adjustmentsRef = useRef(adjustments);
  const topScorersRef = useRef(topScorers);
  const settingsRef = useRef(settings);
  const articlesRef = useRef(articles);
  const notificationsRef = useRef(notifications);
  const bannersRef = useRef(banners);
  const favoriteGoalAlertsRef = useRef(favoriteGoalAlerts);
  const favoriteTeamIdsRef = useRef<string[]>([]);
  const notifiedGoalKeysRef = useRef<Set<string>>(new Set());
  const syncInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const catalogFlushTimerRef = useRef<number | null>(null);
  const catalogDirtyRef = useRef(false);
  const publicUsersRef = useRef(publicUsers);
  const [supabaseReadyTick, setSupabaseReadyTick] = useState(0);
  const [authRefreshTick, setAuthRefreshTick] = useState(0);

  resolvedLangRef.current = resolvedLang;
  sportsRef.current = sports;
  categoriesRef.current = categories;
  teamsRef.current = teams;
  matchesRef.current = matches;
  athletesRef.current = athletes;
  adjustmentsRef.current = adjustments;
  topScorersRef.current = topScorers;
  settingsRef.current = settings;
  articlesRef.current = articles;
  notificationsRef.current = notifications;
  bannersRef.current = banners;
  favoriteGoalAlertsRef.current = favoriteGoalAlerts;
  publicUsersRef.current = publicUsers;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Brief splash entrance on first visit in session (~0.95s, tap anywhere to dismiss immediately)
  useEffect(() => {
    if (!showSplash) return;
    try {
      sessionStorage.setItem('dzsport_splash_seen', '1');
    } catch {
      // Ignore storage access restrictions
    }
    const fadeTimer = window.setTimeout(() => setSplashFading(true), 650);
    const hideTimer = window.setTimeout(() => setShowSplash(false), 950);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [showSplash]);

  // Sync HTML dir, lang, and dark mode
  useEffect(() => {
    const html = document.documentElement;
    const effectiveDir =
      langPref === 'auto' && !['ar', 'en', 'fr', 'es'].includes(deviceCode)
        ? 'ltr'
        : resolvedLang === 'ar'
          ? 'rtl'
          : 'ltr';
    html.dir = effectiveDir;
    html.lang = langPref === 'auto' ? deviceCode : resolvedLang;
    if (isDark) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    saveLocal('dark', isDark);
    saveLocal('lang', langPref);
  }, [isDark, langPref, resolvedLang, deviceCode]);

  // Auto-translate UI dictionary via backend Gemini route if device language is outside AR/EN/FR/ES
  useEffect(() => {
    if (langPref !== 'auto') return;
    if (['ar', 'en', 'fr', 'es'].includes(deviceCode)) return;

    const cached = loadLocal<TranslationDict | null>(`tx_${deviceCode}`, null);
    if (cached) {
      setAutoDict(cached);
      return;
    }

    let cancelled = false;
    fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetLanguage: deviceCode,
        dictionary: BASE_TRANSLATIONS.en,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.translations) {
          const merged = { ...BASE_TRANSLATIONS.en, ...data.translations };
          setAutoDict(merged);
          saveLocal(`tx_${deviceCode}`, merged);
        }
      })
      .catch(() => {
        // Fallback smoothly to English
      });

    return () => {
      cancelled = true;
    };
  }, [langPref, deviceCode]);

  // Admin & Editor privileges (strictly activated when currentUser matches verified Supabase Admin/Editor account)
  const isVerifiedSupabaseAdmin = Boolean(
    authRefreshTick >= 0 &&
      currentUser &&
      supabaseUser &&
      currentUser.uid === supabaseUser.uid &&
      supabaseUser.emailVerified &&
      supabaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
  const isAdminMode = isVerifiedSupabaseAdmin;

  const canWriteResultsToSupabase = Boolean(
    currentUser &&
      supabaseUser &&
      currentUser.uid === supabaseUser.uid &&
      supabaseUser.emailVerified &&
      (supabaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
        editorHasPermission(activeEditor, 'results') ||
        editorHasPermission(activeEditor, 'standings') ||
        editorHasPermission(activeEditor, 'competitions') ||
        editorHasPermission(activeEditor, 'sponsors') ||
        editorHasPermission(activeEditor, 'import') ||
        editorHasPermission(activeEditor, 'backups') ||
        editorHasPermission(activeEditor, 'settings'))
  );
  const canWriteNewsToSupabase = Boolean(
    currentUser &&
      supabaseUser &&
      currentUser.uid === supabaseUser.uid &&
      supabaseUser.emailVerified &&
      (supabaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
        editorHasPermission(activeEditor, 'news') ||
        editorHasPermission(activeEditor, 'moderation'))
  );
  canWriteResultsRef.current = canWriteResultsToSupabase;

  // Close admin panel automatically if privileges are revoked or user signs out
  useEffect(() => {
    if (!isAdminMode && !activeEditor && showAdminPanel) {
      setShowAdminPanel(false);
    }
  }, [isAdminMode, activeEditor, showAdminPanel]);

  // Politely pre-warm secondary view chunks during browser idle time on fast networks only
  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];
    const warmSecondaryViews = () => {
      if (cancelled) return;
      timers.push(window.setTimeout(() => !cancelled && preloadLazyModule(loadMatchesView), 300));
      timers.push(window.setTimeout(() => !cancelled && preloadLazyModule(loadStandingsView), 1600));
      timers.push(window.setTimeout(() => !cancelled && preloadLazyModule(loadFavoritesView), 3000));
    };
    const idleWin = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleWin.requestIdleCallback === 'function') {
      const idleId = idleWin.requestIdleCallback(warmSecondaryViews, { timeout: 2500 });
      return () => {
        cancelled = true;
        idleWin.cancelIdleCallback?.(idleId);
        timers.forEach((id) => window.clearTimeout(id));
      };
    }
    const timer = window.setTimeout(warmSecondaryViews, 1800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Silently warm AdminPanel module in the background for verified admins/editors on fast connections
  useEffect(() => {
    if (!isAdminMode && !activeEditor) return;
    const delay = drawerOpen ? 120 : 1200;
    const timer = window.setTimeout(() => {
      preloadLazyModule(loadAdminPanel);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isAdminMode, activeEditor, drawerOpen]);

  // Automatically resolve activeEditor if the signed-in verified user is an authorized editor
  useEffect(() => {
    if (
      !currentUser ||
      !supabaseUser ||
      currentUser.uid !== supabaseUser.uid ||
      !supabaseUser.emailVerified ||
      isVerifiedSupabaseAdmin
    ) {
      setActiveEditor(null);
      return;
    }
    const emailLower = supabaseUser.email?.toLowerCase() || '';
    const localMatch = editors.find(
      (ed) => ed.active && ed.email && ed.email.toLowerCase() === emailLower
    );
    if (localMatch) {
      setActiveEditor(localMatch);
      return;
    }
    const cfg = sbConfigRef.current;
    if (!cfg || !supabaseReadyRef.current) {
      setActiveEditor(null);
      return;
    }
    fetchSupabaseEditorByUidOrEmail(cfg, supabaseUser.uid, supabaseUser.email)
      .then((found) => {
        setActiveEditor(found && found.active ? found : null);
      })
      .catch(() => {
        setActiveEditor(null);
      });
  }, [currentUser, supabaseUser, isVerifiedSupabaseAdmin, editors, supabaseReadyTick]);

  const favoriteTeamIds = currentUser ? currentUser.favoriteTeamIds : guestFavorites;
  const favoriteNodeIds = currentUser?.favoriteNodeIds ?? guestFavoriteNodes;
  const favoriteAthleteIds = currentUser?.favoriteAthleteIds ?? guestFavoriteAthletes;
  favoriteTeamIdsRef.current = favoriteTeamIds;

  // Persist local caches asynchronously in debounced batches (skip initial mount pass to avoid boot JSON serialization lag)
  const didMountLocalSaveRef = useRef(false);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('sports', sports); }, [sports]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('categories', categories); }, [categories]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('teams', teams); }, [teams]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('matches', matches); }, [matches]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('athletes', athletes); }, [athletes]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('adjustments', adjustments); }, [adjustments]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('topScorers', topScorers); }, [topScorers]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('articles', articles); }, [articles]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('comments', commentsByArticle); }, [commentsByArticle]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('likedIds', likedIds); }, [likedIds]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('banners', banners); }, [banners]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('notifications', notifications); }, [notifications]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('editors', editors); }, [editors]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('customRoles', customRoles); }, [customRoles]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('auditLogs', auditLogs); }, [auditLogs]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('importHistory', importHistory); }, [importHistory]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('settings', settings); }, [settings]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('analytics', analytics); }, [analytics]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('publicUsers', publicUsers); }, [publicUsers]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('guestFavorites', guestFavorites); }, [guestFavorites]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('guestPrimaryTeamId', guestPrimaryTeamId); }, [guestPrimaryTeamId]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('guestFavoriteNodes', guestFavoriteNodes); }, [guestFavoriteNodes]);
  useEffect(
    () => { if (didMountLocalSaveRef.current) scheduleSaveLocal('guestFavoriteAthletes', guestFavoriteAthletes); },
    [guestFavoriteAthletes]
  );
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('predictions', predictions); }, [predictions]);
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('predictionsEnabled', predictionsEnabled); }, [predictionsEnabled]);
  useEffect(
    () => { if (didMountLocalSaveRef.current) scheduleSaveLocal('predictionsManuallyOff', predictionsManuallyOff); },
    [predictionsManuallyOff]
  );
  useEffect(() => { if (didMountLocalSaveRef.current) scheduleSaveLocal('favoriteGoalAlerts', favoriteGoalAlerts); }, [favoriteGoalAlerts]);
  useEffect(() => {
    didMountLocalSaveRef.current = true;
  }, []);
  useEffect(() => {
    const flushAll = () => {
      flushScheduledLocalSaves();
      if (catalogDirtyRef.current && catalogFlushTimerRef.current !== null) {
        window.clearTimeout(catalogFlushTimerRef.current);
        catalogFlushTimerRef.current = null;
        catalogDirtyRef.current = false;
        persistSportsDataDocRef.current('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: sportsRef.current,
          categories: categoriesRef.current,
          teams: teamsRef.current,
          matches: matchesRef.current,
          athletes: athletesRef.current,
          adjustments: adjustmentsRef.current,
          topScorers: topScorersRef.current,
        });
      }
    };
    const handleVis = () => {
      if (document.visibilityState === 'hidden') flushAll();
    };
    window.addEventListener('beforeunload', flushAll);
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      flushAll();
      window.removeEventListener('beforeunload', flushAll);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, []);
  useEffect(() => {
    const storedVer = loadLocal<number>('catalogVersion', 1);
    if (storedVer < CATALOG_SCHEMA_VERSION) {
      saveLocal('catalogVersion', CATALOG_SCHEMA_VERSION);
    }
  }, []);

  // Keep server-side moderation runtime dictionary in sync with Supabase settings
  useEffect(() => {
    if (!isVerifiedSupabaseAdmin || !supabaseUser?.emailVerified) return;
    const pol = settings.chatModerationPolicy;
    if (!pol) return;
    authFetch('/api/chat/moderation-policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...pol,
        exemptGroupIds: [],
      }),
    }).catch(() => {});
  }, [isVerifiedSupabaseAdmin, supabaseUser?.emailVerified, settings.chatModerationPolicy]);

  // Apply remote Supabase catalog payload cleanly on boot or Realtime update
  const applyRemoteCatalogPayload = useCallback(
    (payload: Record<string, unknown>, updatedIso: string, cancelledCheck?: () => boolean) => {
      if (!payload) return;
      const lastLocalWrite = localWriteAtRef.current.catalog || 0;
      if (canWriteResultsRef.current && Date.now() - lastLocalWrite < 3500) {
        return;
      }

      const remoteSig = `${updatedIso}|${payload.catalogVersion || 2}|${
        Array.isArray(payload.matches) ? payload.matches.length : 0
      }|${Array.isArray(payload.categories) ? payload.categories.length : 0}|${
        Array.isArray(payload.teams) ? payload.teams.length : 0
      }`;
      if (updatedIso && remoteSig === lastRemoteCatalogSigRef.current) {
        return;
      }
      lastRemoteCatalogSigRef.current = remoteSig;

      const remoteVersion = Number(payload.catalogVersion || 2);
      remoteCatalogVersionRef.current = remoteVersion;

      window.setTimeout(() => {
        if (cancelledCheck?.() || lastRemoteCatalogSigRef.current !== remoteSig) return;
        const nextCats = Array.isArray(payload.categories)
          ? reconcileCategoriesWithV2(
              payload.categories as CategoryNode[],
              remoteVersion,
              settingsRef.current
            )
          : categoriesRef.current;
        const baseSports = Array.isArray(payload.sports)
          ? reconcileSportsWithV2(payload.sports as CustomSportConfig[], remoteVersion)
          : sportsRef.current;
        const nextSports = ensureDiscoveredSportsInConfig(baseSports, nextCats);
        const nextTeamsRaw = Array.isArray(payload.teams)
          ? reconcileTeamsWithV5(payload.teams as Team[], remoteVersion)
          : teamsRef.current;
        const nextMatchesRaw = Array.isArray(payload.matches)
          ? reconcileMatchesWithV5(payload.matches as MatchItem[], remoteVersion)
          : matchesRef.current;
        const nextAdjRaw =
          remoteVersion < CATALOG_SCHEMA_VERSION
            ? []
            : Array.isArray(payload.adjustments)
            ? (payload.adjustments as StandingManualAdjustment[])
            : adjustmentsRef.current;
        const nextScorersRaw =
          remoteVersion < CATALOG_SCHEMA_VERSION
            ? []
            : Array.isArray(payload.topScorers)
            ? (payload.topScorers as TopScorerItem[])
            : topScorersRef.current;
        const repaired = compactAndClassifyCatalog({
          categories: nextCats,
          teams: nextTeamsRaw,
          matches: nextMatchesRaw,
          adjustments: nextAdjRaw,
          topScorers: nextScorersRaw,
          settings: settingsRef.current,
        });
        const curated = applyCuratedCoverageToCatalog({
          categories: repaired.categories,
          teams: repaired.teams,
          adjustments: repaired.adjustments,
          matches: repaired.matches,
          topScorers: repaired.topScorers,
          settings: settingsRef.current,
          pruneNonCuratedFootballCountries: true,
        });
        startTransition(() => {
          if (Array.isArray(payload.sports) || nextSports !== sportsRef.current) {
            setSports(nextSports);
          }
          if (
            Array.isArray(payload.categories) ||
            repaired.stats.mergedTeams > 0 ||
            curated.categories.length !== nextCats.length ||
            curated.addedCategories > 0 ||
            curated.updatedCategories > 0 ||
            curated.prunedNonCuratedCountries > 0
          ) {
            setCategories(curated.categories);
          }
          if (
            Array.isArray(payload.teams) ||
            (repaired.stats.splitConflictTeams || 0) > 0 ||
            curated.addedTeams > 0 ||
            curated.updatedTeams > 0 ||
            curated.prunedNonCuratedCountries > 0
          ) {
            setTeams(curated.teams);
          }
          if (
            Array.isArray(payload.matches) ||
            (repaired.stats.splitConflictTeams || 0) > 0 ||
            curated.matches.length !== repaired.matches.length ||
            curated.matches.some((m, i) => m.nodeId !== repaired.matches[i]?.nodeId)
          ) {
            setMatches(curated.matches);
          }
          if (Array.isArray(payload.athletes)) {
            setAthletes(reconcileAthletesWithV8(payload.athletes as AthleteItem[], remoteVersion));
          }
          if (remoteVersion < CATALOG_SCHEMA_VERSION) {
            setAdjustments(curated.addedAdjustments > 0 ? curated.adjustments : []);
            setTopScorers([]);
          } else {
            if (
              Array.isArray(payload.adjustments) ||
              repaired.stats.mergedTeams > 0 ||
              curated.addedAdjustments > 0
            ) {
              setAdjustments(curated.adjustments);
            }
            if (
              Array.isArray(payload.topScorers) ||
              repaired.stats.mergedTeams > 0 ||
              curated.topScorers.some((item, i) => item.nodeId !== repaired.topScorers[i]?.nodeId)
            ) {
              setTopScorers(curated.topScorers);
            }
          }
        });
        if (
          canWriteResultsRef.current &&
          !didBackfillStructuralCatalogRef.current &&
          (curated.addedCategories > 0 ||
            curated.updatedCategories > 0 ||
            curated.prunedNonCuratedCountries > 0)
        ) {
          didBackfillStructuralCatalogRef.current = true;
          saveCatalogToSupabaseRef.current({
            categories: curated.categories,
            teams: curated.teams,
            adjustments: curated.adjustments,
          });
        }
        try {
          localStorage.setItem('dzsport_last_sync_at', new Date().toISOString());
        } catch {
          // Ignore storage quota warning
        }
        if (initialCatalogSyncedRef.current && !canWriteResultsRef.current) {
          showToast(
            resolvedLangRef.current === 'ar'
              ? 'تم تحديث النتائج وجدول الترتيب تلقائياً ✓'
              : 'Results & standings updated ✓'
          );
        }
        initialCatalogSyncedRef.current = true;
      }, 35);
    },
    [showToast]
  );

  // Initialize Supabase connection, load catalog/news/notifications & subscribe to Realtime updates
  useEffect(() => {
    let cancelled = false;
    let started = false;
    let unsubRealtime: (() => void) | undefined;
    let newsDebounceTimer: number | null = null;
    let notifDebounceTimer: number | null = null;

    const connectAndSync = async () => {
      const cfg = sbConfigRef.current;
      if (!cfg) {
        supabaseReadyRef.current = false;
        return;
      }
      if (cancelled || started) return;

      await syncSupabaseRuntimeConfigToServer(cfg);
      const conn = await testSupabaseConnection(cfg);
      if (cancelled) return;

      if (!conn.ok || !conn.tablesReady) {
        supabaseReadyRef.current = false;
        return;
      }

      supabaseReadyRef.current = true;
      started = true;
      setSupabaseReadyTick((n) => n + 1);

      try {
        const [storeDocs, remoteNews, remoteNotifs] = await Promise.all([
          fetchSupabaseStoreDocs(cfg, ['catalog', 'banners', 'settings']).catch(() => ({} as Record<string, { payload: Record<string, unknown>; updatedAt: string }>)),
          fetchSupabaseNewsArticles(cfg, 50).catch(() => [] as NewsArticle[]),
          fetchSupabaseNotifications(cfg, 30).catch(() => [] as AppNotification[]),
        ]);
        if (cancelled) return;

        if (storeDocs.catalog?.payload) {
          applyRemoteCatalogPayload(
            storeDocs.catalog.payload,
            storeDocs.catalog.updatedAt,
            () => cancelled
          );
        } else if (canWriteResultsRef.current) {
          const prepared = prepareCatalogForCloudStorage({
            catalogVersion: CATALOG_SCHEMA_VERSION,
            sports: sportsRef.current,
            categories: categoriesRef.current,
            teams: teamsRef.current,
            matches: matchesRef.current,
            athletes: athletesRef.current,
            adjustments: adjustmentsRef.current,
            topScorers: topScorersRef.current,
          });
          upsertSupabaseStoreDoc(cfg, 'catalog', prepared.payload).catch(() => {});
        }

        if (storeDocs.banners?.payload && Array.isArray(storeDocs.banners.payload.banners)) {
          setBanners(storeDocs.banners.payload.banners as AdBannerItem[]);
        } else if (canWriteResultsRef.current && bannersRef.current.length > 0) {
          upsertSupabaseStoreDoc(cfg, 'banners', { banners: bannersRef.current }).catch(() => {});
        }

        if (
          storeDocs.settings?.payload?.settings &&
          typeof storeDocs.settings.payload.settings === 'object'
        ) {
          const incomingSettings = storeDocs.settings.payload.settings as Partial<AppSettings>;
          setSettings((prev) => ({
            ...prev,
            ...incomingSettings,
            supabaseUrl: incomingSettings.supabaseUrl || prev.supabaseUrl,
            supabaseAnonKey: incomingSettings.supabaseAnonKey || prev.supabaseAnonKey,
            chatBackend: 'supabase',
            activeAiProvider: incomingSettings.activeAiProvider === 'grok' ? 'grok' : 'gemini',
            ...(Array.isArray(incomingSettings.customSeasons)
              ? { customSeasons: filterValidSeasons(incomingSettings.customSeasons) }
              : {}),
          }));
        }

        if (remoteNews.length > 0) {
          setArticles(remoteNews);
        } else if (canWriteResultsRef.current && articlesRef.current.length > 0) {
          Promise.allSettled(
            articlesRef.current.slice(0, 20).map((art) => upsertSupabaseNewsArticle(cfg, art))
          ).catch(() => {});
        }

        if (remoteNotifs.length > 0) {
          setNotifications(remoteNotifs);
        } else if (canWriteResultsRef.current && notificationsRef.current.length > 0) {
          Promise.allSettled(
            notificationsRef.current.slice(0, 20).map((n) => insertSupabaseNotification(cfg, n))
          ).catch(() => {});
        }
      } catch (err) {
        console.warn('Initial Supabase sync warning:', err);
      }

      unsubRealtime = subscribeSupabaseLiveUpdates(cfg, {
        onAppStoreChange: (docId, payload, updatedAt) => {
          if (cancelled) return;
          const lastLocalWrite = localWriteAtRef.current[docId] || 0;
          if (canWriteResultsRef.current && Date.now() - lastLocalWrite < 3500) {
            return;
          }
          if (docId === 'catalog') {
            applyRemoteCatalogPayload(payload, updatedAt, () => cancelled);
          } else if (docId === 'banners' && Array.isArray(payload.banners)) {
            setBanners(payload.banners as AdBannerItem[]);
          } else if (docId === 'settings' && payload.settings && typeof payload.settings === 'object') {
            const incomingSettings = payload.settings as Partial<AppSettings>;
            setSettings((prev) => ({
              ...prev,
              ...incomingSettings,
              supabaseUrl: incomingSettings.supabaseUrl || prev.supabaseUrl,
              supabaseAnonKey: incomingSettings.supabaseAnonKey || prev.supabaseAnonKey,
              chatBackend: 'supabase',
              activeAiProvider: incomingSettings.activeAiProvider === 'grok' ? 'grok' : 'gemini',
              ...(Array.isArray(incomingSettings.customSeasons)
                ? { customSeasons: filterValidSeasons(incomingSettings.customSeasons) }
                : {}),
            }));
          }
        },
        onNewsChange: () => {
          if (cancelled) return;
          if (newsDebounceTimer !== null) window.clearTimeout(newsDebounceTimer);
          newsDebounceTimer = window.setTimeout(() => {
            fetchSupabaseNewsArticles(cfg, 50)
              .then((list) => {
                if (!cancelled && list.length > 0) setArticles(list);
              })
              .catch(() => {});
          }, 450);
        },
        onNotificationsChange: () => {
          if (cancelled) return;
          if (notifDebounceTimer !== null) window.clearTimeout(notifDebounceTimer);
          notifDebounceTimer = window.setTimeout(() => {
            fetchSupabaseNotifications(cfg, 30)
              .then((list) => {
                if (!cancelled && list.length > 0) setNotifications(list);
              })
              .catch(() => {});
          }, 450);
        },
      });
    };

    const handleOnline = () => {
      void connectAndSync();
    };

    void connectAndSync();
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
      if (newsDebounceTimer !== null) window.clearTimeout(newsDebounceTimer);
      if (notifDebounceTimer !== null) window.clearTimeout(notifDebounceTimer);
      unsubRealtime?.();
    };
  }, [sbConfigKey, applyRemoteCatalogPayload]);

  // On-demand single-article comment loader from Supabase
  const loadedCommentArticlesRef = useRef<Set<string>>(new Set());
  const loadArticleComments = useCallback(async (articleId: string) => {
    if (!articleId || loadedCommentArticlesRef.current.has(articleId)) return;
    const cfg = sbConfigRef.current;
    if (!cfg || !supabaseReadyRef.current) return;
    loadedCommentArticlesRef.current.add(articleId);
    try {
      const list = await fetchSupabaseNewsComments(cfg, articleId);
      if (list.length > 0) {
        setCommentsByArticle((prev) => ({ ...prev, [articleId]: list }));
      }
    } catch {
      // Ignore if article has no remote comments yet
    }
  }, []);

  // Scoped user predictions loader from Supabase (only fetches the signed-in user's predictions)
  useEffect(() => {
    const uid = currentUser?.uid;
    const cfg = sbConfigRef.current;
    if (!uid || !cfg || !supabaseReadyRef.current) return;
    let cancelled = false;
    fetchSupabaseUserPredictions(cfg, uid)
      .then((ownPreds) => {
        if (cancelled || ownPreds.length === 0) return;
        setPredictions((prev) => {
          const byId = new Map(prev.map((p) => [p.id, p]));
          ownPreds.forEach((rp) => {
            const local = byId.get(rp.id);
            if (!local || rp.updatedAt >= local.updatedAt) {
              byId.set(rp.id, rp);
            }
          });
          return Array.from(byId.values());
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, supabaseReadyTick]);

  // Lazy leaderboard loader (top 50 when user opens Predictions modal or Standings view)
  const leaderboardLoadedRef = useRef(false);
  const loadPredictionsLeaderboard = useCallback(async () => {
    const cfg = sbConfigRef.current;
    if (leaderboardLoadedRef.current || !cfg || !supabaseReadyRef.current) return;
    leaderboardLoadedRef.current = true;
    try {
      const mapped = await fetchSupabasePublicUsers(cfg, { limit: 50, orderByScore: true });
      if (mapped.length > 0) {
        setPublicUsers((prev) => mergePublicUsersLists(mapped, prev));
      }
    } catch {
      // Optional leaderboard load
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'standings') {
      void loadPredictionsLeaderboard();
    }
  }, [activeTab, loadPredictionsLeaderboard]);

  // Helper to hydrate Supabase user immediately and sync Supabase profile cleanly in parallel/background
  const syncSupabaseUserProfile = useCallback(async (user: SupabaseAuthUser): Promise<void> => {
    const pending = loadLocal<PendingSignupProfile | null>(`pendingProfile_${user.uid}`, null);
    const cachedPub = loadLocal<PublicUserProfile | null>(`authProfile_${user.uid}`, null);
    const cachedPriv = loadLocal<PrivateUserProfile | null>(`authPrivate_${user.uid}`, null);
    const listMatch = publicUsersRef.current.find((u) => u.uid === user.uid) || null;

    const instantPub = buildImmediatePublicProfile({
      user,
      cachedProfile: cachedPub,
      existingListProfile: listMatch,
      pending,
      guestFavoriteTeams: loadLocal<string[]>('guestFavorites', []),
      guestFavoriteNodes: loadLocal<string[]>('guestFavoriteNodes', []),
      guestFavoriteAthletes: loadLocal<string[]>('guestFavoriteAthletes', []),
      guestPrimaryTeamId: loadLocal<string>('guestPrimaryTeamId', ''),
    });
    const instantPriv = buildImmediatePrivateProfile({
      user,
      displayName: instantPub.displayName,
      cachedPrivate: cachedPriv,
      pending,
    });

    setCurrentUser((prev) => (prev?.uid === user.uid ? prev : { ...instantPub, authProvider: 'supabase' }));
    setPublicUsers((prev) =>
      mergePublicUsersLists([{ ...instantPub, authProvider: 'supabase' }], prev)
    );
    if (instantPriv) {
      setPrivateUser((prev) => (prev?.uid === user.uid ? prev : instantPriv));
    }

    const cfg = sbConfigRef.current;
    if (!cfg || !supabaseReadyRef.current) {
      return;
    }

    const existingJob = syncInFlightRef.current.get(user.uid);
    if (existingJob) {
      return existingJob;
    }

    const syncJob = (async () => {
      try {
        const [pubRes, privRes] = await Promise.allSettled([
          fetchSupabasePublicUser(cfg, user.uid),
          fetchSupabasePrivateUser(cfg, user.uid),
        ]);

        if (pubRes.status === 'fulfilled') {
          const remotePub = pubRes.value;
          if (remotePub) {
            const resolvedRegNum =
              remotePub.registrationNumber?.trim() || generateRegistrationNumber(user.uid);
            if (!remotePub.registrationNumber) {
              patchSupabasePublicUser(cfg, user.uid, {
                registrationNumber: resolvedRegNum,
              }).catch(() => {});
            }
            const syncedPub: PublicUserProfile = {
              ...remotePub,
              uid: user.uid,
              username: remotePub.username || instantPub.username,
              displayName: remotePub.displayName || instantPub.displayName,
              registrationNumber: resolvedRegNum,
              avatarUrl: remotePub.avatarUrl || instantPub.avatarUrl,
              favoriteTeamIds:
                remotePub.favoriteTeamIds.length > 0
                  ? remotePub.favoriteTeamIds
                  : instantPub.favoriteTeamIds,
              favoriteNodeIds:
                (remotePub.favoriteNodeIds || []).length > 0
                  ? remotePub.favoriteNodeIds
                  : instantPub.favoriteNodeIds,
              favoriteAthleteIds:
                (remotePub.favoriteAthleteIds || []).length > 0
                  ? remotePub.favoriteAthleteIds
                  : instantPub.favoriteAthleteIds,
              country: remotePub.country || instantPub.country,
              wilaya: remotePub.wilaya || instantPub.wilaya,
              authProvider: 'supabase',
            };
            saveLocal(`authProfile_${user.uid}`, syncedPub);
            setCurrentUser(syncedPub);
            setPublicUsers((prev) => mergePublicUsersLists([syncedPub], prev));
          } else {
            const createdPub: PublicUserProfile = {
              ...instantPub,
              authProvider: 'supabase',
              updatedAt: new Date().toISOString(),
            };
            await upsertSupabasePublicUser(cfg, createdPub);
            saveLocal(`authProfile_${user.uid}`, createdPub);
            setCurrentUser(createdPub);
            setPublicUsers((prev) => mergePublicUsersLists([createdPub], prev));
          }
        }

        if (privRes.status === 'fulfilled') {
          const remotePriv = privRes.value;
          if (remotePriv) {
            const syncedPriv: PrivateUserProfile = {
              ...remotePriv,
              uid: user.uid,
              fullName: remotePriv.fullName || instantPub.displayName,
              email: remotePriv.email || user.email || '',
              birthYear: remotePriv.birthYear ?? pending?.birthYear,
              country: remotePriv.country || instantPub.country,
              wilaya: remotePriv.wilaya || instantPub.wilaya,
            };
            saveLocal(`authPrivate_${user.uid}`, syncedPriv);
            setPrivateUser(syncedPriv);
          } else if (instantPriv) {
            await upsertSupabasePrivateUser(cfg, instantPriv).catch(() => {});
            saveLocal(`authPrivate_${user.uid}`, instantPriv);
            setPrivateUser(instantPriv);
          }
        }

        if (pending && pubRes.status === 'fulfilled') {
          localStorage.removeItem(`${STORAGE_PREFIX}pendingProfile_${user.uid}`);
        }
      } catch (err) {
        console.warn('Background Supabase profile sync warning:', err);
      } finally {
        syncInFlightRef.current.delete(user.uid);
      }
    })();

    syncInFlightRef.current.set(user.uid, syncJob);
    return syncJob;
  }, []);

  const syncSupabaseUserProfileWithCap = useCallback(
    async (user: SupabaseAuthUser, maxWaitMs = 2800): Promise<void> => {
      const syncPromise = syncSupabaseUserProfile(user);
      await Promise.race([
        syncPromise,
        new Promise<void>((resolve) => window.setTimeout(resolve, maxWaitMs)),
      ]);
    },
    [syncSupabaseUserProfile]
  );

  // Persistent Supabase Auth State Listener
  useEffect(() => {
    const unsub = onSupabaseAuthChanged(async (user) => {
      setSupabaseUser(user);
      if (!user) {
        const storedTg = loadLocal<PublicUserProfile | null>('telegramUser', null);
        if (storedTg) {
          setCurrentUser(storedTg);
          setPrivateUser(null);
        } else {
          setCurrentUser(null);
          setPrivateUser(null);
        }
        return;
      }
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      await syncSupabaseUserProfile(user);
    });
    return () => unsub();
  }, [sbConfigKey, syncSupabaseUserProfile]);

  // Live Realtime listener on active user's public profile so admin bans/unbans & badges take effect immediately
  const liveUserUid = supabaseUser?.uid || telegramUser?.uid || '';
  const prevBanActiveRef = useRef<boolean>(false);
  useEffect(() => {
    const cfg = sbConfigRef.current;
    if (!liveUserUid || !cfg || supabaseReadyTick === 0) {
      prevBanActiveRef.current = false;
      return;
    }
    const unsub = subscribeSupabaseLiveUpdates(cfg, {
      liveUserUid,
      onUserProfileChange: (remoteProfile) => {
        const banActive = Boolean(remoteProfile.isBanned);
        const banReason = remoteProfile.banReasonAr;
        const bannedUntil = remoteProfile.bannedUntil;

        setCurrentUser((prev) => {
          if (!prev || prev.uid !== liveUserUid) return prev;
          const next: PublicUserProfile = {
            ...prev,
            username: remoteProfile.username || prev.username,
            displayName: remoteProfile.displayName || prev.displayName,
            badge: remoteProfile.badge ?? prev.badge,
            isBanned: banActive,
            bannedUntil: banActive ? bannedUntil : undefined,
            banReasonAr: banReason,
            scorePoints:
              typeof remoteProfile.scorePoints === 'number'
                ? remoteProfile.scorePoints
                : prev.scorePoints,
            updatedAt: remoteProfile.updatedAt || prev.updatedAt,
          };
          saveLocal(`authProfile_${liveUserUid}`, next);
          return next;
        });

        setPublicUsers((prev) =>
          prev.map((u) =>
            u.uid === liveUserUid
              ? {
                  ...u,
                  badge: remoteProfile.badge ?? u.badge,
                  isBanned: banActive,
                  bannedUntil: banActive ? bannedUntil : undefined,
                  banReasonAr: banReason,
                }
              : u
          )
        );

        if (banActive && !prevBanActiveRef.current) {
          const rem = formatBanRemaining(bannedUntil, resolvedLangRef.current === 'ar');
          showToast(
            resolvedLangRef.current === 'ar'
              ? `تم تقييد حسابك (${rem})${banReason ? ` · السبب: ${banReason}` : ''}`
              : `Your account has been restricted (${rem})`
          );
        }
        prevBanActiveRef.current = banActive;
      },
    });
    return () => unsub();
  }, [liveUserUid, sbConfigKey, supabaseReadyTick, showToast]);

  // Auto-upgrade remote Supabase catalog once if verified editor/admin loads an older schema version
  useEffect(() => {
    const cfg = sbConfigRef.current;
    if (!canWriteResultsToSupabase || !cfg || supabaseReadyTick === 0) return;
    if (
      remoteCatalogVersionRef.current !== null &&
      remoteCatalogVersionRef.current < CATALOG_SCHEMA_VERSION
    ) {
      remoteCatalogVersionRef.current = CATALOG_SCHEMA_VERSION;
      const prepared = prepareCatalogForCloudStorage({
        catalogVersion: CATALOG_SCHEMA_VERSION,
        sports,
        categories,
        teams,
        matches,
        athletes,
        adjustments,
      });
      upsertSupabaseStoreDoc(cfg, 'catalog', prepared.payload).catch(() => {});
    }
  }, [canWriteResultsToSupabase, supabaseReadyTick, sports, categories, teams, matches, athletes, adjustments]);

  const computeAnalyticsFromDocs = useCallback(
    (
      analyticsDocs: Array<{ id: string; data: () => Record<string, unknown> }>,
      usersList: PublicUserProfile[],
      installDocs: Array<{ id: string; data: () => Record<string, unknown> }> = []
    ): AnalyticsStats => {
      const now = new Date();
      const nowMs = now.getTime();
      const startOfTodayMs = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      ).getTime();
      const oneHourAgoMs = nowMs - 3600 * 1000;
      const tenMinAgoMs = nowMs - 10 * 60 * 1000;

      const nextByCountry: Record<string, number> = {};
      const nextByWilaya: Record<string, number> = {};
      const nextByHour = Array(24).fill(0) as number[];
      let guestVisits = 0;
      let totalVisits = 0;
      let sessionSeconds = 0;

      const todayAllSessions = new Set<string>();
      const todayGuestSessions = new Set<string>();
      const todayRegisteredSessions = new Set<string>();
      const activeHourSessions = new Set<string>();
      const activeNowSessions = new Set<string>();

      analyticsDocs.forEach((d) => {
        const x = d.data();
        const docId = String(x.id || d.id || '');
        const isHeartbeat = docId.startsWith('hb-');
        const sessionParts = docId.split('-');
        const sessionKey =
          (isHeartbeat || docId.startsWith('ev-')) && sessionParts[1]
            ? sessionParts[1]
            : docId;

        const createdIso = toIsoString(x.createdAt);
        const createdMs = createdIso ? new Date(createdIso).getTime() : 0;

        if (createdMs >= oneHourAgoMs) {
          activeHourSessions.add(sessionKey);
        }
        if (createdMs >= tenMinAgoMs) {
          activeNowSessions.add(sessionKey);
        }

        const isGuestEvent = x.isGuest !== false;
        if (createdMs >= startOfTodayMs) {
          todayAllSessions.add(sessionKey);
          if (isGuestEvent) {
            if (!todayRegisteredSessions.has(sessionKey)) {
              todayGuestSessions.add(sessionKey);
            }
          } else {
            todayGuestSessions.delete(sessionKey);
            todayRegisteredSessions.add(sessionKey);
          }
        }

        if (isHeartbeat) {
          return;
        }

        totalVisits += 1;
        if (isGuestEvent) {
          guestVisits += 1;
        }

        const dur = Number(x.durationSeconds || 0);
        if (Number.isFinite(dur) && dur > 0) {
          sessionSeconds += Math.min(86400, dur);
        }
        const hr = Number(x.hour);
        if (Number.isInteger(hr) && hr >= 0 && hr <= 23) {
          nextByHour[hr] = (nextByHour[hr] || 0) + 1;
        }
        const c = typeof x.country === 'string' ? x.country.trim() : '';
        if (c) {
          nextByCountry[c] = (nextByCountry[c] || 0) + 1;
        }
        const w = typeof x.wilaya === 'string' ? x.wilaya.trim() : '';
        if (w && w !== 'غير محدد') {
          nextByWilaya[w] = (nextByWilaya[w] || 0) + 1;
        }
      });

      // Also factor recently active signed-in users whose profile timestamp updated in the last hour
      let recentProfileActiveCount = 0;
      usersList.forEach((u) => {
        if (!u.updatedAt) return;
        const uMs = new Date(u.updatedAt).getTime();
        if (Number.isFinite(uMs) && uMs >= oneHourAgoMs) {
          recentProfileActiveCount += 1;
        }
      });

      const activeLastHour = Math.max(activeHourSessions.size, recentProfileActiveCount);

      let phoneInstallsCount = 0;
      let phoneInstallsAndroid = 0;
      let phoneInstallsIos = 0;
      let phoneInstallsOther = 0;
      let phoneInstallsGuest = 0;
      let phoneInstallsRegistered = 0;

      installDocs.forEach((d) => {
        const x = d.data();
        const isMobileInstall = x.isMobile !== false;
        const plat = typeof x.platform === 'string' ? x.platform : 'other';
        if (isMobileInstall) {
          phoneInstallsCount += 1;
        }
        if (plat === 'android') phoneInstallsAndroid += 1;
        else if (plat === 'ios') phoneInstallsIos += 1;
        else phoneInstallsOther += 1;

        if (x.isGuest !== false) phoneInstallsGuest += 1;
        else phoneInstallsRegistered += 1;
      });

      return {
        totalGuestVisits: guestVisits,
        totalSessionSeconds: sessionSeconds,
        byCountry: nextByCountry,
        byWilaya: nextByWilaya,
        byHour: nextByHour,
        todayVisits: todayAllSessions.size,
        todayGuestVisits: todayGuestSessions.size,
        todayRegisteredVisits: todayRegisteredSessions.size,
        activeLastHour,
        activeNow: activeNowSessions.size,
        totalRecordedVisits: totalVisits,
        phoneInstallsCount,
        phoneInstallsAndroid,
        phoneInstallsIos,
        phoneInstallsOther,
        phoneInstallsGuest,
        phoneInstallsRegistered,
        lastRefreshedAt: new Date().toISOString(),
      };
    },
    []
  );

  const fetchAdminAnalytics = useCallback(async () => {
    const canViewMembers = isVerifiedSupabaseAdmin || Boolean(activeEditor?.active);
    const cfg = sbConfigRef.current;
    if (!canViewMembers || !cfg || !supabaseReadyRef.current) return;
    try {
      const canQueryTelegram =
        isVerifiedSupabaseAdmin ||
        editorHasPermission(activeEditor, 'all') ||
        editorHasPermission(activeEditor, 'moderation');
      const [statsBundle, latestUsersRaw, tgRes] = await Promise.all([
        fetchSupabaseAnalyticsAndInstalls(cfg).catch(() => null),
        fetchSupabasePublicUsers(cfg, { limit: 1200 }).catch(() => [] as PublicUserProfile[]),
        canQueryTelegram ? authFetch('/api/admin/telegram-users').catch(() => null) : Promise.resolve(null),
      ]);
      const latestUsers: PublicUserProfile[] = [...latestUsersRaw];

      if (tgRes && tgRes.ok) {
        const tgData = (await tgRes.json().catch(() => ({}))) as {
          users?: Array<{
            uid: string;
            username: string;
            displayName: string;
            avatarUrl?: string;
            updatedAt?: string;
          }>;
        };
        const existingIds = new Set(latestUsers.map((u) => u.uid));
        (tgData.users || []).forEach((tu) => {
          if (tu?.uid && !existingIds.has(tu.uid)) {
            latestUsers.push({
              uid: tu.uid,
              username: tu.username || tu.uid,
              displayName: tu.displayName || tu.username || 'Telegram User',
              avatarUrl: tu.avatarUrl,
              favoriteTeamIds: [],
              isBanned: false,
              badge: 'Telegram',
              authProvider: 'telegram',
              updatedAt: tu.updatedAt,
            });
            existingIds.add(tu.uid);
          }
        });
      }

      const cleanedLatest = sanitizePublicUsers(latestUsers);
      setPublicUsers((prev) => mergePublicUsersLists(cleanedLatest, prev));
      if (statsBundle) {
        setAnalytics(
          computeAnalyticsFromDocs(
            statsBundle.analyticsRows,
            cleanedLatest,
            statsBundle.installRows
          )
        );
      }
    } catch (err) {
      console.warn('Live analytics refresh warning:', err);
    }
  }, [isVerifiedSupabaseAdmin, activeEditor, computeAnalyticsFromDocs]);

  // Load lightweight admin & editor lists ONLY after AdminPanel UI renders
  const adminListsLoadedRef = useRef(false);
  useEffect(() => {
    const canViewPanelData = isVerifiedSupabaseAdmin || Boolean(activeEditor?.active);
    const cfg = sbConfigRef.current;
    if (!canViewPanelData || !cfg || !supabaseReadyRef.current || !showAdminPanel) return;
    if (adminListsLoadedRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        await loadAdminPanel().catch(() => {});
        await new Promise((resolve) => window.setTimeout(resolve, 450));
        if (cancelled || adminListsLoadedRef.current) return;
        adminListsLoadedRef.current = true;

        const canQueryTelegram =
          isVerifiedSupabaseAdmin ||
          editorHasPermission(activeEditor, 'all') ||
          editorHasPermission(activeEditor, 'moderation');

        const [fetchedUsers, tgRes] = await Promise.all([
          fetchSupabasePublicUsers(cfg, { limit: 350 }).catch(() => [] as PublicUserProfile[]),
          canQueryTelegram ? authFetch('/api/admin/telegram-users').catch(() => null) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const mergedUsers: PublicUserProfile[] = [...fetchedUsers];
        if (tgRes && tgRes.ok) {
          const tgData = (await tgRes.json().catch(() => ({}))) as {
            users?: Array<{
              uid: string;
              username: string;
              displayName: string;
              avatarUrl?: string;
              updatedAt?: string;
            }>;
          };
          const existingIds = new Set(mergedUsers.map((u) => u.uid));
          (tgData.users || []).forEach((tu) => {
            if (tu?.uid && !existingIds.has(tu.uid)) {
              mergedUsers.push({
                uid: tu.uid,
                username: tu.username || tu.uid,
                displayName: tu.displayName || tu.username || 'Telegram User',
                avatarUrl: tu.avatarUrl,
                favoriteTeamIds: [],
                isBanned: false,
                badge: 'Telegram',
                authProvider: 'telegram',
                updatedAt: tu.updatedAt,
              });
              existingIds.add(tu.uid);
            }
          });
        }
        const cleanedMerged = sanitizePublicUsers(mergedUsers);
        setPublicUsers((prev) => mergePublicUsersLists(cleanedMerged, prev));

        if (isVerifiedSupabaseAdmin) {
          const [remoteEditors, remoteRoles, remoteAudits] = await Promise.all([
            fetchSupabaseEditors(cfg).catch(() => [] as EditorAccess[]),
            fetchSupabaseCustomRoles(cfg).catch(() => [] as CustomRoleTemplate[]),
            fetchSupabaseAuditLogs(cfg, 40).catch(() => [] as AuditLogEntry[]),
          ]);
          if (cancelled) return;

          if (remoteEditors.length > 0) setEditors(remoteEditors);
          if (remoteRoles.length > 0) setCustomRoles(remoteRoles);
          if (remoteAudits.length > 0) setAuditLogs(remoteAudits);

          await new Promise((resolve) => window.setTimeout(resolve, 900));
          if (cancelled) return;
          const remoteSnaps = await fetchSupabaseSnapshots(cfg, 3).catch(
            () => [] as CatalogBackupSnapshot[]
          );
          if (cancelled) return;
          if (remoteSnaps.length > 0) {
            const { kept, removedIds } = pruneSnapshotsKeepLatest(remoteSnaps);
            setSnapshots(kept);
            if (removedIds.length > 0) {
              Promise.allSettled(
                removedIds.map((oldId) => deleteSupabaseSnapshot(cfg, oldId))
              ).catch(() => {});
            }
          }
        }
      } catch (err) {
        adminListsLoadedRef.current = false;
        console.warn('Admin/Editor lists fetch warning:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isVerifiedSupabaseAdmin, activeEditor, supabaseReadyTick, showAdminPanel]);

  // Genuine once-per-session visit + hourly active-session presence + dwell tracking
  useEffect(() => {
    if (supabaseReadyTick === 0 || isVerifiedSupabaseAdmin) return;

    const inferBrowserCountry = (): string => {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        const map: Record<string, string> = {
          'Africa/Algiers': 'الجزائر',
          'Africa/Tunis': 'تونس',
          'Africa/Casablanca': 'المغرب',
          'Africa/Cairo': 'مصر',
          'Africa/Tripoli': 'ليبيا',
          'Europe/Paris': 'فرنسا',
          'Europe/London': 'المملكة المتحدة',
          'Europe/Madrid': 'إسبانيا',
          'Europe/Berlin': 'ألمانيا',
          'Europe/Rome': 'إيطاليا',
          'Europe/Brussels': 'بلجيكا',
          'Asia/Riyadh': 'السعودية',
          'Asia/Dubai': 'الإمارات',
          'Asia/Qatar': 'قطر',
          'America/New_York': 'الولايات المتحدة',
          'America/Toronto': 'كندا',
          'America/Montreal': 'كندا',
        };
        if (map[tz]) return map[tz];
        if (tz.startsWith('Europe/')) return 'أوروبا';
        if (tz.startsWith('America/')) return 'أمريكا';
      } catch {
        // ignore timezone errors
      }
      return 'الجزائر';
    };

    const getSessionToken = (): string => {
      try {
        const existing = sessionStorage.getItem('dzsport_sid_v10');
        if (existing && /^[A-Za-z0-9]+$/.test(existing)) return existing;
        const created = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        sessionStorage.setItem('dzsport_sid_v10', created);
        return created;
      } catch {
        return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      }
    };

    const hour = new Date().getHours();
    const sid = getSessionToken();
    const visitKey = 'dzsport_visit_counted_v10';
    let alreadyCounted = false;
    try {
      alreadyCounted = Boolean(sessionStorage.getItem(visitKey));
      if (!alreadyCounted) {
        sessionStorage.setItem(visitKey, '1');
      }
    } catch {
      alreadyCounted = false;
    }
    if (!alreadyCounted && !supabaseUser && !telegramUser) {
      setAnalytics((prev) => {
        const nextHours = [...prev.byHour];
        nextHours[hour] = (nextHours[hour] || 0) + 1;
        return {
          ...prev,
          totalGuestVisits: prev.totalGuestVisits + 1,
          byHour: nextHours,
        };
      });
    }

    const isAutomatedClient = typeof navigator !== 'undefined' && navigator.webdriver === true;

    const resolveGeo = () => ({
      country: (currentUser?.country || inferBrowserCountry()).slice(0, 60),
      wilaya: (currentUser?.wilaya || '').trim().slice(0, 60),
    });

    const sendSingleHourlyHeartbeat = () => {
      const cfg = sbConfigRef.current;
      if (isAutomatedClient || !cfg || !supabaseReadyRef.current || document.visibilityState !== 'visible') {
        return;
      }
      const now = new Date();
      const bucket = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}`;
      const hbKey = `dzsport_hb_${bucket}`;
      try {
        if (sessionStorage.getItem(hbKey)) {
          analyticsSentRef.current = true;
          return;
        }
        analyticsSentRef.current = true;
        sessionStorage.setItem(hbKey, '1');
      } catch {
        if (analyticsSentRef.current) return;
        analyticsSentRef.current = true;
      }
      const hbId = `hb-${sid}-${bucket}`;
      const { country, wilaya } = resolveGeo();
      recordSupabaseAnalyticsEvent(cfg, {
        id: hbId,
        country,
        ...(wilaya ? { wilaya } : {}),
        hour: now.getHours(),
        durationSeconds: 60,
        isGuest: !supabaseUser && !telegramUser,
      }).catch(() => {
        // Non-blocking presence ping
      });
    };

    const recordLocalDwell = () => {
      const elapsedSec = Math.min(
        86400,
        Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000))
      );
      if (elapsedSec >= 2) {
        setAnalytics((prev) => ({
          ...prev,
          totalSessionSeconds: prev.totalSessionSeconds + elapsedSec,
        }));
      }
      sessionStartRef.current = Date.now();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        recordLocalDwell();
      } else if (document.visibilityState === 'visible') {
        sendSingleHourlyHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const initialTimer = window.setTimeout(sendSingleHourlyHeartbeat, 8000);
    const hourlyTimer = window.setInterval(sendSingleHourlyHeartbeat, 60 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearTimeout(initialTimer);
      window.clearInterval(hourlyTimer);
    };
  }, [supabaseReadyTick, isVerifiedSupabaseAdmin, supabaseUser, telegramUser, currentUser?.country, currentUser?.wilaya]);

  // Track real phone / PWA installations to Supabase app_installs
  useEffect(() => {
    const cfg = sbConfigRef.current;
    if (supabaseReadyTick === 0 || !cfg || !supabaseReadyRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.webdriver === true) return;

    const recordPhoneInstall = async (modeOverride?: 'standalone' | 'appinstalled') => {
      const env = detectInstallEnvironment();
      const effectiveInstalled = modeOverride === 'appinstalled' || env.isStandalone;
      if (!effectiveInstalled) return;

      const deviceId = getOrCreateInstallDeviceId();
      const isGuestInstall = !supabaseUser && !telegramUser;
      const uidVal = supabaseUser?.uid || telegramUser?.uid || '';
      const sig = `${modeOverride || (env.isStandalone ? 'standalone' : 'appinstalled')}|${isGuestInstall ? 'guest' : uidVal}`;

      try {
        if (localStorage.getItem('dzsport_install_recorded_v1') === sig) return;
      } catch {
        // Ignore storage read issues
      }

      const modeVal: 'standalone' | 'appinstalled' =
        modeOverride || (env.isStandalone ? 'standalone' : 'appinstalled');

      try {
        await recordSupabaseAppInstall(cfg, {
          id: deviceId,
          platform: env.platform,
          isMobile: env.isMobile,
          mode: modeVal,
          isGuest: isGuestInstall,
          ...(uidVal ? { userId: uidVal } : {}),
          country: (currentUser?.country || 'الجزائر').slice(0, 60),
        });
        try {
          localStorage.setItem('dzsport_install_recorded_v1', sig);
        } catch {
          // Ignore storage quota
        }
      } catch {
        // Non-blocking install ping
      }
    };

    void recordPhoneInstall();
    const onInstalledEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mode?: 'appinstalled' }>).detail;
      void recordPhoneInstall(detail?.mode || 'appinstalled');
    };
    window.addEventListener('dzsport:app-installed', onInstalledEvent);
    return () => {
      window.removeEventListener('dzsport:app-installed', onInstalledEvent);
    };
  }, [supabaseReadyTick, supabaseUser, telegramUser, currentUser?.country]);

  // Helper to persist app_store documents to Supabase when verified admin/editor
  const persistSportsDataDoc = useCallback(
    async (docId: string, payload: Record<string, unknown>) => {
      if (!canWriteResultsToSupabase) return;
      const cfg = sbConfigRef.current;
      if (!cfg) return;
      localWriteAtRef.current[docId] = Date.now();
      let outgoingPayload = payload;
      if (docId === 'catalog') {
        const prepared = prepareCatalogForCloudStorage(payload);
        outgoingPayload = prepared.payload;
      }
      try {
        await upsertSupabaseStoreDoc(cfg, docId, stripUndefined(outgoingPayload));
      } catch (err) {
        console.warn(`Supabase write warning for app_store/${docId}:`, err);
        showToast(
          resolvedLang === 'ar'
            ? 'تعذر مزامنة التغييرات مع Supabase حالياً، تم الحفظ محلياً.'
            : 'Saved locally; Supabase sync failed temporarily.'
        );
      }
    },
    [canWriteResultsToSupabase, resolvedLang, showToast]
  );

  const persistSportsDataDocRef = useRef(persistSportsDataDoc);
  persistSportsDataDocRef.current = persistSportsDataDoc;

  const handleSyncLocalToSupabase = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const cfg = getActiveSupabaseConfig(settingsRef.current);
    if (!cfg) {
      return {
        ok: false,
        message: 'يرجى إدخال Supabase Project URL و Anon Public Key وحفظهما أولاً.',
      };
    }
    try {
      await syncSupabaseRuntimeConfigToServer(cfg);
      const conn = await testSupabaseConnection(cfg);
      if (!conn.ok || !conn.tablesReady) {
        return { ok: false, message: conn.messageAr };
      }

      const prepared = prepareCatalogForCloudStorage({
        catalogVersion: CATALOG_SCHEMA_VERSION,
        sports: sportsRef.current,
        categories: categoriesRef.current,
        teams: teamsRef.current,
        matches: matchesRef.current,
        athletes: athletesRef.current,
        adjustments: adjustmentsRef.current,
        topScorers: topScorersRef.current,
      });

      await Promise.all([
        upsertSupabaseStoreDoc(cfg, 'catalog', stripUndefined(prepared.payload)),
        upsertSupabaseStoreDoc(cfg, 'banners', stripUndefined({ banners: bannersRef.current })),
        upsertSupabaseStoreDoc(
          cfg,
          'settings',
          stripUndefined({ settings: { ...settingsRef.current, chatBackend: 'supabase' } })
        ),
        ...articlesRef.current.slice(0, 40).map((art) => upsertSupabaseNewsArticle(cfg, art)),
        ...notificationsRef.current.slice(0, 30).map((n) => insertSupabaseNotification(cfg, n)),
      ]);

      supabaseReadyRef.current = true;
      setSupabaseReadyTick((n) => n + 1);
      return {
        ok: true,
        message: 'تم رفع الكتالوج والأخبار والتنبيهات والإعدادات إلى Supabase بنجاح ✓',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع البيانات إلى Supabase.';
      return { ok: false, message: msg };
    }
  }, []);

  const canFootballDataSync = Boolean(
    supabaseUser?.emailVerified &&
      (isVerifiedSupabaseAdmin ||
        editorHasPermission(activeEditor, 'competitions') ||
        editorHasPermission(activeEditor, 'results') ||
        editorHasPermission(activeEditor, 'import'))
  );

  // Fetch football-data.org & The Odds API status when admin opens panel
  useEffect(() => {
    if (!showAdminPanel || !canFootballDataSync) return;
    let cancelled = false;
    fetch('/api/providers/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setFootballDataSyncState((prev) => ({
          ...prev,
          serverConfigured: Boolean(data?.footballData?.configured),
        }));
        setOddsApiSyncState((prev) => ({
          ...prev,
          serverConfigured: Boolean(data?.oddsApi?.configured),
        }));
        if (data?.oddsApi?.quota && data.oddsApi.quota.updatedAt) {
          const q = data.oddsApi.quota;
          const prevCfg = settingsRef.current.oddsApiSync || {};
          const nextSettings: AppSettings = {
            ...settingsRef.current,
            oddsApiSync: {
              ...prevCfg,
              quotaMonthlyLimit: q.monthlyLimit ?? prevCfg.quotaMonthlyLimit ?? 500,
              quotaUsed: q.used ?? prevCfg.quotaUsed ?? 0,
              quotaRemaining: q.remaining ?? prevCfg.quotaRemaining ?? 500,
              quotaLastCost: q.lastCost ?? prevCfg.quotaLastCost ?? 0,
              quotaMonthKey: q.monthKey ?? prevCfg.quotaMonthKey,
            },
          };
          settingsRef.current = nextSettings;
          setSettings(nextSettings);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showAdminPanel, canFootballDataSync]);

  const handleTriggerFootballDataSync = useCallback(
    async (mode: 'today' | 'overview' | 'full', silent = false) => {
      if (footballDataLockRef.current) return;
      footballDataLockRef.current = true;

      const applyMergedCatalog = (
        payload: {
          competitions?: FootballDataCompetitionDto[];
          teams?: FootballDataTeamDto[];
          matches?: FootballDataMatchDto[];
          teamGroupMapByNode?: Record<string, Record<string, string>>;
          scorers?: Parameters<typeof mergeFootballDataIntoCatalog>[1]['scorers'];
        },
        persistNow: boolean
      ) => {
        const prevMatchesSnapshot = matchesRef.current;
        const merged = mergeFootballDataIntoCatalog(
          {
            categories: categoriesRef.current,
            teams: teamsRef.current,
            matches: prevMatchesSnapshot,
            topScorers: topScorersRef.current,
          },
          {
            ...payload,
            suppressionSettings: settingsRef.current,
          }
        );
        const compacted = compactAndClassifyCatalog({
          categories: merged.categories,
          teams: merged.teams,
          matches: merged.matches,
          adjustments: adjustmentsRef.current,
          topScorers: merged.topScorers,
          settings: settingsRef.current,
        });
        categoriesRef.current = compacted.categories;
        teamsRef.current = compacted.teams;
        matchesRef.current = compacted.matches;
        adjustmentsRef.current = compacted.adjustments;
        topScorersRef.current = compacted.topScorers;
        setCategories(compacted.categories);
        setTeams(compacted.teams);
        setMatches(compacted.matches);
        setAdjustments(compacted.adjustments);
        setTopScorers(compacted.topScorers);
        checkFavoriteTeamGoalAlertsRef.current(prevMatchesSnapshot, compacted.matches);
        if (persistNow) {
          persistSportsDataDocRef.current('catalog', {
            catalogVersion: CATALOG_SCHEMA_VERSION,
            sports: sportsRef.current,
            categories: compacted.categories,
            teams: compacted.teams,
            matches: compacted.matches,
            athletes: athletesRef.current,
            adjustments: compacted.adjustments,
            topScorers: compacted.topScorers,
          });
        }
        return {
          ...merged,
          categories: merged.categories,
          teams: compacted.teams,
          matches: compacted.matches,
        };
      };

      try {
        setFootballDataSyncState((prev) => ({
          ...prev,
          busy: true,
          errorText: '',
          progressText:
            mode === 'today'
              ? 'جاري جلب نتائج اليوم كلها دفعة واحدة وتوزيعها على المباريات والترتيب...'
              : 'جاري استيراد البطولات والنتائج دفعة واحدة مع الفلترة الآلية للبطولات...',
        }));

        const syncEndpoint =
          mode === 'today' ? '/api/football-data/today-results' : '/api/football-data/sync';
        const overviewRes = await authFetch(syncEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const overviewJson = await overviewRes.json().catch(() => ({}));
        if (!overviewRes.ok) {
          throw new Error(
            typeof overviewJson?.error === 'string'
              ? overviewJson.error
              : 'تعذرت المزامنة مع football-data.org.'
          );
        }

        const overviewComps = Array.isArray(overviewJson.competitions)
          ? (overviewJson.competitions as FootballDataCompetitionDto[])
          : [];
        const overviewTeams = Array.isArray(overviewJson.teams)
          ? (overviewJson.teams as FootballDataTeamDto[])
          : [];
        const overviewMatches = Array.isArray(overviewJson.matches)
          ? (overviewJson.matches as FootballDataMatchDto[])
          : [];
        const overviewScorers = Array.isArray(overviewJson.scorers)
          ? (overviewJson.scorers as Parameters<typeof mergeFootballDataIntoCatalog>[1]['scorers'])
          : undefined;
        const overviewGroupMaps =
          overviewJson.teamGroupMapByNode && typeof overviewJson.teamGroupMapByNode === 'object'
            ? (overviewJson.teamGroupMapByNode as Record<string, Record<string, string>>)
            : undefined;
        const filteredOutCount = Number(overviewJson.filteredOutCount || 0);

        const firstMerge = applyMergedCatalog(
          {
            competitions: overviewComps,
            teams: overviewTeams,
            matches: overviewMatches,
            teamGroupMapByNode: overviewGroupMaps,
            scorers: overviewScorers,
          },
          true
        );

        const totalAddedComps = firstMerge.addedCompetitions;
        const totalAddedTeams = firstMerge.addedTeams;
        const totalUpsertedMatches = firstMerge.upsertedMatches;

        const liveCount = overviewMatches.filter(
          (m) => m.status === 'live' || m.status === 'paused'
        ).length;
        const finishedCount = overviewMatches.filter(
          (m) =>
            m.status === 'finished' ||
            m.status === 'finished_aet' ||
            m.status === 'finished_pen'
        ).length;

        const filteredNote =
          filteredOutCount > 0 ? ` (فلترة ${filteredOutCount} بطولة غير نشطة آلياً)` : '';
        const summary = `تمت المزامنة المباشرة (دفعة واحدة): ${totalUpsertedMatches} نتيجة ومباراة محدّثة (${liveCount} مباشر · ${finishedCount} منتهية) • ${overviewComps.length} بطولة • +${totalAddedComps} بطولة جديدة • +${totalAddedTeams} فريق${filteredNote} ✓`;
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          footballDataSync: {
            ...(settingsRef.current.footballDataSync || {}),
            lastSyncedAt: new Date().toISOString(),
            lastSyncStatus: 'ok',
            lastSyncSummary: summary,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });
        setImportHistory((prev) =>
          [
            {
              id: `imp-fd-${Date.now()}`,
              fileName: `football-data (${mode})`,
              format: 'football-data',
              importedMatches: totalUpsertedMatches,
              importedTeams: totalAddedTeams,
              skippedDuplicates: 0,
              errorsCount: 0,
              createdBy: 'sync',
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 30)
        );

        setFootballDataSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: '',
          serverConfigured: true,
        }));
        if (!silent) {
          showToast(summary);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذرت مزامنة football-data.org.';
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          footballDataSync: {
            ...(settingsRef.current.footballDataSync || {}),
            lastSyncStatus: 'error',
            lastSyncSummary: msg,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setFootballDataSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: msg,
        }));
        if (!silent) {
          showToast(msg);
        }
      } finally {
        footballDataLockRef.current = false;
      }
    },
    [showToast]
  );

  // Timed automatic sync for football-data.org when enabled by admin/editor
  const fdAutoEnabled = Boolean(settings.footballDataSync?.enabled);
  const fdIntervalMinutes = settings.footballDataSync?.intervalMinutes || 15;
  useEffect(() => {
    if (!fdAutoEnabled || !canFootballDataSync) {
      setFootballDataSyncState((prev) =>
        prev.nextAutoSyncAt === null ? prev : { ...prev, nextAutoSyncAt: null }
      );
      return;
    }
    const intervalMs = Math.max(1, fdIntervalMinutes) * 60_000;
    const lastSyncMs = settingsRef.current.footballDataSync?.lastSyncedAt
      ? new Date(settingsRef.current.footballDataSync.lastSyncedAt).getTime()
      : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs >= intervalMs;

    setFootballDataSyncState((prev) => ({
      ...prev,
      nextAutoSyncAt: Date.now() + intervalMs,
    }));

    const startupTimer = isStale
      ? window.setTimeout(() => {
          handleTriggerFootballDataSync('today', true);
        }, 4000)
      : null;

    const timer = window.setInterval(() => {
      setFootballDataSyncState((prev) => ({
        ...prev,
        nextAutoSyncAt: Date.now() + intervalMs,
      }));
      handleTriggerFootballDataSync('today', true);
    }, intervalMs);

    return () => {
      if (startupTimer !== null) window.clearTimeout(startupTimer);
      window.clearInterval(timer);
    };
  }, [fdAutoEnabled, fdIntervalMinutes, canFootballDataSync, handleTriggerFootballDataSync]);

  const handleTriggerLirfSync = useCallback(
    async (options?: LirfSyncTriggerOptions) => {
      if (lirfLockRef.current) return;
      lirfLockRef.current = true;
      const mode = options?.mode || 'latest';
      const silent = Boolean(options?.silent);
      try {
        setLirfSyncState((prev) => ({
          ...prev,
          busy: true,
          errorText: '',
          progressText:
            mode === 'all_rounds'
              ? 'جاري جلب كل جولات الرزنامة والنتائج والترتيب من lirf.dz...'
              : 'جاري مزامنة نتائج وجداول ترتيب ما بين الرابطات مباشرة من lirf.dz...',
        }));

        const res = await authFetch('/api/lirf/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(options?.branchIds?.length ? { branchIds: options.branchIds } : {}),
            mode,
            ...(options?.fromRound !== undefined ? { fromRound: options.fromRound } : {}),
            ...(options?.toRound !== undefined ? { toRound: options.toRound } : {}),
          }),
        });
        const json = (await res.json().catch(() => ({}))) as LirfSyncPayload & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            typeof json?.error === 'string'
              ? json.error
              : 'تعذرت المزامنة المباشرة مع رابطة ما بين الرابطات (lirf.dz).'
          );
        }

        const prevMatchesSnapshot = matchesRef.current;
        const merged = mergeLirfIntoCatalog(
          {
            categories: categoriesRef.current,
            teams: teamsRef.current,
            matches: prevMatchesSnapshot,
            adjustments: adjustmentsRef.current,
          },
          json,
          settingsRef.current
        );
        const compacted = compactAndClassifyCatalog({
          categories: merged.categories,
          teams: merged.teams,
          matches: merged.matches,
          adjustments: merged.adjustments,
          topScorers: topScorersRef.current,
          settings: settingsRef.current,
        });

        categoriesRef.current = compacted.categories;
        teamsRef.current = compacted.teams;
        matchesRef.current = compacted.matches;
        adjustmentsRef.current = compacted.adjustments;
        topScorersRef.current = compacted.topScorers;
        setCategories(compacted.categories);
        setTeams(compacted.teams);
        setMatches(compacted.matches);
        setAdjustments(compacted.adjustments);
        setTopScorers(compacted.topScorers);
        checkFavoriteTeamGoalAlertsRef.current(prevMatchesSnapshot, compacted.matches);

        persistSportsDataDocRef.current('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: sportsRef.current,
          categories: compacted.categories,
          teams: compacted.teams,
          matches: compacted.matches,
          athletes: athletesRef.current,
          adjustments: compacted.adjustments,
          topScorers: compacted.topScorers,
        });

        const summary = `تمت مزامنة ما بين الرابطات (LIRF): ${json.divisions?.length || 0} مجموعة · ${merged.upsertedMatches} مباراة/نتيجة محدّثة · ${merged.updatedStandings} ترتيب رسمي محدّث · +${merged.addedTeams} فريق ✓`;
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          lirfSync: {
            ...(settingsRef.current.lirfSync || {}),
            lastSyncedAt: new Date().toISOString(),
            lastSyncStatus: 'ok',
            lastSyncSummary: summary,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setImportHistory((prev) =>
          [
            {
              id: `imp-lirf-${Date.now()}`,
              fileName: `lirf.dz (${mode})`,
              format: 'lirf',
              importedMatches: merged.upsertedMatches,
              importedTeams: merged.addedTeams,
              skippedDuplicates: 0,
              errorsCount: 0,
              createdBy: 'sync',
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 30)
        );

        setLirfSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: '',
        }));
        if (!silent) {
          showToast(summary);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذرت مزامنة قسم ما بين الرابطات (lirf.dz).';
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          lirfSync: {
            ...(settingsRef.current.lirfSync || {}),
            lastSyncStatus: 'error',
            lastSyncSummary: msg,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setLirfSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: msg,
        }));
        if (!silent) {
          showToast(msg);
        }
      } finally {
        lirfLockRef.current = false;
      }
    },
    [showToast]
  );

  // Timed automatic sync for LIRF Algeria Inter-Regions when enabled by admin/editor
  const lirfAutoEnabled = Boolean(settings.lirfSync?.enabled);
  const lirfIntervalMinutes = settings.lirfSync?.intervalMinutes || 30;
  useEffect(() => {
    if (!lirfAutoEnabled || !canFootballDataSync) {
      setLirfSyncState((prev) =>
        prev.nextAutoSyncAt === null ? prev : { ...prev, nextAutoSyncAt: null }
      );
      return;
    }
    const intervalMs = Math.max(5, lirfIntervalMinutes) * 60_000;
    const lastSyncMs = settingsRef.current.lirfSync?.lastSyncedAt
      ? new Date(settingsRef.current.lirfSync.lastSyncedAt).getTime()
      : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs >= intervalMs;

    setLirfSyncState((prev) => ({
      ...prev,
      nextAutoSyncAt: Date.now() + intervalMs,
    }));

    const startupTimer = isStale
      ? window.setTimeout(() => {
          void handleTriggerLirfSync({ mode: 'latest', silent: true });
        }, 6500)
      : null;

    const timer = window.setInterval(() => {
      setLirfSyncState((prev) => ({
        ...prev,
        nextAutoSyncAt: Date.now() + intervalMs,
      }));
      void handleTriggerLirfSync({ mode: 'latest', silent: true });
    }, intervalMs);

    return () => {
      if (startupTimer !== null) window.clearTimeout(startupTimer);
      window.clearInterval(timer);
    };
  }, [lirfAutoEnabled, lirfIntervalMinutes, canFootballDataSync, handleTriggerLirfSync]);

  const handleApplyMultiProviderPayload = useCallback(
    (params: {
      sourceLabel: string;
      clubs: ExtractedPostPayload['clubs'];
      matches: ExtractedPostPayload['matches'];
      standings: ExtractedPostPayload['standings'];
    }) => {
      const prevMatchesSnapshot = matchesRef.current;
      const merged = mergeMultiProviderIntoCatalog(
        {
          categories: categoriesRef.current,
          teams: teamsRef.current,
          matches: prevMatchesSnapshot,
          adjustments: adjustmentsRef.current,
        },
        params,
        settingsRef.current
      );
      const compacted = compactAndClassifyCatalog({
        categories: merged.categories,
        teams: merged.teams,
        matches: merged.matches,
        adjustments: merged.adjustments,
        topScorers: topScorersRef.current,
        settings: settingsRef.current,
      });

      categoriesRef.current = compacted.categories;
      teamsRef.current = compacted.teams;
      matchesRef.current = compacted.matches;
      adjustmentsRef.current = compacted.adjustments;
      topScorersRef.current = compacted.topScorers;
      setCategories(compacted.categories);
      setTeams(compacted.teams);
      setMatches(compacted.matches);
      setAdjustments(compacted.adjustments);
      setTopScorers(compacted.topScorers);
      checkFavoriteTeamGoalAlertsRef.current(prevMatchesSnapshot, compacted.matches);

      persistSportsDataDocRef.current('catalog', {
        catalogVersion: CATALOG_SCHEMA_VERSION,
        sports: sportsRef.current,
        categories: compacted.categories,
        teams: compacted.teams,
        matches: compacted.matches,
        athletes: athletesRef.current,
        adjustments: compacted.adjustments,
        topScorers: compacted.topScorers,
      });

      const summary = `تم اعتماد (${params.sourceLabel}): ${merged.upsertedMatches} مباراة · ${merged.updatedStandings} ترتيب · +${merged.addedTeams} فريق ✓`;
      setImportHistory((prev) =>
        [
          {
            id: `imp-mp-${Date.now()}`,
            fileName: params.sourceLabel,
            format: 'multi_provider',
            importedMatches: merged.upsertedMatches,
            importedTeams: merged.addedTeams,
            skippedDuplicates: 0,
            errorsCount: 0,
            createdBy: 'sync',
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 30)
      );
      showToast(summary);
    },
    [showToast]
  );

  const handleTriggerMultiProviderSync = useCallback(
    async (options?: MultiProviderSyncTriggerOptions) => {
      if (multiProviderLockRef.current) return;
      multiProviderLockRef.current = true;
      const silent = Boolean(options?.silent);
      const chosenSources =
        options?.sourceIds && options.sourceIds.length > 0
          ? options.sourceIds
          : (settingsRef.current.multiProviderSync?.enabledSourceIds as MultiProviderSyncTriggerOptions['sourceIds']) ||
            undefined;

      try {
        setMultiProviderSyncState((prev) => ({
          ...prev,
          busy: true,
          errorText: '',
          progressText: 'جاري مزامنة نتائج ورزنامات الدوريات والرابطات الجهوية والسلة...',
        }));

        const res = await authFetch('/api/multi-provider/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(chosenSources?.length ? { sourceIds: chosenSources } : {}),
          }),
        });
        const json = (await res.json().catch(() => ({}))) as MultiProviderSyncPayload & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            typeof json?.error === 'string'
              ? json.error
              : 'تعذرت المزامنة الموحدة لمصادر البطولات.'
          );
        }

        const prevMatchesSnapshot = matchesRef.current;
        const merged = mergeMultiProviderIntoCatalog(
          {
            categories: categoriesRef.current,
            teams: teamsRef.current,
            matches: prevMatchesSnapshot,
            adjustments: adjustmentsRef.current,
          },
          json,
          settingsRef.current
        );
        const compacted = compactAndClassifyCatalog({
          categories: merged.categories,
          teams: merged.teams,
          matches: merged.matches,
          adjustments: merged.adjustments,
          topScorers: topScorersRef.current,
          settings: settingsRef.current,
        });

        categoriesRef.current = compacted.categories;
        teamsRef.current = compacted.teams;
        matchesRef.current = compacted.matches;
        adjustmentsRef.current = compacted.adjustments;
        topScorersRef.current = compacted.topScorers;
        setCategories(compacted.categories);
        setTeams(compacted.teams);
        setMatches(compacted.matches);
        setAdjustments(compacted.adjustments);
        setTopScorers(compacted.topScorers);
        checkFavoriteTeamGoalAlertsRef.current(prevMatchesSnapshot, compacted.matches);

        persistSportsDataDocRef.current('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: sportsRef.current,
          categories: compacted.categories,
          teams: compacted.teams,
          matches: compacted.matches,
          athletes: athletesRef.current,
          adjustments: compacted.adjustments,
          topScorers: compacted.topScorers,
        });

        const summary = `المزامنة الموحدة (${json.syncedSources?.length || 0} مصادر): ${merged.upsertedMatches} مباراة · ${merged.updatedStandings} صف ترتيب · +${merged.addedTeams} فريق ✓`;
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          multiProviderSync: {
            ...(settingsRef.current.multiProviderSync || {}),
            lastSyncedAt: new Date().toISOString(),
            lastSyncStatus: 'ok',
            lastSyncSummary: summary,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setImportHistory((prev) =>
          [
            {
              id: `imp-mp-sync-${Date.now()}`,
              fileName: `multi-provider (${json.syncedSources?.length || 0} sources)`,
              format: 'multi_provider',
              importedMatches: merged.upsertedMatches,
              importedTeams: merged.addedTeams,
              skippedDuplicates: 0,
              errorsCount: json.warnings?.length || 0,
              createdBy: 'sync',
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 30)
        );

        setMultiProviderSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: '',
          lastBulletins: json.bulletins || [],
          lastWarnings: json.warnings || [],
        }));
        if (!silent) {
          showToast(summary);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذرت المزامنة الموحدة لمصادر البطولات.';
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          multiProviderSync: {
            ...(settingsRef.current.multiProviderSync || {}),
            lastSyncStatus: 'error',
            lastSyncSummary: msg,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setMultiProviderSyncState((prev) => ({
          ...prev,
          busy: false,
          progressText: '',
          errorText: msg,
        }));
        if (!silent) {
          showToast(msg);
        }
      } finally {
        multiProviderLockRef.current = false;
      }
    },
    [showToast]
  );

  // Timed automatic multi-provider sync when enabled by admin/editor
  const multiProviderAutoEnabled = Boolean(settings.multiProviderSync?.enabled);
  const multiProviderIntervalMinutes = settings.multiProviderSync?.intervalMinutes || 60;
  useEffect(() => {
    if (!multiProviderAutoEnabled || !canFootballDataSync) {
      setMultiProviderSyncState((prev) =>
        prev.nextAutoSyncAt === null ? prev : { ...prev, nextAutoSyncAt: null }
      );
      return;
    }
    const intervalMs = Math.max(15, multiProviderIntervalMinutes) * 60_000;
    const lastSyncMs = settingsRef.current.multiProviderSync?.lastSyncedAt
      ? new Date(settingsRef.current.multiProviderSync.lastSyncedAt).getTime()
      : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs >= intervalMs;

    setMultiProviderSyncState((prev) => ({
      ...prev,
      nextAutoSyncAt: Date.now() + intervalMs,
    }));

    const startupTimer = isStale
      ? window.setTimeout(() => {
          void handleTriggerMultiProviderSync({ silent: true });
        }, 9000)
      : null;

    const timer = window.setInterval(() => {
      setMultiProviderSyncState((prev) => ({
        ...prev,
        nextAutoSyncAt: Date.now() + intervalMs,
      }));
      void handleTriggerMultiProviderSync({ silent: true });
    }, intervalMs);

    return () => {
      if (startupTimer !== null) window.clearTimeout(startupTimer);
      window.clearInterval(timer);
    };
  }, [
    multiProviderAutoEnabled,
    multiProviderIntervalMinutes,
    canFootballDataSync,
    handleTriggerMultiProviderSync,
  ]);

  // The Odds API: One-time free sports/tournaments import + Admin visibility control + 500/month scheduled sync
  const handleImportOddsSportsOnce = useCallback(async () => {
    if (oddsApiLockRef.current) return;
    oddsApiLockRef.current = true;
    try {
      setOddsApiSyncState((prev) => ({
        ...prev,
        busySports: true,
        errorText: '',
        progressText: 'جاري استيراد قائمة البطولات والرياضات من The Odds API (مجاناً)...',
      }));

      const res = await authFetch('/api/odds-api/sports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceRefresh: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof json?.error === 'string'
            ? json.error
            : 'تعذر استيراد قائمة البطولات من The Odds API.'
        );
      }

      const incomingSports = Array.isArray(json.sports)
        ? (json.sports as OddsApiDiscoveredSport[])
        : [];
      const incomingTeams = Array.isArray(json.teams)
        ? (json.teams as IncomingOddsTeamDto[])
        : [];
      const incomingMatches = Array.isArray(json.matches)
        ? (json.matches as IncomingOddsMatchDto[])
        : [];
      const incomingStandings = Array.isArray(json.standings)
        ? (json.standings as IncomingOddsStandingDto[])
        : [];
      const incomingScorers = Array.isArray(json.scorers)
        ? (json.scorers as Parameters<typeof mergeOddsApiMatchesIntoCatalog>[1]['scorers'])
        : [];
      const incomingLeagueLogos =
        json.leagueLogos && typeof json.leagueLogos === 'object'
          ? (json.leagueLogos as Record<string, string>)
          : undefined;
      const prevCfg = settingsRef.current.oddsApiSync || {};
      const prevDiscoveredSet = new Set((prevCfg.discoveredSports || []).map((s) => s.key));
      const nextVisible = new Set(prevCfg.visibleSportKeys || []);
      const nextSelected = new Set(prevCfg.selectedSportKeys || []);

      // Auto-link matching existing competitions & keep already-visible primary competitions visible
      let matchedExistingCount = 0;
      for (const s of incomingSports) {
        const matched = matchOddsSportToExistingNode(
          s,
          categoriesRef.current,
          prevCfg.mappedNodeBySportKey
        );
        if (matched) {
          matchedExistingCount += 1;
          if (!prevDiscoveredSet.has(s.key) && !matched.isHidden) {
            nextVisible.add(s.key);
          }
        }
      }

      setOddsApiSyncState((prev) => ({
        ...prev,
        progressText: 'جاري تنظيم البطولات والأندية والشعارات...',
      }));
      await new Promise((resolve) => setTimeout(resolve, 0));

      const linkedRes = applyOddsApiTournamentVisibility({
        categories: categoriesRef.current,
        discoveredSports: incomingSports,
        enabledKeys: Array.from(nextSelected),
        visibleKeys: Array.from(nextVisible),
        mappedNodeBySportKey: prevCfg.mappedNodeBySportKey,
        leagueLogos: incomingLeagueLogos,
        suppressionSettings: settingsRef.current,
      });

      const mergedCatalog = mergeOddsApiMatchesIntoCatalog(
        {
          categories: linkedRes.categories,
          teams: teamsRef.current,
          matches: matchesRef.current,
          athletes: athletesRef.current,
          adjustments: adjustmentsRef.current,
          topScorers: topScorersRef.current,
        },
        {
          teams: incomingTeams,
          matches: incomingMatches,
          standings: incomingStandings,
          scorers: incomingScorers,
          leagueLogos: incomingLeagueLogos,
          discoveredSports: incomingSports,
          mappedNodeBySportKey: prevCfg.mappedNodeBySportKey,
          visibleKeys: Array.from(nextVisible),
          suppressionSettings: settingsRef.current,
        }
      );

      const nextSports = ensureDiscoveredSportsInConfig(
        sportsRef.current,
        mergedCatalog.categories
      );
      if (nextSports !== sportsRef.current) {
        sportsRef.current = nextSports;
        setSports(nextSports);
      }

      categoriesRef.current = mergedCatalog.categories;
      teamsRef.current = mergedCatalog.teams;
      matchesRef.current = mergedCatalog.matches;
      athletesRef.current = mergedCatalog.athletes;
      adjustmentsRef.current = mergedCatalog.adjustments;
      topScorersRef.current = mergedCatalog.topScorers;
      setCategories(mergedCatalog.categories);
      setTeams(mergedCatalog.teams);
      setMatches(mergedCatalog.matches);
      setAthletes(mergedCatalog.athletes);
      setAdjustments(mergedCatalog.adjustments);
      setTopScorers(mergedCatalog.topScorers);
      persistSportsDataDocRef.current('catalog', {
        catalogVersion: CATALOG_SCHEMA_VERSION,
        sports: nextSports,
        categories: mergedCatalog.categories,
        teams: mergedCatalog.teams,
        matches: mergedCatalog.matches,
        athletes: mergedCatalog.athletes,
        adjustments: mergedCatalog.adjustments,
        topScorers: mergedCatalog.topScorers,
      });

      const quota = json.quota || {};
      const compactedDiscovered = compactOddsSyncConfigForStorage(incomingSports);
      const summary = `تم استيراد ${incomingSports.length} بطولة + ${incomingTeams.length} نادٍ/منتخب بشعاراتهم وملاعبهم (0 نقطة Odds · ${matchedExistingCount} مربوطة بالمستورد الأول دون تكرار).`;
      const nextSettings: AppSettings = {
        ...settingsRef.current,
        oddsApiSync: {
          ...prevCfg,
          discoveredSports: compactedDiscovered,
          visibleSportKeys: Array.from(nextVisible),
          selectedSportKeys: Array.from(nextSelected),
          sportsImportedAt: new Date().toISOString(),
          lastSyncSummary: summary,
          lastSyncStatus: 'ok',
          ...(typeof quota.monthlyLimit === 'number' ? { quotaMonthlyLimit: quota.monthlyLimit } : {}),
          ...(typeof quota.used === 'number' ? { quotaUsed: quota.used } : {}),
          ...(typeof quota.remaining === 'number' ? { quotaRemaining: quota.remaining } : {}),
          ...(typeof quota.lastCost === 'number' ? { quotaLastCost: quota.lastCost } : {}),
          ...(typeof quota.monthKey === 'string' ? { quotaMonthKey: quota.monthKey } : {}),
        },
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      persistSportsDataDocRef.current('settings', { settings: nextSettings });
      setImportHistory((prev) =>
        [
          {
            id: `imp-odds-meta-${Date.now()}`,
            fileName: `the-odds-api (${incomingSports.length} بطولة)`,
            format: 'the-odds-api',
            importedMatches: incomingMatches.length,
            importedTeams: incomingTeams.length,
            skippedDuplicates: 0,
            errorsCount: 0,
            createdBy: 'sync',
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 30)
      );

      setOddsApiSyncState((prev) => ({
        ...prev,
        busySports: false,
        progressText: '',
        errorText: '',
        serverConfigured: true,
      }));
      showToast(summary);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر استيراد البطولات من The Odds API.';
      setOddsApiSyncState((prev) => ({
        ...prev,
        busySports: false,
        progressText: '',
        errorText: msg,
      }));
      showToast(msg);
    } finally {
      oddsApiLockRef.current = false;
    }
  }, [showToast]);

  const handleApplyOddsSelection = useCallback(
    (patch: {
      selectedSportKeys?: string[];
      visibleSportKeys?: string[];
      mappedNodeBySportKey?: Record<string, string>;
    }) => {
      const prevCfg = settingsRef.current.oddsApiSync || {};
      const nextSelected = patch.selectedSportKeys ?? prevCfg.selectedSportKeys ?? [];
      const nextVisible = patch.visibleSportKeys ?? prevCfg.visibleSportKeys ?? [];
      const nextMap = patch.mappedNodeBySportKey ?? prevCfg.mappedNodeBySportKey ?? {};

      const nextSettings: AppSettings = {
        ...settingsRef.current,
        oddsApiSync: {
          ...prevCfg,
          selectedSportKeys: nextSelected,
          visibleSportKeys: nextVisible,
          mappedNodeBySportKey: nextMap,
        },
      };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      persistSportsDataDocRef.current('settings', { settings: nextSettings });

      const visRes = applyOddsApiTournamentVisibility({
        categories: categoriesRef.current,
        discoveredSports: prevCfg.discoveredSports || [],
        enabledKeys: nextSelected,
        visibleKeys: nextVisible,
        mappedNodeBySportKey: nextMap,
        suppressionSettings: settingsRef.current,
      });

      if (
        visRes.createdCount > 0 ||
        visRes.linkedCount > 0 ||
        visRes.updatedVisibilityCount > 0
      ) {
        const nextSports = ensureDiscoveredSportsInConfig(sportsRef.current, visRes.categories);
        if (nextSports !== sportsRef.current) {
          sportsRef.current = nextSports;
          setSports(nextSports);
        }
        categoriesRef.current = visRes.categories;
        setCategories(visRes.categories);
        persistSportsDataDocRef.current('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: nextSports,
          categories: visRes.categories,
          teams: teamsRef.current,
          matches: matchesRef.current,
          athletes: athletesRef.current,
          adjustments: adjustmentsRef.current,
          topScorers: topScorersRef.current,
        });
      }
    },
    []
  );

  const handleSyncOddsScoresNow = useCallback(
    async (silent = false, isScheduledRun = false) => {
      if (oddsApiLockRef.current) return;
      oddsApiLockRef.current = true;
      try {
        const cfg = settingsRef.current.oddsApiSync || {};
        const syncMode = cfg.syncMode === 'selected_scores' ? 'selected_scores' : 'eco_single_credit';
        const selectedKeys = cfg.selectedSportKeys || [];
        if (syncMode === 'selected_scores' && selectedKeys.length === 0) {
          throw new Error('اختر بطولة واحدة على الأقل أو فعّل الوضع الاقتصادي الشامل.');
        }

        setOddsApiSyncState((prev) => ({
          ...prev,
          busyScores: true,
          errorText: '',
          progressText:
            syncMode === 'eco_single_credit'
              ? 'جاري جلب نتائج كل الرياضات والشعارات والملاعب دفعة واحدة (نقطة 1 فقط)...'
              : `جاري جلب النتائج ومزامنتها لـ ${selectedKeys.length} بطولة...`,
        }));

        const sportMetaByKey: Record<string, { group?: string; title?: string }> = {};
        for (const s of cfg.discoveredSports || []) {
          sportMetaByKey[s.key] = { group: s.group, title: s.title };
        }

        const res = await authFetch('/api/odds-api/sync-scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sportKeys: selectedKeys,
            daysFrom: typeof cfg.daysFrom === 'number' ? cfg.daysFrom : 0,
            mode: syncMode,
            sportMetaByKey,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof json?.error === 'string'
              ? json.error
              : 'تعذرت مزامنة النتائج من The Odds API.'
          );
        }

        const incomingMatches = Array.isArray(json.matches)
          ? (json.matches as IncomingOddsMatchDto[])
          : [];
        const incomingTeams = Array.isArray(json.teams)
          ? (json.teams as IncomingOddsTeamDto[])
          : [];
        const incomingStandings = Array.isArray(json.standings)
          ? (json.standings as IncomingOddsStandingDto[])
          : [];
        const incomingScorers = Array.isArray(json.scorers)
          ? (json.scorers as Parameters<typeof mergeOddsApiMatchesIntoCatalog>[1]['scorers'])
          : [];
        const incomingLeagueLogos =
          json.leagueLogos && typeof json.leagueLogos === 'object'
            ? (json.leagueLogos as Record<string, string>)
            : undefined;

        setOddsApiSyncState((prev) => ({
          ...prev,
          progressText: 'جاري دمج النتائج والشعارات والملاعب والتشكيلات...',
        }));
        await new Promise((resolve) => setTimeout(resolve, 0));

        const prevMatchesSnapshot = matchesRef.current;
        const merged = mergeOddsApiMatchesIntoCatalog(
          {
            categories: categoriesRef.current,
            teams: teamsRef.current,
            matches: prevMatchesSnapshot,
            athletes: athletesRef.current,
            adjustments: adjustmentsRef.current,
            topScorers: topScorersRef.current,
          },
          {
            matches: incomingMatches,
            teams: incomingTeams,
            standings: incomingStandings,
            scorers: incomingScorers,
            leagueLogos: incomingLeagueLogos,
            discoveredSports: cfg.discoveredSports || [],
            mappedNodeBySportKey: cfg.mappedNodeBySportKey,
            visibleKeys: cfg.visibleSportKeys || [],
            suppressionSettings: settingsRef.current,
          }
        );

        const nextSports = ensureDiscoveredSportsInConfig(sportsRef.current, merged.categories);
        if (nextSports !== sportsRef.current) {
          sportsRef.current = nextSports;
          setSports(nextSports);
        }

        categoriesRef.current = merged.categories;
        teamsRef.current = merged.teams;
        matchesRef.current = merged.matches;
        athletesRef.current = merged.athletes;
        adjustmentsRef.current = merged.adjustments;
        topScorersRef.current = merged.topScorers;
        setCategories(merged.categories);
        setTeams(merged.teams);
        setMatches(merged.matches);
        setAthletes(merged.athletes);
        setAdjustments(merged.adjustments);
        setTopScorers(merged.topScorers);
        checkFavoriteTeamGoalAlertsRef.current(prevMatchesSnapshot, merged.matches);

        persistSportsDataDocRef.current('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: nextSports,
          categories: merged.categories,
          teams: merged.teams,
          matches: merged.matches,
          athletes: merged.athletes,
          adjustments: merged.adjustments,
          topScorers: merged.topScorers,
        });

        const quota = json.quota || {};
        const maxRuns = Math.max(1, Math.min(500, Number(cfg.scheduleMaxRuns) || 10));
        const nextRunsDone = isScheduledRun
          ? (Number(cfg.scheduleRunsDone) || 0) + 1
          : Number(cfg.scheduleRunsDone) || 0;
        const remQuota =
          typeof quota.remaining === 'number'
            ? quota.remaining
            : cfg.quotaRemaining ?? 500;
        const shouldStopSchedule =
          remQuota <= 0 || (isScheduledRun && nextRunsDone >= maxRuns);

        const errsCount = Array.isArray(json.errors) ? json.errors.length : 0;
        const summary = `تمت مزامنة ${merged.upsertedMatches} مباراة من ${
          (json.syncedSportKeys || []).length
        } بطولة • +${merged.addedTeams} فريق • المتبقي ${remQuota}/500 شهرياً${
          errsCount > 0 ? ` (${errsCount} تنبيه)` : ' ✓'
        }`;

        const nextSettings: AppSettings = {
          ...settingsRef.current,
          oddsApiSync: {
            ...cfg,
            ...(cfg.discoveredSports
              ? { discoveredSports: compactOddsSyncConfigForStorage(cfg.discoveredSports) }
              : {}),
            lastSyncedAt: new Date().toISOString(),
            lastSyncStatus: errsCount > 0 && merged.upsertedMatches === 0 ? 'error' : 'ok',
            lastSyncSummary: summary,
            scheduleRunsDone: nextRunsDone,
            ...(shouldStopSchedule ? { scheduleEnabled: false } : {}),
            ...(typeof quota.monthlyLimit === 'number'
              ? { quotaMonthlyLimit: quota.monthlyLimit }
              : {}),
            ...(typeof quota.used === 'number' ? { quotaUsed: quota.used } : {}),
            ...(typeof quota.remaining === 'number' ? { quotaRemaining: quota.remaining } : {}),
            ...(typeof quota.lastCost === 'number' ? { quotaLastCost: quota.lastCost } : {}),
            ...(typeof quota.monthKey === 'string' ? { quotaMonthKey: quota.monthKey } : {}),
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });
        setImportHistory((prev) =>
          [
            {
              id: `imp-odds-scores-${Date.now()}`,
              fileName: `the-odds-api (${syncMode})`,
              format: 'the-odds-api',
              importedMatches: merged.upsertedMatches,
              importedTeams: merged.addedTeams,
              skippedDuplicates: 0,
              errorsCount: errsCount,
              createdBy: isScheduledRun ? 'auto-sync' : 'sync',
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ].slice(0, 30)
        );

        setOddsApiSyncState((prev) => ({
          ...prev,
          busyScores: false,
          progressText: '',
          errorText: '',
          serverConfigured: true,
        }));
        if (!silent) {
          showToast(summary);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'تعذرت مزامنة النتائج من The Odds API.';
        const prevCfg = settingsRef.current.oddsApiSync || {};
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          oddsApiSync: {
            ...prevCfg,
            lastSyncStatus: 'error',
            lastSyncSummary: msg,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });

        setOddsApiSyncState((prev) => ({
          ...prev,
          busyScores: false,
          progressText: '',
          errorText: msg,
        }));
        if (!silent) {
          showToast(msg);
        }
      } finally {
        oddsApiLockRef.current = false;
      }
    },
    [showToast]
  );

  // Admin Scheduled Execution Loop for The Odds API (Start Date/Time + Interval + Max Runs + 500/mo Quota Guard)
  const oddsScheduleEnabled = Boolean(settings.oddsApiSync?.scheduleEnabled);
  const oddsScheduleStartAt = settings.oddsApiSync?.scheduleStartAt || '';
  const oddsScheduleInterval = settings.oddsApiSync?.scheduleIntervalMinutes || 60;
  const oddsScheduleMaxRuns = settings.oddsApiSync?.scheduleMaxRuns || 10;
  const oddsScheduleRunsDone = settings.oddsApiSync?.scheduleRunsDone || 0;
  const oddsSelectedCount = settings.oddsApiSync?.selectedSportKeys?.length || 0;

  useEffect(() => {
    if (!oddsScheduleEnabled || !canFootballDataSync) {
      setOddsApiSyncState((prev) =>
        prev.nextAutoSyncAt === null ? prev : { ...prev, nextAutoSyncAt: null }
      );
      return;
    }

    const tick = () => {
      const evaluation = evaluateOddsScheduleDue({
        config: settingsRef.current.oddsApiSync,
        nowMs: Date.now(),
      });
      setOddsApiSyncState((prev) =>
        prev.nextAutoSyncAt === evaluation.nextRunAtMs
          ? prev
          : { ...prev, nextAutoSyncAt: evaluation.nextRunAtMs }
      );
      if (evaluation.exhausted && settingsRef.current.oddsApiSync?.scheduleEnabled) {
        const nextSettings: AppSettings = {
          ...settingsRef.current,
          oddsApiSync: {
            ...(settingsRef.current.oddsApiSync || {}),
            scheduleEnabled: false,
          },
        };
        settingsRef.current = nextSettings;
        setSettings(nextSettings);
        persistSportsDataDocRef.current('settings', { settings: nextSettings });
        return;
      }
      if (evaluation.isDue && !oddsApiLockRef.current) {
        handleSyncOddsScoresNow(true, true);
      }
    };

    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, [
    oddsScheduleEnabled,
    oddsScheduleStartAt,
    oddsScheduleInterval,
    oddsScheduleMaxRuns,
    oddsScheduleRunsDone,
    oddsSelectedCount,
    canFootballDataSync,
    handleSyncOddsScoresNow,
  ]);

  const handleBootstrapSupabaseConfig = useCallback(
    async (
      url: string,
      anonKey: string
    ): Promise<{ ok: boolean; tablesReady: boolean; messageAr: string }> => {
      if (sbConfigRef.current || getActiveSupabaseConfig()) {
        return {
          ok: false,
          tablesReady: false,
          messageAr:
            resolvedLang === 'ar'
              ? 'مشروع Supabase مربوط بالفعل. التعديل متاح للمشرف العام فقط من لوحة الإدارة.'
              : 'Supabase is already configured. Only the super admin can modify it.',
        };
      }
      const cfg = normalizeSupabaseConfig(url, anonKey);
      if (!cfg) {
        return {
          ok: false,
          tablesReady: false,
          messageAr:
            resolvedLang === 'ar'
              ? 'يرجى إدخال Project URL صحيح يبدأ بـ https:// مع Anon Public Key.'
              : 'Please enter a valid https:// Project URL and Anon Public Key.',
        };
      }
      const conn = await testSupabaseConnection(cfg);
      if (!conn.ok) {
        return {
          ok: false,
          tablesReady: false,
          messageAr: conn.messageAr,
        };
      }
      saveActiveSupabaseConfig(cfg);
      setSettings((prev) => {
        const next: AppSettings = {
          ...prev,
          supabaseUrl: cfg.url,
          supabaseAnonKey: cfg.anonKey,
        };
        saveLocal('settings', next);
        return next;
      });
      await syncSupabaseRuntimeConfigToServer(cfg);
      if (conn.tablesReady) {
        supabaseReadyRef.current = true;
      }
      setSupabaseReadyTick((n) => n + 1);
      showToast(conn.messageAr);
      return {
        ok: conn.ok,
        tablesReady: conn.tablesReady,
        messageAr: conn.messageAr,
      };
    },
    [resolvedLang, showToast]
  );

  const handleGoogleSignIn = async (): Promise<
    boolean | { ok: boolean; oauthUrl?: string; needsSupabaseSetup?: boolean }
  > => {
    if (!sbConfigRef.current && !getActiveSupabaseConfig()) {
      return { ok: false, needsSupabaseSetup: true };
    }
    try {
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      try {
        localStorage.removeItem('dzsport_tg_session_token');
      } catch {
        // Ignore storage errors
      }
      const res = await signInWithSupabaseGoogle();
      if (!res.redirected && res.oauthUrl) {
        return { ok: false, oauthUrl: res.oauthUrl };
      }
      showToast(
        resolvedLang === 'ar'
          ? 'جاري التوجيه لتسجيل الدخول عبر Google...'
          : 'Redirecting to Google Sign-In...'
      );
      return true;
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      throw new Error(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    try {
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      try {
        localStorage.removeItem('dzsport_tg_session_token');
      } catch {
        // Ignore storage errors
      }
      const user = await signInWithSupabaseEmail(email.trim(), password);
      setSupabaseUser(user);
      await syncSupabaseUserProfileWithCap(user, 2800);
      showToast(resolvedLang === 'ar' ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully');
    } catch (err) {
      throw new Error(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handleEmailSignUp = async (data: {
    email: string;
    password: string;
    fullName?: string;
    username?: string;
    birthYear?: number;
    country?: string;
    wilaya?: string;
  }) => {
    try {
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      try {
        localStorage.removeItem('dzsport_tg_session_token');
      } catch {
        // Ignore storage errors
      }
      const cleanEmail = data.email.trim();
      lastPendingEmailRef.current = cleanEmail;
      const emailBase = cleanEmail.split('@')[0]?.replace(/\s+/g, '_') || 'dzfan';
      const resolvedUsername = (data.username?.trim() || emailBase).slice(0, 32);
      const resolvedFullName = (data.fullName?.trim() || resolvedUsername).slice(0, 80);

      const signUpRes = await signUpWithSupabaseEmail({
        email: cleanEmail,
        password: data.password,
        fullName: resolvedFullName,
        username: resolvedUsername,
      });

      if (signUpRes.user) {
        saveLocal(`pendingProfile_${signUpRes.user.uid}`, {
          fullName: resolvedFullName,
          username: resolvedUsername,
          birthYear: data.birthYear,
          country: data.country || 'الجزائر',
          wilaya: data.wilaya || 'الجزائر',
        });
        if (!signUpRes.verificationSent) {
          setSupabaseUser(signUpRes.user);
          await syncSupabaseUserProfileWithCap(signUpRes.user, 2800);
        }
      }

      const registrationNumber = generateRegistrationNumber(
        signUpRes.user?.uid || cleanEmail
      );
      showToast(
        resolvedLang === 'ar'
          ? signUpRes.verificationSent
            ? 'تم إنشاء الحساب! تم إرسال رابط التأكيد إلى بريدك الإلكتروني.'
            : 'تم إنشاء الحساب بنجاح.'
          : 'Account created! Check your inbox to verify your email.'
      );
      return { verificationSent: signUpRes.verificationSent, registrationNumber };
    } catch (err) {
      throw new Error(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handlePasswordReset = async (email: string) => {
    try {
      await sendSupabasePasswordReset(email.trim());
      showToast(
        resolvedLang === 'ar'
          ? 'تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني.'
          : 'Password reset link sent to your email.'
      );
    } catch (err) {
      throw new Error(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = supabaseUser?.email || lastPendingEmailRef.current;
    if (!targetEmail) return;
    try {
      await resendSupabaseVerification(targetEmail);
      showToast(
        resolvedLang === 'ar'
          ? 'تمت إعادة إرسال رابط التفعيل إلى بريدك الإلكتروني.'
          : 'Verification email resent.'
      );
    } catch (err) {
      showToast(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handleRefreshAuthUser = async () => {
    try {
      const refreshed = await refreshSupabaseAuthUser();
      setSupabaseUser(refreshed);
      setAuthRefreshTick((n) => n + 1);
      if (refreshed) {
        await syncSupabaseUserProfileWithCap(refreshed, 2800);
        if (refreshed.emailVerified) {
          showToast(
            resolvedLang === 'ar'
              ? 'تم التحقق من بريدك الإلكتروني بنجاح!'
              : 'Email verified successfully!'
          );
        } else {
          showToast(
            resolvedLang === 'ar'
              ? 'لم يتم تأكيد البريد الإلكتروني بعد. افتح الرابط المرسل لبريدك.'
              : 'Email is not verified yet. Please click the link sent to your inbox.'
          );
        }
      }
    } catch (err) {
      showToast(formatSupabaseAuthError(err, resolvedLang === 'ar'));
    }
  };

  const handleTelegramVerified = (tgUser: {
    uid: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    sessionToken?: string;
  }) => {
    signOutSupabaseAuth().catch(() => {});
    setSupabaseUser(null);
    if (tgUser.sessionToken) {
      try {
        localStorage.setItem('dzsport_tg_session_token', tgUser.sessionToken);
      } catch {
        // Ignore storage error
      }
    }
    const profile: PublicUserProfile = {
      uid: tgUser.uid,
      username: tgUser.username,
      displayName: tgUser.displayName,
      registrationNumber: generateRegistrationNumber(tgUser.uid),
      avatarUrl: tgUser.avatarUrl,
      favoriteTeamIds: guestFavorites,
      favoriteNodeIds: guestFavoriteNodes,
      favoriteAthleteIds: guestFavoriteAthletes,
      ...(guestPrimaryTeamId ? { favoriteTeamId: guestPrimaryTeamId } : {}),
      isBanned: false,
      country: 'الجزائر',
      wilaya: 'الجزائر',
      authProvider: 'telegram',
      updatedAt: new Date().toISOString(),
    };
    setTelegramUser(profile);
    saveLocal('telegramUser', profile);
    setCurrentUser(profile);
    setPrivateUser(null);
    setPublicUsers((prev) => {
      if (prev.some((u) => u.uid === profile.uid)) {
        return prev.map((u) => (u.uid === profile.uid ? { ...u, ...profile } : u));
      }
      return [profile, ...prev];
    });
    showToast(
      resolvedLang === 'ar' ? 'تم تسجيل الدخول عبر تيليغرام بنجاح' : 'Signed in via Telegram'
    );
  };

  const handleChangePassword = async (newPassword: string) => {
    const clean = newPassword.trim();
    if (clean.length < 6) {
      throw new Error(
        resolvedLang === 'ar'
          ? 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.'
          : 'Password must be at least 6 characters.'
      );
    }
    if (supabaseUser) {
      try {
        await updateSupabaseUserPassword(clean);
        return;
      } catch (err) {
        throw new Error(formatSupabaseAuthError(err, resolvedLang === 'ar'));
      }
    }
    if (telegramUser) {
      let sessionToken = '';
      try {
        sessionToken = localStorage.getItem('dzsport_tg_session_token') || '';
      } catch {
        sessionToken = '';
      }
      const res = await fetch('/api/auth/telegram/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionToken, newPassword: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error ||
            (resolvedLang === 'ar'
              ? 'انتهت جلسة تيليغرام، أعد التحقق عبر البوت ثم احفظ كلمة السر.'
              : 'Telegram session expired; please re-verify via Telegram.')
        );
      }
      return;
    }
    throw new Error(
      resolvedLang === 'ar' ? 'يرجى تسجيل الدخول أولاً.' : 'Please sign in first.'
    );
  };

  const handleSignOut = async () => {
    try {
      const prevUid = supabaseUser?.uid || currentUser?.uid;
      await signOutSupabaseAuth().catch(() => {});
      setSupabaseUser(null);
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      if (prevUid) {
        try {
          localStorage.removeItem(`${STORAGE_PREFIX}authProfile_${prevUid}`);
          localStorage.removeItem(`${STORAGE_PREFIX}authPrivate_${prevUid}`);
        } catch {
          // Ignore storage error
        }
      }
      try {
        localStorage.removeItem('dzsport_tg_session_token');
      } catch {
        // Ignore storage error
      }
      setCurrentUser(null);
      setPrivateUser(null);
      setActiveEditor(null);
      setShowAdminPanel(false);
      showToast(resolvedLang === 'ar' ? 'تم تسجيل الخروج' : 'Signed out');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleSaveProfile = async (
    pubPatch: Partial<PublicUserProfile>,
    privPatch: Partial<PrivateUserProfile>
  ) => {
    if (!currentUser) return;

    const rawIncomingEmail = privPatch.email !== undefined ? privPatch.email.trim() : '';
    if (rawIncomingEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIncomingEmail)) {
      throw new Error(
        resolvedLang === 'ar' ? 'صيغة البريد الإلكتروني غير صالحة.' : 'Invalid email address format.'
      );
    }

    const prevCurrentUser = currentUser;
    const prevPrivateUser = privateUser;
    const prevTelegramUser = telegramUser;

    const cleanUsername = (pubPatch.username ?? currentUser.username ?? 'dzfan')
      .trim()
      .slice(0, 40);
    const safeUsername = cleanUsername.length >= 2 ? cleanUsername : `${cleanUsername}dz`.slice(0, 40);
    const safeDisplayName = (
      pubPatch.displayName ?? currentUser.displayName ?? safeUsername
    )
      .trim()
      .slice(0, 80) || safeUsername;
    const safeCountry = (pubPatch.country ?? currentUser.country ?? 'الجزائر').trim().slice(0, 60);
    const safeWilaya = (pubPatch.wilaya ?? currentUser.wilaya ?? 'الجزائر').trim().slice(0, 60);
    const nextPrimaryId =
      pubPatch.favoriteTeamId !== undefined
        ? (pubPatch.favoriteTeamId || '').trim().slice(0, 128)
        : (currentUser.favoriteTeamId || '').trim().slice(0, 128);

    const baseFavTeams = (pubPatch.favoriteTeamIds ?? currentUser.favoriteTeamIds ?? []).filter(Boolean);
    const mergedFavTeams =
      nextPrimaryId && !baseFavTeams.includes(nextPrimaryId)
        ? [nextPrimaryId, ...baseFavTeams].slice(0, 30)
        : baseFavTeams.slice(0, 30);
    const safeFavNodes = (currentUser.favoriteNodeIds ?? []).filter(Boolean).slice(0, 30);
    const safeFavAthletes = (currentUser.favoriteAthleteIds ?? []).filter(Boolean).slice(0, 50);

    const nextAvatarRaw =
      pubPatch.avatarUrl !== undefined ? pubPatch.avatarUrl.trim() : currentUser.avatarUrl;
    const safeAvatarUrl =
      nextAvatarRaw !== undefined && nextAvatarRaw.length <= 24576 ? nextAvatarRaw : currentUser.avatarUrl;

    const rawBirthYear = Number(privPatch.birthYear ?? privateUser?.birthYear);
    const safeBirthYear =
      Number.isFinite(rawBirthYear) && rawBirthYear >= 1920 && rawBirthYear <= 2025
        ? Math.round(rawBirthYear)
        : undefined;
    const safeEmail = (
      privPatch.email ?? privateUser?.email ?? supabaseUser?.email ?? ''
    )
      .trim()
      .slice(0, 160);
    const safeFullName = (
      privPatch.fullName ?? privateUser?.fullName ?? safeDisplayName
    )
      .trim()
      .slice(0, 100) || safeDisplayName;
    const safePinHint = (privPatch.pinHint ?? privateUser?.pinHint ?? '').trim().slice(0, 32);

    const nextPub: PublicUserProfile = {
      ...currentUser,
      username: safeUsername,
      displayName: safeDisplayName,
      avatarUrl: safeAvatarUrl || undefined,
      favoriteTeamId: nextPrimaryId || undefined,
      favoriteTeamIds: mergedFavTeams,
      favoriteNodeIds: safeFavNodes,
      favoriteAthleteIds: safeFavAthletes,
      country: safeCountry || undefined,
      wilaya: safeWilaya || undefined,
      updatedAt: new Date().toISOString(),
    };
    const nextPriv: PrivateUserProfile | null =
      privateUser || safeEmail.length >= 3
        ? {
            uid: currentUser.uid,
            fullName: safeFullName,
            email: safeEmail,
            birthYear: safeBirthYear,
            country: safeCountry || undefined,
            wilaya: safeWilaya || undefined,
            pinHint: safePinHint || undefined,
            createdAt: privateUser?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        : null;

    setCurrentUser(nextPub);
    saveLocal(`authProfile_${nextPub.uid}`, nextPub);
    setPublicUsers((prev) => mergePublicUsersLists([nextPub], prev));
    if (nextPriv) {
      setPrivateUser(nextPriv);
      saveLocal(`authPrivate_${nextPriv.uid}`, nextPriv);
    }
    if (!supabaseUser && telegramUser) {
      setTelegramUser(nextPub);
      saveLocal('telegramUser', nextPub);
    }

    const cfg = sbConfigRef.current;
    if (supabaseUser && cfg && supabaseReadyRef.current) {
      try {
        await upsertSupabasePublicUser(cfg, {
          ...nextPub,
          uid: supabaseUser.uid,
          authProvider: 'supabase',
        });
        if (nextPriv && safeEmail.length >= 3) {
          await upsertSupabasePrivateUser(cfg, {
            ...nextPriv,
            uid: supabaseUser.uid,
          });
        }
      } catch (err) {
        setCurrentUser(prevCurrentUser);
        saveLocal(`authProfile_${prevCurrentUser.uid}`, prevCurrentUser);
        setPublicUsers((prev) => mergePublicUsersLists([prevCurrentUser], prev));
        setPrivateUser(prevPrivateUser);
        if (prevPrivateUser) {
          saveLocal(`authPrivate_${prevPrivateUser.uid}`, prevPrivateUser);
        }
        if (!supabaseUser && prevTelegramUser) {
          setTelegramUser(prevTelegramUser);
          saveLocal('telegramUser', prevTelegramUser);
        }
        throw new Error(
          err instanceof Error && err.message
            ? err.message
            : resolvedLang === 'ar'
            ? 'تعذر حفظ تعديلات الحساب في Supabase.'
            : 'Failed to save profile changes to Supabase.'
        );
      }
    }
    showToast(resolvedLang === 'ar' ? 'تم الحفظ ✓ — تم تحديث بياناتك بنجاح' : 'Saved ✓ — Profile updated');
  };

  const handleDeleteAccount = async () => {
    const targetUid = supabaseUser?.uid || telegramUser?.uid || currentUser?.uid;
    if (!targetUid) return;
    const clearSessionStorage = () => {
      try {
        localStorage.removeItem(`${STORAGE_PREFIX}authProfile_${targetUid}`);
        localStorage.removeItem(`${STORAGE_PREFIX}authPrivate_${targetUid}`);
        localStorage.removeItem('dzsport_tg_session_token');
      } catch {
        // Ignore storage error
      }
    };

    if (supabaseUser) {
      try {
        const cfg = sbConfigRef.current;
        if (cfg && supabaseReadyRef.current) {
          await deleteSupabaseUserAccountRows(cfg, supabaseUser.uid);
        }
        await authFetch('/api/auth/account', { method: 'DELETE' }).catch(() => {});
        await signOutSupabaseAuth();
        clearSessionStorage();
        setSupabaseUser(null);
        setTelegramUser(null);
        saveLocal('telegramUser', null);
        setCurrentUser(null);
        setPrivateUser(null);
        setPublicUsers((prev) => prev.filter((u) => u.uid !== targetUid));
        setActiveEditor(null);
        setShowAdminPanel(false);
        setDrawerOpen(false);
        showToast(resolvedLang === 'ar' ? 'تم حذف الحساب نهائياً' : 'Account permanently deleted');
      } catch (err) {
        showToast(formatSupabaseAuthError(err, resolvedLang === 'ar'));
      }
      return;
    }

    if (telegramUser || currentUser) {
      clearSessionStorage();
      setTelegramUser(null);
      saveLocal('telegramUser', null);
      setCurrentUser(null);
      setPrivateUser(null);
      setPublicUsers((prev) => prev.filter((u) => u.uid !== targetUid));
      setActiveEditor(null);
      setShowAdminPanel(false);
      setDrawerOpen(false);
      showToast(resolvedLang === 'ar' ? 'تم حذف الحساب نهائياً' : 'Account permanently deleted');
    }
  };

  // Helper to upsert current user's public fields safely
  const syncUserPublicFields = async (
    patch: Parameters<typeof patchSupabasePublicUser>[2],
    fullFallback: PublicUserProfile
  ) => {
    const cfg = sbConfigRef.current;
    if (!supabaseUser || !cfg || !supabaseReadyRef.current) return;
    try {
      await patchSupabasePublicUser(cfg, supabaseUser.uid, patch);
    } catch {
      await upsertSupabasePublicUser(cfg, {
        ...fullFallback,
        uid: supabaseUser.uid,
        username: fullFallback.username.length >= 2 ? fullFallback.username.slice(0, 40) : 'dzfan',
        displayName: (fullFallback.displayName || 'مستخدم').slice(0, 80),
        favoriteTeamIds: (fullFallback.favoriteTeamIds || []).slice(0, 30),
        favoriteNodeIds: (fullFallback.favoriteNodeIds || []).slice(0, 30),
        favoriteAthleteIds: (fullFallback.favoriteAthleteIds || []).slice(0, 50),
        authProvider: 'supabase',
      });
    }
  };

  const canExportImages =
    isAdminMode ||
    Boolean(activeEditor?.active && editorHasPermission(activeEditor, 'export'));

  const handleOpenShareCard = (payload: ShareCardPayload) => {
    if (!canExportImages) {
      showToast(
        resolvedLang === 'ar'
          ? 'تصميم وتحميل صور المباريات والترتيب مخصص للأدمن والمحرر المصرح له فقط.'
          : 'Image export is restricted to Admin & authorized Editors.'
      );
      return;
    }
    setShareCardPayload(payload);
  };

  // Favorites management
  const handleToggleFavoriteTeam = async (teamId: string) => {
    const clickedTeam = teamsRef.current.find((t) => t.id === teamId);
    const aliasIds = clickedTeam
      ? getTeamClubAliasIds(clickedTeam, teamsRef.current, categoriesRef.current)
      : new Set<string>([teamId]);
    const exists = favoriteTeamIds.some((id) => aliasIds.has(id));
    const nextFavs = (exists
      ? favoriteTeamIds.filter((id) => !aliasIds.has(id))
      : [...favoriteTeamIds, teamId]
    ).slice(0, 30);

    if (currentUser) {
      const clearPrimary =
        exists && Boolean(currentUser.favoriteTeamId && aliasIds.has(currentUser.favoriteTeamId));
      const nextPrimary = clearPrimary ? '' : currentUser.favoriteTeamId;
      const updatedUser: PublicUserProfile = {
        ...currentUser,
        favoriteTeamIds: nextFavs,
        favoriteTeamId: nextPrimary || undefined,
      };
      setCurrentUser(updatedUser);
      if (!supabaseUser && telegramUser) {
        setTelegramUser(updatedUser);
        saveLocal('telegramUser', updatedUser);
      }
      if (supabaseUser) {
        try {
          await syncUserPublicFields(
            {
              favoriteTeamIds: nextFavs,
              ...(clearPrimary ? { favoriteTeamId: null } : {}),
            },
            updatedUser
          );
        } catch (err) {
          console.warn('Favorite sync fallback:', err);
        }
      }
    } else {
      setGuestFavorites(nextFavs);
      if (exists && guestPrimaryTeamId && aliasIds.has(guestPrimaryTeamId)) {
        setGuestPrimaryTeamId('');
      }
    }
  };

  const handleToggleFavoriteNode = async (nodeId: string) => {
    const exists = favoriteNodeIds.includes(nodeId);
    const nextNodes = exists
      ? favoriteNodeIds.filter((id) => id !== nodeId)
      : [...favoriteNodeIds, nodeId].slice(0, 30);

    if (currentUser) {
      const updatedUser: PublicUserProfile = {
        ...currentUser,
        favoriteNodeIds: nextNodes,
      };
      setCurrentUser(updatedUser);
      if (!supabaseUser && telegramUser) {
        setTelegramUser(updatedUser);
        saveLocal('telegramUser', updatedUser);
      }
      if (supabaseUser) {
        try {
          await syncUserPublicFields({ favoriteNodeIds: nextNodes }, updatedUser);
        } catch (err) {
          console.warn('Favorite group sync fallback:', err);
        }
      }
    } else {
      setGuestFavoriteNodes(nextNodes);
    }

    showToast(
      exists
        ? resolvedLang === 'ar'
          ? 'تمت إزالة المجموعة من المفضلة'
          : 'Group removed from favorites'
        : resolvedLang === 'ar'
        ? 'تمت إضافة المجموعة إلى المفضلة كأولوية ★'
        : 'Group added to favorites priority ★'
    );
  };

  const handleToggleFavoriteAthlete = async (athleteId: string) => {
    const exists = favoriteAthleteIds.includes(athleteId);
    const nextAthletes = exists
      ? favoriteAthleteIds.filter((id) => id !== athleteId)
      : [...favoriteAthleteIds, athleteId].slice(0, 50);

    if (currentUser) {
      const updatedUser: PublicUserProfile = {
        ...currentUser,
        favoriteAthleteIds: nextAthletes,
      };
      setCurrentUser(updatedUser);
      if (!supabaseUser && telegramUser) {
        setTelegramUser(updatedUser);
        saveLocal('telegramUser', updatedUser);
      }
      if (supabaseUser) {
        try {
          await syncUserPublicFields({ favoriteAthleteIds: nextAthletes }, updatedUser);
        } catch (err) {
          console.warn('Favorite athlete sync fallback:', err);
        }
      }
    } else {
      setGuestFavoriteAthletes(nextAthletes);
    }

    showToast(
      exists
        ? resolvedLang === 'ar'
          ? 'تمت إزالة الرياضي من المفضلة'
          : 'Athlete removed from favorites'
        : resolvedLang === 'ar'
        ? 'تمت إضافة الرياضي إلى المفضلة ★'
        : 'Athlete added to favorites ★'
    );
  };

  const handleSetPrimaryTeam = async (teamId: string) => {
    const currentPrimary = currentUser
      ? currentUser.favoriteTeamId || ''
      : guestPrimaryTeamId;
    const isTurningOff = currentPrimary === teamId;
    const nextPrimary = isTurningOff ? '' : teamId;
    const nextFavs = (
      isTurningOff
        ? favoriteTeamIds
        : favoriteTeamIds.includes(teamId)
        ? favoriteTeamIds
        : [teamId, ...favoriteTeamIds]
    ).slice(0, 30);

    if (currentUser) {
      const updatedUser: PublicUserProfile = {
        ...currentUser,
        favoriteTeamId: nextPrimary || undefined,
        favoriteTeamIds: nextFavs,
      };
      setCurrentUser(updatedUser);
      if (!supabaseUser && telegramUser) {
        setTelegramUser(updatedUser);
        saveLocal('telegramUser', updatedUser);
      }
      if (supabaseUser) {
        try {
          await syncUserPublicFields(
            {
              favoriteTeamId: nextPrimary || null,
              favoriteTeamIds: nextFavs,
            },
            updatedUser
          );
        } catch (err) {
          console.warn('Primary team sync fallback:', err);
        }
      }
    } else {
      setGuestFavorites(nextFavs);
      setGuestPrimaryTeamId(nextPrimary);
    }
    showToast(
      isTurningOff
        ? resolvedLang === 'ar'
          ? 'تم الحفظ ✓ — تم إخفاء شعار الفريق من بجانب صورتك'
          : 'Saved ✓ — Team badge hidden from profile'
        : resolvedLang === 'ar'
        ? 'تم الحفظ ✓ — تم تفعيل شعار الفريق المفضل بجانب صورتك'
        : 'Saved ✓ — Favorite team badge shown beside profile photo'
    );
  };

  // News Interactions
  const handleToggleLike = async (articleId: string) => {
    const isLiked = likedIds.includes(articleId);
    const delta = isLiked ? -1 : 1;
    setLikedIds((prev) =>
      isLiked ? prev.filter((id) => id !== articleId) : [...prev, articleId]
    );
    const target = articles.find((a) => a.id === articleId);
    const nextCount = Math.max(0, (target?.likesCount || 0) + delta);
    const nowIso = new Date().toISOString();
    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId ? { ...a, likesCount: nextCount, updatedAt: nowIso } : a
      )
    );

    const cfg = sbConfigRef.current;
    if (supabaseUser && cfg && supabaseReadyRef.current) {
      try {
        await setSupabaseNewsLike(cfg, articleId, supabaseUser.uid, !isLiked);
        await patchSupabaseNewsArticle(cfg, articleId, { likesCount: nextCount });
      } catch {
        // Non-blocking like sync
      }
    }
  };

  const handleShareArticle = async (article: NewsArticle) => {
    const nextCount = (article.repostsCount || 0) + 1;
    const nowIso = new Date().toISOString();
    setArticles((prev) =>
      prev.map((a) =>
        a.id === article.id ? { ...a, repostsCount: nextCount, updatedAt: nowIso } : a
      )
    );
    const cfg = sbConfigRef.current;
    if (cfg && supabaseReadyRef.current) {
      patchSupabaseNewsArticle(cfg, article.id, { repostsCount: nextCount }).catch(() => {});
    }

    const title = getLocalizedText(article.titleAr, article.titleLatin, resolvedLang);
    const text = `${title}\n— DZ PRO SPORT`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${text}\n${window.location.href}`);
        showToast(
          resolvedLang === 'ar' ? 'تم نسخ رابط الخبر لإعادة النشر' : 'Article link copied to share'
        );
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const handleAddComment = async (
    articleId: string,
    text: string,
    parentId?: string
  ): Promise<boolean> => {
    const isNewsModerator =
      isAdminMode ||
      editorHasPermission(activeEditor, 'news') ||
      editorHasPermission(activeEditor, 'moderation');
    const isBanActive = isUserCurrentlyBanned(currentUser);
    if ((!currentUser && !isNewsModerator) || isBanActive) {
      if (isBanActive) {
        showToast(t.bannedNotice);
      }
      return false;
    }
    const targetArticle = articles.find((a) => a.id === articleId);
    if (targetArticle?.commentsLocked && !isNewsModerator) {
      showToast(
        resolvedLang === 'ar'
          ? 'تم إغلاق التعليقات على هذا المنشور من قبل الإدارة.'
          : 'Comments are locked on this post.'
      );
      return false;
    }
    if (settings.globalChatFrozen && !isAdminMode) {
      showToast(
        resolvedLang === 'ar'
          ? 'تم تجميد الدردشة والتعليقات مؤقتاً من قبل الإدارة.'
          : 'Comments are temporarily frozen by administration.'
      );
      return false;
    }

    const scanRes = scanContentForLinksAndAds({
      text,
      isAdminAuthor: isAdminMode,
      policy: settings.chatModerationPolicy,
      groupId: 'news_comments',
    });
    if (!scanRes.allowed) {
      showToast(
        scanRes.reasonAr ||
          (resolvedLang === 'ar'
            ? 'يمنع نشر الروابط أو الإشهارات في التعليقات.'
            : 'Links and promotional ads are blocked in comments.')
      );
      return false;
    }

    const primaryTeam = teams.find((tm) => tm.id === currentUser?.favoriteTeamId);
    const commentId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const safeLogo =
      primaryTeam?.logoUrl && primaryTeam.logoUrl.length <= 1024
        ? primaryTeam.logoUrl
        : undefined;
    const safeAvatar =
      currentUser?.avatarUrl && currentUser.avatarUrl.length <= 1024
        ? currentUser.avatarUrl
        : isAdminMode
          ? '/assets/aistudio/1794934818169_33209f3f.jpg'
          : undefined;

    const existingList = commentsByArticle[articleId] || [];
    const targetParent = parentId ? existingList.find((c) => c.id === parentId) : undefined;
    const resolvedParentId = targetParent?.parentId ? targetParent.parentId : parentId;

    const authorId = currentUser?.uid || (isAdminMode ? 'admin' : activeEditor?.id || 'editor');
    const authorName = isAdminMode
      ? settings.adminCommentName
      : currentUser?.displayName || currentUser?.username || activeEditor?.name || 'DZ PRO SPORT';

    const newComment: NewsComment = {
      id: commentId,
      authorId,
      authorName,
      ...(safeAvatar ? { authorAvatarUrl: safeAvatar } : {}),
      authorBadge: currentUser?.badge || undefined,
      authorFavoriteLogo: safeLogo,
      isAdminAuthor: isAdminMode || isNewsModerator,
      ...(resolvedParentId ? { parentId: resolvedParentId } : {}),
      text,
      likesCount: 0,
      dislikesCount: 0,
      likedByIds: [],
      dislikedByIds: [],
      likedByAuthor: false,
      createdAt: new Date().toISOString(),
    };

    setCommentsByArticle((prev) => ({
      ...prev,
      [articleId]: [...(prev[articleId] || []), newComment],
    }));

    const target = articles.find((a) => a.id === articleId);
    const nextCommentsCount = (target?.commentsCount || 0) + 1;
    const nowIso = new Date().toISOString();
    setArticles((prev) =>
      prev.map((a) =>
        a.id === articleId ? { ...a, commentsCount: nextCommentsCount, updatedAt: nowIso } : a
      )
    );

    const sbCfg = sbConfigRef.current;
    if (sbCfg && supabaseReadyRef.current) {
      insertSupabaseNewsComment(sbCfg, articleId, newComment).catch(() => {});
      patchSupabaseNewsArticle(sbCfg, articleId, { commentsCount: nextCommentsCount }).catch(() => {});
    }
    return true;
  };

  const handleReactComment = async (
    articleId: string,
    commentId: string,
    reaction: 'like' | 'dislike' | 'author_like'
  ) => {
    const isNewsModerator =
      isAdminMode ||
      editorHasPermission(activeEditor, 'news') ||
      editorHasPermission(activeEditor, 'moderation');

    if (reaction === 'author_like') {
      if (!isNewsModerator) return;
    } else {
      if (!currentUser) {
        setDrawerOpen(true);
        return;
      }
      if (isUserCurrentlyBanned(currentUser)) {
        showToast(t.bannedNotice);
        return;
      }
    }

    const list = commentsByArticle[articleId] || [];
    const existing = list.find((c) => c.id === commentId);
    if (!existing) return;

    let updatedComment: NewsComment = existing;

    if (reaction === 'author_like') {
      const nextVal = !existing.likedByAuthor;
      updatedComment = { ...existing, likedByAuthor: nextVal };
    } else {
      const uid = currentUser!.uid;
      const prevLiked = Array.isArray(existing.likedByIds) ? existing.likedByIds : [];
      const prevDisliked = Array.isArray(existing.dislikedByIds) ? existing.dislikedByIds : [];
      let nextLiked = [...prevLiked];
      let nextDisliked = [...prevDisliked];

      if (reaction === 'like') {
        if (nextLiked.includes(uid)) {
          nextLiked = nextLiked.filter((id) => id !== uid);
        } else {
          nextLiked.push(uid);
          nextDisliked = nextDisliked.filter((id) => id !== uid);
        }
      } else {
        if (nextDisliked.includes(uid)) {
          nextDisliked = nextDisliked.filter((id) => id !== uid);
        } else {
          nextDisliked.push(uid);
          nextLiked = nextLiked.filter((id) => id !== uid);
        }
      }

      updatedComment = {
        ...existing,
        likedByIds: nextLiked,
        dislikedByIds: nextDisliked,
        likesCount: nextLiked.length,
        dislikesCount: nextDisliked.length,
      };
    }

    setCommentsByArticle((prev) => ({
      ...prev,
      [articleId]: (prev[articleId] || []).map((c) =>
        c.id === commentId ? updatedComment : c
      ),
    }));

    const sbCfg = sbConfigRef.current;
    if (sbCfg && supabaseReadyRef.current) {
      updateSupabaseNewsComment(sbCfg, commentId, updatedComment).catch(() => {});
    }
  };

  const handleDeleteComment = async (articleId: string, commentId: string) => {
    const existing = commentsByArticle[articleId] || [];
    const childIds = existing.filter((c) => c.parentId === commentId).map((c) => c.id);
    const removedCount = existing.some((c) => c.id === commentId) ? 1 + childIds.length : 0;

    setCommentsByArticle((prev) => ({
      ...prev,
      [articleId]: (prev[articleId] || []).filter(
        (c) => c.id !== commentId && c.parentId !== commentId
      ),
    }));
    const target = articles.find((a) => a.id === articleId);
    const nextCount = Math.max(0, (target?.commentsCount || removedCount) - removedCount);
    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? { ...a, commentsCount: nextCount } : a))
    );
    const sbCfg = sbConfigRef.current;
    if (sbCfg && supabaseReadyRef.current) {
      deleteSupabaseNewsComment(sbCfg, commentId).catch(() => {});
      childIds.forEach((cid) => deleteSupabaseNewsComment(sbCfg, cid).catch(() => {}));
      patchSupabaseNewsArticle(sbCfg, articleId, { commentsCount: nextCount }).catch(() => {});
    }
  };

  const handleCreateArticle = async (
    draft: Omit<NewsArticle, 'id' | 'likesCount' | 'commentsCount' | 'repostsCount' | 'createdAt'>
  ) => {
    const id = `news-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const shouldPin = Boolean(isAdminMode && draft.isPinned);
    const { isPinned: _dropPin, pinnedAt: _dropPinAt, updatedAt: _dropUpd, ...cleanDraft } = draft;
    const newArticle: NewsArticle = {
      ...cleanDraft,
      id,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      ...(shouldPin ? { isPinned: true, pinnedAt: nowIso } : {}),
    };
    setArticles((prev) => [newArticle, ...prev]);
    const cfg = sbConfigRef.current;
    if (canWriteNewsToSupabase && cfg && supabaseReadyRef.current) {
      try {
        await upsertSupabaseNewsArticle(cfg, newArticle);
      } catch (err) {
        console.warn('Supabase create article warning:', err);
      }
    }
  };

  const handleUpdateArticle = async (updated: NewsArticle) => {
    const nowIso = new Date().toISOString();
    const existing = articles.find((a) => a.id === updated.id);
    const nextPinned = isAdminMode ? Boolean(updated.isPinned) : Boolean(existing?.isPinned);
    const nextPinnedAt = nextPinned
      ? updated.pinnedAt || existing?.pinnedAt || nowIso
      : undefined;

    const nextItem: NewsArticle = {
      ...updated,
      isPinned: nextPinned,
      ...(nextPinnedAt ? { pinnedAt: nextPinnedAt } : { pinnedAt: undefined }),
      updatedAt: nowIso,
    };

    setArticles((prev) => prev.map((a) => (a.id === updated.id ? nextItem : a)));
    showToast(resolvedLang === 'ar' ? 'تم تحديث المنشور بنجاح' : 'Post updated');

    const cfg = sbConfigRef.current;
    if (canWriteNewsToSupabase && cfg && supabaseReadyRef.current) {
      try {
        await upsertSupabaseNewsArticle(cfg, nextItem);
      } catch (err) {
        console.warn('Supabase update article warning:', err);
      }
    }
  };

  const handleTogglePinArticle = async (articleId: string) => {
    if (!isAdminMode) return;
    const target = articles.find((a) => a.id === articleId);
    if (!target) return;

    const nextPinned = !target.isPinned;
    const nowIso = new Date().toISOString();
    const updatedTarget: NewsArticle = {
      ...target,
      isPinned: nextPinned,
      pinnedAt: nextPinned ? nowIso : undefined,
      updatedAt: nowIso,
    };

    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? updatedTarget : a))
    );

    showToast(
      nextPinned
        ? resolvedLang === 'ar'
          ? 'تم تثبيت المنشور الهام في الأعلى'
          : t.pinPost
        : resolvedLang === 'ar'
          ? 'تم إلغاء تثبيت المنشور'
          : t.unpinPost
    );

    const cfg = sbConfigRef.current;
    if (isVerifiedSupabaseAdmin && cfg && supabaseReadyRef.current) {
      try {
        await upsertSupabaseNewsArticle(cfg, updatedTarget);
      } catch (err) {
        console.warn('Supabase pin article warning:', err);
      }
    }
  };

  const handleToggleLockArticleComments = async (articleId: string) => {
    const canManageNews =
      isAdminMode ||
      editorHasPermission(activeEditor, 'news') ||
      editorHasPermission(activeEditor, 'moderation');
    if (!canManageNews) return;
    const target = articles.find((a) => a.id === articleId);
    if (!target) return;

    const nextLocked = !target.commentsLocked;
    const nowIso = new Date().toISOString();
    const updatedTarget: NewsArticle = {
      ...target,
      commentsLocked: nextLocked,
      updatedAt: nowIso,
    };
    setArticles((prev) =>
      prev.map((a) => (a.id === articleId ? updatedTarget : a))
    );
    showToast(
      nextLocked
        ? resolvedLang === 'ar'
          ? 'تم إغلاق التعليقات على المنشور'
          : 'Post comments locked'
        : resolvedLang === 'ar'
        ? 'تم فتح التعليقات على المنشور'
        : 'Post comments unlocked'
    );

    const cfg = sbConfigRef.current;
    if (canWriteNewsToSupabase && cfg && supabaseReadyRef.current) {
      try {
        await upsertSupabaseNewsArticle(cfg, updatedTarget);
      } catch (err) {
        console.warn('Supabase lock article warning:', err);
      }
    }
  };

  const handleDeleteArticle = async (articleId: string) => {
    setArticles((prev) => prev.filter((a) => a.id !== articleId));
    const cfg = sbConfigRef.current;
    if (canWriteNewsToSupabase && cfg && supabaseReadyRef.current) {
      deleteSupabaseNewsArticle(cfg, articleId).catch(() => {});
    }
  };

  // Notifications
  const handleSendNotification = async (
    draft: Omit<AppNotification, 'id' | 'createdAt'>
  ) => {
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const item: AppNotification = {
      ...draft,
      id,
      createdAt: new Date().toISOString(),
    };
    setNotifications((prev) => [item, ...prev].slice(0, 60));
    const cfg = sbConfigRef.current;
    if (canWriteResultsToSupabase && cfg && supabaseReadyRef.current) {
      try {
        await insertSupabaseNotification(cfg, item);
      } catch (err) {
        console.warn('Supabase notification write warning:', err);
      }
    }
  };

  const handleDeleteNotification = async (id: string) => {
    if (!isVerifiedSupabaseAdmin) return;
    setNotifications((prev) => prev.filter((item) => item.id !== id));
    const cfg = sbConfigRef.current;
    if (cfg && supabaseReadyRef.current) {
      deleteSupabaseNotification(cfg, id).catch(() => {});
    }
  };

  const handleDeletePublicUser = async (uid: string) => {
    if (!isVerifiedSupabaseAdmin) return;
    setPublicUsers((prev) => prev.filter((u) => u.uid !== uid));
    const cfg = sbConfigRef.current;
    if (cfg && supabaseReadyRef.current) {
      deleteSupabaseUserAccountRows(cfg, uid).catch(() => {});
    }
    showToast(
      resolvedLang === 'ar' ? 'تم حذف حساب المستخدم بنجاح ✓' : 'User deleted ✓'
    );
  };

  const handleClearAuditLogs = async () => {
    if (!isVerifiedSupabaseAdmin) return;
    const prevIds = auditLogs.map((l) => l.id);
    setAuditLogs([]);
    const cfg = sbConfigRef.current;
    if (cfg && supabaseReadyRef.current && prevIds.length > 0) {
      deleteSupabaseAuditLogsByIds(cfg, prevIds).catch(() => {});
    }
    showToast(
      resolvedLang === 'ar' ? 'تم تصفير سجل التدقيق الإداري ✓' : 'Audit log cleared ✓'
    );
  };

  const handlePruneOldSnapshots = useCallback(
    async (keepLatestId?: string, silent = false): Promise<number> => {
      if (!isVerifiedSupabaseAdmin) return 0;

      const localRes = pruneSnapshotsKeepLatest(snapshots);
      let deletedCount = localRes.removedIds.length;
      const cfg = sbConfigRef.current;

      if (cfg && supabaseReadyRef.current) {
        try {
          const remoteSnaps = await fetchSupabaseSnapshots(cfg, 50);
          if (remoteSnaps.length > 0) {
            const orderedIds = remoteSnaps.map((d) => d.id);
            const idsToDelete = collectSnapshotIdsToDelete(orderedIds, keepLatestId);
            const keepId =
              keepLatestId && orderedIds.includes(keepLatestId) ? keepLatestId : orderedIds[0];
            const keepSnap = remoteSnaps.find((d) => d.id === keepId);

            if (idsToDelete.length > 0) {
              await Promise.all(
                idsToDelete.map((id) => deleteSupabaseSnapshot(cfg, id).catch(() => {}))
              );
              deletedCount = Math.max(deletedCount, idsToDelete.length);
            }

            setSnapshots(keepSnap ? [keepSnap] : localRes.kept);
          } else {
            setSnapshots(localRes.kept);
          }
        } catch (err) {
          console.warn('Prune old snapshots warning:', err);
          setSnapshots(localRes.kept);
        }
      } else {
        setSnapshots(localRes.kept);
      }

      if (!silent) {
        showToast(
          deletedCount > 0
            ? resolvedLang === 'ar'
              ? `تم حذف ${deletedCount} نسخة قديمة والإبقاء على آخر نسخة فقط ✓`
              : `Deleted ${deletedCount} old snapshots and kept only the latest ✓`
            : resolvedLang === 'ar'
            ? 'لا توجد نسخ قديمة — تم الإبقاء على آخر نسخة فقط ✓'
            : 'No old snapshots found — only the latest is kept ✓'
        );
      }
      return deletedCount;
    },
    [isVerifiedSupabaseAdmin, snapshots, resolvedLang, showToast]
  );

  const checkFavoriteTeamGoalAlerts = useCallback(
    (prevMatchesList: MatchItem[], nextMatchesList: MatchItem[]) => {
      if (!favoriteGoalAlertsRef.current) return;
      const favIds = favoriteTeamIdsRef.current;
      if (!favIds || favIds.length === 0) return;

      const currentTeams = teamsRef.current;
      const favAliasSet = new Set<string>();
      for (const fid of favIds) {
        const tm = currentTeams.find((item) => item.id === fid);
        if (tm) {
          getTeamClubAliasIds(tm, currentTeams, categoriesRef.current).forEach((id) =>
            favAliasSet.add(id)
          );
        } else {
          favAliasSet.add(fid);
        }
      }
      if (favAliasSet.size === 0) return;

      const prevMap = new Map(prevMatchesList.map((m) => [m.id, m]));
      const isAr = resolvedLangRef.current === 'ar';

      for (const nextM of nextMatchesList) {
        if (nextM.homeScore === null || nextM.awayScore === null) continue;
        const involvesFav = favAliasSet.has(nextM.homeTeamId) || favAliasSet.has(nextM.awayTeamId);
        if (!involvesFav) continue;

        const prevM = prevMap.get(nextM.id);
        if (!prevM || prevM.homeScore === null || prevM.awayScore === null) continue;

        const homeIncreased = nextM.homeScore > prevM.homeScore;
        const awayIncreased = nextM.awayScore > prevM.awayScore;
        if (!homeIncreased && !awayIncreased) continue;

        const alertKey = `${nextM.id}:${nextM.homeScore}-${nextM.awayScore}`;
        if (notifiedGoalKeysRef.current.has(alertKey)) continue;
        notifiedGoalKeysRef.current.add(alertKey);
        if (notifiedGoalKeysRef.current.size > 300) {
          const oldest = notifiedGoalKeysRef.current.values().next().value;
          if (oldest) notifiedGoalKeysRef.current.delete(oldest);
        }

        const home = currentTeams.find((tItem) => tItem.id === nextM.homeTeamId);
        const away = currentTeams.find((tItem) => tItem.id === nextM.awayTeamId);
        if (!home || !away) continue;

        const scoringSide = homeIncreased ? 'home' : 'away';
        const latestGoal = [...(nextM.events || [])]
          .reverse()
          .find(
            (ev) =>
              ev.side === scoringSide &&
              (ev.type === 'goal' || ev.type === 'penalty_goal' || ev.type === 'own_goal' || ev.type === 'et_goal')
          );
        const scorerName = latestGoal
          ? isAr
            ? latestGoal.playerAr || latestGoal.playerLatin
            : latestGoal.playerLatin || latestGoal.playerAr
          : '';
        const minuteTxt = latestGoal?.minute ? ` (${latestGoal.minute}')` : '';

        const scoreLineAr = `${home.nameAr} ${nextM.homeScore} - ${nextM.awayScore} ${away.nameAr}`;
        const scoreLineLatin = `${home.nameLatin} ${nextM.homeScore} - ${nextM.awayScore} ${away.nameLatin}`;
        const titleAr = `⚽ هدف! ${homeIncreased ? home.nameAr : away.nameAr}`;
        const titleLatin = `⚽ GOAL! ${homeIncreased ? home.nameLatin : away.nameLatin}`;
        const msgAr = scorerName ? `${scorerName}${minuteTxt} · ${scoreLineAr}` : scoreLineAr;
        const msgLatin = scorerName ? `${scorerName}${minuteTxt} · ${scoreLineLatin}` : scoreLineLatin;

        showToast(isAr ? `${titleAr}: ${msgAr}` : `${titleLatin}: ${msgLatin}`);

        const targetTeamId = favAliasSet.has(nextM.homeTeamId) ? home.id : away.id;
        setNotifications((prev) =>
          [
            {
              id: `goal-${nextM.id}-${nextM.homeScore}-${nextM.awayScore}`,
              targetType: 'team' as const,
              teamId: targetTeamId,
              titleAr,
              titleLatin,
              messageAr: msgAr,
              messageLatin: msgLatin,
              createdAt: new Date().toISOString(),
            },
            ...prev.filter(
              (item) => item.id !== `goal-${nextM.id}-${nextM.homeScore}-${nextM.awayScore}`
            ),
          ].slice(0, 60)
        );

        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(isAr ? titleAr : titleLatin, {
              body: isAr ? msgAr : msgLatin,
            });
          } catch {
            // ignore notification errors in restricted iframes
          }
        }
      }
    },
    [showToast]
  );

  const checkFavoriteTeamGoalAlertsRef = useRef(checkFavoriteTeamGoalAlerts);
  checkFavoriteTeamGoalAlertsRef.current = checkFavoriteTeamGoalAlerts;

  const handleToggleFavoriteGoalAlerts = useCallback(() => {
    setFavoriteGoalAlerts((prev) => {
      const next = !prev;
      if (
        next &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        Notification.requestPermission().catch(() => undefined);
      }
      showToast(
        resolvedLangRef.current === 'ar'
          ? next
            ? 'تم تفعيل تنبيهات أهداف الفرق المفضلة ✓'
            : 'تم إيقاف تنبيهات أهداف الفرق المفضلة'
          : next
          ? 'Favorite team goal alerts enabled ✓'
          : 'Favorite team goal alerts paused'
      );
      return next;
    });
  }, [showToast]);

  // Catalog Updates (debounced Supabase serialization so manual UI stays instant)
  const saveCatalogToSupabase = useCallback(
    (patch: Partial<{
      sports: CustomSportConfig[];
      categories: CategoryNode[];
      teams: Team[];
      matches: MatchItem[];
      athletes: AthleteItem[];
      adjustments: StandingManualAdjustment[];
      topScorers: TopScorerItem[];
    }>) => {
      if (patch.sports) sportsRef.current = patch.sports;
      if (patch.categories) categoriesRef.current = patch.categories;
      if (patch.teams) teamsRef.current = patch.teams;
      if (patch.matches) matchesRef.current = patch.matches;
      if (patch.athletes) athletesRef.current = patch.athletes;
      if (patch.adjustments) adjustmentsRef.current = patch.adjustments;
      if (patch.topScorers) topScorersRef.current = patch.topScorers;

      catalogDirtyRef.current = true;
      if (catalogFlushTimerRef.current !== null) {
        window.clearTimeout(catalogFlushTimerRef.current);
      }
      catalogFlushTimerRef.current = window.setTimeout(() => {
        catalogFlushTimerRef.current = null;
        catalogDirtyRef.current = false;
        persistSportsDataDoc('catalog', {
          catalogVersion: CATALOG_SCHEMA_VERSION,
          sports: sportsRef.current,
          categories: categoriesRef.current,
          teams: teamsRef.current,
          matches: matchesRef.current,
          athletes: athletesRef.current,
          adjustments: adjustmentsRef.current,
          topScorers: topScorersRef.current,
        });
      }, 1600);
    },
    [persistSportsDataDoc]
  );

  const handleUpdateMatches = (
    nextMatches: MatchItem[],
    updatedOrBatch?: MatchItem | MatchItem[]
  ) => {
    const compactedMatches = compactChangedMatches(
      matches,
      nextMatches,
      (m) => compactMatchItem(m).match,
      updatedOrBatch
    );
    checkFavoriteTeamGoalAlerts(matches, compactedMatches);
    setMatches(compactedMatches);
    saveCatalogToSupabase({ matches: compactedMatches });

    const changedList = Array.isArray(updatedOrBatch)
      ? updatedOrBatch
      : updatedOrBatch
      ? [updatedOrBatch]
      : [];

    // Settle predictions automatically when one or more matches finish
    const finishedMatches = changedList.filter(
      (m) => m.status === 'finished' && m.homeScore !== null && m.awayScore !== null
    );
    if (finishedMatches.length > 0) {
      const finishedById = new Map(finishedMatches.map((m) => [m.id, m]));
      const nextPreds = predictions.map((p) => {
        const fm = finishedById.get(p.matchId);
        if (!fm) return p;
        const matchSport = categories.find((c) => c.id === fm.nodeId)?.sportType;
        const ev = evaluateMatchPrediction(p, fm, matchSport);
        return {
          ...p,
          awardedPoints: ev.totalPoints,
          settled: true,
        };
      });
      setPredictions(nextPreds);

      const cfg = sbConfigRef.current;
      if (canWriteResultsToSupabase && cfg && supabaseReadyRef.current) {
        nextPreds
          .filter((p) => finishedById.has(p.matchId))
          .forEach((p) => {
            upsertSupabasePrediction(cfg, p).catch(() => {});
          });

        if (isVerifiedSupabaseAdmin) {
          const nextBoard = buildPredictionLeaderboard(
            publicUsers,
            nextPreds,
            compactedMatches,
            currentUser,
            categories
          );
          nextBoard.forEach((entry) => {
            patchSupabasePublicUser(cfg, entry.uid, {
              scorePoints: entry.totalPoints,
            }).catch(() => {});
          });
        }
      }
    }

    // Auto-notify users following either team when match finishes or goes live
    changedList.forEach((updatedMatch) => {
      if (updatedMatch.status === 'finished' || updatedMatch.status === 'live') {
        const home = teams.find((tm) => tm.id === updatedMatch.homeTeamId);
        const away = teams.find((tm) => tm.id === updatedMatch.awayTeamId);
        if (home && away && updatedMatch.homeScore !== null && updatedMatch.awayScore !== null) {
          const statusWordAr = updatedMatch.status === 'finished' ? 'نهاية المباراة' : 'تحديث مباشر';
          const statusWordLatin = updatedMatch.status === 'finished' ? 'Full Time' : 'Live Update';
          const msgAr = `${home.nameAr} ${updatedMatch.homeScore} - ${updatedMatch.awayScore} ${away.nameAr}`;
          const msgLatin = `${home.nameLatin} ${updatedMatch.homeScore} - ${updatedMatch.awayScore} ${away.nameLatin}`;

          handleSendNotification({
            targetType: 'team',
            teamId: home.id,
            titleAr: `${statusWordAr}: ${home.nameAr}`,
            titleLatin: `${statusWordLatin}: ${home.nameLatin}`,
            messageAr: msgAr,
            messageLatin: msgLatin,
          });
          if (away.id !== home.id) {
            handleSendNotification({
              targetType: 'team',
              teamId: away.id,
              titleAr: `${statusWordAr}: ${away.nameAr}`,
              titleLatin: `${statusWordLatin}: ${away.nameLatin}`,
              messageAr: msgAr,
              messageLatin: msgLatin,
            });
          }
        }
      }
    });
  };

  const enrichSyncTimerRef = useRef<number | null>(null);
  const saveCatalogToSupabaseRef = useRef(saveCatalogToSupabase);
  saveCatalogToSupabaseRef.current = saveCatalogToSupabase;

  const handleEnrichMatch = useCallback((matchId: string, patch: Partial<MatchItem>) => {
    setMatches((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        if (m.id !== matchId) return m;
        if (m.dataPriorityPolicy === 'admin_override') return m;
        changed = true;
        const prevEvents = m.events || [];
        const patchEvents = patch.events || [];
        const patchHasRich = patchEvents.some(
          (ev) =>
            ev.type === 'goal' ||
            ev.type === 'penalty_goal' ||
            ev.type === 'own_goal' ||
            ev.type === 'yellow' ||
            ev.type === 'red'
        );
        const mergedEvents =
          patchEvents.length > 0 && (patchEvents.length >= prevEvents.length || patchHasRich)
            ? patchEvents
            : m.events;
        const mergedStats = patch.stats ? { ...(m.stats || {}), ...patch.stats } : m.stats;

        return compactMatchItem({
          ...m,
          ...patch,
          // Keep existing core fields if patch omitted them
          events: mergedEvents,
          stats: mergedStats,
          lineupHome:
            patch.lineupHome && patch.lineupHome.length > 0 ? patch.lineupHome : m.lineupHome,
          lineupAway:
            patch.lineupAway && patch.lineupAway.length > 0 ? patch.lineupAway : m.lineupAway,
          lineupHomeDetails:
            patch.lineupHomeDetails && patch.lineupHomeDetails.length > 0
              ? patch.lineupHomeDetails
              : m.lineupHomeDetails,
          lineupAwayDetails:
            patch.lineupAwayDetails && patch.lineupAwayDetails.length > 0
              ? patch.lineupAwayDetails
              : m.lineupAwayDetails,
          subsHome: patch.subsHome && patch.subsHome.length > 0 ? patch.subsHome : m.subsHome,
          subsAway: patch.subsAway && patch.subsAway.length > 0 ? patch.subsAway : m.subsAway,
          coachHome: patch.coachHome || m.coachHome,
          coachAway: patch.coachAway || m.coachAway,
          formationHome: patch.formationHome || m.formationHome,
          formationAway: patch.formationAway || m.formationAway,
          venueName: patch.venueName || m.venueName,
          referee: patch.referee || m.referee,
        }).match;
      });
      if (changed) {
        matchesRef.current = next;
        if (patch.homeScore !== undefined || patch.awayScore !== undefined) {
          checkFavoriteTeamGoalAlertsRef.current(prev, next);
        }
        // Admin/Editor enrichment pushes batched updates up to Firestore cloud for all 100k+ users
        if (canWriteResultsRef.current) {
          if (enrichSyncTimerRef.current !== null) {
            window.clearTimeout(enrichSyncTimerRef.current);
          }
          enrichSyncTimerRef.current = window.setTimeout(() => {
            enrichSyncTimerRef.current = null;
            saveCatalogToSupabaseRef.current({ matches: matchesRef.current });
          }, 3000);
        }
        return next;
      }
      return prev;
    });
  }, []);

  const handleEnrichMatchBatch = useCallback(
    (patches: Array<{ matchId: string; patch: Partial<MatchItem> }>) => {
      if (patches.length === 0) return;
      const patchMap = new Map(patches.map((p) => [p.matchId, p.patch]));
      let scoreChanged = false;
      setMatches((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          const patch = patchMap.get(m.id);
          if (!patch) return m;
          if (m.dataPriorityPolicy === 'admin_override') return m;
          changed = true;
          if (patch.homeScore !== undefined || patch.awayScore !== undefined) {
            scoreChanged = true;
          }
          const prevEvents = m.events || [];
          const patchEvents = patch.events || [];
          const patchHasRich = patchEvents.some(
            (ev) =>
              ev.type === 'goal' ||
              ev.type === 'penalty_goal' ||
              ev.type === 'own_goal' ||
              ev.type === 'yellow' ||
              ev.type === 'red'
          );
          const mergedEvents =
            patchEvents.length > 0 && (patchEvents.length >= prevEvents.length || patchHasRich)
              ? patchEvents
              : m.events;
          const mergedStats = patch.stats ? { ...(m.stats || {}), ...patch.stats } : m.stats;

          return compactMatchItem({
            ...m,
            ...patch,
            events: mergedEvents,
            stats: mergedStats,
            lineupHome:
              patch.lineupHome && patch.lineupHome.length > 0 ? patch.lineupHome : m.lineupHome,
            lineupAway:
              patch.lineupAway && patch.lineupAway.length > 0 ? patch.lineupAway : m.lineupAway,
            lineupHomeDetails:
              patch.lineupHomeDetails && patch.lineupHomeDetails.length > 0
                ? patch.lineupHomeDetails
                : m.lineupHomeDetails,
            lineupAwayDetails:
              patch.lineupAwayDetails && patch.lineupAwayDetails.length > 0
                ? patch.lineupAwayDetails
                : m.lineupAwayDetails,
            subsHome: patch.subsHome && patch.subsHome.length > 0 ? patch.subsHome : m.subsHome,
            subsAway: patch.subsAway && patch.subsAway.length > 0 ? patch.subsAway : m.subsAway,
            coachHome: patch.coachHome || m.coachHome,
            coachAway: patch.coachAway || m.coachAway,
            formationHome: patch.formationHome || m.formationHome,
            formationAway: patch.formationAway || m.formationAway,
            venueName: patch.venueName || m.venueName,
            referee: patch.referee || m.referee,
          }).match;
        });
        if (changed) {
          matchesRef.current = next;
          if (scoreChanged) {
            checkFavoriteTeamGoalAlertsRef.current(prev, next);
          }
          if (canWriteResultsRef.current) {
            if (enrichSyncTimerRef.current !== null) {
              window.clearTimeout(enrichSyncTimerRef.current);
            }
            enrichSyncTimerRef.current = window.setTimeout(() => {
              enrichSyncTimerRef.current = null;
              saveCatalogToSupabaseRef.current({ matches: matchesRef.current });
            }, 3000);
          }
          return next;
        }
        return prev;
      });
    },
    []
  );

  // Free Pre-Match Predictions (locked strictly before kickoff)
  const predictionsByMatch = useMemo(() => {
    const map = new Map<string, MatchPrediction>();
    if (!currentUser) return map;
    predictions.forEach((p) => {
      if (p.userId === currentUser.uid) {
        map.set(p.matchId, p);
      }
    });
    return map;
  }, [predictions, currentUser]);

  const leaderboard = useMemo(
    () =>
      buildPredictionLeaderboard(
        publicUsers,
        predictions.filter((p) => p.userId !== 'tg_987654321'),
        matches,
        currentUser,
        categories
      ),
    [publicUsers, predictions, matches, currentUser, categories]
  );

  const handleSubmitPrediction = async (
    match: MatchItem,
    patch: {
      outcome?: PredictionOutcome;
      overGoals?: PredictionOverGoals;
      homeOverGoals?: PredictionOverGoals;
      awayOverGoals?: PredictionOverGoals;
    }
  ) => {
    if (!isMatchPredictionOpen(match)) {
      showToast(
        resolvedLang === 'ar'
          ? 'انتهى وقت التوقع، التوقعات متاحة قبل بداية اللقاء فقط.'
          : t.predictionLocked
      );
      return;
    }
    if (!currentUser) {
      showToast(t.signInToPredict);
      setDrawerOpen(true);
      return;
    }
    if (isUserCurrentlyBanned(currentUser)) {
      showToast(t.bannedNotice);
      return;
    }

    const matchSport = categories.find((c) => c.id === match.nodeId)?.sportType;
    const allowGoals = !isNoGoalsPredictionSport(matchSport);

    const predId = buildPredictionDocId(currentUser.uid, match.id);
    const existing = predictions.find(
      (p) => p.id === predId || (p.userId === currentUser.uid && p.matchId === match.id)
    );
    const nowIso = new Date().toISOString();

    const nextOutcome =
      patch.outcome !== undefined
        ? existing?.outcome === patch.outcome
          ? undefined
          : patch.outcome
        : existing?.outcome;
    const nextOver = allowGoals
      ? patch.overGoals !== undefined
        ? existing?.overGoals === patch.overGoals
          ? undefined
          : patch.overGoals
        : existing?.overGoals
      : undefined;
    const nextHomeOver = allowGoals
      ? patch.homeOverGoals !== undefined
        ? existing?.homeOverGoals === patch.homeOverGoals
          ? undefined
          : patch.homeOverGoals
        : existing?.homeOverGoals
      : undefined;
    const nextAwayOver = allowGoals
      ? patch.awayOverGoals !== undefined
        ? existing?.awayOverGoals === patch.awayOverGoals
          ? undefined
          : patch.awayOverGoals
        : existing?.awayOverGoals
      : undefined;

    const hasAnyPick = Boolean(nextOutcome || nextOver || nextHomeOver || nextAwayOver);

    const updatedPred: MatchPrediction = {
      id: predId,
      userId: currentUser.uid,
      matchId: match.id,
      ...(nextOutcome ? { outcome: nextOutcome } : {}),
      ...(nextOver ? { overGoals: nextOver } : {}),
      ...(nextHomeOver ? { homeOverGoals: nextHomeOver } : {}),
      ...(nextAwayOver ? { awayOverGoals: nextAwayOver } : {}),
      awardedPoints: 0,
      settled: false,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setPredictions((prev) => {
      const rest = prev.filter((p) => p.id !== predId && !(p.userId === currentUser.uid && p.matchId === match.id));
      if (!hasAnyPick) {
        return rest;
      }
      return [updatedPred, ...rest];
    });

    showToast(
      !hasAnyPick
        ? resolvedLang === 'ar'
          ? 'تم إلغاء التوقع'
          : 'Prediction cleared'
        : resolvedLang === 'ar'
        ? 'تم حفظ توقعك المجاني بنجاح ✓'
        : 'Free prediction saved ✓'
    );

    const cfg = sbConfigRef.current;
    if (supabaseUser && cfg && supabaseReadyRef.current) {
      try {
        if (!hasAnyPick) {
          await deleteSupabasePrediction(cfg, predId).catch(() => {});
          return;
        }
        await upsertSupabasePrediction(cfg, {
          ...updatedPred,
          userId: supabaseUser.uid,
          awardedPoints: existing?.awardedPoints ?? 0,
          settled: Boolean(existing?.settled),
        });
      } catch (err) {
        console.warn('Prediction Supabase sync warning:', err);
      }
    }
  };

  // Relevant notifications count for current user/guest
  const relevantNotifications = useMemo(() => {
    return notifications.filter(
      (n) => n.targetType === 'all' || (n.teamId && favoriteTeamIds.includes(n.teamId))
    );
  }, [notifications, favoriteTeamIds]);

  const activePrimaryTeamId = currentUser
    ? currentUser.favoriteTeamId || ''
    : guestPrimaryTeamId;
  const primaryTeam = activePrimaryTeamId
    ? teams.find((tm) => tm.id === activePrimaryTeamId)
    : undefined;

  const visibleSports = useMemo(() => {
    const hidden = new Set(settings.hiddenSportIds || []);
    const filtered = sports.filter((s) => !hidden.has(s.id));
    return filtered.length > 0 ? filtered : sports;
  }, [sports, settings.hiddenSportIds]);

  const adminActorUid = supabaseUser?.uid || currentUser?.uid || activeEditor?.id || '';
  const adminActorName = isAdminMode
    ? settings.adminCommentName || 'Super Admin'
    : activeEditor?.name || currentUser?.displayName || 'مدوّن نتائج';

  const publicCategories = useMemo(
    () => categories.filter((c) => isCatalogItemVisibleToUser(c, { isAdmin: false })),
    [categories]
  );

  const publicTeams = useMemo(
    () => teams.filter((tm) => isCatalogItemVisibleToUser(tm, { isAdmin: false })),
    [teams]
  );

  const publicMatches = useMemo(
    () => matches.filter((m) => isCatalogItemVisibleToUser(m, { isAdmin: false })),
    [matches]
  );

  const adminVisibleCategories = useMemo(
    () =>
      isAdminMode
        ? categories
        : categories.filter((c) =>
            isCatalogItemVisibleToUser(c, { isAdmin: false, uid: adminActorUid })
          ),
    [categories, isAdminMode, adminActorUid]
  );

  const adminVisibleTeams = useMemo(
    () =>
      isAdminMode
        ? teams
        : teams.filter((tm) =>
            isCatalogItemVisibleToUser(tm, { isAdmin: false, uid: adminActorUid })
          ),
    [teams, isAdminMode, adminActorUid]
  );

  const adminVisibleMatches = useMemo(
    () =>
      isAdminMode
        ? matches
        : matches.filter((m) =>
            isCatalogItemVisibleToUser(m, { isAdmin: false, uid: adminActorUid })
          ),
    [matches, isAdminMode, adminActorUid]
  );

  const headerVisibleCategories = useMemo(
    () => filterVisibleCategories(publicCategories),
    [publicCategories]
  );

  const headerTeamSearchResults = useMemo(() => {
    const raw = searchQuery.trim();
    if (!raw) return [];
    const normAr = normalizeArabicText(raw);
    const lower = raw.toLowerCase();
    const visibleCatIds = new Set(headerVisibleCategories.map((c) => c.id));

    const scored: Array<{ team: Team; score: number; primaryNodeId?: string }> = [];
    for (const tm of publicTeams) {
      const nameArNorm = normalizeArabicText(tm.nameAr || '');
      const nameLatinLower = (tm.nameLatin || '').toLowerCase();
      const codeLower = (tm.shortCode || '').toLowerCase();
      const countryLower = (tm.countryName || tm.country || '').toLowerCase();
      const countryArNorm = normalizeArabicText(tm.countryName || '');

      let score = 0;
      if (nameArNorm === normAr || nameLatinLower === lower || codeLower === lower) score = 100;
      else if (nameArNorm.startsWith(normAr) || nameLatinLower.startsWith(lower)) score = 80;
      else if (nameArNorm.includes(normAr) || nameLatinLower.includes(lower) || codeLower.includes(lower)) score = 60;
      else if ((normAr && countryArNorm.includes(normAr)) || countryLower.includes(lower)) score = 35;

      if (score <= 0) continue;

      const primaryNodeId = (tm.nodeIds || []).find((nid) => visibleCatIds.has(nid)) || tm.nodeIds?.[0];
      scored.push({ team: tm, score, primaryNodeId });
    }

    scored.sort((a, b) => b.score - a.score || (a.team.nameAr || '').localeCompare(b.team.nameAr || ''));
    return scored.slice(0, 8);
  }, [searchQuery, publicTeams, headerVisibleCategories]);

  useEffect(() => {
    if (!headerSearchOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        headerSearchContainerRef.current &&
        !headerSearchContainerRef.current.contains(e.target as Node)
      ) {
        setHeaderSearchOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderSearchOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [headerSearchOpen]);

  const handleSaveShareTemplate = useCallback(
    (tpl: ShareTemplateConfig) => {
      const existing = settings.shareTemplates || [];
      const nextList = existing.some((item) => item.id === tpl.id)
        ? existing.map((item) => (item.id === tpl.id ? tpl : item))
        : [tpl, ...existing];
      const nextSettings: AppSettings = {
        ...settings,
        shareTemplates: nextList,
        selectedShareTemplateId: tpl.id,
      };
      setSettings(nextSettings);
      persistSportsDataDoc('settings', { settings: nextSettings });
      showToast(
        resolvedLang === 'ar' ? 'تم حفظ قالب التصميم بنجاح ✓' : 'Design template saved ✓'
      );
    },
    [settings, persistSportsDataDoc, resolvedLang, showToast]
  );

  const isAdVisibleForActiveTab =
    settings.adBannerVisible !== false &&
    (settings.adBannerPages?.[activeTab] ?? true);

  const hasActiveVisibleBanner =
    isAdVisibleForActiveTab &&
    banners.some((b) => b.active && b.imageUrl.trim());

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F5F7F6] dark:bg-[#051610] text-slate-900 dark:text-emerald-50 transition-colors">
      {/* Full-Screen Quiet-Luxury Deep Emerald Splash Screen (backgroundless DZ PRO SPORT logo) */}
      {showSplash && (
        <div
          onClick={() => setShowSplash(false)}
          role="button"
          tabIndex={0}
          aria-label="DZ PRO SPORT"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setShowSplash(false);
          }}
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 bg-[radial-gradient(circle_at_50%_44%,_#0F4A30_0%,_#072B1C_45%,_#04170F_80%,_#020C08_100%)] cursor-pointer select-none overflow-hidden transition-opacity duration-500 ${
            splashFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Soft atmospheric emerald & gold light behind the logo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="h-[320px] w-[320px] sm:h-[400px] sm:w-[400px] rounded-full bg-[radial-gradient(circle,rgba(26,122,78,0.28)_0%,rgba(212,175,55,0.08)_42%,transparent_74%)]" />
          </div>

          {/* Centerpiece: Backgroundless DZ PRO SPORT Logo */}
          <div className="relative z-10 flex flex-col items-center text-center max-w-xs w-full">
            <div className="dz-splash-crest relative flex items-center justify-center">
              <picture className="contents">
                <source srcSet="/assets/dz-header-logo.webp" type="image/webp" />
                <img
                  src="/assets/dz-header-logo.png"
                  alt="DZ PRO SPORT"
                  loading="eager"
                  decoding="async"
                  className="h-48 sm:h-60 w-auto object-contain select-none drop-shadow-[0_18px_40px_rgba(0,0,0,0.82)]"
                />
              </picture>
            </div>

            <div className="dz-splash-text mt-4 flex flex-col items-center w-full">
              <div className="h-[1px] w-20 sm:w-24 bg-gradient-to-r from-transparent via-[#D4AF37]/55 to-transparent" />
            </div>
          </div>
        </div>
      )}

      {/* Admin / Editor Full-Screen Workspace */}
      {showAdminPanel ? (
        <ErrorBoundary
          key={`admin-err-${adminPanelAttempt}`}
          onReset={() => setShowAdminPanel(false)}
          resetLabel={resolvedLang === 'ar' ? 'العودة للتطبيق' : 'Back to App'}
        >
          <Suspense
            fallback={
              <AdminWorkspaceFallback
                isArabic={resolvedLang === 'ar'}
                onCancel={() => setShowAdminPanel(false)}
                onRetry={() => {
                  preloadLazyModule(loadAdminPanel, true);
                  setAdminPanelAttempt((n) => n + 1);
                }}
              />
            }
          >
            <AdminPanel
              key={`admin-ws-${adminPanelAttempt}`}
              onExit={() => setShowAdminPanel(false)}
          isAdminMode={isAdminMode}
          currentActorUid={adminActorUid}
          activeEditor={activeEditor}
          sports={sports}
          categories={adminVisibleCategories}
          teams={adminVisibleTeams}
          matches={adminVisibleMatches}
          athletes={athletes}
          adjustments={adjustments}
          topScorers={topScorers}
          articles={articles}
          commentsByArticle={commentsByArticle}
          banners={banners}
          analytics={analytics}
          onRefreshAnalytics={fetchAdminAnalytics}
          publicUsers={publicUsers}
          editors={editors}
          settings={settings}
          onUpdateSports={(next) => {
            setSports(next);
            saveCatalogToSupabase({ sports: next });
          }}
          onUpdateCategories={(next) => {
            if (isAdminMode) {
              setCategories(next);
              saveCatalogToSupabase({ categories: next });
              return;
            }
            const hiddenFromActor = categories.filter(
              (c) => !isCatalogItemVisibleToUser(c, { isAdmin: false, uid: adminActorUid })
            );
            const res = reconcileActorCatalogWrite(adminVisibleCategories, next, {
              isAdmin: false,
              uid: adminActorUid,
              name: adminActorName,
            });
            const merged = [...res.items, ...hiddenFromActor];
            setCategories(merged);
            saveCatalogToSupabase({ categories: merged });
            if (res.blockedDeletesCount > 0) {
              showToast('لا يملك مدوّن النتائج صلاحية حذف أقسام لم يضفها');
            } else if (res.stampedPendingCount > 0) {
              showToast('تمت الإضافة بحالة (قيد المراجعة) بانتظار موافقة المدير ✓');
            }
          }}
          onUpdateTeams={(next) => {
            if (isAdminMode) {
              setTeams(next);
              saveCatalogToSupabase({ teams: next });
              return;
            }
            const hiddenFromActor = teams.filter(
              (tm) => !isCatalogItemVisibleToUser(tm, { isAdmin: false, uid: adminActorUid })
            );
            const res = reconcileActorCatalogWrite(adminVisibleTeams, next, {
              isAdmin: false,
              uid: adminActorUid,
              name: adminActorName,
            });
            const merged = [...res.items, ...hiddenFromActor];
            setTeams(merged);
            saveCatalogToSupabase({ teams: merged });
            if (res.blockedDeletesCount > 0) {
              showToast('لا يملك مدوّن النتائج صلاحية حذف فرق لم يضفها');
            } else if (res.stampedPendingCount > 0) {
              showToast('تمت إضافة النادي بحالة (قيد المراجعة) بانتظار موافقة المدير ✓');
            }
          }}
          onUpdateMatches={(next, updatedOrBatch) => {
            if (isAdminMode) {
              handleUpdateMatches(next, updatedOrBatch);
              return;
            }
            const hiddenFromActor = matches.filter(
              (m) => !isCatalogItemVisibleToUser(m, { isAdmin: false, uid: adminActorUid })
            );
            const res = reconcileActorCatalogWrite(adminVisibleMatches, next, {
              isAdmin: false,
              uid: adminActorUid,
              name: adminActorName,
            });
            const merged = [...res.items, ...hiddenFromActor];
            handleUpdateMatches(merged, updatedOrBatch);
            if (res.blockedDeletesCount > 0) {
              showToast('لا يملك مدوّن النتائج صلاحية حذف مباريات لم يضفها');
            } else if (res.stampedPendingCount > 0) {
              showToast('تمت إضافة المباراة بحالة (قيد المراجعة) بانتظار موافقة المدير ✓');
            }
          }}
          onUpdateAthletes={(next) => {
            setAthletes(next);
            saveCatalogToSupabase({ athletes: next });
          }}
          onUpdateAdjustments={(next) => {
            setAdjustments(next);
            saveCatalogToSupabase({ adjustments: next });
          }}
          onUpdateTopScorers={(next) => {
            setTopScorers(next);
            saveCatalogToSupabase({ topScorers: next });
          }}
          onCreateArticle={handleCreateArticle}
          onUpdateArticle={handleUpdateArticle}
          onTogglePinArticle={isAdminMode ? handleTogglePinArticle : undefined}
          onToggleLockArticleComments={handleToggleLockArticleComments}
          onDeleteArticle={handleDeleteArticle}
          onDeleteComment={handleDeleteComment}
          onAddComment={handleAddComment}
          onReactComment={handleReactComment}
          onUpdateBanners={(next) => {
            setBanners(next);
            persistSportsDataDoc('banners', { banners: next });
          }}
          onUpdatePublicUsers={(next) => {
            setPublicUsers(next);
            const cfg = sbConfigRef.current;
            if (
              cfg &&
              supabaseReadyRef.current &&
              (isVerifiedSupabaseAdmin || editorHasPermission(activeEditor, 'moderation'))
            ) {
              next.forEach((u) => {
                patchSupabasePublicUser(cfg, u.uid, {
                  ...(isVerifiedSupabaseAdmin ? { badge: u.badge || '' } : {}),
                  isBanned: u.isBanned,
                  bannedUntil: u.isBanned && u.bannedUntil ? u.bannedUntil : null,
                  banReasonAr: u.isBanned && u.banReasonAr ? u.banReasonAr : null,
                }).catch(() => {});
              });
            }
          }}
          onSendNotification={handleSendNotification}
          onUpdateEditors={(next) => {
            if (!isVerifiedSupabaseAdmin) return;
            const sanitizedNext = next
              .filter((ed) => ed.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase())
              .map((ed) => {
                const filteredPerms = Array.isArray(ed.permissions)
                  ? ed.permissions.filter((p) => p !== 'all')
                  : undefined;
                const safePerm: EditorPermission =
                  ed.permission === 'all'
                    ? filteredPerms && filteredPerms.length > 0
                      ? filteredPerms[0]
                      : 'news'
                    : ed.permission;
                return {
                  ...ed,
                  permission: safePerm,
                  ...(filteredPerms ? { permissions: filteredPerms.length > 0 ? filteredPerms : [safePerm] } : {}),
                };
              });
            const prevIds = new Set(editors.map((e) => e.id));
            const nextIds = new Set(sanitizedNext.map((e) => e.id));
            const removedIds = Array.from(prevIds).filter((id) => !nextIds.has(id));

            setEditors(sanitizedNext);

            const cfg = sbConfigRef.current;
            if (cfg && supabaseReadyRef.current) {
              removedIds.forEach((removedId) => {
                deleteSupabaseEditor(cfg, removedId).catch(() => {});
              });

              sanitizedNext.forEach((ed) => {
                const writeDoc = (targetId: string) =>
                  upsertSupabaseEditor(cfg, {
                    ...ed,
                    id: targetId,
                  }).catch(() => {});

                if (ed.id.startsWith('ed-') && ed.email) {
                  authFetch('/api/admin/editors/resolve-uid', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: ed.email }),
                  })
                    .then((r) => (r.ok ? r.json() : null))
                    .then((resolved) => {
                      const uid = typeof resolved?.uid === 'string' && resolved.uid ? resolved.uid : null;
                      if (uid && uid !== ed.id) {
                        setEditors((curr) =>
                          curr.map((item) => (item.id === ed.id ? { ...item, id: uid } : item))
                        );
                        writeDoc(uid);
                        deleteSupabaseEditor(cfg, ed.id).catch(() => {});
                      } else {
                        writeDoc(ed.id);
                      }
                    })
                    .catch(() => {
                      writeDoc(ed.id);
                    });
                } else {
                  writeDoc(ed.id);
                }
              });
            }
          }}
          onUpdateSettings={(next) => {
            const normalizedNext: AppSettings = next.chatModerationPolicy
              ? {
                  ...next,
                  chatModerationPolicy: {
                    ...next.chatModerationPolicy,
                    exemptGroupIds: [],
                  },
                }
              : next;
            setSettings(normalizedNext);
            persistSportsDataDoc('settings', { settings: normalizedNext });
          }}
          onSyncLocalToSupabase={isVerifiedSupabaseAdmin ? handleSyncLocalToSupabase : undefined}
          customRoles={customRoles}
          auditLogs={auditLogs}
          snapshots={snapshots}
          importHistory={importHistory}
          onUpdateCustomRoles={(next) => {
            if (!isVerifiedSupabaseAdmin) return;
            const sanitizedRoles = next.map((role) => ({
              ...role,
              permissions: (role.permissions || []).filter((p) => p !== 'all'),
            }));
            const prevIds = new Set(customRoles.map((r) => r.id));
            const nextIds = new Set(sanitizedRoles.map((r) => r.id));
            setCustomRoles(sanitizedRoles);
            const cfg = sbConfigRef.current;
            if (cfg && supabaseReadyRef.current) {
              Array.from(prevIds)
                .filter((id) => !nextIds.has(id))
                .forEach((id) => {
                  deleteSupabaseCustomRole(cfg, id).catch(() => {});
                });
              sanitizedRoles.forEach((role) => {
                upsertSupabaseCustomRole(cfg, role).catch(() => {});
              });
            }
          }}
          onCreateSnapshot={(labelAr) => {
            const snap: CatalogBackupSnapshot = {
              id: `snap-${Date.now()}`,
              labelAr: labelAr || 'لقطة احتياطية',
              createdBy: isVerifiedSupabaseAdmin
                ? settings.adminCommentName || 'Super Admin'
                : activeEditor?.name || 'Editor',
              createdAt: new Date().toISOString(),
              counts: {
                categories: categories.length,
                teams: teams.length,
                matches: matches.length,
                topScorers: topScorers.length,
                athletes: athletes.length,
              },
              categories,
              teams,
              matches,
              topScorers,
              athletes,
            };
            setSnapshots([snap]);
            const cfg = sbConfigRef.current;
            if ((isVerifiedSupabaseAdmin || editorHasPermission(activeEditor, 'backups')) && cfg && supabaseReadyRef.current) {
              upsertSupabaseSnapshot(cfg, snap)
                .then(() => {
                  if (isVerifiedSupabaseAdmin) {
                    void handlePruneOldSnapshots(snap.id, true);
                  }
                })
                .catch(() => {});
            }
            const entry: AuditLogEntry = {
              id: `audit-${Date.now()}-snap`,
              actorUid: supabaseUser?.uid || 'local',
              actorName: isVerifiedSupabaseAdmin
                ? settings.adminCommentName || 'Super Admin'
                : activeEditor?.name || 'Editor',
              role: isVerifiedSupabaseAdmin ? 'admin' : 'editor',
              action: 'snapshot.create',
              targetType: 'snapshot',
              targetId: snap.id,
              detailsAr: `إنشاء آخر نسخة: ${snap.labelAr} (${teams.length} فريق، ${matches.length} مباراة)`,
              createdAt: new Date().toISOString(),
            };
            setAuditLogs((prev) => [entry, ...prev].slice(0, 120));
          }}
          onRestoreSnapshot={(snap) => {
            const safetySnap: CatalogBackupSnapshot = {
              id: `snap-${Date.now()}-pre-restore`,
              labelAr: `حماية تلقائية قبل استرجاع: ${snap.labelAr}`,
              createdBy: isVerifiedSupabaseAdmin
                ? settings.adminCommentName || 'Super Admin'
                : activeEditor?.name || 'Editor',
              createdAt: new Date().toISOString(),
              counts: {
                categories: categories.length,
                teams: teams.length,
                matches: matches.length,
                topScorers: topScorers.length,
                athletes: athletes.length,
              },
              categories,
              teams,
              matches,
              topScorers,
              athletes,
            };
            setSnapshots([safetySnap]);
            const cfg = sbConfigRef.current;
            if (isVerifiedSupabaseAdmin && cfg && supabaseReadyRef.current) {
              upsertSupabaseSnapshot(cfg, safetySnap)
                .then(() => handlePruneOldSnapshots(safetySnap.id, true))
                .catch(() => {});
            }
            const nextCats =
              snap.categories || (snap.categoriesJson ? JSON.parse(snap.categoriesJson) : categories);
            const nextTeams =
              snap.teams || (snap.teamsJson ? JSON.parse(snap.teamsJson) : teams);
            const nextMatches =
              snap.matches || (snap.matchesJson ? JSON.parse(snap.matchesJson) : matches);
            const nextScorers =
              snap.topScorers ||
              (snap.topScorersJson ? JSON.parse(snap.topScorersJson) : topScorers);
            const nextAthletes = snap.athletes || athletes;
            setCategories(nextCats);
            setTeams(nextTeams);
            setMatches(nextMatches);
            setTopScorers(nextScorers);
            setAthletes(nextAthletes);
            saveCatalogToSupabase({
              categories: nextCats,
              teams: nextTeams,
              matches: nextMatches,
              topScorers: nextScorers,
              athletes: nextAthletes,
            });
            showToast(
              resolvedLang === 'ar' ? 'تم استرجاع اللقطة الاحتياطية بنجاح ✓' : 'Snapshot restored'
            );
          }}
          onRestoreFullBackupJson={(parsed) => {
            const safetySnap: CatalogBackupSnapshot = {
              id: `snap-${Date.now()}-pre-json`,
              labelAr: 'حماية تلقائية قبل استرجاع JSON',
              createdBy: isVerifiedSupabaseAdmin
                ? settings.adminCommentName || 'Super Admin'
                : activeEditor?.name || 'Editor',
              createdAt: new Date().toISOString(),
              counts: {
                categories: categories.length,
                teams: teams.length,
                matches: matches.length,
                topScorers: topScorers.length,
                athletes: athletes.length,
              },
              categories,
              teams,
              matches,
              topScorers,
              athletes,
            };
            setSnapshots([safetySnap]);
            const cfg = sbConfigRef.current;
            if (isVerifiedSupabaseAdmin && cfg && supabaseReadyRef.current) {
              upsertSupabaseSnapshot(cfg, safetySnap)
                .then(() => handlePruneOldSnapshots(safetySnap.id, true))
                .catch(() => {});
            }
            const nextCats = Array.isArray(parsed.categories) ? parsed.categories : categories;
            const nextTeams = Array.isArray(parsed.teams) ? parsed.teams : teams;
            const nextMatches = Array.isArray(parsed.matches) ? parsed.matches : matches;
            const nextScorers = Array.isArray(parsed.topScorers) ? parsed.topScorers : topScorers;
            const nextAthletes = Array.isArray(parsed.athletes) ? parsed.athletes : athletes;
            setCategories(nextCats);
            setTeams(nextTeams);
            setMatches(nextMatches);
            setTopScorers(nextScorers);
            setAthletes(nextAthletes);
            saveCatalogToSupabase({
              categories: nextCats,
              teams: nextTeams,
              matches: nextMatches,
              topScorers: nextScorers,
              athletes: nextAthletes,
            });
            showToast(
              resolvedLang === 'ar'
                ? 'تمت استعادة النسخة الاحتياطية بنجاح ✓'
                : 'Backup restored successfully'
            );
          }}
          onAppendImportHistory={(record) => {
            setImportHistory((prev) => [record, ...prev].slice(0, 40));
          }}
          onRecordAudit={(action, detailsAr, targetType, targetId) => {
            const entry: AuditLogEntry = {
              id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              actorUid: supabaseUser?.uid || 'local',
              actorName: isVerifiedSupabaseAdmin
                ? settings.adminCommentName || 'Super Admin'
                : activeEditor?.name || 'Editor',
              actorEmail: supabaseUser?.email || undefined,
              role: isVerifiedSupabaseAdmin ? 'admin' : 'editor',
              action,
              targetType,
              targetId,
              detailsAr,
              createdAt: new Date().toISOString(),
            };
            setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
            const cfg = sbConfigRef.current;
            if (isVerifiedSupabaseAdmin && cfg && supabaseReadyRef.current) {
              insertSupabaseAuditLog(cfg, entry).catch(() => {});
            }
          }}
          footballDataSyncState={footballDataSyncState}
          onTriggerFootballDataSync={handleTriggerFootballDataSync}
          lirfSyncState={lirfSyncState}
          onTriggerLirfSync={handleTriggerLirfSync}
          onOpenLirfBrowser={(branchId) => setLirfCalendarModalState({ open: true, branchId })}
          multiProviderSyncState={multiProviderSyncState}
          onTriggerMultiProviderSync={handleTriggerMultiProviderSync}
          onApplyMultiProviderPayload={handleApplyMultiProviderPayload}
          oddsApiSyncState={oddsApiSyncState}
          onImportOddsSportsOnce={handleImportOddsSportsOnce}
          onSyncOddsScoresNow={() => handleSyncOddsScoresNow(false, false)}
          onApplyOddsSelection={handleApplyOddsSelection}
          notifications={notifications}
          onDeleteNotification={isVerifiedSupabaseAdmin ? handleDeleteNotification : undefined}
          onDeletePublicUser={isVerifiedSupabaseAdmin ? handleDeletePublicUser : undefined}
          onClearAuditLogs={isVerifiedSupabaseAdmin ? handleClearAuditLogs : undefined}
          onPruneOldSnapshots={isVerifiedSupabaseAdmin ? () => handlePruneOldSnapshots() : undefined}
        />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <>
          {/* Refined Top Navigation Header */}
          <header className="sticky top-0 z-30 pt-safe bg-gradient-to-b from-[#063822] to-[#052B1A] dark:from-[#041A11] dark:to-[#04150E] border-b border-emerald-950/30 dark:border-emerald-900/50 text-white shadow-sm">
            <div className="mx-auto max-w-6xl px-3 sm:px-6 h-[68px] sm:h-[72px] flex items-center justify-between gap-2.5 sm:gap-4">
              {/* Brand Emblem Home Button */}
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                aria-label={t.navHome}
                className="flex items-center shrink-0 py-1 hover:opacity-95 transition-opacity"
              >
                <BrandHeaderLogo
                  alt={t.navHome}
                  className="h-[50px] sm:h-[58px] w-auto"
                />
              </button>

              {/* Upgraded Instant Team & Competition Search Bar */}
              <div
                ref={headerSearchContainerRef}
                className="relative flex-1 min-w-0 max-w-xs sm:max-w-md"
              >
                <Search className="h-4 w-4 text-emerald-100/75 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    if (searchQuery.trim().length > 0) setHeaderSearchOpen(true);
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSearchQuery(nextVal);
                    setHeaderSearchOpen(nextVal.trim().length > 0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim().length > 0) {
                      setHeaderSearchOpen(false);
                      if (activeTab === 'home') setActiveTab('matches');
                    }
                  }}
                  placeholder={t.searchTeam}
                  className="w-full min-h-[40px] rounded-xl bg-white/[0.11] text-white placeholder:text-emerald-100/65 ps-10 pe-9 py-2 text-sm font-medium outline-none border border-white/15 hover:bg-white/[0.14] focus:border-[#C9A23F]/85 focus:bg-white/[0.17] focus:ring-2 focus:ring-[#C9A23F]/20 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setHeaderSearchOpen(false);
                    }}
                    aria-label={resolvedLang === 'ar' ? 'مسح البحث' : 'Clear search'}
                    className="absolute end-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                {headerSearchOpen && searchQuery.trim().length > 0 && (
                  <div className="absolute top-full mt-2 inset-x-0 z-50 rounded-2xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#062217] text-slate-900 dark:text-white shadow-2xl overflow-hidden">
                    {headerTeamSearchResults.length > 0 ? (
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-900/40">
                        {headerTeamSearchResults.map(({ team: tm, primaryNodeId }) => {
                          const catNode = primaryNodeId
                            ? headerVisibleCategories.find((c) => c.id === primaryNodeId)
                            : undefined;
                          const isFavTeam = favoriteTeamIds.includes(tm.id);
                          return (
                            <button
                              key={tm.id}
                              type="button"
                              onClick={() => {
                                setHeaderSearchOpen(false);
                                setHeaderSelectedTeamContext({
                                  team: tm,
                                  nodeId: primaryNodeId,
                                  season: catNode?.season,
                                });
                              }}
                              className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-emerald-50/70 dark:hover:bg-[#0B3524] transition-colors text-start"
                            >
                              <TeamLogo
                                logoUrl={tm.logoUrl}
                                shortCode={tm.shortCode}
                                colorHex={tm.colorHex}
                                name={getLocalizedText(tm.nameAr, tm.nameLatin, resolvedLang)}
                                size="sm"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <TeamCountryFlag
                                    team={tm}
                                    categories={headerVisibleCategories}
                                    lang={resolvedLang}
                                    size="xs"
                                  />
                                  <span className="text-xs sm:text-sm font-semibold whitespace-normal break-words leading-snug text-start">
                                    {getLocalizedText(tm.nameAr, tm.nameLatin, resolvedLang)}
                                  </span>
                                </div>
                                {primaryNodeId && (
                                  <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 truncate">
                                    {getCategoryBreadcrumb(primaryNodeId, headerVisibleCategories, resolvedLang)}
                                  </p>
                                )}
                              </div>
                              {isFavTeam && (
                                <Star className="h-3.5 w-3.5 text-amber-500 fill-current shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="px-3.5 py-3 text-xs text-slate-500 dark:text-emerald-300/75 text-center">
                        {resolvedLang === 'ar'
                          ? 'لم يتم العثور على نادٍ مطابق مباشرة'
                          : 'No direct club match found'}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setHeaderSearchOpen(false);
                        if (activeTab === 'home') setActiveTab('matches');
                      }}
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#041810] border-t border-slate-100 dark:border-emerald-900/50 text-xs font-semibold text-[#056839] dark:text-[#E5C76B] hover:bg-emerald-50 dark:hover:bg-[#092C1E] flex items-center justify-center gap-1.5"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {resolvedLang === 'ar'
                          ? `بحث في المباريات والترتيب عن "${searchQuery.trim()}"`
                          : `Search matches & standings for "${searchQuery.trim()}"`}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Desktop Navigation Tabs */}
              <nav className="hidden md:flex items-center gap-1">
                {(
                  [
                    { id: 'home', label: t.navHome, icon: Home },
                    { id: 'matches', label: t.navMatches, icon: LayoutGrid },
                    { id: 'standings', label: t.navStandings, icon: Trophy },
                    { id: 'favorites', label: t.navFavorites, icon: Star },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => startTransition(() => setActiveTab(item.id))}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm transition-all duration-150 whitespace-nowrap ${
                        active
                          ? 'bg-white/18 text-white font-bold border border-[#C9A23F]/60 shadow-sm'
                          : 'text-white/80 font-medium hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? 'text-[#F4D06F]' : ''}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Actions: Supporters Chat / Admin Shortcut / Menu Drawer */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  title={resolvedLang === 'ar' ? 'دردشة الأنصار' : 'Supporters Chat'}
                  aria-label={resolvedLang === 'ar' ? 'دردشة الأنصار' : 'Supporters Chat'}
                  className="px-2.5 py-2 min-h-[42px] min-w-[42px] rounded-xl bg-white/10 border border-white/15 text-emerald-50 hover:bg-white/15 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="h-4 w-4 text-[#E5C76B]" />
                  <span className="hidden lg:inline text-xs font-medium">
                    {resolvedLang === 'ar' ? 'الدردشة' : 'Chat'}
                  </span>
                </button>

                {(isAdminMode || activeEditor) && (
                  <button
                    type="button"
                    onClick={() => {
                      preloadLazyModule(loadAdminPanel, true);
                      startTransition(() => setShowAdminPanel(true));
                    }}
                    title={isAdminMode ? t.adminPanel : t.editorPanel}
                    className="p-2 min-h-[42px] min-w-[42px] rounded-xl bg-white/10 border border-white/15 text-emerald-50 hover:bg-white/15 flex items-center justify-center transition-colors"
                  >
                    <Shield className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Menu & Account"
                  className="relative flex items-center gap-2 p-1 min-h-[42px] rounded-xl hover:bg-white/10 transition-colors"
                >
                  {primaryTeam && (
                    <div
                      title={getLocalizedText(
                        primaryTeam.nameAr,
                        primaryTeam.nameLatin,
                        resolvedLang
                      )}
                      className="hidden sm:flex items-center justify-center shrink-0"
                    >
                      <TeamLogo
                        logoUrl={primaryTeam.logoUrl}
                        shortCode={primaryTeam.shortCode}
                        colorHex={primaryTeam.colorHex}
                        name={getLocalizedText(
                          primaryTeam.nameAr,
                          primaryTeam.nameLatin,
                          resolvedLang
                        )}
                        size="sm"
                        variant="medallion"
                      />
                    </div>
                  )}
                  <div className="relative flex items-center justify-center h-10 w-10 rounded-xl bg-white/10 border border-white/15">
                    <Menu className="h-5 w-5 text-white" />
                    {relevantNotifications.length > 0 && (
                      <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#DC2626] border border-white text-[10px] font-semibold flex items-center justify-center">
                        {relevantNotifications.length > 9 ? '9+' : relevantNotifications.length}
                      </span>
                    )}
                  </div>
                </button>
              </div>
            </div>
          </header>

          {/* Standalone Separate Fixed Top Ad Strip (visible across all tabs unless hidden by Admin) */}
          {hasActiveVisibleBanner && (
            <div className="mx-auto w-full max-w-5xl min-w-0 px-3 sm:px-6 pt-3">
              <AdBannerStrip
                banners={banners}
                adLabel={t.adBadge}
                visible={isAdVisibleForActiveTab}
              />
            </div>
          )}

          {/* Main Workspace Container */}
          <main className="mx-auto w-full max-w-5xl min-w-0 px-3 sm:px-6 pt-4 pb-24 md:pb-12">
            {settings.maintenanceMode && (() => {
              const safeMaintLink = safeExternalHref(settings.maintenanceLinkUrl);
              return (
                <div className="mb-3 rounded-xl border border-amber-400/70 bg-amber-50/90 dark:bg-amber-950/45 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2 flex-wrap">
                  <Shield className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                  <span className="flex-1 min-w-0">
                    {settings.maintenanceMessageAr?.trim() ||
                      (resolvedLang === 'ar'
                        ? 'تنبيه من الإدارة: التطبيق في وضع التحديث والصيانة حالياً، قد تتأخر بعض العمليات مؤقتاً.'
                        : 'Maintenance notice: Live updates are currently under maintenance.')}
                  </span>
                  {safeMaintLink && (
                    <a
                      href={safeMaintLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-xs font-bold shrink-0"
                    >
                      <span>{resolvedLang === 'ar' ? 'التفاصيل' : 'Details'}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              );
            })()}
            {activeTab === 'home' && (
              <>
                <MobileWebInstallStrip isArabic={resolvedLang === 'ar'} />
                <MemoNewsView
                articles={articles}
                lang={resolvedLang}
                t={t}
                currentUser={currentUser}
                isAdminMode={isAdminMode}
                isEditorNews={
                  editorHasPermission(activeEditor, 'news') ||
                  editorHasPermission(activeEditor, 'moderation')
                }
                adminDisplayName={settings.adminCommentName}
                teams={teams}
                likedIds={likedIds}
                commentsByArticle={commentsByArticle}
                onToggleLike={handleToggleLike}
                onShareArticle={handleShareArticle}
                onAddComment={handleAddComment}
                onReactComment={handleReactComment}
                onDeleteComment={handleDeleteComment}
                onDeleteArticle={handleDeleteArticle}
                onTogglePinArticle={isAdminMode ? handleTogglePinArticle : undefined}
                onToggleLockComments={
                  isAdminMode ||
                  editorHasPermission(activeEditor, 'news') ||
                  editorHasPermission(activeEditor, 'moderation')
                    ? handleToggleLockArticleComments
                    : undefined
                }
                moderationPolicy={settings.chatModerationPolicy}
                onOpenArticleComments={loadArticleComments}
                onOpenAuthPrompt={() => setDrawerOpen(true)}
              />
              </>
            )}

            {activeTab === 'matches' && (
              <ErrorBoundary
                inline
                onReset={() => startTransition(() => setActiveTab('home'))}
                resetLabel={resolvedLang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
              >
                <Suspense fallback={<TabPanelFallback isArabic={resolvedLang === 'ar'} />}>
                  <MemoMatchesView
                    sports={visibleSports}
                    categories={publicCategories}
                    teams={publicTeams}
                    matches={publicMatches}
                    adjustments={adjustments}
                    favoriteTeamIds={favoriteTeamIds}
                    favoriteNodeIds={favoriteNodeIds}
                    predictionsByMatch={predictionsByMatch}
                    predictionsEnabled={predictionsEnabled}
                    featuredMatchId={settings.featuredMatchId}
                    searchQuery={searchQuery}
                    lang={resolvedLang}
                    t={t}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onToggleFavoriteNode={handleToggleFavoriteNode}
                    onSubmitPrediction={handleSubmitPrediction}
                    onEnrichMatch={handleEnrichMatch}
                    onEnrichMatchBatch={handleEnrichMatchBatch}
                    canClientEnrich={canFootballDataSync}
                    onOpenShareCard={canExportImages ? handleOpenShareCard : undefined}
                    canSyncTodayResults={canFootballDataSync}
                    todaySyncBusy={footballDataSyncState.busy}
                    onSyncTodayResults={() => handleTriggerFootballDataSync('today', false)}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {activeTab === 'standings' && (
              <ErrorBoundary
                inline
                onReset={() => startTransition(() => setActiveTab('home'))}
                resetLabel={resolvedLang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
              >
                <Suspense fallback={<TabPanelFallback isArabic={resolvedLang === 'ar'} />}>
                  <MemoStandingsView
                    sports={visibleSports}
                    categories={publicCategories}
                    teams={publicTeams}
                    matches={publicMatches}
                    athletes={athletes}
                    adjustments={adjustments}
                    topScorers={topScorers}
                    settings={settings}
                    favoriteTeamIds={favoriteTeamIds}
                    favoriteNodeIds={favoriteNodeIds}
                    searchQuery={searchQuery}
                    lang={resolvedLang}
                    t={t}
                    leaderboard={leaderboard}
                    currentUser={currentUser}
                    predictionsEnabled={predictionsEnabled}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onToggleFavoriteNode={handleToggleFavoriteNode}
                    onOpenShareCard={canExportImages ? handleOpenShareCard : undefined}
                    onOpenLirfBrowser={(branchId) => setLirfCalendarModalState({ open: true, branchId })}
                    onSyncLirfNow={(branchId) =>
                      handleTriggerLirfSync({
                        branchIds: branchId ? [branchId] : undefined,
                        mode: 'latest',
                      })
                    }
                    lirfSyncBusy={lirfSyncState.busy}
                    canSyncLirf={canFootballDataSync}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {activeTab === 'favorites' && (
              <ErrorBoundary
                inline
                onReset={() => startTransition(() => setActiveTab('home'))}
                resetLabel={resolvedLang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
              >
                <Suspense fallback={<TabPanelFallback isArabic={resolvedLang === 'ar'} />}>
                  <MemoFavoritesView
                    sports={visibleSports}
                    categories={publicCategories}
                    teams={publicTeams}
                    matches={publicMatches}
                    athletes={athletes}
                    adjustments={adjustments}
                    favoriteTeamIds={favoriteTeamIds}
                    favoriteNodeIds={favoriteNodeIds}
                    favoriteAthleteIds={favoriteAthleteIds}
                    primaryTeamId={activePrimaryTeamId}
                    favoriteGoalAlerts={favoriteGoalAlerts}
                    searchQuery={searchQuery}
                    lang={resolvedLang}
                    t={t}
                    onToggleFavoriteTeam={handleToggleFavoriteTeam}
                    onToggleFavoriteNode={handleToggleFavoriteNode}
                    onToggleFavoriteAthlete={handleToggleFavoriteAthlete}
                    onSetPrimaryTeam={handleSetPrimaryTeam}
                    onToggleFavoriteGoalAlerts={handleToggleFavoriteGoalAlerts}
                    onOpenMatchDetails={(m) => setFavoritesSelectedMatch(m)}
                  />
                </Suspense>
              </ErrorBoundary>
            )}

            {/* Clean App Version Footer */}
            <footer className="mt-10 pt-5 border-t border-slate-200 dark:border-emerald-900/70 text-center space-y-2">
              <p className="text-[11px] font-medium text-slate-500 dark:text-emerald-300/70">
                {t.footerVersion}
              </p>
              <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-emerald-300/70">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="hover:text-[#066839] dark:hover:text-[#F4D06F]"
                >
                  {t.privacyPolicy}
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="hover:text-[#066839] dark:hover:text-[#F4D06F]"
                >
                  {t.contactAdmin}
                </button>
              </div>
            </footer>
          </main>

          {/* Mobile Fixed 4-Tab Bottom Navigation Bar */}
          <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#051A12]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-emerald-900/50 px-1 pb-safe">
            <div className="grid grid-cols-4 h-[58px]">
              {(
                [
                  { id: 'home', label: t.navHome, icon: Home },
                  {
                    id: 'matches',
                    label:
                      resolvedLang === 'ar'
                        ? 'المباريات'
                        : resolvedLang === 'fr'
                        ? 'Matchs'
                        : t.navMatches,
                    icon: LayoutGrid,
                  },
                  { id: 'standings', label: t.navStandings, icon: Trophy },
                  { id: 'favorites', label: t.navFavorites, icon: Star },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => startTransition(() => setActiveTab(tab.id))}
                    className={`relative min-w-0 flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                      isActive
                        ? 'text-[#066839] dark:text-emerald-300 font-bold'
                        : 'text-slate-500 dark:text-emerald-200/70 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 h-[2.5px] w-8 rounded-b-full bg-gradient-to-r from-[#056839] to-[#C9A23F]"
                      />
                    )}
                    <Icon className="h-[19px] w-[19px] shrink-0" />
                    <span className="text-[11px] leading-tight truncate max-w-full">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Side Menu, Auth, Profile, Settings & Notifications Drawer */}
          {(drawerOpen || drawerMounted) && (
            <Suspense fallback={null}>
              <AuthAndProfileDrawer
                isOpen={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                langPref={langPref}
                lang={resolvedLang}
                t={t}
                isDark={isDark}
                onToggleTheme={() => setIsDark((d) => !d)}
                onChangeLanguage={(next) => setLangPref(next)}
                currentUser={currentUser}
                privateUser={privateUser}
                userEmail={supabaseUser?.email || ''}
                isEmailUnverified={Boolean(
                  supabaseUser && supabaseUser.email && !supabaseUser.emailVerified
                )}
                teams={publicTeams}
                notifications={notifications}
                favoriteTeamIds={favoriteTeamIds}
                leaderboard={leaderboard}
                predictionsEnabled={predictionsEnabled}
                settings={settings}
                isAdminMode={isAdminMode}
                activeEditor={activeEditor}
                supabaseConfigured={Boolean(sbConfig)}
                onBootstrapSupabase={!sbConfig ? handleBootstrapSupabaseConfig : undefined}
                onGoogleSignIn={handleGoogleSignIn}
                onEmailSignIn={handleEmailSignIn}
                onEmailSignUp={handleEmailSignUp}
                onPasswordReset={handlePasswordReset}
                onResendVerification={handleResendVerification}
                onRefreshAuthUser={handleRefreshAuthUser}
                onTelegramVerified={handleTelegramVerified}
                onSignOut={handleSignOut}
                onSaveProfile={handleSaveProfile}
                onChangePassword={handleChangePassword}
                canChangePasswordWithoutOld={Boolean(supabaseUser || telegramUser)}
                onDeleteAccount={handleDeleteAccount}
                onEnterPredictionsModal={() => {
                  void loadPredictionsLeaderboard();
                  if (!predictionsEnabled && !predictionsManuallyOff) {
                    setPredictionsEnabled(true);
                  }
                }}
                onTogglePredictionsEnabled={() => {
                  const next = !predictionsEnabled;
                  setPredictionsEnabled(next);
                  setPredictionsManuallyOff(!next);
                  showToast(
                    next
                      ? resolvedLang === 'ar'
                        ? 'تم تفعيل التوقعات أسفل المباريات'
                        : 'Match predictions enabled'
                      : resolvedLang === 'ar'
                      ? 'تم إطفاء التوقعات أسفل المباريات'
                      : 'Match predictions turned off'
                  );
                }}
                onOpenAdminPanel={() => {
                  setDrawerOpen(false);
                  preloadLazyModule(loadAdminPanel, true);
                  startTransition(() => setShowAdminPanel(true));
                }}
              />
            </Suspense>
          )}

          {/* Branded Social Share Card Generator Modal (Strictly Admin / Authorized Editor Only) */}
          {canExportImages && shareCardPayload ? (
            <Suspense fallback={null}>
              {shareCardPayload.kind === 'standings' ? (
                <StandingsImageDesignerModal
                  isOpen={Boolean(shareCardPayload)}
                  onClose={() => setShareCardPayload(null)}
                  payload={shareCardPayload}
                  templates={settings.shareTemplates}
                  selectedTemplateId={settings.selectedShareTemplateId}
                  sponsors={settings.sponsors || []}
                  lang={resolvedLang}
                  onSaveTemplate={handleSaveShareTemplate}
                />
              ) : shareCardPayload.kind === 'single_match' ||
                shareCardPayload.kind === 'matches_list' ? (
                <MatchesImageDesignerModal
                  isOpen={Boolean(shareCardPayload)}
                  onClose={() => setShareCardPayload(null)}
                  payload={shareCardPayload}
                  templates={settings.shareTemplates}
                  selectedTemplateId={settings.selectedShareTemplateId}
                  sponsors={settings.sponsors || []}
                  lang={resolvedLang}
                  onSaveTemplate={handleSaveShareTemplate}
                />
              ) : (
                <ShareCardModal
                  isOpen={Boolean(shareCardPayload)}
                  onClose={() => setShareCardPayload(null)}
                  payload={shareCardPayload}
                  templates={settings.shareTemplates}
                  selectedTemplateId={settings.selectedShareTemplateId}
                  sponsors={settings.sponsors || []}
                  lang={resolvedLang}
                />
              )}
            </Suspense>
          ) : null}

          {/* Supporters Chat & Fan Groups Modal (Firestore / Supabase) */}
          {chatOpen && (
            <Suspense fallback={null}>
              <SupportersChatModal
                isOpen={chatOpen}
                onClose={() => setChatOpen(false)}
                currentUser={currentUser}
                isAdminMode={isAdminMode}
                isEditorUser={Boolean(activeEditor)}
                canModerateChat={
                  isAdminMode ||
                  editorHasPermission(activeEditor, 'moderation') ||
                  editorHasPermission(activeEditor, 'news')
                }
                teams={publicTeams}
                categories={publicCategories}
                favoriteTeamIds={favoriteTeamIds}
                banners={banners}
                settings={settings}
                onUpdateSettings={(next) => {
                  const normalizedNext: AppSettings = next.chatModerationPolicy
                    ? {
                        ...next,
                        chatModerationPolicy: {
                          ...next.chatModerationPolicy,
                          exemptGroupIds: [],
                        },
                      }
                    : next;
                  setSettings(normalizedNext);
                  persistSportsDataDoc('settings', { settings: normalizedNext });
                }}
                lang={resolvedLang}
                t={t}
                onOpenAuthPrompt={() => {
                  setChatOpen(false);
                  setDrawerOpen(true);
                }}
              />
            </Suspense>
          )}

          {/* Organized Match Details Modal (opened from FavoritesView live/recent matches) */}
          {favoritesSelectedMatch && (() => {
            const liveSelected =
              publicMatches.find((item) => item.id === favoritesSelectedMatch.id) || favoritesSelectedMatch;
            const homeTm = publicTeams.find((item) => item.id === liveSelected.homeTeamId);
            const awayTm = publicTeams.find((item) => item.id === liveSelected.awayTeamId);
            if (!homeTm || !awayTm) return null;
            const catNode = publicCategories.find((item) => item.id === liveSelected.nodeId);
            const tMap = new Map(publicTeams.map((item) => [item.id, item]));
            return (
              <Suspense fallback={null}>
                <MatchDetailsModal
                  match={liveSelected}
                  allMatches={publicMatches}
                  homeTeam={homeTm}
                  awayTeam={awayTm}
                  category={catNode}
                  categories={publicCategories}
                  teamsMap={tMap}
                  lang={resolvedLang}
                  t={t}
                  nowTick={Date.now()}
                  onClose={() => setFavoritesSelectedMatch(null)}
                  onEnrichMatch={handleEnrichMatch}
                  canClientEnrich={canFootballDataSync}
                  onOpenShareCard={canExportImages ? handleOpenShareCard : undefined}
                />
              </Suspense>
            );
          })()}

          {/* Quick Team Details Modal (opened directly from top Header Team Search) */}
          {headerSelectedTeamContext && (
            <Suspense fallback={null}>
              <TeamDetailsModal
                team={headerSelectedTeamContext.team}
                initialNodeId={headerSelectedTeamContext.nodeId}
                initialSeason={headerSelectedTeamContext.season}
                sports={visibleSports}
                categories={publicCategories}
                teams={publicTeams}
                matches={publicMatches}
                adjustments={adjustments}
                favoriteTeamIds={favoriteTeamIds}
                lang={resolvedLang}
                t={t}
                onClose={() => setHeaderSelectedTeamContext(null)}
                onSelectTeam={(nextTeam, nodeId, season) =>
                  setHeaderSelectedTeamContext({ team: nextTeam, nodeId, season })
                }
                onToggleFavoriteTeam={handleToggleFavoriteTeam}
              />
            </Suspense>
          )}
        </>
      )}

      {/* Live 30-Round LIRF.DZ Inter-Regions Calendar & Official Standings Browser */}
      {lirfCalendarModalState.open && (
        <Suspense fallback={null}>
          <LirfLiveCalendarModal
            isOpen={lirfCalendarModalState.open}
            onClose={() => setLirfCalendarModalState({ open: false })}
            initialBranchId={lirfCalendarModalState.branchId}
            lang={resolvedLang}
            canSyncToCatalog={canFootballDataSync}
            syncBusy={lirfSyncState.busy}
            onSyncRoundToCatalog={handleTriggerLirfSync}
          />
        </Suspense>
      )}

      {/* Toast Feedback Banner */}
      {toastMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-xl bg-[#0B3926] border border-[#D4AF37] text-white px-4 py-2.5 text-xs font-medium shadow-lg">
          <Bell className="h-4 w-4 text-[#D4AF37] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Offline Status Pill */}
      <OfflineIndicator isArabic={resolvedLang === 'ar'} />
    </div>
  );
}
