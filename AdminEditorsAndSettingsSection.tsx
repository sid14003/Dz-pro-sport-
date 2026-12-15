import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Database,
  FileText,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  AiProviderId,
  AppSettings,
  AthleteItem,
  CategoryNode,
  CustomRoleTemplate,
  CustomSportConfig,
  EditorAccess,
  EditorPermission,
  MatchItem,
  Team,
} from '../../types/dzsport';
import {
  SUPABASE_FULL_APP_SQL,
  getActiveSupabaseConfig,
  normalizeSupabaseConfig,
  saveActiveSupabaseConfig,
  syncSupabaseRuntimeConfigToServer,
  testSupabaseConnection,
} from '../../lib/supabase';
import { compactAndClassifyCatalog } from '../../utils/catalogOptimizer';

interface AdminEditorsAndSettingsSectionProps {
  mode: 'editors' | 'settings';
  isAdminMode: boolean;
  sports: CustomSportConfig[];
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  athletes: AthleteItem[];
  editors: EditorAccess[];
  customRoles: CustomRoleTemplate[];
  settings: AppSettings;
  onUpdateCategories: (next: CategoryNode[]) => void;
  onUpdateTeams: (next: Team[]) => void;
  onUpdateMatches: (next: MatchItem[], updatedOrBatch?: MatchItem | MatchItem[]) => void;
  onUpdateAthletes: (next: AthleteItem[]) => void;
  onUpdateEditors: (next: EditorAccess[]) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onSyncLocalToSupabase?: () => Promise<{ ok: boolean; message: string }>;
  onRecordAudit?: (action: string, detailsAr: string, targetType?: string, targetId?: string) => void;
}

export const AdminEditorsAndSettingsSection: React.FC<AdminEditorsAndSettingsSectionProps> = ({
  mode,
  isAdminMode,
  sports,
  categories,
  teams,
  matches,
  athletes,
  editors,
  customRoles,
  settings,
  onUpdateCategories,
  onUpdateTeams,
  onUpdateMatches,
  onUpdateAthletes,
  onUpdateEditors,
  onUpdateSettings,
  onSyncLocalToSupabase,
  onRecordAudit,
}) => {
  const [edName, setEdName] = useState('');
  const [edEmail, setEdEmail] = useState('');
  const [edPermissions, setEdPermissions] = useState<EditorPermission[]>(['news', 'results']);
  const [edCustomRoleId, setEdCustomRoleId] = useState<string>('');
  const [edAllowedAiProviders, setEdAllowedAiProviders] = useState<AiProviderId[]>([]);
  const [edDailyAiLimit, setEdDailyAiLimit] = useState<string>('40');
  const [edNotice, setEdNotice] = useState<string>('');
  const [expandedEditorId, setExpandedEditorId] = useState<string | null>(null);

  const [providersStatus, setProvidersStatus] = useState<{
    ai?: {
      defaultProvider?: string;
      providers?: { id: string; label?: string; configured?: boolean }[];
    };
    telegram?: { configured?: boolean; botUsername?: string | null };
    domain?: { appUrl?: string | null };
  } | null>(null);
  const [sqlCopiedBanner, setSqlCopiedBanner] = useState(false);
  const [supabaseTestBusy, setSupabaseTestBusy] = useState(false);
  const [supabaseTestStatus, setSupabaseTestStatus] = useState<{
    ok: boolean;
    messageAr: string;
  } | null>(null);
  const [supabaseSyncBusy, setSupabaseSyncBusy] = useState(false);
  const [cleanupReportBanner, setCleanupReportBanner] = useState('');
  const [draftSettings, setDraftSettings] = useState<AppSettings>(() => {
    const activeCfg = getActiveSupabaseConfig(settings);
    return {
      ...settings,
      chatBackend: 'supabase',
      supabaseUrl: settings.supabaseUrl || activeCfg?.url || '',
      supabaseAnonKey: settings.supabaseAnonKey || activeCfg?.anonKey || '',
    };
  });
  const [settingsSavedBanner, setSettingsSavedBanner] = useState('');

  useEffect(() => {
    const activeCfg = getActiveSupabaseConfig(settings);
    setDraftSettings({
      ...settings,
      chatBackend: 'supabase',
      supabaseUrl: settings.supabaseUrl || activeCfg?.url || '',
      supabaseAnonKey: settings.supabaseAnonKey || activeCfg?.anonKey || '',
    });
  }, [settings]);

  useEffect(() => {
    if (mode !== 'settings') return;
    let active = true;
    fetch('/api/providers/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setProvidersStatus(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mode]);

  if (mode === 'editors') {
    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 text-xs min-w-0 overflow-hidden">
          <h2 className="font-display text-base font-bold">
            تعيين محرر بصلاحيات متعددة وحصص AI وتفعيل أو تعطيل الوصول
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
            يدخل المحرر بحسابه الموثق بنفس البريد الإلكتروني أدناه، وتُفرض صلاحياته وقيود الذكاء الاصطناعي في الخادم وقاعدة البيانات معاً.
          </p>

          {edNotice && (
            <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-amber-800 dark:text-amber-200 font-semibold">
              {edNotice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 min-w-0">
            <input
              type="text"
              value={edName}
              onChange={(e) => setEdName(e.target.value)}
              placeholder="اسم المحرر"
              className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5"
            />
            <input
              type="email"
              dir="ltr"
              value={edEmail}
              onChange={(e) => setEdEmail(e.target.value)}
              placeholder="editor@example.com"
              className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5"
            />
            <select
              value={edCustomRoleId}
              onChange={(e) => {
                const roleId = e.target.value;
                setEdCustomRoleId(roleId);
                const tpl = customRoles.find((r) => r.id === roleId);
                if (tpl && tpl.permissions.length > 0) {
                  setEdPermissions(tpl.permissions);
                }
              }}
              className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5 font-semibold"
            >
              <option value="">قالب دور جاهز (اختياري)...</option>
              {customRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nameAr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'news', label: 'الأخبار' },
                { id: 'results', label: 'مدوّن نتائج (إضافة تحت المراجعة بدون حذف)' },
                { id: 'standings', label: 'الترتيب والهدافون' },
                { id: 'competitions', label: 'الأقسام والفرق' },
                { id: 'moderation', label: 'التعليقات والحظر' },
                { id: 'sponsors', label: 'الرعاة والإشهار' },
                { id: 'import', label: 'الاستيراد' },
                { id: 'export', label: 'تصميم وتصدير الصور' },
                { id: 'ai_use', label: 'بوابة AI' },
                { id: 'backups', label: 'النسخ الاحتياطي' },
                { id: 'settings', label: 'الإعدادات' },
              ] as { id: EditorPermission; label: string }[]
            ).map((p) => {
              const checked = edPermissions.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border cursor-pointer font-semibold ${
                    checked
                      ? 'bg-[#066839] border-[#D4AF37] text-white'
                      : 'bg-slate-50 dark:bg-[#031E14] border-slate-200 dark:border-emerald-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setEdPermissions((prev) =>
                        prev.includes(p.id)
                          ? prev.filter((x) => x !== p.id)
                          : [...prev, p.id]
                      )
                    }
                    className="hidden"
                  />
                  <span>{p.label}</span>
                </label>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50/70 dark:bg-[#031E14] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[11px] text-slate-600 dark:text-emerald-200">
                مزودو AI المسموحون (فارغ = الكل):
              </span>
              {(['gemini', 'grok'] as AiProviderId[]).map((pid) => {
                const activeAi = edAllowedAiProviders.includes(pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() =>
                      setEdAllowedAiProviders((prev) =>
                        prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
                      )
                    }
                    className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
                      activeAi
                        ? 'bg-[#066839] border-[#D4AF37] text-white'
                        : 'bg-white dark:bg-[#06281B] border-slate-200 dark:border-emerald-800 text-slate-500'
                    }`}
                  >
                    {pid}
                  </button>
                );
              })}
            </div>
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] font-semibold">الحد اليومي لـ AI:</span>
              <input
                type="number"
                min={0}
                max={1000}
                value={edDailyAiLimit}
                onChange={(e) => setEdDailyAiLimit(e.target.value)}
                className="w-20 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              const cleanEmail = edEmail.trim().toLowerCase();
              if (!edName.trim() || !cleanEmail) {
                setEdNotice('يرجى إدخال اسم المحرر وبريده الإلكتروني.');
                return;
              }
              if (cleanEmail === 'kharroubisidahmed@gmail.com') {
                setEdNotice('هذا البريد خاص بالمشرف العام (Super Admin) ويمتلك كل الصلاحيات دائماً.');
                return;
              }
              const sanitizedPerms = edPermissions.filter((p) => p !== 'all');
              const chosen = sanitizedPerms.length > 0 ? sanitizedPerms : (['news'] as EditorPermission[]);
              const primary: EditorPermission =
                chosen.includes('news') && chosen.includes('results') && chosen.length === 2
                  ? 'both'
                  : chosen[0];
              const parsedLimit = Math.max(0, Number(edDailyAiLimit) || 40);
              const newEditor: EditorAccess = {
                id: `ed-${Date.now()}`,
                name: edName.trim(),
                email: cleanEmail,
                accessCode: 'EMAIL_AUTH',
                permission: primary,
                permissions: chosen,
                customRoleId: edCustomRoleId || undefined,
                allowedAiProviders:
                  edAllowedAiProviders.length > 0 ? edAllowedAiProviders : undefined,
                dailyAiLimit: parsedLimit,
                active: true,
                createdAt: new Date().toISOString(),
              };
              onUpdateEditors([...editors, newEditor]);
              onRecordAudit?.(
                'editor.create',
                `إضافة المحرر ${newEditor.name} (${cleanEmail}) بصلاحيات: ${chosen.join(', ')}`,
                'editor',
                newEditor.id
              );
              setEdName('');
              setEdEmail('');
              setEdCustomRoleId('');
              setEdAllowedAiProviders([]);
              setEdNotice('تمت إضافة المحرر ومزامنة صلاحياته ✓');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة محرر</span>
          </button>
        </div>

        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] divide-y divide-slate-100 dark:divide-emerald-900/60 min-w-0 overflow-hidden">
          {editors.map((ed) => {
            const currentList: EditorPermission[] =
              Array.isArray(ed.permissions) && ed.permissions.length > 0
                ? ed.permissions
                : ed.permission === 'both'
                ? ['news', 'results']
                : [ed.permission];
            const isExpanded = expandedEditorId === ed.id;
            return (
              <div key={ed.id} className="p-4 space-y-2.5 text-xs min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div>
                      <span className="font-bold">{ed.name}</span>
                      {ed.email && (
                        <>
                          {' · '}
                          <span
                            className="font-mono-tabular text-slate-500 dark:text-emerald-300/80"
                            dir="ltr"
                          >
                            {ed.email}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-emerald-300/75 flex flex-wrap gap-2">
                      <span>{currentList.length} صلاحيات مفعلة</span>
                      {ed.dailyAiLimit !== undefined && <span>· حد AI: {ed.dailyAiLimit}</span>}
                      {Array.isArray(ed.allowedAiProviders) && ed.allowedAiProviders.length > 0 && (
                        <span>· AI: {ed.allowedAiProviders.join(', ')}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedEditorId(isExpanded ? null : ed.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-emerald-800 text-slate-700 dark:text-emerald-100 font-semibold"
                    >
                      {isExpanded ? 'إخفاء الصلاحيات' : 'تعديل الصلاحيات'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateEditors(
                          editors.map((x) => (x.id === ed.id ? { ...x, active: !x.active } : x))
                        );
                        onRecordAudit?.(
                          'editor.toggle',
                          `${ed.active ? 'إيقاف' : 'تفعيل'} حساب المحرر ${ed.name}`,
                          'editor',
                          ed.id
                        );
                      }}
                      className={`px-3 py-1.5 rounded-lg font-semibold ${
                        ed.active
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                      }`}
                    >
                      {ed.active ? 'مفعّل' : 'موقوف'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (ed.email?.toLowerCase() === 'kharroubisidahmed@gmail.com') {
                          setEdNotice('لا يمكن حذف حساب المشرف العام (Super Admin).');
                          return;
                        }
                        onUpdateEditors(editors.filter((x) => x.id !== ed.id));
                        onRecordAudit?.(
                          'editor.delete',
                          `حذف المحرر ${ed.name} (${ed.email || ed.id})`,
                          'editor',
                          ed.id
                        );
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 font-semibold"
                    >
                      حذف
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-emerald-900/50">
                    {(
                      [
                        { id: 'news', label: 'الأخبار' },
                        { id: 'results', label: 'مدوّن نتائج (تحت المراجعة)' },
                        { id: 'standings', label: 'الترتيب' },
                        { id: 'competitions', label: 'الفرق والأقسام' },
                        { id: 'moderation', label: 'المشتركون والردود' },
                        { id: 'sponsors', label: 'الرعاة والإشهار' },
                        { id: 'import', label: 'الاستيراد' },
                        { id: 'export', label: 'تصميم وتصدير الصور' },
                        { id: 'ai_use', label: 'AI' },
                        { id: 'backups', label: 'النسخ' },
                        { id: 'settings', label: 'الإعدادات' },
                      ] as { id: EditorPermission; label: string }[]
                    ).map((permOpt) => {
                      const has = currentList.includes(permOpt.id);
                      return (
                        <button
                          key={permOpt.id}
                          type="button"
                          onClick={() => {
                            if (!isAdminMode) return;
                            const nextList = (
                              has
                                ? currentList.filter((p) => p !== permOpt.id)
                                : [...currentList, permOpt.id]
                            ).filter((p) => p !== 'all');
                            const finalList =
                              nextList.length > 0 ? nextList : (['news'] as EditorPermission[]);
                            const primary: EditorPermission =
                              finalList.includes('news') &&
                              finalList.includes('results') &&
                              finalList.length === 2
                                ? 'both'
                                : finalList[0];
                            onUpdateEditors(
                              editors.map((x) =>
                                x.id === ed.id
                                  ? { ...x, permission: primary, permissions: finalList }
                                  : x
                              )
                            );
                            onRecordAudit?.(
                              'editor.permissions',
                              `تحديث صلاحيات ${ed.name}: ${finalList.join(', ')}`,
                              'editor',
                              ed.id
                            );
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
                            has
                              ? 'bg-[#066839]/15 border-[#D4AF37] text-[#066839] dark:text-[#F4D06F]'
                              : 'bg-slate-50 dark:bg-[#031E14] border-slate-200 dark:border-emerald-900/60 text-slate-500'
                          }`}
                        >
                          {has ? '✓ ' : '+ '}
                          {permOpt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4 text-xs min-w-0 overflow-hidden">
      <h2 className="font-display text-base font-bold flex items-center gap-2">
        <FileText className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
        <span>إعدادات التطبيق وسياسة الخصوصية</span>
      </h2>
      <div className="rounded-xl border border-[#D4AF37]/40 bg-emerald-50/60 dark:bg-[#031E14] px-3.5 py-2.5 text-[11px] text-[#066839] dark:text-[#F4D06F] font-semibold">
        أمان الدخول: يدخل المدير كمستخدم عادي عبر حسابه الرسمي (البريد الإلكتروني وكلمة المرور أو Google)، ولا يوجد أي زر دخول إدارة خارجي للمتصفحين.
      </div>
      {settingsSavedBanner && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{settingsSavedBanner}</span>
        </div>
      )}
      <div className="min-w-0">
        <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
          اسم المدير في التعليقات والأخبار
        </label>
        <input
          type="text"
          value={draftSettings.adminCommentName}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, adminCommentName: e.target.value })
          }
          className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
        />
      </div>

      {isAdminMode && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-50/45 dark:bg-[#031E14] p-3.5 space-y-2.5">
          <p className="font-bold text-sm text-[#066839] dark:text-[#F4D06F]">
            صلاحيات السيادة والتحكم العام (Super Admin)
          </p>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <span className="font-bold block">تفعيل وضع الصيانة والتنبيه العام</span>
              <span className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                يعرض شريط تنبيه أعلى التطبيق لجميع الزوار والمشتركين.
              </span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(draftSettings.maintenanceMode)}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, maintenanceMode: e.target.checked })
              }
              className="h-4 w-4 accent-[#066839]"
            />
          </label>
          {draftSettings.maintenanceMode && (
            <div className="space-y-2">
              <input
                type="text"
                value={draftSettings.maintenanceMessageAr || ''}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    maintenanceMessageAr: e.target.value,
                  })
                }
                placeholder="رسالة التنبيه للمستخدمين (مثال: جاري تحديث نتائج البطولات الآن...)"
                className="w-full rounded-xl border border-amber-300/70 dark:border-emerald-800 bg-white dark:bg-[#02150E] px-3 py-2 text-xs"
              />
              <input
                type="url"
                dir="ltr"
                value={draftSettings.maintenanceLinkUrl || ''}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    maintenanceLinkUrl: e.target.value,
                  })
                }
                placeholder="رابط اختياري داخل شريط التنبيه (https://...)"
                className="w-full rounded-xl border border-amber-300/70 dark:border-emerald-800 bg-white dark:bg-[#02150E] px-3 py-2 text-xs"
              />
            </div>
          )}
          <div className="pt-2 border-t border-amber-200/60 dark:border-emerald-900/50 space-y-1.5">
            <label className="font-bold flex items-center gap-1.5 text-xs">
              <Star className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>تثبيت مباراة القمة (Spotlight أعلى صفحة المباريات)</span>
            </label>
            <select
              value={draftSettings.featuredMatchId || ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  featuredMatchId: e.target.value || undefined,
                })
              }
              className="w-full rounded-xl border border-amber-300/60 dark:border-emerald-800 bg-white dark:bg-[#02150E] px-3 py-2 text-xs"
            >
              <option value="">بدون تثبيت — عرض الجدول الاعتيادي</option>
              {matches
                .slice()
                .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
                .slice(0, 80)
                .map((m) => {
                  const home = teams.find((t) => t.id === m.homeTeamId);
                  const away = teams.find((t) => t.id === m.awayTeamId);
                  return (
                    <option key={m.id} value={m.id}>
                      {(home?.nameAr || m.homeTeamId)} vs {(away?.nameAr || m.awayTeamId)} ({m.date} {m.time})
                    </option>
                  );
                })}
            </select>
          </div>
          <label className="flex items-center justify-between gap-3 cursor-pointer pt-1 border-t border-amber-200/60 dark:border-emerald-900/50">
            <div>
              <span className="font-bold block">تجميد الإرسال العام في الدردشة والتعليقات</span>
              <span className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                يمنع المستخدمين مؤقتاً من إرسال رسائل أو تعليقات جديدة باستثناء الأدمن الرئيسي.
              </span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(draftSettings.globalChatFrozen)}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, globalChatFrozen: e.target.checked })
              }
              className="h-4 w-4 accent-[#066839]"
            />
          </label>
          <div className="pt-2 border-t border-amber-200/60 dark:border-emerald-900/50 space-y-1">
            <label className="block font-bold text-[#066839] dark:text-[#F4D06F]">
              وضع التوزيع السحابي لمئات الآلاف من المستخدمين
            </label>
            <select
              value={draftSettings.cloudDistributionMode || 'cloud_first'}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  cloudDistributionMode: e.target.value as 'cloud_first' | 'hybrid',
                })
              }
              className="w-full rounded-xl border border-amber-300/60 dark:border-emerald-800 bg-white dark:bg-[#02150E] px-3 py-2 text-xs font-semibold"
            >
              <option value="cloud_first">
                سحابي صرف (موصى به لـ 100 ألف+ مستخدم): تحديثات من الأدمن فقط دون استنزاف السيرفر
              </option>
              <option value="hybrid">
                متوازن: تحديثات سحابية + كاش سيرفر مشترك
              </option>
            </select>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FAF9F4] dark:bg-[#031E14] p-3.5 space-y-3">
        <p className="font-bold text-sm text-[#066839] dark:text-[#F4D06F]">
          روابط صفحات التواصل الاجتماعي (زر تابعنا في الإعدادات)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
          {(
            [
              { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/...' },
              { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/...' },
              { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@...' },
              { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@...' },
              { key: 'telegram', label: 'Telegram', placeholder: 'https://t.me/...' },
              { key: 'x', label: 'X / Twitter', placeholder: 'https://x.com/...' },
              { key: 'website', label: 'الموقع الرسمي (Website)', placeholder: 'https://...' },
            ] as const
          ).map((field) => (
            <div key={field.key} className="min-w-0">
              <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
                {field.label}
              </label>
              <input
                type="url"
                dir="ltr"
                value={draftSettings.socialLinks?.[field.key] || ''}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    socialLinks: {
                      ...(draftSettings.socialLinks || {}),
                      [field.key]: e.target.value,
                    },
                  })
                }
                placeholder={field.placeholder}
                className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#02150E] px-3 py-2"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#D4AF37]/40 bg-[#FAF9F4] dark:bg-[#031E14] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-sm text-[#066839] dark:text-[#F4D06F] flex items-center gap-1.5">
            <Database className="h-4 w-4" />
            <span>المزودون، Supabase، التلغرام والنطاق الخاص</span>
          </p>
          {providersStatus?.telegram && (
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                providersStatus.telegram.configured
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Telegram Bot:{' '}
              {providersStatus.telegram.configured
                ? `@${providersStatus.telegram.botUsername || 'configured'} ✓`
                : 'غير مضبوط في الخادم'}
            </span>
          )}
        </div>

        <div>
          <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
            مزود الذكاء الاصطناعي النشط
          </label>
          <select
            value={draftSettings.activeAiProvider === 'grok' ? 'grok' : 'gemini'}
            onChange={(e) =>
              setDraftSettings({
                ...draftSettings,
                activeAiProvider: e.target.value as AiProviderId,
              })
            }
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#02150E] px-3 py-2 font-semibold"
          >
            <option value="gemini">Gemini Flash</option>
            <option value="grok">Grok (xAI)</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
              قاعدة البيانات والمصادقة السحابية
            </label>
            <div className="w-full rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-[#02150E] px-3 py-2 font-bold text-[#066839] dark:text-[#F4D06F]">
              Supabase Postgres / Auth / Realtime ✓
            </div>
          </div>

          <div>
            <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
              Supabase Project URL
            </label>
            <input
              type="url"
              dir="ltr"
              value={draftSettings.supabaseUrl || ''}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, supabaseUrl: e.target.value, chatBackend: 'supabase' })
              }
              placeholder="https://xxxx.supabase.co"
              className="w-full rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#02150E] px-3 py-2"
            />
          </div>

          <div>
            <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
              Supabase Public Anon Key
            </label>
            <input
              type="text"
              dir="ltr"
              value={draftSettings.supabaseAnonKey || ''}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  supabaseAnonKey: e.target.value,
                  chatBackend: 'supabase',
                })
              }
              placeholder="eyJ..."
              className="w-full rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#02150E] px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
            تم إيقاف Firebase نهائياً؛ يعمل التطبيق كاملاً على Supabase بدون حد 1MB، بينما تبقى مفاتيح AI وتلغرام محمية في الخادم فقط.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={supabaseTestBusy}
              onClick={async () => {
                const cfg = normalizeSupabaseConfig(
                  draftSettings.supabaseUrl,
                  draftSettings.supabaseAnonKey
                );
                if (!cfg) {
                  setSupabaseTestStatus({
                    ok: false,
                    messageAr: 'أدخل Supabase Project URL و Anon Public Key أولاً.',
                  });
                  return;
                }
                setSupabaseTestBusy(true);
                setSupabaseTestStatus(null);
                try {
                  saveActiveSupabaseConfig(cfg);
                  void syncSupabaseRuntimeConfigToServer(cfg);
                  onUpdateSettings({
                    ...draftSettings,
                    chatBackend: 'supabase',
                    supabaseUrl: cfg.url,
                    supabaseAnonKey: cfg.anonKey,
                  });
                  const res = await testSupabaseConnection(cfg);
                  setSupabaseTestStatus({
                    ok: res.ok && res.tablesReady,
                    messageAr: res.messageAr,
                  });
                } catch (err) {
                  setSupabaseTestStatus({
                    ok: false,
                    messageAr:
                      err instanceof Error ? err.message : 'فشل اختبار اتصال Supabase.',
                  });
                } finally {
                  setSupabaseTestBusy(false);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#066839] hover:bg-[#085430] text-white text-xs font-bold disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{supabaseTestBusy ? 'جاري الفحص...' : 'حفظ واختبار Supabase'}</span>
            </button>
            {onSyncLocalToSupabase && (
              <button
                type="button"
                disabled={supabaseSyncBusy}
                onClick={async () => {
                  const cfg = normalizeSupabaseConfig(
                    draftSettings.supabaseUrl,
                    draftSettings.supabaseAnonKey
                  );
                  if (cfg) {
                    saveActiveSupabaseConfig(cfg);
                    void syncSupabaseRuntimeConfigToServer(cfg);
                  }
                  setSupabaseSyncBusy(true);
                  try {
                    const out = await onSyncLocalToSupabase();
                    setSupabaseTestStatus({ ok: out.ok, messageAr: out.message });
                  } finally {
                    setSupabaseSyncBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#c59f2a] text-[#042317] text-xs font-bold disabled:opacity-60"
              >
                <span>{supabaseSyncBusy ? 'جاري المزامنة...' : 'رفع البيانات إلى Supabase'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(SUPABASE_FULL_APP_SQL);
                setSqlCopiedBanner(true);
                window.setTimeout(() => setSqlCopiedBanner(false), 3000);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-white dark:bg-[#06281B] text-xs font-semibold"
            >
              <Copy className="h-3.5 w-3.5 text-[#066839] dark:text-[#F4D06F]" />
              <span>{sqlCopiedBanner ? 'تم نسخ SQL الشامل ✓' : 'نسخ SQL الشامل'}</span>
            </button>
          </div>
        </div>
        {supabaseTestStatus && (
          <div
            className={`rounded-lg px-3 py-2 text-[11px] font-semibold border ${
              supabaseTestStatus.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300/60 text-rose-700 dark:text-rose-200'
            }`}
          >
            {supabaseTestStatus.messageAr}
          </div>
        )}

        <div className="pt-1">
          <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
            النطاق الخاص المربوط بالتطبيق (Custom Domain URL)
            {providersStatus?.domain?.appUrl ? (
              <span className="ms-2 font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                · خادم APP_URL: {providersStatus.domain.appUrl}
              </span>
            ) : null}
          </label>
          <input
            type="url"
            dir="ltr"
            value={draftSettings.customDomainUrl || ''}
            onChange={(e) =>
              setDraftSettings({ ...draftSettings, customDomainUrl: e.target.value })
            }
            placeholder="https://dzprosport.dz"
            className="w-full rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#02150E] px-3 py-2"
          />
        </div>
      </div>

      <div>
        <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
          نص التواصل مع الإدارة
        </label>
        <textarea
          rows={2}
          value={draftSettings.contactTextAr}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, contactTextAr: e.target.value })
          }
          className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3"
        />
      </div>
      <div>
        <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
          نبذة عن التطبيق
        </label>
        <textarea
          rows={2}
          value={draftSettings.aboutTextAr}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, aboutTextAr: e.target.value })
          }
          className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3"
        />
      </div>
      <div>
        <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
          سياسة الخصوصية
        </label>
        <textarea
          rows={3}
          value={draftSettings.privacyPolicyAr}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, privacyPolicyAr: e.target.value })
          }
          className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3"
        />
      </div>
      <div>
        <label className="block text-slate-500 dark:text-emerald-300/80 mb-1">
          مسؤولية التطبيق
        </label>
        <textarea
          rows={2}
          value={draftSettings.disclaimerAr}
          onChange={(e) =>
            setDraftSettings({ ...draftSettings, disclaimerAr: e.target.value })
          }
          className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            const cfg = normalizeSupabaseConfig(
              draftSettings.supabaseUrl,
              draftSettings.supabaseAnonKey
            );
            if (cfg) {
              saveActiveSupabaseConfig(cfg);
              void syncSupabaseRuntimeConfigToServer(cfg);
            }
            onUpdateSettings({ ...draftSettings, chatBackend: 'supabase' });
            setSettingsSavedBanner('تم حفظ إعدادات التطبيق ومزامنة Supabase ✓');
            window.setTimeout(() => setSettingsSavedBanner(''), 3200);
          }}
          className="px-5 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-semibold"
        >
          حفظ الإعدادات
        </button>
      </div>

      <div className="rounded-xl border border-amber-400/50 bg-amber-50/40 dark:bg-[#031E14] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-bold text-sm text-amber-800 dark:text-[#F4D06F]">
              تنظيف البيانات غير المستخدمة والرياضات غير المدعومة
            </p>
            <p className="text-[11px] text-slate-600 dark:text-emerald-300/80">
              يحذف الأقسام والفرق والمباريات والرياضيين التابعين لرياضات محذوفة أو المباريات اليتيمة المرتبطة بأقسام/فرق غير موجودة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const activeSportIds = new Set(sports.map((s) => s.id));
              const keptCats = categories.filter((c) => activeSportIds.has(c.sportType));
              const validCatIds = new Set(keptCats.map((c) => c.id));
              const cleanedTeams = teams
                .filter((t) => activeSportIds.has(t.sportType))
                .map((t) => ({
                  ...t,
                  nodeIds: t.nodeIds.filter((nid) => validCatIds.has(nid)),
                }));
              const validTeamIds = new Set(cleanedTeams.map((t) => t.id));
              const keptMatches = matches.filter(
                (m) =>
                  validCatIds.has(m.nodeId) &&
                  validTeamIds.has(m.homeTeamId) &&
                  validTeamIds.has(m.awayTeamId)
              );
              const keptAthletes = athletes.filter(
                (a) =>
                  activeSportIds.has(a.sportType) &&
                  (!a.nodeId || validCatIds.has(a.nodeId))
              );

              const compacted = compactAndClassifyCatalog({
                categories: keptCats,
                teams: cleanedTeams,
                matches: keptMatches,
                settings,
              });

              const removedCats = categories.length - keptCats.length;
              const removedTeams = teams.length - compacted.teams.length;
              const removedMatches = matches.length - compacted.matches.length;
              const removedAthletes = athletes.length - keptAthletes.length;

              onUpdateCategories(compacted.categories);
              onUpdateTeams(compacted.teams);
              onUpdateMatches(compacted.matches);
              if (removedAthletes > 0) onUpdateAthletes(keptAthletes);

              const summary = `تم الضغط والتنظيف ✓: أُزيل ${removedCats} قسم، دُمج/أُزيل ${removedTeams} فريق مكرر، أُزيل ${removedMatches} مباراة مكررة/يتيمة، و${removedAthletes} رياضي غير مرتبط.`;
              setCleanupReportBanner(summary);
              onRecordAudit?.('catalog.cleanup', summary, 'settings');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>تنظيف وضغط الذاكرة</span>
          </button>
        </div>
        {cleanupReportBanner && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-400/40 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
            {cleanupReportBanner}
          </div>
        )}
      </div>
    </div>
  );
};
