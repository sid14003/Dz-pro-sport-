import React, { useMemo, useState } from 'react';
import { Check, CheckCheck, Clock, FolderTree, ShieldAlert, Trash2, Trophy, Users, X } from 'lucide-react';
import { CategoryNode, MatchItem, Team } from '../../types/dzsport';
import { TeamLogo } from '../TeamLogo';

interface AdminReviewQueueSectionProps {
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adminUid: string;
  onApproveCategories: (ids: string[]) => void;
  onRejectCategories: (ids: string[], mode: 'reject' | 'delete') => void;
  onApproveTeams: (ids: string[]) => void;
  onRejectTeams: (ids: string[], mode: 'reject' | 'delete') => void;
  onApproveMatches: (ids: string[]) => void;
  onRejectMatches: (ids: string[], mode: 'reject' | 'delete') => void;
}

export const AdminReviewQueueSection: React.FC<AdminReviewQueueSectionProps> = ({
  categories,
  teams,
  matches,
  onApproveCategories,
  onRejectCategories,
  onApproveTeams,
  onRejectTeams,
  onApproveMatches,
  onRejectMatches,
}) => {
  const [filterTab, setFilterTab] = useState<'pending' | 'rejected'>('pending');

  const statusMatchesFilter = (status?: string) =>
    filterTab === 'pending' ? status === 'pending_review' : status === 'rejected';

  const pendingCategories = useMemo(
    () => categories.filter((c) => statusMatchesFilter(c.reviewStatus)),
    [categories, filterTab]
  );
  const pendingTeams = useMemo(
    () => teams.filter((t) => statusMatchesFilter(t.reviewStatus)),
    [teams, filterTab]
  );
  const pendingMatches = useMemo(
    () => matches.filter((m) => statusMatchesFilter(m.reviewStatus)),
    [matches, filterTab]
  );

  const pendingTotal = useMemo(() => {
    const pc = categories.filter((c) => c.reviewStatus === 'pending_review').length;
    const pt = teams.filter((t) => t.reviewStatus === 'pending_review').length;
    const pm = matches.filter((m) => m.reviewStatus === 'pending_review').length;
    return pc + pt + pm;
  }, [categories, teams, matches]);

  const rejectedTotal = useMemo(() => {
    const rc = categories.filter((c) => c.reviewStatus === 'rejected').length;
    const rt = teams.filter((t) => t.reviewStatus === 'rejected').length;
    const rm = matches.filter((m) => m.reviewStatus === 'rejected').length;
    return rc + rt + rm;
  }, [categories, teams, matches]);

  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const categoriesMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const totalVisible = pendingCategories.length + pendingTeams.length + pendingMatches.length;

  const approveAllPending = () => {
    if (pendingCategories.length > 0) {
      onApproveCategories(pendingCategories.map((c) => c.id));
    }
    if (pendingTeams.length > 0) {
      onApproveTeams(pendingTeams.map((t) => t.id));
    }
    if (pendingMatches.length > 0) {
      onApproveMatches(pendingMatches.map((m) => m.id));
    }
  };

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      <div className="rounded-2xl border border-[#D4AF37]/45 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Clock className="h-5 w-5 text-[#D4AF37] shrink-0" />
            <span>طابور مراجعة إضافات مدوّني النتائج</span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 mt-0.5">
            تبقى الأقسام والبطولات والفرق والمباريات المضافة من طرف مدوّني النتائج مخفية عن الجمهور حتى تعتمدها الإدارة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterTab('pending')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              filterTab === 'pending'
                ? 'bg-[#066839] text-white border-[#D4AF37]'
                : 'bg-slate-50 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200 border-slate-200 dark:border-emerald-800'
            }`}
          >
            قيد المراجعة ({pendingTotal})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('rejected')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              filterTab === 'rejected'
                ? 'bg-red-700 text-white border-red-400'
                : 'bg-slate-50 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200 border-slate-200 dark:border-emerald-800'
            }`}
          >
            مرفوضة ({rejectedTotal})
          </button>
          {filterTab === 'pending' && totalVisible > 0 && (
            <button
              type="button"
              onClick={approveAllPending}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white border border-[#D4AF37]/60 text-xs font-bold"
            >
              <CheckCheck className="h-4 w-4" />
              <span>اعتماد الكل ({totalVisible})</span>
            </button>
          )}
        </div>
      </div>

      {totalVisible === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#06281B] p-8 text-center text-xs text-slate-500 dark:text-emerald-300/75">
          {filterTab === 'pending'
            ? 'لا توجد عناصر بانتظار المراجعة حالياً ✓'
            : 'لا توجد عناصر مرفوضة حالياً.'}
        </div>
      ) : (
        <div className="space-y-4">
          {pendingCategories.length > 0 && (
            <div className="rounded-2xl border border-[#D4AF37]/35 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <FolderTree className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                  <span>الأقسام والمجلدات والبطولات ({pendingCategories.length})</span>
                </h3>
                {filterTab === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onApproveCategories(pendingCategories.map((c) => c.id))}
                    className="px-2.5 py-1 rounded-lg bg-[#066839] text-white text-[11px] font-bold"
                  >
                    اعتماد الكل
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 text-xs">
                {pendingCategories.map((cat) => (
                  <div key={cat.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {cat.nameAr}{' '}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({cat.kind} · {cat.sportType})
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                        أضيف بواسطة: {cat.createdByName || cat.createdByUid || 'مدوّن نتائج'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApproveCategories([cat.id])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>اعتماد ونشر</span>
                      </button>
                      {filterTab === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onRejectCategories([cat.id], 'reject')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>رفض</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRejectCategories([cat.id], 'delete')}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="حذف نهائي"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingTeams.length > 0 && (
            <div className="rounded-2xl border border-[#D4AF37]/35 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                  <span>الأندية والفرق ({pendingTeams.length})</span>
                </h3>
                {filterTab === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onApproveTeams(pendingTeams.map((t) => t.id))}
                    className="px-2.5 py-1 rounded-lg bg-[#066839] text-white text-[11px] font-bold"
                  >
                    اعتماد الكل
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 text-xs">
                {pendingTeams.map((tm) => (
                  <div key={tm.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <TeamLogo
                        logoUrl={tm.logoUrl}
                        shortCode={tm.shortCode}
                        colorHex={tm.colorHex}
                        name={tm.nameAr}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {tm.nameAr}{' '}
                          <span className="text-[11px] font-normal text-slate-400">
                            ({tm.sportType} · {tm.countryName || tm.country || '-'})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                          أضيف بواسطة: {tm.createdByName || tm.createdByUid || 'مدوّن نتائج'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApproveTeams([tm.id])}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>اعتماد ونشر</span>
                      </button>
                      {filterTab === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onRejectTeams([tm.id], 'reject')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>رفض</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRejectTeams([tm.id], 'delete')}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="حذف نهائي"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pendingMatches.length > 0 && (
            <div className="rounded-2xl border border-[#D4AF37]/35 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                  <span>المباريات والنتائج ({pendingMatches.length})</span>
                </h3>
                {filterTab === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onApproveMatches(pendingMatches.map((m) => m.id))}
                    className="px-2.5 py-1 rounded-lg bg-[#066839] text-white text-[11px] font-bold"
                  >
                    اعتماد الكل
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 text-xs">
                {pendingMatches.map((m) => {
                  const h = teamsMap.get(m.homeTeamId);
                  const a = teamsMap.get(m.awayTeamId);
                  const cat = categoriesMap.get(m.nodeId);
                  return (
                    <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {h?.nameAr || m.homeTeamId} {m.homeScore ?? '-'} : {m.awayScore ?? '-'} {a?.nameAr || m.awayTeamId}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                          {cat?.nameAr || m.nodeId} · {m.date} {m.time} · أضيف بواسطة: {m.createdByName || m.createdByUid || 'مدوّن نتائج'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onApproveMatches([m.id])}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>اعتماد ونشر</span>
                        </button>
                        {filterTab === 'pending' && (
                          <button
                            type="button"
                            onClick={() => onRejectMatches([m.id], 'reject')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>رفض</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRejectMatches([m.id], 'delete')}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title="حذف نهائي"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {!filterTab && (
        <div className="hidden">
          <ShieldAlert className="h-4 w-4" />
        </div>
      )}
    </div>
  );
};
