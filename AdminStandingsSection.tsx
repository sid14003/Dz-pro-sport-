import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AppSettings,
  CategoryNode,
  ContinentalZonePreset,
  CustomSportConfig,
  MatchItem,
  StandingManualAdjustment,
  Team,
  TopScorerItem,
} from '../../types/dzsport';
import {
  CONTINENTAL_ZONE_PRESETS,
  advanceCupWinners,
  applyZonePatchForSeason,
  calculateStandings,
  computeEffectiveTopScorers,
  filterValidSeasons,
  getEffectiveZoneCounts,
  getNodeZoneValuesForSeason,
  getSportRulesConfig,
  normalizeArabicText,
  resolveEffectiveTournamentRules,
  sortCategoriesByImportance,
  sportHasDraws,
} from '../../utils/standingsEngine';
import { TeamLogo } from '../TeamLogo';
import { TeamCountryFlag } from '../TeamCountryFlag';
import { AdminHierarchySelector } from '../AdminHierarchySelector';

interface AdminStandingsSectionProps {
  isAdminMode: boolean;
  sports: CustomSportConfig[];
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  topScorers: TopScorerItem[];
  settings: AppSettings;
  onUpdateCategories: (next: CategoryNode[]) => void;
  onUpdateMatches: (next: MatchItem[], updatedOrBatch?: MatchItem | MatchItem[]) => void;
  onUpdateAdjustments: (next: StandingManualAdjustment[]) => void;
  onUpdateTopScorers?: (next: TopScorerItem[]) => void;
  onUpdateSettings: (next: AppSettings) => void;
  sectionMode?: 'full' | 'scorers' | 'zones';
}

export const AdminStandingsSection: React.FC<AdminStandingsSectionProps> = ({
  isAdminMode,
  sports,
  categories,
  teams,
  matches,
  adjustments,
  topScorers,
  settings,
  onUpdateCategories,
  onUpdateMatches,
  onUpdateAdjustments,
  onUpdateTopScorers,
  onUpdateSettings,
  sectionMode = 'full',
}) => {
  const orderedCategories = useMemo(
    () =>
      sortCategoriesByImportance(
        categories,
        sports.map((s) => s.id)
      ),
    [categories, sports]
  );

  const [standNodeId, setStandNodeId] = useState(
    () => orderedCategories.find((c) => c.kind === 'league')?.id || ''
  );
  const [standSeason, setStandSeason] = useState(
    () => orderedCategories.find((c) => c.kind === 'league')?.season || '2026/2027'
  );
  const [cupNodeId, setCupNodeId] = useState(
    () => orderedCategories.find((c) => c.kind === 'cup')?.id || ''
  );
  const [cupAdvanceBanner, setCupAdvanceBanner] = useState('');

  const standNode = categories.find((c) => c.id === standNodeId);

  useEffect(() => {
    if (standNode) {
      setStandSeason(standNode.season);
    }
  }, [standNode?.id]);

  const standSeasonOptions = useMemo(() => {
    const matchSeasons = matches
      .filter((m) => m.nodeId === standNodeId && m.season)
      .map((m) => m.season);
    return filterValidSeasons(
      Array.from(
        new Set([
          standNode?.season || '',
          ...(standNode?.upcomingSeasons || []),
          ...(standNode?.archivedSeasons || []),
          ...Object.keys(standNode?.seasonZones || {}),
          ...matchSeasons,
          standSeason,
        ])
      ).filter(Boolean)
    );
  }, [standNode, matches, standNodeId, standSeason]);

  const standTeams = useMemo(
    () => teams.filter((t) => t.nodeIds.includes(standNodeId)),
    [teams, standNodeId]
  );
  const standMatches = useMemo(
    () =>
      matches.filter(
        (m) => m.nodeId === standNodeId && (!m.season || m.season === standSeason)
      ),
    [matches, standNodeId, standSeason]
  );
  const standSeasonAdjustments = useMemo(
    () => adjustments.filter((a) => a.nodeId === standNodeId && a.season === standSeason),
    [adjustments, standNodeId, standSeason]
  );
  const standSportConfig = useMemo(
    () => (standNode ? sports.find((s) => s.id === standNode.sportType) : undefined),
    [sports, standNode]
  );
  const standEffectiveRules = useMemo(
    () => resolveEffectiveTournamentRules(standNode, standSportConfig),
    [standNode, standSportConfig]
  );
  const standRows = useMemo(
    () =>
      standNode && sectionMode === 'full'
        ? calculateStandings(
            standNode.sportType,
            standTeams,
            standMatches,
            standSeasonAdjustments,
            standEffectiveRules
          )
        : [],
    [standNode, standTeams, standMatches, standSeasonAdjustments, standEffectiveRules, sectionMode]
  );

  const [newScorerNameAr, setNewScorerNameAr] = useState('');
  const [newScorerNameLatin, setNewScorerNameLatin] = useState('');
  const [newScorerTeamId, setNewScorerTeamId] = useState('');
  const [newScorerGoals, setNewScorerGoals] = useState('1');
  const [newScorerAssists, setNewScorerAssists] = useState('0');

  const standEffectiveScorers = useMemo(
    () =>
      standNode
        ? computeEffectiveTopScorers({
            node: standNode,
            season: standSeason,
            matches,
            teams,
            manualScorers: topScorers,
            hideAllTopScorers: false,
          })
        : [],
    [standNode, standSeason, matches, teams, topScorers]
  );

  const standHiddenScorers = useMemo(
    () =>
      standNode
        ? topScorers.filter(
            (s) => s.nodeId === standNode.id && s.season === standSeason && s.isHidden
          )
        : [],
    [standNode, standSeason, topScorers]
  );

  const adjustTeamPoints = (teamId: string, delta: number) => {
    if (!standNode) return;
    const existing = adjustments.find(
      (a) => a.nodeId === standNode.id && a.teamId === teamId && a.season === standSeason
    );
    if (existing) {
      onUpdateAdjustments(
        adjustments.map((a) =>
          a.id === existing.id ? { ...a, pointsDelta: a.pointsDelta + delta } : a
        )
      );
    } else {
      onUpdateAdjustments([
        ...adjustments,
        {
          id: `adj-${Date.now()}-${teamId}`,
          nodeId: standNode.id,
          season: standSeason,
          teamId,
          pointsDelta: delta,
        },
      ]);
    }
  };

  const moveTeamRank = (index: number, direction: -1 | 1) => {
    if (!standNode) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= standRows.length) return;
    const updated = [...standRows];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);

    const rest = adjustments.filter(
      (a) => !(a.nodeId === standNode.id && a.season === standSeason)
    );
    const reordered: StandingManualAdjustment[] = updated.map((row, idx) => {
      const prev = adjustments.find(
        (a) => a.nodeId === standNode.id && a.teamId === row.team.id && a.season === standSeason
      );
      return {
        id: prev?.id || `adj-${standNode.id}-${standSeason}-${row.team.id}`,
        nodeId: standNode.id,
        season: standSeason,
        teamId: row.team.id,
        pointsDelta: prev?.pointsDelta || 0,
        manualOrder: idx + 1,
        overridePlayed: prev?.overridePlayed,
        overrideWon: prev?.overrideWon,
        overrideDrawn: prev?.overrideDrawn,
        overrideLost: prev?.overrideLost,
        overrideScored: prev?.overrideScored,
        overrideConceded: prev?.overrideConceded,
        overridePoints: prev?.overridePoints,
        overrideDiff: prev?.overrideDiff,
        source: prev?.source,
      };
    });
    onUpdateAdjustments([...rest, ...reordered]);
  };

  const resetStandingsAdjustments = () => {
    if (!standNode) return;
    onUpdateAdjustments(
      adjustments.filter((a) => !(a.nodeId === standNode.id && a.season === standSeason))
    );
  };

  const standSeasonZoneValues = useMemo(
    () => getNodeZoneValuesForSeason(standNode, standSeason),
    [standNode, standSeason]
  );

  const standZoneSummary = useMemo(
    () => getEffectiveZoneCounts(standNode, standRows.length, standSeason),
    [standNode, standRows.length, standSeason]
  );

  const getRowZoneLabel = (rank: number, total: number) => {
    if (!standNode) return { text: '—', tone: 'text-slate-400' };
    const {
      africanCount,
      continentalLabelAr,
      secondaryContinentalCount,
      secondaryContinentalLabelAr,
      promotionCount,
      relegationCount,
    } = standZoneSummary;

    const totalContinental = africanCount + secondaryContinentalCount;

    if (africanCount > 0) {
      if (rank === 1) {
        return {
          text: `البطل · ${continentalLabelAr || 'قاري'}`,
          tone: 'text-[#066839] dark:text-[#F4D06F] font-bold',
        };
      }
      if (rank <= africanCount) {
        return {
          text: continentalLabelAr || 'منافسة قارية',
          tone: 'text-sky-700 dark:text-sky-300 font-semibold',
        };
      }
    }

    if (secondaryContinentalCount > 0 && rank > africanCount && rank <= totalContinental) {
      return {
        text: secondaryContinentalLabelAr || 'منافسة قارية ثانية',
        tone: 'text-cyan-700 dark:text-cyan-300 font-semibold',
      };
    }

    if (promotionCount > 0 && rank > totalContinental && rank <= totalContinental + promotionCount) {
      return {
        text: rank === 1 ? 'البطل · صعود' : 'صعود',
        tone: 'text-emerald-700 dark:text-emerald-300 font-semibold',
      };
    }
    if (relegationCount > 0 && rank > total - relegationCount) {
      return { text: 'هبوط', tone: 'text-red-600 dark:text-red-400 font-semibold' };
    }
    return { text: '—', tone: 'text-slate-400' };
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4 min-w-0 max-w-full overflow-hidden">
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold truncate">
                {sectionMode === 'scorers'
                  ? 'تعديل قائمة الهدافين والمسجلين وتأهيل الكؤوس'
                  : sectionMode === 'zones'
                  ? 'ضبط مناطق الصعود والهبوط والتأهل القاري والكؤوس'
                  : 'جدول الترتيب وقائمة الهدافين والتحكم الآلي واليدوي'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                {sectionMode === 'scorers'
                  ? 'إضافة، تعديل، وحجب هدافي كل بطولة وموسم بضغطة واحدة.'
                  : sectionMode === 'zones'
                  ? 'تحديد عدد مقاعد الصعود والهبوط والمنافسات القارية لكل موسم.'
                  : 'يُحسب تلقائياً من المباريات المنتهية وفق قانون الرياضة المحدد مع التحكم بالهدافين والنقاط.'}
              </p>
            </div>
            {standNode && (
              <span className="px-2.5 py-1 rounded-lg bg-[#066839]/10 dark:bg-emerald-950/60 border border-[#D4AF37]/40 text-[11px] font-semibold text-[#066839] dark:text-[#F4D06F]">
                {getSportRulesConfig(standNode.sportType, 'ar', standEffectiveRules).ruleSummary}
              </span>
            )}
          </div>
          <AdminHierarchySelector
            sports={sports}
            categories={categories}
            mode="target"
            sportFilter={(s) => s.mode === 'team'}
            nodeKinds={['league']}
            selectedSport={standNode?.sportType || sports[0]?.id || 'football'}
            selectedNodeId={standNodeId}
            onChange={({ nodeId }) => setStandNodeId(nodeId)}
            extraInlineSlot={
              <>
                <select
                  value={standSeason}
                  onChange={(e) => setStandSeason(e.target.value)}
                  className="min-h-[36px] rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-white dark:bg-[#072016] px-3 py-1.5 text-xs font-mono-tabular font-semibold"
                >
                  {standSeasonOptions.map((s) => (
                    <option key={s} value={s}>
                      الموسم: {s}
                      {s === standNode?.season
                        ? ' (الحالي)'
                        : (standNode?.upcomingSeasons || []).includes(s)
                        ? ' (تحضيري)'
                        : (standNode?.archivedSeasons || []).includes(s)
                        ? ' (مؤرشف)'
                        : ''}
                    </option>
                  ))}
                </select>
                {standSeasonAdjustments.length > 0 && (
                  <button
                    type="button"
                    onClick={resetStandingsAdjustments}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>إعادة ضبط التعديلات</span>
                  </button>
                )}
              </>
            }
          />
        </div>

        {standNode &&
          sectionMode !== 'scorers' &&
          isAdminMode &&
          standNode.kind === 'league' &&
          standNode.sportType !== 'individual' &&
          standSportConfig?.mode !== 'individual' && (
            <div className="rounded-xl border border-[#D4AF37]/35 bg-[#FAF9F4] dark:bg-[#031E14] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-bold text-[#066839] dark:text-[#F4D06F]">
                شروط التأهل والصعود والهبوط لموسم <span className="font-mono-tabular">{standSeason}</span>:
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-600 dark:text-emerald-200/80">الفرق:</span>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={standSeasonZoneValues.teamCount ?? (standRows.length || 16)}
                    onChange={(e) => {
                      const val = Math.max(2, Number(e.target.value) || 2);
                      onUpdateCategories(
                        categories.map((n) =>
                          n.id === standNode.id
                            ? applyZonePatchForSeason(n, standSeason, { teamCount: val })
                            : n
                        )
                      );
                    }}
                    className="w-14 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">
                    قاري:
                  </span>
                  <select
                    value={
                      standSeasonZoneValues.continentalZonePreset ??
                      standZoneSummary.continentalPreset
                    }
                    onChange={(e) => {
                      const preset = e.target.value as ContinentalZonePreset;
                      onUpdateCategories(
                        categories.map((n) =>
                          n.id === standNode.id
                            ? applyZonePatchForSeason(n, standSeason, {
                                continentalZonePreset: preset,
                                africanCompCount:
                                  preset === 'none'
                                    ? 0
                                    : standSeasonZoneValues.africanCompCount ??
                                      (standZoneSummary.africanCount || 2),
                                ...(preset === 'none' ? { secondaryContinentalCount: 0 } : {}),
                              })
                            : n
                        )
                      );
                    }}
                    className="rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-[#06281B] px-2 py-1 text-[11px] font-semibold"
                  >
                    {CONTINENTAL_ZONE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.labelAr}
                      </option>
                    ))}
                  </select>
                </label>
                {(standSeasonZoneValues.continentalZonePreset ??
                  standZoneSummary.continentalPreset) !== 'none' && (
                  <>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] text-amber-700 dark:text-[#F4D06F] font-semibold">
                        مقاعد 1:
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={
                          standSeasonZoneValues.africanCompCount ??
                          standZoneSummary.africanCount
                        }
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          onUpdateCategories(
                            categories.map((n) =>
                              n.id === standNode.id
                                ? applyZonePatchForSeason(n, standSeason, {
                                    continentalZonePreset:
                                      standSeasonZoneValues.continentalZonePreset ??
                                      standZoneSummary.continentalPreset,
                                    africanCompCount: val,
                                  })
                                : n
                            )
                          );
                        }}
                        className="w-14 rounded-lg border border-amber-300 dark:border-[#D4AF37]/50 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-semibold">
                        قاري 2:
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={
                          standSeasonZoneValues.secondaryContinentalCount ??
                          standZoneSummary.secondaryContinentalCount
                        }
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          onUpdateCategories(
                            categories.map((n) =>
                              n.id === standNode.id
                                ? applyZonePatchForSeason(n, standSeason, {
                                    secondaryContinentalCount: val,
                                    ...(val > 0 &&
                                    (!standSeasonZoneValues.secondaryContinentalPreset ||
                                      standSeasonZoneValues.secondaryContinentalPreset ===
                                        'none')
                                      ? { secondaryContinentalPreset: 'caf_cc' }
                                      : {}),
                                  })
                                : n
                            )
                          );
                        }}
                        className="w-14 rounded-lg border border-cyan-300 dark:border-cyan-800 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
                      />
                    </label>
                  </>
                )}
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                    صعود:
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={
                      standSeasonZoneValues.promotionCount ?? standZoneSummary.promotionCount
                    }
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateCategories(
                        categories.map((n) =>
                          n.id === standNode.id
                            ? applyZonePatchForSeason(n, standSeason, { promotionCount: val })
                            : n
                        )
                      );
                    }}
                    className="w-14 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-[11px] text-red-700 dark:text-red-300 font-semibold">
                    هبوط:
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={
                      standSeasonZoneValues.relegationCount ??
                      standZoneSummary.relegationCount
                    }
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      onUpdateCategories(
                        categories.map((n) =>
                          n.id === standNode.id
                            ? applyZonePatchForSeason(n, standSeason, {
                                relegationCount: val,
                              })
                            : n
                        )
                      );
                    }}
                    className="w-14 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#06281B] px-2 py-1 text-center font-mono-tabular font-bold"
                  />
                </label>
              </div>
            </div>
          )}

        {sectionMode === 'full' && (standRows.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            لا توجد فرق مرتبطة بهذا القسم حالياً. يمكنك ربطها من قسم الرياضات والفرق.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:-mx-5 px-4 sm:px-5">
            <table className="w-full text-xs text-start border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-emerald-800/70 text-[11px] text-slate-500 dark:text-emerald-300/80">
                  <th className="py-2.5 px-2 font-semibold w-10 text-center">#</th>
                  <th className="py-2.5 px-2 font-semibold text-start">الفريق</th>
                  <th className="py-2.5 px-2 font-semibold text-center">لعب</th>
                  <th className="py-2.5 px-2 font-semibold text-center">فوز</th>
                  {sportHasDraws(standNode?.sportType || 'football', standEffectiveRules) && (
                    <th className="py-2.5 px-2 font-semibold text-center">ت</th>
                  )}
                  <th className="py-2.5 px-2 font-semibold text-center">خ</th>
                  <th className="py-2.5 px-2 font-semibold text-center">الفرق</th>
                  <th className="py-2.5 px-2 font-semibold text-center">النقاط</th>
                  <th className="py-2.5 px-2 font-semibold text-start">المنطقة</th>
                  <th className="py-2.5 px-2 font-semibold text-end">التحكم اليدوي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-900/60">
                {standRows.map((row, idx) => {
                  const zone = getRowZoneLabel(row.rank, standRows.length);
                  const rowAdj = standSeasonAdjustments.find(
                    (a) => a.teamId === row.team.id
                  );
                  return (
                    <tr
                      key={row.team.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#041D13]"
                    >
                      <td className="py-2.5 px-2 text-center font-mono-tabular font-bold">
                        {row.rank}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo
                            logoUrl={row.team.logoUrl}
                            shortCode={row.team.shortCode}
                            colorHex={row.team.colorHex}
                            name={row.team.nameAr}
                            size="xs"
                            frameless
                          />
                          <TeamCountryFlag
                            team={row.team}
                            categories={categories}
                            lang="ar"
                            size="xs"
                          />
                          <span className="font-semibold truncate">{row.team.nameAr}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular">
                        {row.played}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular">
                        {row.won}
                      </td>
                      {sportHasDraws(standNode?.sportType || 'football', standEffectiveRules) && (
                        <td className="py-2.5 px-2 text-center font-mono-tabular">
                          {row.drawn}
                        </td>
                      )}
                      <td className="py-2.5 px-2 text-center font-mono-tabular">
                        {row.lost}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular">
                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular font-bold text-[#066839] dark:text-[#F4D06F]">
                        {row.points}
                        {rowAdj && rowAdj.pointsDelta !== 0 && (
                          <span className="ms-1 text-[10px] text-amber-600 dark:text-amber-300">
                            ({rowAdj.pointsDelta > 0 ? `+${rowAdj.pointsDelta}` : rowAdj.pointsDelta})
                          </span>
                        )}
                      </td>
                      <td className={`py-2.5 px-2 whitespace-nowrap ${zone.tone}`}>
                        {zone.text}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => adjustTeamPoints(row.team.id, 1)}
                            className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono-tabular font-bold"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => adjustTeamPoints(row.team.id, -1)}
                            className="px-2 py-1 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-mono-tabular font-bold"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() => moveTeamRank(idx, -1)}
                            aria-label="تحريك للأعلى"
                            className="p-1.5 rounded bg-slate-100 dark:bg-[#031E14]"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveTeamRank(idx, 1)}
                            aria-label="تحريك للأسفل"
                            className="p-1.5 rounded bg-slate-100 dark:bg-[#031E14]"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* TOP SCORERS */}
      {standNode && sectionMode !== 'zones' && (
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4 text-xs min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold">
                قائمة الهدافين والمسجلين — {standNode.nameAr} ({standSeason})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                تُستخلص تلقائياً من أحداث المباريات المسجلة، مع إمكانية الإضافة أو التعديل أو الحجب عن الجمهور.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateCategories(
                    categories.map((c) =>
                      c.id === standNode.id
                        ? { ...c, hideTopScorers: !standNode.hideTopScorers }
                        : c
                    )
                  );
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold ${
                  standNode.hideTopScorers
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-800 dark:text-amber-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 border-[#D4AF37]/50 text-[#066839] dark:text-[#F4D06F]'
                }`}
              >
                {standNode.hideTopScorers ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>
                  {standNode.hideTopScorers
                    ? 'الهدافون محجوبون في هذه البطولة'
                    : 'الهدافون ظاهرون في هذه البطولة'}
                </span>
              </button>

              {isAdminMode && (
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      hideAllTopScorers: !settings.hideAllTopScorers,
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold ${
                    settings.hideAllTopScorers
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-400 text-red-700 dark:text-red-300'
                      : 'bg-slate-50 dark:bg-[#031E14] border-slate-200 dark:border-emerald-800 text-slate-700 dark:text-emerald-200'
                  }`}
                >
                  {settings.hideAllTopScorers ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {settings.hideAllTopScorers
                      ? 'إلغاء الحجب الشامل للهدافين'
                      : 'حجب الهدافين في كامل التطبيق'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {onUpdateTopScorers && (
            <div className="rounded-xl border border-[#D4AF37]/35 bg-[#FAF9F4] dark:bg-[#031E14] p-3 grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
              <input
                type="text"
                value={newScorerNameAr}
                onChange={(e) => setNewScorerNameAr(e.target.value)}
                placeholder="اسم الهداف (عربي)"
                className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2.5 py-2"
              />
              <input
                type="text"
                value={newScorerNameLatin}
                onChange={(e) => setNewScorerNameLatin(e.target.value)}
                placeholder="الاسم اللاتيني (اختياري)"
                className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2.5 py-2"
              />
              <select
                value={newScorerTeamId}
                onChange={(e) => setNewScorerTeamId(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2 py-2"
              >
                <option value="">اختر الفريق</option>
                {standTeams.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {tm.nameAr}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  value={newScorerGoals}
                  onChange={(e) => setNewScorerGoals(e.target.value)}
                  placeholder="أهداف"
                  title="الأهداف / النقاط"
                  className="w-16 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2 py-2 text-center font-mono-tabular font-bold"
                />
                <input
                  type="number"
                  min={0}
                  value={newScorerAssists}
                  onChange={(e) => setNewScorerAssists(e.target.value)}
                  placeholder="تمريرات"
                  title="التمريرات الحاسمة"
                  className="w-16 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2 py-2 text-center font-mono-tabular"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!newScorerNameAr.trim()) return;
                  const tm = teams.find((t) => t.id === newScorerTeamId);
                  const nextItem: TopScorerItem = {
                    id: `scorer-${Date.now()}`,
                    nodeId: standNode.id,
                    season: standSeason,
                    rank: 0,
                    sportType: standNode.sportType,
                    playerNameAr: newScorerNameAr.trim(),
                    playerNameLatin: (newScorerNameLatin || newScorerNameAr).trim(),
                    teamId: tm?.id,
                    teamName: tm?.nameLatin || '',
                    teamNameAr: tm?.nameAr || '—',
                    teamNameLatin: tm?.nameLatin || '—',
                    teamLogoUrl: tm?.logoUrl,
                    goals: Math.max(0, Number(newScorerGoals) || 0),
                    assists: Math.max(0, Number(newScorerAssists) || 0),
                    isManual: true,
                  };
                  onUpdateTopScorers([...topScorers, nextItem]);
                  setNewScorerNameAr('');
                  setNewScorerNameLatin('');
                  setNewScorerGoals('1');
                  setNewScorerAssists('0');
                }}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#066839] border border-[#D4AF37] text-white font-bold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة هداف</span>
              </button>
            </div>
          )}

          {standEffectiveScorers.length === 0 && standHiddenScorers.length === 0 ? (
            <p className="py-4 text-center text-slate-400">
              لا يوجد هدافون مسجلون لهذا الموسم بعد. أضف هدافي المباريات من محرر المباراة أو يدوياً أعلاه.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/60">
              {standEffectiveScorers.map((sc) => {
                const existingManual = topScorers.find(
                  (m) =>
                    m.nodeId === standNode.id &&
                    m.season === standSeason &&
                    normalizeArabicText(m.playerNameAr || m.playerNameLatin) ===
                      normalizeArabicText(sc.playerNameAr || sc.playerNameLatin) &&
                    (m.teamId || '') === (sc.teamId || '')
                );
                return (
                  <div
                    key={sc.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 text-center font-mono-tabular font-bold text-[#066839] dark:text-[#F4D06F]">
                        #{sc.rank}
                      </span>
                      {sc.teamLogoUrl && (
                        <img
                          src={sc.teamLogoUrl}
                          alt={sc.teamNameAr}
                          className="h-5 w-5 rounded object-contain shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="font-bold">{sc.playerNameAr}</span>
                        <span className="text-slate-400 ms-1.5">
                          ({sc.teamNameAr || '—'})
                        </span>
                        {sc.isManual && (
                          <span className="ms-1.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px]">
                            يدوي
                          </span>
                        )}
                      </div>
                    </div>
                    {onUpdateTopScorers && (
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-[#031E14] font-mono-tabular font-bold text-[#066839] dark:text-[#F4D06F]">
                          {sc.goals}{' '}
                          {getSportRulesConfig(standNode.sportType, 'ar', standEffectiveRules).scorerMetricLabelAr}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (existingManual) {
                              onUpdateTopScorers(
                                topScorers.map((m) =>
                                  m.id === existingManual.id
                                    ? { ...m, goals: m.goals + 1, isManual: true }
                                    : m
                                )
                              );
                            } else {
                              onUpdateTopScorers([
                                ...topScorers,
                                { ...sc, id: `scorer-${Date.now()}`, goals: sc.goals + 1, isManual: true },
                              ]);
                            }
                          }}
                          className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono-tabular font-bold"
                        >
                          +1
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextGoals = Math.max(0, sc.goals - 1);
                            if (existingManual) {
                              onUpdateTopScorers(
                                topScorers.map((m) =>
                                  m.id === existingManual.id
                                    ? { ...m, goals: nextGoals, isManual: true }
                                    : m
                                )
                              );
                            } else {
                              onUpdateTopScorers([
                                ...topScorers,
                                { ...sc, id: `scorer-${Date.now()}`, goals: nextGoals, isManual: true },
                              ]);
                            }
                          }}
                          className="px-2 py-1 rounded bg-slate-100 dark:bg-[#031E14] font-mono-tabular font-bold"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (existingManual) {
                              onUpdateTopScorers(
                                topScorers.map((m) =>
                                  m.id === existingManual.id
                                    ? { ...m, isHidden: true, isManual: true }
                                    : m
                                )
                              );
                            } else {
                              onUpdateTopScorers([
                                ...topScorers,
                                { ...sc, id: `scorer-${Date.now()}`, isHidden: true, isManual: true },
                              ]);
                            }
                          }}
                          title="حجب اللاعب"
                          className="p-1.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                        </button>
                        {existingManual && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateTopScorers(
                                topScorers.filter((m) => m.id !== existingManual.id)
                              )
                            }
                            title="حذف التعديل اليدوي"
                            className="p-1.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {standHiddenScorers.map((hs) => (
                <div
                  key={hs.id}
                  className="py-2 flex items-center justify-between gap-2 opacity-60"
                >
                  <span>
                    🚫 {hs.playerNameAr} ({hs.teamNameAr || '—'}) — محجوب
                  </span>
                  {onUpdateTopScorers && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateTopScorers(
                          topScorers.map((m) =>
                            m.id === hs.id ? { ...m, isHidden: false } : m
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded bg-emerald-100 text-emerald-800 font-semibold"
                    >
                      إعادة الإظهار
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 max-w-full overflow-hidden">
        <h3 className="font-display text-base font-bold">تأهيل الفائزين في بطولات الكأس</h3>
        <div className="space-y-3 min-w-0">
          <AdminHierarchySelector
            sports={sports}
            categories={categories}
            mode="target"
            sportFilter={(s) => s.mode === 'team'}
            nodeKinds={['cup']}
            selectedSport={
              categories.find((c) => c.id === cupNodeId)?.sportType ||
              sports[0]?.id ||
              'football'
            }
            selectedNodeId={cupNodeId}
            onChange={({ nodeId }) => setCupNodeId(nodeId)}
            extraInlineSlot={
              <button
                type="button"
                onClick={() => {
                  const cNode = categories.find((c) => c.id === cupNodeId);
                  if (!cNode) return;
                  const generated = advanceCupWinners(
                    cNode.id,
                    cNode.season,
                    matches.filter((m) => m.nodeId === cNode.id)
                  );
                  if (generated.length > 0) {
                    onUpdateMatches([...matches, ...generated], generated);
                    setCupAdvanceBanner(
                      `تم توليد ${generated.length} مباراة جديدة للدور الموالي في ${cNode.nameAr} ✓`
                    );
                  } else {
                    setCupAdvanceBanner(
                      'لا توجد مواجهات منتهية مكتملة لتأهيل الفائزين للدور الموالي حالياً.'
                    );
                  }
                  window.setTimeout(() => setCupAdvanceBanner(''), 4500);
                }}
                className="px-4 py-2 min-h-[36px] rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 whitespace-nowrap shrink-0"
              >
                توليد الجولة القادمة من المتأهلين تلقائياً
              </button>
            }
          />
        </div>
        {cupAdvanceBanner && (
          <p className="text-xs font-semibold text-[#066839] dark:text-[#F4D06F]">
            {cupAdvanceBanner}
          </p>
        )}
      </div>
    </div>
  );
};
