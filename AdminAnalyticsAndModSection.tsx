import React, { useEffect, useState } from 'react';
import {
  Ban,
  CornerDownLeft,
  Download,
  Globe,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  ThumbsUp,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AnalyticsStats,
  NewsArticle,
  NewsComment,
  PublicUserProfile,
} from '../../types/dzsport';
import { authFetch } from '../../lib/supabase';

interface AdminAnalyticsAndModSectionProps {
  mode: 'analytics' | 'moderation';
  isAdminMode: boolean;
  analytics: AnalyticsStats;
  onRefreshAnalytics?: () => Promise<void> | void;
  publicUsers: PublicUserProfile[];
  articles: NewsArticle[];
  commentsByArticle: Record<string, NewsComment[]>;
  onUpdatePublicUsers: (next: PublicUserProfile[]) => void;
  onDeletePublicUser?: (uid: string) => void;
  onDeleteComment: (articleId: string, commentId: string) => void;
  onAddComment?: (articleId: string, text: string, parentId?: string) => Promise<boolean | void>;
  onReactComment?: (
    articleId: string,
    commentId: string,
    reaction: 'like' | 'dislike' | 'author_like'
  ) => void;
  onRecordAudit?: (action: string, detailsAr: string, targetType?: string, targetId?: string) => void;
}

export const AdminAnalyticsAndModSection: React.FC<AdminAnalyticsAndModSectionProps> = ({
  mode,
  isAdminMode,
  analytics,
  onRefreshAnalytics,
  publicUsers,
  articles,
  commentsByArticle,
  onUpdatePublicUsers,
  onDeletePublicUser,
  onDeleteComment,
  onAddComment,
  onReactComment,
  onRecordAudit,
}) => {
  const [analyticsSourceMode, setAnalyticsSourceMode] = useState<'combined' | 'visits' | 'users'>('combined');
  const [analyticsRefreshing, setAnalyticsRefreshing] = useState(false);

  const [replyTargetKey, setReplyTargetKey] = useState<string | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [editingBadgeUid, setEditingBadgeUid] = useState<string | null>(null);
  const [badgeDraftText, setBadgeDraftText] = useState('');
  const [banTargetUid, setBanTargetUid] = useState<string | null>(null);
  const [banDuration, setBanDuration] = useState<'1h' | '24h' | '7d' | '30d' | 'perm'>('24h');
  const [banReasonDraft, setBanReasonDraft] = useState('');
  const [modUserFilter, setModUserFilter] = useState<'all' | 'active' | 'banned' | 'telegram'>('all');
  const [modUserSearch, setModUserSearch] = useState('');
  const [deleteConfirmUid, setDeleteConfirmUid] = useState<string | null>(null);
  const [telegramDirectoryUsers, setTelegramDirectoryUsers] = useState<
    Array<{
      uid: string;
      displayName: string;
      username: string;
      phoneMasked?: string;
      favoriteClubId?: string;
    }>
  >([]);
  const [telegramDirLoading, setTelegramDirLoading] = useState(false);

  useEffect(() => {
    if (mode !== 'analytics' || !isAdminMode || !onRefreshAnalytics) return;
    let cancelled = false;
    const runRefresh = async () => {
      setAnalyticsRefreshing(true);
      try {
        await onRefreshAnalytics();
      } finally {
        if (!cancelled) setAnalyticsRefreshing(false);
      }
    };
    runRefresh();
    const timer = window.setInterval(runRefresh, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [mode, isAdminMode, onRefreshAnalytics]);

  useEffect(() => {
    if (mode !== 'moderation') return;
    let active = true;
    setTelegramDirLoading(true);
    authFetch('/api/admin/telegram-users')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.users)) {
          setTelegramDirectoryUsers(data.users);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setTelegramDirLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode]);

  if (mode === 'analytics') {
    const currentHour = new Date().getHours();
    const todayVisitsCount = analytics.todayVisits ?? 0;
    const todayGuestCount = analytics.todayGuestVisits ?? 0;
    const todayRegisteredCount = analytics.todayRegisteredVisits ?? 0;
    const activeLastHourCount = analytics.activeLastHour ?? 0;
    const activeNowCount = analytics.activeNow ?? 0;
    const totalRecordedVisits = analytics.totalRecordedVisits ?? analytics.totalGuestVisits;
    const phoneInstallsCount = analytics.phoneInstallsCount ?? 0;
    const phoneInstallsAndroid = analytics.phoneInstallsAndroid ?? 0;
    const phoneInstallsIos = analytics.phoneInstallsIos ?? 0;
    const phoneInstallsGuest = analytics.phoneInstallsGuest ?? 0;
    const phoneInstallsRegistered = analytics.phoneInstallsRegistered ?? 0;

    const usersByCountry: Record<string, number> = {};
    const usersByWilaya: Record<string, number> = {};
    publicUsers.forEach((u) => {
      const c = (u.country || '').trim();
      if (c) usersByCountry[c] = (usersByCountry[c] || 0) + 1;
      const w = (u.wilaya || '').trim();
      if (w && w !== 'غير محدد') usersByWilaya[w] = (usersByWilaya[w] || 0) + 1;
    });

    const mergeMaps = (
      a: Record<string, number>,
      b: Record<string, number>
    ): Record<string, number> => {
      const out: Record<string, number> = { ...a };
      Object.entries(b).forEach(([k, v]) => {
        out[k] = (out[k] || 0) + v;
      });
      return out;
    };

    const countryEntries = Object.entries(
      analyticsSourceMode === 'visits'
        ? analytics.byCountry
        : analyticsSourceMode === 'users'
        ? usersByCountry
        : mergeMaps(analytics.byCountry, usersByCountry)
    ).sort(([, a], [, b]) => b - a);

    const wilayaEntries = Object.entries(
      analyticsSourceMode === 'visits'
        ? analytics.byWilaya
        : analyticsSourceMode === 'users'
        ? usersByWilaya
        : mergeMaps(analytics.byWilaya, usersByWilaya)
    ).sort(([, a], [, b]) => b - a);

    const totalCountrySamples = Math.max(
      1,
      countryEntries.reduce((acc, [, v]) => acc + v, 0)
    );
    const totalWilayaSamples = Math.max(
      1,
      wilayaEntries.reduce((acc, [, v]) => acc + v, 0)
    );

    const peakHourVal = Math.max(...analytics.byHour, 0);
    const peakHourIdx = peakHourVal > 0 ? analytics.byHour.indexOf(peakHourVal) : currentHour;

    const refreshedTime = analytics.lastRefreshedAt
      ? new Date(analytics.lastRefreshedAt).toLocaleTimeString('ar-DZ', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : null;

    const avgSessionSeconds =
      totalRecordedVisits > 0
        ? Math.round(analytics.totalSessionSeconds / totalRecordedVisits)
        : 0;
    const avgSessionFormatted =
      avgSessionSeconds <= 0
        ? '0 ث'
        : avgSessionSeconds < 60
        ? `${avgSessionSeconds} ث`
        : `${Math.floor(avgSessionSeconds / 60)} د ${avgSessionSeconds % 60} ث`;
    const guestRatioPct =
      todayVisitsCount > 0
        ? Math.round((todayGuestCount / todayVisitsCount) * 100)
        : 100;

    const triggerDownloadFile = (content: string, fileName: string, mimeType: string) => {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    };

    const handleExportAnalyticsJson = () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        sourceMode: analyticsSourceMode,
        summary: {
          todayVisits: todayVisitsCount,
          todayGuestVisits: todayGuestCount,
          todayRegisteredVisits: todayRegisteredCount,
          activeLastHour: activeLastHourCount,
          activeNow: activeNowCount,
          registeredAccounts: publicUsers.length,
          totalRecordedVisits,
          totalSessionSeconds: analytics.totalSessionSeconds,
          avgSessionSeconds,
          peakHour: `${String(peakHourIdx).padStart(2, '0')}:00`,
          phoneInstallsCount,
          phoneInstallsAndroid,
          phoneInstallsIos,
          phoneInstallsGuest,
          phoneInstallsRegistered,
        },
        byCountry: countryEntries.map(([country, count]) => ({ country, count })),
        byWilaya: wilayaEntries.map(([wilaya, count]) => ({ wilaya, count })),
        byHour: analytics.byHour.map((visits, hour) => ({ hour, visits })),
      };
      triggerDownloadFile(
        JSON.stringify(payload, null, 2),
        `dzprosport-analytics-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json;charset=utf-8'
      );
    };

    const handleExportAnalyticsCsv = () => {
      const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
      const rows: string[] = [
        ['القسم', 'البند', 'القيمة'].map(esc).join(','),
        ['ملخص اليوم', 'إجمالي زيارات اليوم', todayVisitsCount].map(esc).join(','),
        ['ملخص اليوم', 'زوار غير مسجلين', todayGuestCount].map(esc).join(','),
        ['ملخص اليوم', 'مشتركون مسجلون', todayRegisteredCount].map(esc).join(','),
        ['تثبيتات التطبيق', 'تثبيتات الهواتف الإجمالية', phoneInstallsCount].map(esc).join(','),
        ['تثبيتات التطبيق', 'تثبيتات أندرويد', phoneInstallsAndroid].map(esc).join(','),
        ['تثبيتات التطبيق', 'تثبيتات آيفون iOS', phoneInstallsIos].map(esc).join(','),
        ['تثبيتات التطبيق', 'مثبّتون بدون حساب (زوار)', phoneInstallsGuest].map(esc).join(','),
        ['تثبيتات التطبيق', 'مثبّتون بحساب مسجل', phoneInstallsRegistered].map(esc).join(','),
        ['ملخص عام', 'النشطون آخر ساعة', activeLastHourCount].map(esc).join(','),
        ['ملخص عام', 'نشطون الآن', activeNowCount].map(esc).join(','),
        ['ملخص عام', 'إجمالي الحسابات', publicUsers.length].map(esc).join(','),
        ['ملخص عام', 'متوسط مدة الزيارة (ث)', avgSessionSeconds].map(esc).join(','),
        ...countryEntries.map(([k, v]) => ['الدولة', k, v].map(esc).join(',')),
        ...wilayaEntries.map(([k, v]) => ['الولاية', k, v].map(esc).join(',')),
        ...analytics.byHour.map((v, hr) =>
          ['الساعة', `${String(hr).padStart(2, '0')}:00`, v].map(esc).join(',')
        ),
      ];
      triggerDownloadFile(
        `\uFEFF${rows.join('\n')}`,
        `dzprosport-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
        'text/csv;charset=utf-8'
      );
    };

    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                مراقبة النشاط المباشر للتطبيق
              </p>
              <p className="text-[11px] text-slate-500 dark:text-emerald-300/80 font-mono-tabular">
                {refreshedTime
                  ? `آخر تحديث مباشر: ${refreshedTime} · يتجدد تلقائياً كل 20 ثانية`
                  : 'بيانات حقيقية مباشرة من الجلسات النشطة'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportAnalyticsCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#041810] text-slate-700 dark:text-emerald-100 text-xs font-bold hover:border-[#D4AF37]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportAnalyticsJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#041810] text-slate-700 dark:text-emerald-100 text-xs font-bold hover:border-[#D4AF37]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
            {onRefreshAnalytics && (
              <button
                type="button"
                disabled={analyticsRefreshing}
                onClick={async () => {
                  setAnalyticsRefreshing(true);
                  try {
                    await onRefreshAnalytics();
                  } finally {
                    setAnalyticsRefreshing(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#066839] text-white text-xs font-bold hover:bg-[#05522D] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${analyticsRefreshing ? 'animate-spin' : ''}`}
                />
                <span>{analyticsRefreshing ? 'جارٍ التحديث...' : 'تحديث مباشر'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="rounded-xl border border-[#D4AF37]/50 dark:border-[#D4AF37]/40 bg-white dark:bg-[#06281B] p-4 space-y-1">
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-xs font-semibold text-[#066839] dark:text-[#F4D06F]">
                تثبيتات التطبيق على الهواتف
              </p>
              <Smartphone className="h-4 w-4 text-[#D4AF37] shrink-0" />
            </div>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {phoneInstallsCount.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
              Android: {phoneInstallsAndroid} · iOS: {phoneInstallsIos}
            </p>
            <p className="text-[10px] font-mono-tabular text-slate-400 dark:text-emerald-400/70">
              زوار: {phoneInstallsGuest} · مسجلون: {phoneInstallsRegistered}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-emerald-300/80">
              الزيارات اليومية (اليوم)
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {todayVisitsCount.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
              زوار: {todayGuestCount} · مسجلون: {todayRegisteredCount}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/40 dark:border-emerald-700 bg-white dark:bg-[#06281B] p-4 space-y-1">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
              المستخدمون النشطون خلال الساعة
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-[#066839] dark:text-[#F4D06F]">
              {activeLastHourCount.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
              نشطون الآن (آخر 10 د): {activeNowCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-emerald-300/80">
              الحسابات والزيارات الإجمالية
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {publicUsers.length.toLocaleString()}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
              إجمالي الجلسات المسجلة: {totalRecordedVisits}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-emerald-300/80">
              إجمالي مدة التصفح
            </p>
            <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
              {analytics.totalSessionSeconds <= 0
                ? '0 د'
                : analytics.totalSessionSeconds < 3600
                ? `${Math.max(1, Math.round(analytics.totalSessionSeconds / 60))} د`
                : `${Math.floor(analytics.totalSessionSeconds / 3600)} س ${Math.round(
                    (analytics.totalSessionSeconds % 3600) / 60
                  )} د`}
            </p>
            <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
              متوسط الجلسة: {avgSessionFormatted} · الذروة: {String(peakHourIdx).padStart(2, '0')}:00
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-slate-800 dark:text-emerald-100">
              توازن زيارات اليوم (الزوار مقابل المشتركين المسجلين)
            </span>
            <span className="font-mono-tabular text-[11px] text-slate-600 dark:text-emerald-200">
              زوار {guestRatioPct}% · مسجلون {100 - guestRatioPct}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#04170F] overflow-hidden flex">
            <div
              className="h-full bg-[#066839] dark:bg-emerald-500 transition-all"
              style={{ width: `${guestRatioPct}%` }}
            />
            <div
              className="h-full bg-[#D4AF37] transition-all"
              style={{ width: `${100 - guestRatioPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] px-4 py-2.5 text-xs">
          <span className="font-bold text-slate-700 dark:text-emerald-100">
            مصدر التوزيع الجغرافي (الدول والولايات):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'combined', label: 'المدمج (الزيارات + الحسابات)' },
                { id: 'visits', label: 'الزيارات المباشرة' },
                { id: 'users', label: 'الحسابات المسجلة' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAnalyticsSourceMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  analyticsSourceMode === opt.id
                    ? 'bg-[#066839] text-white'
                    : 'bg-slate-100 dark:bg-[#041810] text-slate-600 dark:text-emerald-200 hover:bg-slate-200 dark:hover:bg-[#0A2E20]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 text-xs min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Globe className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                <span>توزع المستخدمين حسب الدولة</span>
              </h3>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-emerald-300/80">
                {countryEntries.length} دولة
              </span>
            </div>

            {countryEntries.length === 0 ? (
              <p className="py-6 text-center text-slate-400 dark:text-emerald-300/60">
                لا توجد بيانات دول مسجلة بعد — تُجمع تلقائياً عند تصفح المستخدمين.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pe-1">
                {countryEntries.map(([countryName, count]) => {
                  const pct = Math.round((count / totalCountrySamples) * 100);
                  return (
                    <div key={countryName} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-emerald-50 truncate">
                          {countryName}
                        </span>
                        <span className="font-mono-tabular text-slate-700 dark:text-emerald-200 shrink-0">
                          <strong className="font-bold">{count}</strong> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#04170F] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#066839] dark:bg-[#D4AF37]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 text-xs min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Users className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                <span>توزع المستخدمين حسب الولاية</span>
              </h3>
              <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-emerald-300/80">
                {wilayaEntries.length} ولاية
              </span>
            </div>

            {wilayaEntries.length === 0 ? (
              <p className="py-6 text-center text-slate-400 dark:text-emerald-300/60">
                لا توجد بيانات ولايات مسجلة بعد — تظهر فور تحديد المستخدمين لولاياتهم أو تسجيل الدخول.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pe-1">
                {wilayaEntries.map(([wilayaName, count]) => {
                  const pct = Math.round((count / totalWilayaSamples) * 100);
                  return (
                    <div key={wilayaName} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-emerald-50 truncate">
                          {wilayaName}
                        </span>
                        <span className="font-mono-tabular text-slate-700 dark:text-emerald-200 shrink-0">
                          <strong className="font-bold">{count}</strong> ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#04170F] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0D8B50] dark:bg-emerald-400"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              حركة الزيارات حسب الساعة (00–23)
            </h3>
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/80">
              الساعة الحالية: {String(currentHour).padStart(2, '0')}:00 (
              {analytics.byHour[currentHour] || 0} زيارة)
            </span>
          </div>
          <div className="flex items-end gap-0.5 sm:gap-1 h-32 pt-4 min-w-0">
            {analytics.byHour.map((val, hr) => {
              const max = Math.max(...analytics.byHour, 1);
              const pct = Math.round((val / max) * 100);
              const isCurrent = hr === currentHour;
              return (
                <div key={hr} className="flex-1 min-w-0 flex flex-col items-center gap-1">
                  <div
                    className={`w-full rounded-t transition-all ${
                      isCurrent
                        ? 'bg-[#D4AF37]'
                        : val > 0
                        ? 'bg-[#066839] dark:bg-emerald-500'
                        : 'bg-slate-200 dark:bg-emerald-950/70'
                    }`}
                    style={{ height: val > 0 ? `${Math.max(8, pct)}%` : '3px' }}
                    title={`${String(hr).padStart(2, '0')}:00 — ${val}`}
                  />
                  <span
                    className={`font-mono-tabular text-[8px] sm:text-[9px] ${
                      isCurrent
                        ? 'text-[#066839] dark:text-[#F4D06F] font-bold'
                        : 'text-slate-400'
                    }`}
                  >
                    {hr}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const totalCommentsCount = Object.values(commentsByArticle).reduce((acc, l) => acc + l.length, 0);
  const nowMs = Date.now();
  const isCurrentlyBanned = (u: PublicUserProfile) => {
    if (!u.isBanned) return false;
    if (!u.bannedUntil) return true;
    const untilMs = new Date(u.bannedUntil).getTime();
    return Number.isFinite(untilMs) ? untilMs > nowMs : true;
  };
  const bannedCount = publicUsers.filter(isCurrentlyBanned).length;
  const activeCount = publicUsers.length - bannedCount;
  const formatRemaining = (iso?: string) => {
    if (!iso) return 'حظر دائم';
    const diffMs = new Date(iso).getTime() - nowMs;
    if (!Number.isFinite(diffMs) || diffMs <= 0) return 'منتهي';
    const mins = Math.ceil(diffMs / 60000);
    if (mins < 60) return `متبقي ${mins} د`;
    const hrs = Math.ceil(mins / 60);
    if (hrs < 24) return `متبقي ${hrs} س`;
    const days = Math.ceil(hrs / 24);
    return `متبقي ${days} يوم`;
  };
  const computeBannedUntil = (dur: typeof banDuration): string | undefined => {
    const hourMs = 3600 * 1000;
    if (dur === '1h') return new Date(Date.now() + hourMs).toISOString();
    if (dur === '24h') return new Date(Date.now() + 24 * hourMs).toISOString();
    if (dur === '7d') return new Date(Date.now() + 7 * 24 * hourMs).toISOString();
    if (dur === '30d') return new Date(Date.now() + 30 * 24 * hourMs).toISOString();
    return undefined;
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 font-semibold">إجمالي المستخدمين</p>
            <p className="font-mono-tabular text-2xl font-extrabold mt-0.5">{publicUsers.length}</p>
          </div>
          <Users className="h-6 w-6 text-[#066839] dark:text-[#F4D06F]" />
        </div>
        <div className="rounded-2xl border border-red-300/60 dark:border-red-900/60 bg-white dark:bg-[#06281B] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 font-semibold">المحظورون حالياً</p>
            <p className="font-mono-tabular text-2xl font-extrabold text-red-600 dark:text-red-400 mt-0.5">{bannedCount}</p>
          </div>
          <Ban className="h-6 w-6 text-red-500" />
        </div>
        <div className="rounded-2xl border border-emerald-400/50 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 font-semibold">المستخدمون النشطون</p>
            <p className="font-mono-tabular text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">{activeCount}</p>
          </div>
          <UserCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
        </div>
      </div>

      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">المستخدمون والشارات والحظر المؤقت والدائم</h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                { id: 'all', label: `الكل (${publicUsers.length})` },
                { id: 'active', label: `النشطون (${activeCount})` },
                { id: 'banned', label: `المحظورون (${bannedCount})` },
                { id: 'telegram', label: `تلغرام (${telegramDirectoryUsers.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setModUserFilter(f.id)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                  modUserFilter === f.id
                    ? 'bg-[#066839] text-white'
                    : 'bg-slate-100 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={modUserSearch}
              onChange={(e) => setModUserSearch(e.target.value)}
              placeholder="ابحث بالاسم أو المعرّف..."
              className="w-full rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] ps-8 pe-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {modUserFilter === 'telegram' ? (
          telegramDirLoading ? (
            <p className="text-xs text-slate-400">جاري تحميل مستخدمي تلغرام...</p>
          ) : telegramDirectoryUsers.length === 0 ? (
            <p className="text-xs text-slate-400">لا يوجد مستخدمو تلغرام مسجلون بعد.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 text-xs min-w-0">
              {telegramDirectoryUsers
                .filter((tu) => {
                  const q = modUserSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    tu.displayName.toLowerCase().includes(q) ||
                    tu.username.toLowerCase().includes(q) ||
                    (tu.phoneMasked || '').toLowerCase().includes(q)
                  );
                })
                .map((tu) => (
                  <div key={tu.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-bold">{tu.displayName}</span>{' '}
                      <span className="text-slate-400" dir="ltr">@{tu.username}</span>
                      {tu.phoneMasked && (
                        <span className="ms-2 font-mono-tabular text-[11px] text-sky-600 dark:text-sky-300" dir="ltr">
                          {tu.phoneMasked}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono-tabular text-slate-400">
                      UID: {tu.uid}
                    </span>
                  </div>
                ))}
            </div>
          )
        ) : (() => {
          const q = modUserSearch.trim().toLowerCase();
          const filteredUsers = publicUsers.filter((u) => {
            const bannedNow = isCurrentlyBanned(u);
            if (modUserFilter === 'active' && bannedNow) return false;
            if (modUserFilter === 'banned' && !bannedNow) return false;
            if (!q) return true;
            return (
              u.displayName.toLowerCase().includes(q) ||
              u.username.toLowerCase().includes(q) ||
              u.uid.toLowerCase().includes(q)
            );
          });

          if (filteredUsers.length === 0) {
            return (
              <p className="text-xs text-slate-400">
                {publicUsers.length === 0
                  ? 'سيظهر المستخدمون المسجلون هنا بمجرد تسجيل الدخول.'
                  : 'لا يوجد مستخدمون مطابقون للبحث أو التصفية.'}
              </p>
            );
          }

          return (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 text-xs min-w-0">
              {filteredUsers.map((u) => {
                const isEditingBadge = editingBadgeUid === u.uid;
                const isBanning = banTargetUid === u.uid;
                const bannedNow = isCurrentlyBanned(u);
                return (
                  <div key={u.uid} className="py-3 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <span className="font-bold">{u.displayName}</span>{' '}
                        <span className="text-slate-400" dir="ltr">@{u.username}</span>
                        {u.authProvider === 'telegram' && (
                          <span className="ms-1.5 text-[10px] font-bold text-sky-600 dark:text-sky-300">
                            · Telegram
                          </span>
                        )}
                        {u.badge && (
                          <span className="ms-2 text-amber-600 dark:text-amber-300 font-semibold">
                            🏅 {u.badge}
                          </span>
                        )}
                        {bannedNow && (
                          <span className="ms-2 text-red-600 dark:text-red-400 text-[10px] font-bold">
                            · محظور ({formatRemaining(u.bannedUntil)}
                            {u.banReasonAr ? ` - ${u.banReasonAr}` : ''})
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingBadge) {
                              setEditingBadgeUid(null);
                            } else {
                              setEditingBadgeUid(u.uid);
                              setBadgeDraftText(u.badge || '');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-semibold whitespace-nowrap"
                        >
                          {u.badge ? 'تعديل الشارة' : 'منح شارة'}
                        </button>
                        {bannedNow ? (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePublicUsers(
                                publicUsers.map((x) =>
                                  x.uid === u.uid
                                    ? {
                                        ...x,
                                        isBanned: false,
                                        bannedUntil: undefined,
                                        banReasonAr: undefined,
                                      }
                                    : x
                                )
                              );
                              onRecordAudit?.(
                                'user.unban',
                                `فك الحظر عن ${u.displayName} (@${u.username})`,
                                'user',
                                u.uid
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold whitespace-nowrap"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>فك الحظر</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (isBanning) {
                                setBanTargetUid(null);
                              } else {
                                setBanTargetUid(u.uid);
                                setBanDuration('24h');
                                setBanReasonDraft('');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-semibold whitespace-nowrap"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>طرد / حظر</span>
                          </button>
                        )}
                        {isAdminMode && onDeletePublicUser && (
                          deleteConfirmUid === u.uid ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeletePublicUser(u.uid);
                                  setDeleteConfirmUid(null);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                              >
                                تأكيد الحذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmUid(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200"
                              >
                                إلغاء
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmUid(u.uid)}
                              title="حذف الحساب نهائياً"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {isBanning && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5 rounded-xl bg-red-50/60 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-2.5">
                        <select
                          value={banDuration}
                          onChange={(e) => setBanDuration(e.target.value as typeof banDuration)}
                          className="rounded-lg border border-red-300/70 bg-white dark:bg-[#031E14] px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value="1h">ساعة واحدة</option>
                          <option value="24h">24 ساعة</option>
                          <option value="7d">7 أيام</option>
                          <option value="30d">30 يوماً</option>
                          <option value="perm">حظر دائم</option>
                        </select>
                        <input
                          type="text"
                          value={banReasonDraft}
                          onChange={(e) => setBanReasonDraft(e.target.value)}
                          placeholder="سبب الحظر (اختياري)..."
                          className="flex-1 min-w-[160px] rounded-lg border border-red-300/70 bg-white dark:bg-[#031E14] px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const until = computeBannedUntil(banDuration);
                            const reason = banReasonDraft.trim() || undefined;
                            onUpdatePublicUsers(
                              publicUsers.map((x) =>
                                x.uid === u.uid
                                  ? {
                                      ...x,
                                      isBanned: true,
                                      bannedUntil: until,
                                      banReasonAr: reason,
                                    }
                                  : x
                              )
                            );
                            onRecordAudit?.(
                              'user.ban',
                              `حظر ${u.displayName} (@${u.username}) · المدة: ${banDuration}`,
                              'user',
                              u.uid
                            );
                            setBanTargetUid(null);
                            setBanReasonDraft('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                        >
                          تأكيد الحظر
                        </button>
                        <button
                          type="button"
                          onClick={() => setBanTargetUid(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200"
                        >
                          إلغاء
                        </button>
                      </div>
                    )}

                    {isEditingBadge && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={badgeDraftText}
                          onChange={(e) => setBadgeDraftText(e.target.value)}
                          placeholder="اكتب الشارة اليدوية (مثلاً: متفاعل ذهبي)..."
                          className="flex-1 min-w-[180px] rounded-lg border border-[#D4AF37]/50 bg-slate-50 dark:bg-[#031E14] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdatePublicUsers(
                              publicUsers.map((x) =>
                                x.uid === u.uid
                                  ? { ...x, badge: badgeDraftText.trim() || undefined }
                                  : x
                              )
                            );
                            setEditingBadgeUid(null);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#066839] text-white font-semibold"
                        >
                          حفظ الشارة
                        </button>
                        {u.badge && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePublicUsers(
                                publicUsers.map((x) =>
                                  x.uid === u.uid ? { ...x, badge: undefined } : x
                                )
                              );
                              setEditingBadgeUid(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 font-semibold"
                          >
                            إزالة
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingBadgeUid(null)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200"
                        >
                          إلغاء
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold">إدارة التعليقات والردود</h3>
          <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-emerald-300/80">
            {totalCommentsCount} تعليق
          </span>
        </div>

        {totalCommentsCount === 0 ? (
          <p className="text-xs text-slate-500 dark:text-emerald-300/70 py-3">
            لا توجد تعليقات حالياً.
          </p>
        ) : (
          <div className="space-y-2">
            {Object.entries(commentsByArticle).flatMap(([artId, list]) => {
              const art = articles.find((a) => a.id === artId);
              return list.map((c) => {
                const key = `${artId}:${c.id}`;
                const isReplyingHere = replyTargetKey === key;
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-100 dark:border-emerald-900/60 bg-slate-50/70 dark:bg-[#041C13] p-3 space-y-2 text-xs min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 space-y-1 break-words">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {c.authorName}
                          </span>
                          {c.parentId && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-[#066839] dark:text-emerald-200 text-[10px] font-semibold">
                              رد
                            </span>
                          )}
                          {c.likedByAuthor && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA] text-[10px] font-bold">
                              <ThumbsUp className="h-2.5 w-2.5 fill-current" />
                              <span>إعجاب الإدارة</span>
                            </span>
                          )}
                          {(c.likesCount || 0) > 0 && (
                            <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-emerald-300/80">
                              👍 {c.likesCount}
                            </span>
                          )}
                          {(c.dislikesCount || 0) > 0 && (
                            <span className="text-[10px] font-mono-tabular text-slate-400">
                              👎 {c.dislikesCount}
                            </span>
                          )}
                        </div>
                        {art && (
                          <p className="text-[10px] text-slate-400 dark:text-emerald-400/70 truncate">
                            على الخبر: {art.titleAr}
                          </p>
                        )}
                        <p className="text-slate-700 dark:text-emerald-100/95 leading-relaxed">
                          {c.text}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {onReactComment && (
                          <button
                            type="button"
                            onClick={() => onReactComment(artId, c.id, 'author_like')}
                            title="إعجاب من قبل الإدارة"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap ${
                              c.likedByAuthor
                                ? 'bg-[#1877F2] border-[#1877F2] text-white'
                                : 'border-slate-200 dark:border-emerald-800 text-slate-600 dark:text-emerald-200 hover:border-[#1877F2]'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span className="hidden sm:inline">إعجاب الإدارة</span>
                          </button>
                        )}

                        {onAddComment && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTargetKey(isReplyingHere ? null : key);
                              setAdminReplyText('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0B3926] text-white text-[11px] font-semibold hover:bg-[#115036] whitespace-nowrap"
                          >
                            <CornerDownLeft className="h-3 w-3" />
                            <span>رد</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDeleteComment(artId, c.id)}
                          title="حذف"
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isReplyingHere && onAddComment && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!adminReplyText.trim()) return;
                          await onAddComment(
                            artId,
                            adminReplyText.trim(),
                            c.parentId || c.id
                          );
                          setAdminReplyText('');
                          setReplyTargetKey(null);
                        }}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={adminReplyText}
                          onChange={(e) => setAdminReplyText(e.target.value)}
                          placeholder={`اكتب رد الإدارة على ${c.authorName}...`}
                          className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#03110B] px-3 py-1.5 text-xs focus:border-[#D4AF37] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!adminReplyText.trim()}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" />
                          <span>إرسال</span>
                        </button>
                      </form>
                    )}
                  </div>
                );
              });
            })}
          </div>
        )}
      </div>
    </div>
  );
};
