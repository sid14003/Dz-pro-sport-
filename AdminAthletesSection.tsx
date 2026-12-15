import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  AthleteItem,
  CategoryNode,
  CustomSportConfig,
  SportType,
} from '../../types/dzsport';
import {
  normalizeArabicText,
  sortCategoriesByImportance,
} from '../../utils/standingsEngine';
import { makeAthleteAvatarUrl } from '../../data/seedCatalog';
import { COUNTRY_CATALOG } from '../../utils/countryFlags';
import { TeamCountryFlag } from '../TeamCountryFlag';
import { TeamLogo } from '../TeamLogo';

interface AdminAthletesSectionProps {
  sports: CustomSportConfig[];
  categories: CategoryNode[];
  athletes: AthleteItem[];
  onUpdateAthletes: (next: AthleteItem[]) => void;
}

export const AdminAthletesSection: React.FC<AdminAthletesSectionProps> = ({
  sports,
  categories,
  athletes,
  onUpdateAthletes,
}) => {
  const orderedCategories = useMemo(
    () =>
      sortCategoriesByImportance(
        categories,
        sports.map((s) => s.id)
      ),
    [categories, sports]
  );

  const individualSports = useMemo(
    () => sports.filter((s) => s.mode !== 'team'),
    [sports]
  );
  const [athSport, setAthSport] = useState<SportType>(
    () => individualSports[0]?.id || 'individual'
  );
  const individualSubcategories = useMemo(
    () =>
      orderedCategories.filter(
        (c) => c.sportType === athSport && c.kind !== 'folder'
      ),
    [orderedCategories, athSport]
  );
  const allIndividualSubcategories = useMemo(
    () =>
      orderedCategories.filter(
        (c) =>
          individualSports.some((s) => s.id === c.sportType) && c.kind !== 'folder'
      ),
    [orderedCategories, individualSports]
  );
  const [athNodeId, setAthNodeId] = useState<string>(
    () =>
      orderedCategories.find(
        (c) => c.sportType === (individualSports[0]?.id || 'individual') && c.kind !== 'folder'
      )?.id || ''
  );

  useEffect(() => {
    if (
      individualSubcategories.length > 0 &&
      !individualSubcategories.some((c) => c.id === athNodeId)
    ) {
      setAthNodeId(individualSubcategories[0].id);
    } else if (individualSubcategories.length === 0 && athNodeId) {
      setAthNodeId('');
    }
  }, [athSport, individualSubcategories, athNodeId]);

  const [athGender, setAthGender] = useState<'men' | 'women'>('men');
  const [athCountryCode, setAthCountryCode] = useState('DZA');
  const [athSeason, setAthSeason] = useState('2026');
  const [athNameAr, setAthNameAr] = useState('');
  const [athNameLatin, setAthNameLatin] = useState('');
  const [athAge, setAthAge] = useState('24');
  const [athSpecAr, setAthSpecAr] = useState('');
  const [athSpecLatin, setAthSpecLatin] = useState('');
  const [athPhoto, setAthPhoto] = useState('');
  const [athGold, setAthGold] = useState('0');
  const [athSilver, setAthSilver] = useState('0');
  const [athBronze, setAthBronze] = useState('0');
  const [athWins, setAthWins] = useState('0');
  const [athLosses, setAthLosses] = useState('0');
  const [athTitles, setAthTitles] = useState('0');
  const [athPoints, setAthPoints] = useState('90');
  const [athFilterSport, setAthFilterSport] = useState<string>('ALL');
  const [athFilterNodeId, setAthFilterNodeId] = useState<string>('ALL');
  const [athFilterGender, setAthFilterGender] = useState<'ALL' | 'men' | 'women'>('ALL');
  const [athSearch, setAthSearch] = useState('');

  const filteredAthletes = useMemo(() => {
    const q = normalizeArabicText(athSearch);
    return athletes
      .filter((a) => {
        if (athFilterSport !== 'ALL' && a.sportType !== athFilterSport) return false;
        if (athFilterNodeId !== 'ALL' && a.nodeId !== athFilterNodeId) return false;
        if (athFilterGender !== 'ALL' && a.gender !== athFilterGender) return false;
        if (q) {
          const hay = normalizeArabicText(
            `${a.fullNameAr} ${a.fullNameLatin} ${a.specialtyAr} ${a.specialtyLatin}`
          );
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.gold - a.gold || b.rankPoints - a.rankPoints);
  }, [athletes, athFilterSport, athFilterNodeId, athFilterGender, athSearch]);

  const adjustAthleteField = (
    athleteId: string,
    field: 'gold' | 'silver' | 'bronze' | 'rankPoints',
    delta: number
  ) => {
    onUpdateAthletes(
      athletes.map((a) =>
        a.id === athleteId ? { ...a, [field]: Math.max(0, (a[field] || 0) + delta) } : a
      )
    );
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
        <h2 className="font-display text-base font-bold">
          إضافة رياضي في الرياضات الفردية
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs min-w-0">
          <select
            value={athSport}
            onChange={(e) => setAthSport(e.target.value)}
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          >
            {individualSports.map((s) => (
              <option key={s.id} value={s.id}>
                {s.emoji} {s.nameAr}
              </option>
            ))}
          </select>
          <select
            value={athNodeId}
            onChange={(e) => setAthNodeId(e.target.value)}
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          >
            {individualSubcategories.length === 0 ? (
              <option value="">بدون فرع محدد</option>
            ) : (
              individualSubcategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameAr}
                </option>
              ))
            )}
          </select>
          <select
            value={athGender}
            onChange={(e) => setAthGender(e.target.value as 'men' | 'women')}
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          >
            <option value="men">رجال</option>
            <option value="women">إناث</option>
          </select>
          <input
            type="number"
            value={athAge}
            onChange={(e) => setAthAge(e.target.value)}
            placeholder="السن"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2 font-mono-tabular"
          />
          <input
            type="text"
            value={athNameAr}
            onChange={(e) => setAthNameAr(e.target.value)}
            placeholder="الاسم الكامل بالعربية"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          />
          <input
            type="text"
            value={athNameLatin}
            onChange={(e) => setAthNameLatin(e.target.value)}
            placeholder="Full Name (Latin)"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          />
          <input
            type="text"
            value={athSpecAr}
            onChange={(e) => setAthSpecAr(e.target.value)}
            placeholder="التخصص (مثلاً: وزن 66 كغ)"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          />
          <input
            type="text"
            value={athSpecLatin}
            onChange={(e) => setAthSpecLatin(e.target.value)}
            placeholder="Specialty (Latin)"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          />
          <select
            value={athCountryCode}
            onChange={(e) => setAthCountryCode(e.target.value)}
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2 font-semibold"
          >
            {COUNTRY_CATALOG.map((c) => (
              <option key={c.code} value={c.code}>
                {c.nameAr} ({c.code})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={athSeason}
            onChange={(e) => setAthSeason(e.target.value)}
            placeholder="الموسم (مثال: 2026)"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2 font-mono-tabular"
          />
          <input
            type="text"
            value={athPhoto}
            onChange={(e) => setAthPhoto(e.target.value)}
            placeholder="رابط صورة الرياضي"
            className="w-full max-w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2"
          />
          <div className="grid grid-cols-3 gap-1.5 min-w-0">
            <input
              type="number"
              min={0}
              value={athWins}
              onChange={(e) => setAthWins(e.target.value)}
              placeholder="فوز (W)"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={athLosses}
              onChange={(e) => setAthLosses(e.target.value)}
              placeholder="خسارة (L)"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={athTitles}
              onChange={(e) => setAthTitles(e.target.value)}
              placeholder="ألقاب"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5 min-w-0">
            <input
              type="number"
              min={0}
              value={athGold}
              onChange={(e) => setAthGold(e.target.value)}
              placeholder="🥇"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={athSilver}
              onChange={(e) => setAthSilver(e.target.value)}
              placeholder="🥈"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={athBronze}
              onChange={(e) => setAthBronze(e.target.value)}
              placeholder="🥉"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
            <input
              type="number"
              min={0}
              value={athPoints}
              onChange={(e) => setAthPoints(e.target.value)}
              placeholder="نقاط"
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-2 py-2 text-center font-mono-tabular"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!athNameAr.trim()) return;
            const resolvedNameLatin = athNameLatin.trim() || athNameAr.trim();
            const chosenCountry = (athCountryCode || 'DZA').trim();
            onUpdateAthletes([
              ...athletes,
              {
                id: `ath-${Date.now()}`,
                sportType: athSport,
                nodeId: athNodeId || undefined,
                gender: athGender,
                fullNameAr: athNameAr.trim(),
                fullNameLatin: resolvedNameLatin,
                age: Number(athAge) || 22,
                specialtyAr: athSpecAr.trim(),
                specialtyLatin: athSpecLatin.trim() || athSpecAr.trim(),
                countryCode: chosenCountry,
                season: athSeason.trim() || '2026',
                photoUrl:
                  athPhoto.trim() ||
                  makeAthleteAvatarUrl(
                    resolvedNameLatin.replace(/[^A-Za-z0-9]/g, '').slice(0, 2) ||
                      chosenCountry.slice(0, 2) ||
                      'DZ',
                    '#066839'
                  ),
                gold: Number(athGold) || 0,
                silver: Number(athSilver) || 0,
                bronze: Number(athBronze) || 0,
                wins: Number(athWins) || 0,
                losses: Number(athLosses) || 0,
                titles: Number(athTitles) || 0,
                rankPoints: Number(athPoints) || 0,
                order: athletes.length + 1,
              },
            ]);
            setAthNameAr('');
            setAthNameLatin('');
          }}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>إضافة الرياضي</span>
        </button>
      </div>

      {/* Filterable Athletes Table */}
      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <h3 className="font-display text-sm font-bold">
            جدول الرياضيين ({filteredAthletes.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={athFilterSport}
              onChange={(e) => setAthFilterSport(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-1.5"
            >
              <option value="ALL">كل الرياضات الفردية</option>
              {individualSports.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.emoji} {s.nameAr}
                </option>
              ))}
            </select>
            {allIndividualSubcategories.length > 0 && (
              <select
                value={athFilterNodeId}
                onChange={(e) => setAthFilterNodeId(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-1.5"
              >
                <option value="ALL">كل الفروع الفردية</option>
                {allIndividualSubcategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr}
                  </option>
                ))}
              </select>
            )}
            <select
              value={athFilterGender}
              onChange={(e) =>
                setAthFilterGender(e.target.value as 'ALL' | 'men' | 'women')
              }
              className="rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-1.5"
            >
              <option value="ALL">الكل (رجال/إناث)</option>
              <option value="men">رجال</option>
              <option value="women">إناث</option>
            </select>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5" />
              <input
                type="text"
                value={athSearch}
                onChange={(e) => setAthSearch(e.target.value)}
                placeholder="بحث بالاسم أو التخصص..."
                className="rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] ps-8 pe-3 py-1.5 w-44"
              />
            </div>
          </div>
        </div>

        {filteredAthletes.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            لا توجد نتائج مطابقة للرياضيين.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:-mx-5 px-4 sm:px-5">
            <table className="w-full text-xs text-start border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-emerald-800/70 text-[11px] text-slate-500 dark:text-emerald-300/80">
                  <th className="py-2 px-2 font-semibold text-start">الرياضي</th>
                  <th className="py-2 px-2 font-semibold text-start">الفرع الرياضي</th>
                  <th className="py-2 px-2 font-semibold text-center">الفئة</th>
                  <th className="py-2 px-2 font-semibold text-start">التخصص</th>
                  <th className="py-2 px-2 font-semibold text-center">🥇</th>
                  <th className="py-2 px-2 font-semibold text-center">🥈</th>
                  <th className="py-2 px-2 font-semibold text-center">🥉</th>
                  <th className="py-2 px-2 font-semibold text-center">النقاط</th>
                  <th className="py-2 px-2 font-semibold text-end">حذف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-emerald-900/60">
                {filteredAthletes.map((a) => {
                  const sp = sports.find((s) => s.id === a.sportType);
                  const subNode = a.nodeId
                    ? categories.find((c) => c.id === a.nodeId)
                    : undefined;
                  return (
                    <tr
                      key={a.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#041D13]"
                    >
                      <td className="py-2.5 px-2 font-bold">
                        <span className="inline-flex items-center gap-1.5">
                          <TeamCountryFlag country={a.countryCode} size="xs" />
                          <span>{a.fullNameAr}</span>
                          {a.season && (
                            <span className="text-[10px] font-mono-tabular text-slate-400">
                              ({a.season})
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {subNode ? (
                            <>
                              <TeamLogo
                                logoUrl={subNode.logoUrl}
                                shortCode={subNode.nameLatin.slice(0, 3).toUpperCase() || 'DZ'}
                                name={subNode.nameAr}
                                size="xs"
                              />
                              <span>{subNode.nameAr}</span>
                            </>
                          ) : (
                            <span>{sp ? `${sp.emoji} ${sp.nameAr}` : a.sportType}</span>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {a.gender === 'men' ? 'رجال' : 'إناث'}
                      </td>
                      <td className="py-2.5 px-2 text-slate-500 dark:text-emerald-300/75">
                        {a.specialtyAr || '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'gold', -1)}
                          className="px-1 text-slate-400 hover:text-slate-800"
                        >
                          -
                        </button>
                        <span className="font-bold mx-1">{a.gold}</span>
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'gold', 1)}
                          className="px-1 text-[#066839] dark:text-[#F4D06F]"
                        >
                          +
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'silver', -1)}
                          className="px-1 text-slate-400 hover:text-slate-800"
                        >
                          -
                        </button>
                        <span className="font-bold mx-1">{a.silver}</span>
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'silver', 1)}
                          className="px-1 text-[#066839] dark:text-[#F4D06F]"
                        >
                          +
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'bronze', -1)}
                          className="px-1 text-slate-400 hover:text-slate-800"
                        >
                          -
                        </button>
                        <span className="font-bold mx-1">{a.bronze}</span>
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'bronze', 1)}
                          className="px-1 text-[#066839] dark:text-[#F4D06F]"
                        >
                          +
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono-tabular whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'rankPoints', -5)}
                          className="px-1 text-slate-400 hover:text-slate-800"
                        >
                          -
                        </button>
                        <span className="font-bold mx-1 text-[#066839] dark:text-[#F4D06F]">
                          {a.rankPoints}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustAthleteField(a.id, 'rankPoints', 5)}
                          className="px-1 text-[#066839] dark:text-[#F4D06F]"
                        >
                          +
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-end">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateAthletes(athletes.filter((x) => x.id !== a.id))
                          }
                          className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
