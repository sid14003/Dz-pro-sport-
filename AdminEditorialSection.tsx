import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  AdBannerItem,
  AppNotification,
  AppSettings,
  CategoryNode,
  MatchItem,
  NewsArticle,
  NewsComment,
  ShareTemplateConfig,
  SponsorItem,
  StandingManualAdjustment,
  Team,
} from '../../types/dzsport';
import { DEFAULT_SHARE_TEMPLATES } from '../../data/seedCatalog';
import {
  compressPhotoToDataUrl,
  renderBannerCropDataUrl,
} from '../../utils/logoProcessor';
import { buildAllAdBannerPagesMap } from '../../utils/adPlacement';
import { sortNewsArticles } from '../../utils/newsRanking';
import { renderShareCardDataUrl } from '../../utils/shareImageGenerator';
import { calculateStandings } from '../../utils/standingsEngine';

interface AdminEditorialSectionProps {
  mode: 'news' | 'banners' | 'sponsors' | 'notifications';
  isAdminMode: boolean;
  settings: AppSettings;
  articles: NewsArticle[];
  commentsByArticle: Record<string, NewsComment[]>;
  banners: AdBannerItem[];
  notifications: AppNotification[];
  categories: CategoryNode[];
  teams: Team[];
  matches: MatchItem[];
  adjustments: StandingManualAdjustment[];
  onCreateArticle: (
    article: Omit<NewsArticle, 'id' | 'likesCount' | 'commentsCount' | 'repostsCount' | 'createdAt'>
  ) => void;
  onUpdateArticle?: (article: NewsArticle) => void;
  onTogglePinArticle?: (id: string) => void;
  onToggleLockArticleComments?: (id: string) => void;
  onDeleteArticle: (id: string) => void;
  onUpdateBanners: (next: AdBannerItem[]) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onSendNotification: (notif: Omit<AppNotification, 'id' | 'createdAt'>) => void;
  onDeleteNotification?: (id: string) => void;
}

export const AdminEditorialSection: React.FC<AdminEditorialSectionProps> = ({
  mode,
  isAdminMode,
  settings,
  articles,
  commentsByArticle,
  banners,
  notifications,
  categories,
  teams,
  matches,
  adjustments,
  onCreateArticle,
  onUpdateArticle,
  onTogglePinArticle,
  onToggleLockArticleComments,
  onDeleteArticle,
  onUpdateBanners,
  onUpdateSettings,
  onSendNotification,
  onDeleteNotification,
}) => {
  // News state
  const [newsTitleAr, setNewsTitleAr] = useState('');
  const [newsTitleLatin, setNewsTitleLatin] = useState('');
  const [newsBodyAr, setNewsBodyAr] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsIsAd, setNewsIsAd] = useState(false);
  const [newsAdLink, setNewsAdLink] = useState('');
  const [newsPinned, setNewsPinned] = useState(false);
  const [newsPhotoBusy, setNewsPhotoBusy] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);

  // Banners state
  const [bannerImg, setBannerImg] = useState('');
  const [bannerLink, setBannerLink] = useState('');
  const [bannerAlt, setBannerAlt] = useState('');
  const [bannerCropX, setBannerCropX] = useState(50);
  const [bannerCropY, setBannerCropY] = useState(50);
  const [bannerCropZoom, setBannerCropZoom] = useState(1);
  const [bannerFitMode, setBannerFitMode] = useState<'cover' | 'contain'>('contain');
  const [bannerBrightness, setBannerBrightness] = useState(100);
  const [bannerContrast, setBannerContrast] = useState(100);
  const [bannerSaturation, setBannerSaturation] = useState(100);
  const [bannerDownloadBusy, setBannerDownloadBusy] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerDragStart, setBannerDragStart] = useState<{
    pointerX: number;
    pointerY: number;
    startCropX: number;
    startCropY: number;
    width: number;
    height: number;
  } | null>(null);
  const [bannerPhotoBusy, setBannerPhotoBusy] = useState(false);
  const [bannerUploadError, setBannerUploadError] = useState('');
  const [bannerStatusMsg, setBannerStatusMsg] = useState('');
  const [bannerNaturalSize, setBannerNaturalSize] = useState<{ w: number; h: number } | null>(null);

  // Notifications state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');
  const [notifSentBanner, setNotifSentBanner] = useState('');

  // Sponsors & Share Templates state
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorRoleAr, setSponsorRoleAr] = useState('راعي رسمي');
  const [sponsorWebsite, setSponsorWebsite] = useState('');
  const [sponsorLogo, setSponsorLogo] = useState('');
  const [sponsorBusy, setSponsorBusy] = useState(false);
  const [sponsorsStatusMsg, setSponsorsStatusMsg] = useState('');
  const [newTplNameAr, setNewTplNameAr] = useState('');
  const [newTplStyle, setNewTplStyle] =
    useState<ShareTemplateConfig['layoutStyle']>('emerald_gold');
  const [tplPreviewDataUrl, setTplPreviewDataUrl] = useState<string | null>(null);
  const [tplPreviewBusy, setTplPreviewBusy] = useState(false);

  if (mode === 'news') {
    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 text-xs min-w-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold">
              {editingArticleId ? 'تعديل وتحديث المنشور' : 'نشر خبر أو منشور إعلاني'}
            </h2>
            {editingArticleId && (
              <button
                type="button"
                onClick={() => {
                  setEditingArticleId(null);
                  setNewsTitleAr('');
                  setNewsTitleLatin('');
                  setNewsBodyAr('');
                  setNewsImageUrl('');
                  setNewsIsAd(false);
                  setNewsAdLink('');
                  setNewsPinned(false);
                }}
                className="text-xs text-slate-500 hover:text-slate-800 dark:text-emerald-300"
              >
                إلغاء التعديل
              </button>
            )}
          </div>
          <input
            type="text"
            value={newsTitleAr}
            onChange={(e) => setNewsTitleAr(e.target.value)}
            placeholder="عنوان الخبر بالعربية"
            className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5 text-sm"
          />
          <input
            type="text"
            value={newsTitleLatin}
            onChange={(e) => setNewsTitleLatin(e.target.value)}
            placeholder="Headline (English / French)"
            className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5 text-sm"
          />
          <textarea
            rows={4}
            value={newsBodyAr}
            onChange={(e) => setNewsBodyAr(e.target.value)}
            placeholder="نص الخبر..."
            className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3 text-sm"
          />
          <div className="space-y-2 rounded-xl border border-dashed border-[#D4AF37]/50 bg-slate-50/70 dark:bg-[#031E14] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-emerald-200 flex items-center gap-1.5">
                <ImageIcon className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                <span>صورة الخبر أو المنشور الإعلاني (من الهاتف أو برابط)</span>
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-bold cursor-pointer hover:bg-[#054D2B]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{newsPhotoBusy ? 'جارٍ الضغط...' : 'تحميل صورة من الهاتف'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setNewsPhotoBusy(true);
                      try {
                        const compressed = await compressPhotoToDataUrl(file, 1080, 720, 135000);
                        setNewsImageUrl(compressed);
                      } catch {
                        // fallback ignored
                      } finally {
                        setNewsPhotoBusy(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {newsImageUrl && (
                  <button
                    type="button"
                    onClick={() => setNewsImageUrl('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 font-semibold"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>حذف الصورة</span>
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              value={newsImageUrl.startsWith('data:') ? '' : newsImageUrl}
              onChange={(e) => setNewsImageUrl(e.target.value)}
              placeholder={
                newsImageUrl.startsWith('data:')
                  ? 'تم تحميل صورة مضغوطة من الجهاز بنجاح ✓'
                  : 'أو ألصق رابط الصورة (اختياري)'
              }
              className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] px-3 py-2"
            />
            {newsImageUrl && (
              <div className="relative rounded-xl overflow-hidden border border-[#D4AF37]/40 bg-white dark:bg-[#06281B] max-h-44">
                <img
                  src={newsImageUrl}
                  alt="معاينة صورة الخبر"
                  className="w-full max-h-44 object-contain"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newsIsAd}
                onChange={(e) => setNewsIsAd(e.target.checked)}
              />
              <span>تحديد كمنشور إعلان بصورة صغيرة</span>
            </label>
            {isAdminMode && (
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#066839] dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={newsPinned}
                  onChange={(e) => setNewsPinned(e.target.checked)}
                />
                <span>تثبيت في الأعلى (منشور هام)</span>
              </label>
            )}
          </div>
          {newsIsAd && (
            <input
              type="url"
              value={newsAdLink}
              onChange={(e) => setNewsAdLink(e.target.value)}
              placeholder="رابط الإعلان"
              className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5"
            />
          )}
          <button
            type="button"
            onClick={() => {
              if (!newsTitleAr.trim()) return;
              if (editingArticleId && onUpdateArticle) {
                const existingArt = articles.find((a) => a.id === editingArticleId);
                if (existingArt) {
                  onUpdateArticle({
                    ...existingArt,
                    titleAr: newsTitleAr.trim(),
                    titleLatin: newsTitleLatin.trim() || newsTitleAr.trim(),
                    bodyAr: newsBodyAr.trim(),
                    bodyLatin: newsBodyAr.trim() || existingArt.bodyLatin,
                    imageUrl: newsImageUrl.trim() || undefined,
                    isAdPost: newsIsAd,
                    adLink: newsAdLink.trim() || undefined,
                    ...(isAdminMode
                      ? {
                          isPinned: newsPinned,
                          pinnedAt: newsPinned
                            ? existingArt.pinnedAt || new Date().toISOString()
                            : undefined,
                        }
                      : {}),
                  });
                }
                setEditingArticleId(null);
              } else {
                onCreateArticle({
                  titleAr: newsTitleAr.trim(),
                  titleLatin: newsTitleLatin.trim() || newsTitleAr.trim(),
                  bodyAr: newsBodyAr.trim(),
                  bodyLatin: newsBodyAr.trim(),
                  imageUrl: newsImageUrl.trim() || undefined,
                  isAdPost: newsIsAd,
                  adLink: newsAdLink.trim() || undefined,
                  authorName: settings.adminCommentName || 'DZ PRO SPORT',
                  ...(isAdminMode && newsPinned ? { isPinned: true } : {}),
                });
              }
              setNewsTitleAr('');
              setNewsTitleLatin('');
              setNewsBodyAr('');
              setNewsImageUrl('');
              setNewsIsAd(false);
              setNewsAdLink('');
              setNewsPinned(false);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-semibold"
          >
            {editingArticleId ? 'حفظ التحديث' : 'نشر الآن'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] divide-y divide-slate-100 dark:divide-emerald-900/60 min-w-0 overflow-hidden">
          {sortNewsArticles(articles, commentsByArticle).map((a) => {
            const liveComments = Math.max(
              commentsByArticle[a.id]?.length ?? 0,
              a.commentsCount || 0
            );
            return (
              <div
                key={a.id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs min-w-0"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 min-w-0">
                    {a.isPinned && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/50 text-[#066839] dark:text-emerald-300 font-semibold shrink-0">
                        <Pin className="h-3 w-3" />
                        <span>مثبت</span>
                      </span>
                    )}
                    {a.commentsLocked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold shrink-0">
                        <Lock className="h-3 w-3" />
                        <span>مغلق</span>
                      </span>
                    )}
                    <span className="font-semibold truncate min-w-0">{a.titleAr}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-emerald-300/65 font-mono-tabular">
                    <span>👍 {a.likesCount}</span>
                    <span>💬 {liveComments}</span>
                    <span>🔁 {a.repostsCount}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isAdminMode && onTogglePinArticle && (
                    <button
                      type="button"
                      onClick={() => onTogglePinArticle(a.id)}
                      title={a.isPinned ? 'إلغاء التثبيت' : 'تثبيت في الأعلى'}
                      className={`p-1.5 rounded-lg transition-colors ${
                        a.isPinned
                          ? 'text-[#066839] bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-900/40'
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-emerald-900/30'
                      }`}
                    >
                      {a.isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                    </button>
                  )}
                  {onToggleLockArticleComments && (
                    <button
                      type="button"
                      onClick={() => onToggleLockArticleComments(a.id)}
                      title={a.commentsLocked ? 'فتح التعليقات' : 'إغلاق التعليقات'}
                      className={`p-1.5 rounded-lg transition-colors ${
                        a.commentsLocked
                          ? 'text-amber-600 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-emerald-900/30'
                      }`}
                    >
                      {a.commentsLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                    </button>
                  )}
                  {onUpdateArticle && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArticleId(a.id);
                        setNewsTitleAr(a.titleAr);
                        setNewsTitleLatin(a.titleLatin);
                        setNewsBodyAr(a.bodyAr);
                        setNewsImageUrl(a.imageUrl || '');
                        setNewsIsAd(Boolean(a.isAdPost));
                        setNewsAdLink(a.adLink || '');
                        setNewsPinned(Boolean(a.isPinned));
                      }}
                      title="تعديل وتحديث"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-emerald-300 dark:hover:bg-emerald-900/30"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteArticle(a.id)}
                    className="p-1.5 text-red-500 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'banners') {
    return (
      <div className="space-y-5 min-w-0 max-w-full">
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold">
                  خاصية الإشهار الثابت المنفصل (3:1)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    settings.adBannerVisible !== false
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {settings.adBannerVisible !== false ? 'مفعّل للمستخدمين' : 'محجوب كلياً'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-emerald-300/75">
                • المقاس المثالي: 1500 × 500 بكسل · • نسبة الأبعاد: 3:1 · يدعم حتى 5 صور (5 ثواني لكل صورة).
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextVisible = !(settings.adBannerVisible !== false);
                onUpdateSettings({ ...settings, adBannerVisible: nextVisible });
                setBannerStatusMsg(
                  nextVisible
                    ? 'تم نشر خاصية الإشهار الثابت للمستخدمين ✓'
                    : 'تم حجب خاصية الإشهار الثابت عن جميع الصفحات ✓'
                );
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-xl border font-bold transition-colors shrink-0 ${
                settings.adBannerVisible !== false
                  ? 'bg-[#066839] border-[#D4AF37] text-white hover:bg-[#054D2B]'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/60'
              }`}
            >
              {settings.adBannerVisible !== false ? (
                <>
                  <Eye className="h-4 w-4" />
                  <span>منشور — اضغط للحجب الكلي</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-4 w-4" />
                  <span>محجوب كلياً — اضغط للنشر</span>
                </>
              )}
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-emerald-900/60 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-emerald-200">
                حجب أو نشر الإعلان حسب القسم والمجموعات:
              </span>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      adBannerVisible: true,
                      adBannerPages: buildAllAdBannerPagesMap(true),
                    });
                    setBannerStatusMsg('تم نشر الإعلان في جميع الأقسام والدردشة ✓');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold"
                >
                  نشر في الكل
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      adBannerPages: buildAllAdBannerPagesMap(false),
                    });
                    setBannerStatusMsg('تم حجب الإعلان عن جميع الأقسام والدردشة ✓');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-emerald-800 font-semibold"
                >
                  حجب عن الكل
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { key: 'home', label: 'الأخبار' },
                  { key: 'matches', label: 'المباريات' },
                  { key: 'standings', label: 'الترتيب' },
                  { key: 'favorites', label: 'المفضلة / فرقي' },
                  { key: 'chatGeneral', label: 'الدردشة العامة' },
                  { key: 'chatPublicGroups', label: 'المجموعات العامة' },
                  { key: 'chatPrivateGroups', label: 'المجموعات الخاصة' },
                ] as const
              ).map((page) => {
                const isPagePublished =
                  settings.adBannerVisible !== false &&
                  (settings.adBannerPages?.[page.key] ?? true);
                return (
                  <button
                    key={page.key}
                    type="button"
                    onClick={() => {
                      const currentVal = settings.adBannerPages?.[page.key] ?? true;
                      const nextVal = settings.adBannerVisible === false ? true : !currentVal;
                      onUpdateSettings({
                        ...settings,
                        adBannerVisible: true,
                        adBannerPages: {
                          ...buildAllAdBannerPagesMap(true),
                          ...(settings.adBannerPages || {}),
                          [page.key]: nextVal,
                        },
                      });
                      setBannerStatusMsg(
                        nextVal
                          ? `تم نشر الإعلان في ${page.label} ✓`
                          : `تم حجب الإعلان عن ${page.label} ✓`
                      );
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                      isPagePublished
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/45 border-emerald-400/70 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-[#031E14] border-slate-200 dark:border-emerald-900/70 text-slate-500 dark:text-emerald-400/70'
                    }`}
                  >
                    <span className="truncate">{page.label}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] shrink-0 ${
                        isPagePublished
                          ? 'bg-[#066839] text-white'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {isPagePublished ? (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>منشور</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>محجوب</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {bannerStatusMsg && (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span>{bannerStatusMsg}</span>
            <button
              type="button"
              onClick={() => setBannerStatusMsg('')}
              className="p-0.5 text-emerald-700 dark:text-emerald-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {bannerUploadError && (
          <div className="rounded-xl border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-200 flex items-center justify-between gap-2">
            <span>{bannerUploadError}</span>
            <button
              type="button"
              onClick={() => setBannerUploadError('')}
              className="p-0.5 text-red-600 dark:text-red-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3.5 text-xs min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold">
              {editingBannerId
                ? 'تعديل صورة وإطار الإعلان المحدد'
                : `تحميل صور الإشهار الثابت (${banners.length}/5)`}
            </h3>
            {editingBannerId && (
              <button
                type="button"
                onClick={() => {
                  setEditingBannerId(null);
                  setBannerImg('');
                  setBannerLink('');
                  setBannerAlt('');
                  setBannerCropX(50);
                  setBannerCropY(50);
                  setBannerCropZoom(1);
                  setBannerFitMode('contain');
                  setBannerBrightness(100);
                  setBannerContrast(100);
                  setBannerSaturation(100);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#031E14] text-slate-600 dark:text-emerald-200 font-semibold"
              >
                إلغاء التعديل
              </button>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-dashed border-[#D4AF37]/50 bg-slate-50/70 dark:bg-[#031E14] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span className="font-bold text-slate-700 dark:text-emerald-200 flex items-center gap-1.5">
                  <ImageIcon className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
                  <span>تحميل من الهاتف (حتى 5 صور) أو عبر رابط</span>
                </span>
                <p className="text-[11px] font-semibold text-[#066839] dark:text-[#F4D06F]">
                  • المقاس المثالي: 1500 × 500 بكسل &nbsp;|&nbsp; • نسبة الأبعاد: 3:1
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-bold cursor-pointer hover:bg-[#054D2B] ${
                    !editingBannerId && banners.length >= 5 ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {bannerPhotoBusy
                      ? 'جارٍ المعالجة...'
                      : editingBannerId
                        ? 'تغيير الصورة'
                        : 'تحميل صور الإعلان'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple={!editingBannerId}
                    className="hidden"
                    onChange={async (e) => {
                      const fileList = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (fileList.length === 0) return;
                      setBannerUploadError('');
                      setBannerStatusMsg('');
                      setBannerPhotoBusy(true);
                      try {
                        if (editingBannerId || fileList.length === 1) {
                          const file = fileList[0];
                          const compressed = await compressPhotoToDataUrl(file, 1500, 1500, 92000);
                          if (!compressed) {
                            setBannerUploadError('تعذر قراءة هذه الصورة، يرجى تجربة صورة أخرى.');
                            return;
                          }
                          setBannerImg(compressed);
                          setBannerNaturalSize(null);
                          setBannerCropX(50);
                          setBannerCropY(50);
                          setBannerCropZoom(1);
                          setBannerFitMode('contain');
                          if (!editingBannerId) {
                            setBannerStatusMsg('تم تحميل الصورة في إطار 3:1 — تحكم بها يدوياً ثم اضغط "حفظ الإعلان في الشريط".');
                          }
                        } else {
                          const remainingSlots = Math.max(0, 5 - banners.length);
                          if (remainingSlots === 0) {
                            setBannerUploadError('الحد الأقصى هو 5 صور في الشريط الإعلاني.');
                            return;
                          }
                          const filesToAdd = fileList.slice(0, remainingSlots);
                          const addedItems: AdBannerItem[] = [];
                          for (let i = 0; i < filesToAdd.length; i++) {
                            const compressed = await compressPhotoToDataUrl(
                              filesToAdd[i],
                              1500,
                              1500,
                              92000
                            );
                            if (compressed) {
                              addedItems.push({
                                id: `bn-${Date.now()}-${i}`,
                                imageUrl: compressed,
                                linkUrl: bannerLink.trim() || '#',
                                altText: bannerAlt.trim(),
                                active: true,
                                cropX: 50,
                                cropY: 50,
                                cropZoom: 1,
                                fitMode: 'contain',
                              });
                            }
                          }
                          if (addedItems.length > 0) {
                            onUpdateBanners([...banners, ...addedItems]);
                            setBannerStatusMsg(
                              `تم تحميل وإضافة ${addedItems.length} صور بنجاح — يمكنك الضغط على "ضبط" بجانب أي صورة للتحكم في موضعها وحجمها ✓`
                            );
                          } else {
                            setBannerUploadError('تعذر معالجة الصور المحددة.');
                          }
                        }
                      } catch {
                        setBannerUploadError('حدث خطأ أثناء معالجة الصورة، يرجى المحاولة بصورة أخرى.');
                      } finally {
                        setBannerPhotoBusy(false);
                      }
                    }}
                  />
                </label>
                {bannerImg && (
                  <button
                    type="button"
                    onClick={() => {
                      setBannerImg('');
                      setBannerNaturalSize(null);
                      setBannerCropX(50);
                      setBannerCropY(50);
                      setBannerCropZoom(1);
                      setBannerFitMode('contain');
                      setBannerBrightness(100);
                      setBannerContrast(100);
                      setBannerSaturation(100);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 font-semibold"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>مسح</span>
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              value={bannerImg.startsWith('data:') ? '' : bannerImg}
              onChange={(e) => {
                setBannerImg(e.target.value);
                setBannerNaturalSize(null);
                setBannerUploadError('');
              }}
              placeholder={
                bannerImg.startsWith('data:')
                  ? 'تم تحميل صورة الإعلان من الجهاز بنجاح ✓'
                  : 'أو ألصق رابط صورة الإعلان (المقاس المثالي 1500 × 500)'
              }
              className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] px-3 py-2"
            />

            {bannerImg && (
              <div className="rounded-xl border border-[#D4AF37]/50 bg-white dark:bg-[#06281B] p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="font-bold text-[#066839] dark:text-[#F4D06F] block">
                      معاينة وتحكم يدوي لإطار الإشهار الفعلي (نسبة 3:1):
                    </span>
                    {bannerNaturalSize && (
                      <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-emerald-300/75">
                        أبعاد الصورة المحملة: {bannerNaturalSize.w} × {bannerNaturalSize.h} بكسل
                        {Math.abs(bannerNaturalSize.w / Math.max(1, bannerNaturalSize.h) - 3) < 0.15
                          ? ' · مطابقة لنسبة 3:1 المثالية ✓'
                          : ' · اسحب الصورة أو اضبط التكبير والموضع لتناسب 3:1'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={bannerDownloadBusy}
                      onClick={async () => {
                        setBannerDownloadBusy(true);
                        try {
                          const rendered = await renderBannerCropDataUrl(bannerImg, {
                            cropX: bannerCropX,
                            cropY: bannerCropY,
                            cropZoom: bannerCropZoom,
                            fitMode: bannerFitMode,
                            brightness: bannerBrightness,
                            contrast: bannerContrast,
                            saturation: bannerSaturation,
                          });
                          const a = document.createElement('a');
                          a.href = rendered || bannerImg;
                          a.download = `dz-banner-3x1-${Date.now()}.png`;
                          document.body.appendChild(a);
                          a.click();
                          a.remove();
                        } finally {
                          setBannerDownloadBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#066839] text-white text-[11px] font-bold disabled:opacity-50"
                    >
                      <Download className="h-3 w-3" />
                      <span>{bannerDownloadBusy ? 'جاري التصدير...' : 'تنزيل PNG'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBannerCropX(50);
                        setBannerCropY(50);
                        setBannerCropZoom(1);
                        setBannerFitMode('contain');
                        setBannerBrightness(100);
                        setBannerContrast(100);
                        setBannerSaturation(100);
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#031E14] text-[11px] font-semibold hover:bg-slate-200 dark:hover:bg-[#0A3524]"
                    >
                      إعادة ضبط
                    </button>
                  </div>
                </div>

                <div className="max-w-lg mx-auto rounded-xl overflow-hidden border-2 border-[#D4AF37] bg-white dark:bg-[#062217]">
                  <div
                    onPointerDown={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setBannerDragStart({
                        pointerX: e.clientX,
                        pointerY: e.clientY,
                        startCropX: bannerCropX,
                        startCropY: bannerCropY,
                        width: Math.max(1, rect.width),
                        height: Math.max(1, rect.height),
                      });
                    }}
                    onPointerMove={(e) => {
                      if (!bannerDragStart) return;
                      const dx = e.clientX - bannerDragStart.pointerX;
                      const dy = e.clientY - bannerDragStart.pointerY;
                      if (
                        bannerFitMode === 'contain' &&
                        bannerCropZoom === 1 &&
                        (Math.abs(dx) > 3 || Math.abs(dy) > 3)
                      ) {
                        setBannerFitMode('cover');
                      }
                      const nextX = Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round(
                            bannerDragStart.startCropX - (dx / bannerDragStart.width) * 100
                          )
                        )
                      );
                      const nextY = Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round(
                            bannerDragStart.startCropY - (dy / bannerDragStart.height) * 100
                          )
                        )
                      );
                      setBannerCropX(nextX);
                      setBannerCropY(nextY);
                    }}
                    onPointerUp={() => setBannerDragStart(null)}
                    onPointerCancel={() => setBannerDragStart(null)}
                    className={`relative w-full aspect-[3/1] overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing ${
                      bannerFitMode === 'contain' ? 'bg-[#041A11]' : 'bg-slate-900'
                    }`}
                  >
                    {bannerFitMode === 'contain' && (
                      <img
                        src={bannerImg}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-35 pointer-events-none"
                      />
                    )}
                    <img
                      src={bannerImg}
                      alt={bannerAlt || 'معاينة الإعلان'}
                      draggable={false}
                      onLoad={(e) => {
                        const imgEl = e.currentTarget;
                        if (imgEl.naturalWidth && imgEl.naturalHeight) {
                          setBannerNaturalSize({
                            w: imgEl.naturalWidth,
                            h: imgEl.naturalHeight,
                          });
                        }
                      }}
                      className={`relative z-10 w-full h-full pointer-events-none ${
                        bannerFitMode === 'contain' ? 'object-contain' : 'object-cover'
                      }`}
                      style={{
                        objectPosition: `${bannerCropX}% ${bannerCropY}%`,
                        transform: `scale(${bannerCropZoom})`,
                        transformOrigin: `${bannerCropX}% ${bannerCropY}%`,
                        filter: `brightness(${bannerBrightness}%) contrast(${bannerContrast}%) saturate(${bannerSaturation}%)`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-[#062217] border-t border-slate-100 dark:border-emerald-900/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-300/70 text-[10px] font-bold text-amber-800 dark:text-amber-200 shrink-0">
                        إعلان
                      </span>
                      {bannerAlt.trim() && bannerAlt.trim() !== 'إعلان' && (
                        <span className="text-[11px] font-medium text-slate-700 dark:text-emerald-100 truncate">
                          {bannerAlt.trim()}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono-tabular text-slate-400">
                      3:1 · 5 ثواني
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-emerald-900/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#031E14] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setBannerFitMode('contain')}
                        className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                          bannerFitMode === 'contain'
                            ? 'bg-[#066839] text-white'
                            : 'text-slate-600 dark:text-emerald-200'
                        }`}
                      >
                        إظهار الصورة كاملة
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerFitMode('cover')}
                        className={`px-2.5 py-1 rounded-md font-bold transition-colors ${
                          bannerFitMode === 'cover'
                            ? 'bg-[#066839] text-white'
                            : 'text-slate-600 dark:text-emerald-200'
                        }`}
                      >
                        ملء إطار 3:1 (قص يدوي)
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setBannerFitMode('cover');
                          setBannerCropY(0);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-emerald-800 hover:border-[#D4AF37]"
                      >
                        أعلى
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerCropX(50);
                          setBannerCropY(50);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-emerald-800 hover:border-[#D4AF37]"
                      >
                        وسط
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerFitMode('cover');
                          setBannerCropY(100);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-emerald-800 hover:border-[#D4AF37]"
                      >
                        أسفل
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>الموضع العمودي (فوق/تحت)</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {bannerCropY}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bannerCropY}
                        onChange={(e) => {
                          if (bannerFitMode === 'contain' && bannerCropZoom === 1) {
                            setBannerFitMode('cover');
                          }
                          setBannerCropY(Number(e.target.value));
                        }}
                        className="w-full accent-[#066839]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>الموضع الأفقي (يمين/يسار)</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {bannerCropX}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={bannerCropX}
                        onChange={(e) => {
                          if (bannerFitMode === 'contain' && bannerCropZoom === 1) {
                            setBannerFitMode('cover');
                          }
                          setBannerCropX(Number(e.target.value));
                        }}
                        className="w-full accent-[#066839]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>التكبير (Zoom)</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {Math.round(bannerCropZoom * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={300}
                        step={5}
                        value={Math.round(bannerCropZoom * 100)}
                        onChange={(e) => setBannerCropZoom(Number(e.target.value) / 100)}
                        className="w-full accent-[#066839]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>السطوع</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {bannerBrightness}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={150}
                        value={bannerBrightness}
                        onChange={(e) => setBannerBrightness(Number(e.target.value))}
                        className="w-full accent-[#066839]"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>التباين</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {bannerContrast}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={60}
                        max={150}
                        value={bannerContrast}
                        onChange={(e) => setBannerContrast(Number(e.target.value))}
                        className="w-full accent-[#066839]"
                      />
                    </label>
                    <label className="space-y-1">
                      <div className="flex items-center justify-between font-semibold">
                        <span>تشبع الألوان</span>
                        <span className="font-mono-tabular text-[#066839] dark:text-[#F4D06F]">
                          {bannerSaturation}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        value={bannerSaturation}
                        onChange={(e) => setBannerSaturation(Number(e.target.value))}
                        className="w-full accent-[#066839]"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={bannerLink}
              onChange={(e) => setBannerLink(e.target.value)}
              placeholder="رابط عند الضغط (اختياري)"
              className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5"
            />
            <input
              type="text"
              value={bannerAlt}
              onChange={(e) => setBannerAlt(e.target.value)}
              placeholder="وصف قصير أسفل الصورة (اختياري)"
              className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5"
            />
          </div>

          <button
            type="button"
            disabled={!bannerImg.trim() || (!editingBannerId && banners.length >= 5)}
            onClick={() => {
              if (!bannerImg.trim()) return;
              setBannerUploadError('');
              if (editingBannerId) {
                onUpdateBanners(
                  banners.map((b) =>
                    b.id === editingBannerId
                      ? {
                          ...b,
                          imageUrl: bannerImg.trim(),
                          linkUrl: bannerLink.trim() || '#',
                          altText: bannerAlt.trim(),
                          cropX: bannerCropX,
                          cropY: bannerCropY,
                          cropZoom: bannerCropZoom,
                          fitMode: bannerFitMode,
                          brightness: bannerBrightness,
                          contrast: bannerContrast,
                          saturation: bannerSaturation,
                        }
                      : b
                  )
                );
                setEditingBannerId(null);
                setBannerStatusMsg('تم حفظ تعديل الإعلان بنجاح ✓');
              } else {
                if (banners.length >= 5) {
                  setBannerUploadError('وصلت للحد الأقصى (5 صور). احذف صورة لإضافة أخرى.');
                  return;
                }
                onUpdateBanners([
                  ...banners,
                  {
                    id: `bn-${Date.now()}`,
                    imageUrl: bannerImg.trim(),
                    linkUrl: bannerLink.trim() || '#',
                    altText: bannerAlt.trim(),
                    active: true,
                    cropX: bannerCropX,
                    cropY: bannerCropY,
                    cropZoom: bannerCropZoom,
                    fitMode: bannerFitMode,
                    brightness: bannerBrightness,
                    contrast: bannerContrast,
                    saturation: bannerSaturation,
                  },
                ]);
                setBannerStatusMsg('تمت إضافة صورة الإعلان إلى الشريط بنجاح (مدة العرض 5 ثواني) ✓');
              }
              setBannerImg('');
              setBannerLink('');
              setBannerAlt('');
              setBannerCropX(50);
              setBannerCropY(50);
              setBannerCropZoom(1);
              setBannerFitMode('contain');
              setBannerBrightness(100);
              setBannerContrast(100);
              setBannerSaturation(100);
            }}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-semibold disabled:opacity-40"
          >
            {editingBannerId
              ? 'حفظ تعديل الإعلان والإطار ✓'
              : `حفظ الإعلان في الشريط (${banners.length}/5)`}
          </button>
        </div>

        <div className="space-y-2 min-w-0">
          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-emerald-300/75">
            <span className="font-bold">الصور المفعلة في الشريط الثابت ({banners.filter((b) => b.active).length}/5)</span>
            <span>تتبدل كل صورة تلقائياً كل 5 ثواني</span>
          </div>
          {banners.map((b, idx) => {
            const bx = b.cropX ?? 50;
            const by = b.cropY ?? 50;
            const bz = b.cropZoom ?? 1;
            const bContain = b.fitMode !== 'cover';
            return (
              <div
                key={b.id}
                className="rounded-xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-3 flex flex-wrap items-center justify-between gap-3 text-xs min-w-0 overflow-hidden"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="h-6 w-6 rounded-full bg-slate-100 dark:bg-[#031E14] text-[11px] font-mono-tabular font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div
                    className={`w-28 sm:w-32 aspect-[3/1] rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-emerald-800 ${
                      bContain ? 'bg-[#041A11]' : 'bg-slate-900'
                    }`}
                  >
                    <img
                      src={b.imageUrl}
                      alt={b.altText || 'إعلان'}
                      className={`w-full h-full ${bContain ? 'object-contain' : 'object-cover'}`}
                      style={{
                        objectPosition: `${bx}% ${by}%`,
                        transform: `scale(${bz})`,
                        transformOrigin: `${bx}% ${by}%`,
                      }}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold min-w-0">
                      {b.altText?.trim() || `صورة إعلانية #${idx + 1}`}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono-tabular">
                      {bContain ? 'الصورة كاملة (5 ثواني)' : `قص يدوي (${bx}%, ${by}% · ${Math.round(bz * 100)}%)`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    title="تحريك للأعلى"
                    onClick={() => {
                      if (idx === 0) return;
                      const next = [...banners];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      onUpdateBanners(next);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-emerald-800 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === banners.length - 1}
                    title="تحريك للأسفل"
                    onClick={() => {
                      if (idx >= banners.length - 1) return;
                      const next = [...banners];
                      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                      onUpdateBanners(next);
                    }}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-emerald-800 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(b.id);
                      setBannerImg(b.imageUrl);
                      setBannerLink(b.linkUrl && b.linkUrl !== '#' ? b.linkUrl : '');
                      setBannerAlt(b.altText && b.altText !== 'إعلان' ? b.altText : '');
                      setBannerCropX(b.cropX ?? 50);
                      setBannerCropY(b.cropY ?? 50);
                      setBannerCropZoom(b.cropZoom ?? 1);
                      setBannerFitMode(b.fitMode === 'cover' ? 'cover' : 'contain');
                      setBannerBrightness(b.brightness ?? 100);
                      setBannerContrast(b.contrast ?? 100);
                      setBannerSaturation(b.saturation ?? 100);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#FAF9F4] dark:bg-[#031E14] text-[#066839] dark:text-[#F4D06F] font-semibold"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>ضبط</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBanners(
                        banners.map((x) => (x.id === b.id ? { ...x, active: !x.active } : x))
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      b.active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {b.active ? 'مفعل' : 'متوقف'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingBannerId === b.id) {
                        setEditingBannerId(null);
                        setBannerImg('');
                      }
                      onUpdateBanners(banners.filter((x) => x.id !== b.id));
                    }}
                    className="p-1.5 text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'notifications') {
    return (
      <div className="space-y-4 min-w-0 max-w-full">
        <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-3 text-xs min-w-0 overflow-hidden">
          <h2 className="font-display text-base font-bold">إرسال إشعار لجميع المشتركين</h2>
          {notifSentBanner && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{notifSentBanner}</span>
            </div>
          )}
          <input
            type="text"
            value={notifTitle}
            onChange={(e) => setNotifTitle(e.target.value)}
            placeholder="عنوان التنبيه"
            className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] px-3 py-2.5 text-sm"
          />
          <textarea
            rows={3}
            value={notifMsg}
            onChange={(e) => setNotifMsg(e.target.value)}
            placeholder="نص الرسالة..."
            className="w-full min-w-0 rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-50 dark:bg-[#031E14] p-3 text-sm"
          />
          <button
            type="button"
            onClick={() => {
              if (!notifTitle.trim() || !notifMsg.trim()) return;
              onSendNotification({
                targetType: 'all',
                titleAr: notifTitle.trim(),
                titleLatin: notifTitle.trim(),
                messageAr: notifMsg.trim(),
                messageLatin: notifMsg.trim(),
              });
              setNotifTitle('');
              setNotifMsg('');
              setNotifSentBanner('تم إرسال الإشعار لجميع المشتركين ✓');
              window.setTimeout(() => setNotifSentBanner(''), 3500);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-semibold"
          >
            إرسال للجميع
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-2.5 text-xs min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">سجل التنبيهات المرسلة ({notifications.length})</h3>
          </div>
          {notifications.length === 0 ? (
            <p className="text-slate-400">لا توجد تنبيهات مرسلة حالياً.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/60 max-h-80 overflow-y-auto">
              {notifications.map((nf) => (
                <div key={nf.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white">{nf.titleAr}</div>
                    <p className="text-slate-600 dark:text-emerald-200/85 leading-relaxed">
                      {nf.messageAr}
                    </p>
                    <div className="text-[10px] text-slate-400 font-mono-tabular">
                      {new Date(nf.createdAt).toLocaleString('ar-DZ')}
                    </div>
                  </div>
                  {onDeleteNotification && (
                    <button
                      type="button"
                      onClick={() => onDeleteNotification(nf.id)}
                      title="حذف التنبيه"
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // sponsors mode
  return (
    <div className="space-y-5 min-w-0 max-w-full text-xs">
      {sponsorsStatusMsg && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-[#D4AF37]/50 text-emerald-800 dark:text-emerald-200 font-semibold">
          <span>{sponsorsStatusMsg}</span>
          <button
            type="button"
            onClick={() => setSponsorsStatusMsg('')}
            className="p-1 rounded hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Sponsors Upload & Management */}
      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
            <span>إدارة شعارات الرعاة والمساهمين (Sponsors)</span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 mt-0.5">
            تُضغط الشعارات تلقائياً (حد أقصى 220×120 بكسل) وتُدمج أسفل بطاقات الصور عند مشاركة النتائج وجداول الترتيب.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-center rounded-xl border border-[#D4AF37]/35 bg-[#FAF9F4] dark:bg-[#031E14] p-3">
          <input
            type="text"
            value={sponsorName}
            onChange={(e) => setSponsorName(e.target.value)}
            placeholder="اسم الراعي / الشركة"
            className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-3 py-2"
          />
          <input
            type="text"
            value={sponsorRoleAr}
            onChange={(e) => setSponsorRoleAr(e.target.value)}
            placeholder="الصفة (مثلاً: شريك رسمي)"
            className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-3 py-2"
          />
          <input
            type="url"
            dir="ltr"
            value={sponsorWebsite}
            onChange={(e) => setSponsorWebsite(e.target.value)}
            placeholder="https://sponsor.dz (اختياري)"
            className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-3 py-2"
          />
          <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-dashed border-[#D4AF37] bg-white dark:bg-[#06281B] font-semibold cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-[#066839] dark:text-[#F4D06F]" />
            <span>{sponsorBusy ? 'جارٍ الضغط...' : sponsorLogo ? 'تم رفع الشعار ✓' : 'رفع شعار الراعي'}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setSponsorBusy(true);
                try {
                  const dataUrl = await compressPhotoToDataUrl(file, 220, 120, 20000);
                  setSponsorLogo(dataUrl);
                } finally {
                  setSponsorBusy(false);
                }
              }}
            />
          </label>
        </div>

        {sponsorLogo && (
          <div className="flex items-center gap-3">
            <img
              src={sponsorLogo}
              alt="Sponsor preview"
              className="h-12 max-w-[140px] object-contain rounded-lg border border-[#D4AF37]/40 bg-white p-1"
            />
            <button
              type="button"
              disabled={!sponsorName.trim()}
              onClick={() => {
                const current = settings.sponsors || [];
                const nextSponsor: SponsorItem = {
                  id: `sp-${Date.now()}`,
                  name: sponsorName.trim(),
                  logoUrl: sponsorLogo,
                  websiteUrl: sponsorWebsite.trim() || undefined,
                  roleLabelAr: sponsorRoleAr.trim() || 'راعي رسمي',
                  active: true,
                  order: current.length + 1,
                };
                onUpdateSettings({ ...settings, sponsors: [...current, nextSponsor] });
                setSponsorName('');
                setSponsorWebsite('');
                setSponsorLogo('');
                setSponsorsStatusMsg('تم حفظ الراعي وإضافته لقوالب المشاركة ✓');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#066839] border border-[#D4AF37] text-white font-bold disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة الراعي</span>
            </button>
          </div>
        )}

        {(settings.sponsors || []).length === 0 ? (
          <p className="py-4 text-center text-slate-400">
            لا توجد شعارات رعاة مضافة حالياً.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-emerald-900/60">
            {(settings.sponsors || []).map((sp, idx) => (
              <div
                key={sp.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={sp.logoUrl}
                    alt={sp.name}
                    className="h-9 w-14 rounded-lg border border-slate-200 dark:border-emerald-800 bg-white object-contain p-1 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold truncate">{sp.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 truncate">
                      {sp.roleLabelAr || 'راعي رسمي'}
                      {sp.websiteUrl ? ` · ${sp.websiteUrl}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const arr = [...(settings.sponsors || [])];
                      if (idx === 0) return;
                      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                      onUpdateSettings({
                        ...settings,
                        sponsors: arr.map((item, i) => ({ ...item, order: i + 1 })),
                      });
                    }}
                    className="p-1.5 rounded bg-slate-100 dark:bg-[#031E14]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const arr = [...(settings.sponsors || [])];
                      if (idx >= arr.length - 1) return;
                      [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                      onUpdateSettings({
                        ...settings,
                        sponsors: arr.map((item, i) => ({ ...item, order: i + 1 })),
                      });
                    }}
                    className="p-1.5 rounded bg-slate-100 dark:bg-[#031E14]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...settings,
                        sponsors: (settings.sponsors || []).map((x) =>
                          x.id === sp.id ? { ...x, active: !x.active } : x
                        ),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg font-semibold ${
                      sp.active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {sp.active ? 'مفعّل' : 'مخفي'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...settings,
                        sponsors: (settings.sponsors || []).filter((x) => x.id !== sp.id),
                      });
                    }}
                    className="p-1.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fixed Share Card Templates Studio */}
      <div className="rounded-2xl border border-[#D4AF37]/40 dark:border-emerald-800/70 bg-white dark:bg-[#06281B] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Palette className="h-4 w-4 text-[#066839] dark:text-[#F4D06F]" />
              <span>قوالب بطاقات النتائج والترتيب الثابتة (Templates)</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 mt-0.5">
              خصّص الألوان والشعارات والنصوص، وحدد القالب الافتراضي لمشاركة الجداول والمباريات على مواقع التواصل.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({
                ...settings,
                shareTemplates: DEFAULT_SHARE_TEMPLATES,
                selectedShareTemplateId: DEFAULT_SHARE_TEMPLATES[0].id,
              });
              setSponsorsStatusMsg('تمت استعادة القوالب الافتراضية ✓');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-800 font-semibold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#FAF9F4] dark:bg-[#031E14] p-3">
          <input
            type="text"
            value={newTplNameAr}
            onChange={(e) => setNewTplNameAr(e.target.value)}
            placeholder="اسم القالب الجديد (مثلاً: قالب كلاسيكو الجزائر)"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-3 py-2"
          />
          <select
            value={newTplStyle}
            onChange={(e) =>
              setNewTplStyle(e.target.value as ShareTemplateConfig['layoutStyle'])
            }
            className="rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-3 py-2"
          >
            <option value="emerald_gold">أخضر وذهبي (DZ Classic)</option>
            <option value="royal_dark">ليلي أنيق (Royal Dark)</option>
            <option value="clean_light">أبيض تحريري (Editorial Light)</option>
            <option value="crimson_pro">نخبة قتالية (Crimson Pro)</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const name = newTplNameAr.trim() || `قالب مخصص ${(settings.shareTemplates || []).length + 1}`;
              const preset =
                DEFAULT_SHARE_TEMPLATES.find((t) => t.layoutStyle === newTplStyle) ||
                DEFAULT_SHARE_TEMPLATES[0];
              const currentTpls =
                settings.shareTemplates && settings.shareTemplates.length > 0
                  ? settings.shareTemplates
                  : DEFAULT_SHARE_TEMPLATES;
              const created: ShareTemplateConfig = {
                ...preset,
                id: `tpl-${Date.now()}`,
                nameAr: name,
                nameLatin: name,
              };
              onUpdateSettings({
                ...settings,
                shareTemplates: [...currentTpls, created],
                selectedShareTemplateId: created.id,
              });
              setNewTplNameAr('');
              setSponsorsStatusMsg('تم إنشاء القالب الجديد وتعيينه افتراضياً ✓');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#066839] border border-[#D4AF37] text-white font-bold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>إضافة قالب جديد</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {(settings.shareTemplates && settings.shareTemplates.length > 0
            ? settings.shareTemplates
            : DEFAULT_SHARE_TEMPLATES
          ).map((tpl) => {
            const isDefault =
              (settings.selectedShareTemplateId || DEFAULT_SHARE_TEMPLATES[0].id) === tpl.id;
            const updateTpl = (patch: Partial<ShareTemplateConfig>) => {
              const base =
                settings.shareTemplates && settings.shareTemplates.length > 0
                  ? settings.shareTemplates
                  : DEFAULT_SHARE_TEMPLATES;
              const nextTpls = base.map((x) => (x.id === tpl.id ? { ...x, ...patch } : x));
              onUpdateSettings({ ...settings, shareTemplates: nextTpls });
            };
            return (
              <div
                key={tpl.id}
                className={`rounded-xl border p-3.5 space-y-3 ${
                  isDefault
                    ? 'border-[#D4AF37] bg-emerald-50/40 dark:bg-[#031E14]'
                    : 'border-slate-200 dark:border-emerald-900/60 bg-slate-50/60 dark:bg-[#041A12]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={tpl.nameAr}
                    onChange={(e) => updateTpl({ nameAr: e.target.value })}
                    className="font-bold text-sm bg-transparent border-b border-transparent focus:border-[#D4AF37] focus:outline-none min-w-0 flex-1"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSettings({
                          ...settings,
                          selectedShareTemplateId: tpl.id,
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        isDefault
                          ? 'bg-[#066839] text-white border border-[#D4AF37]'
                          : 'bg-white dark:bg-[#06281B] border border-slate-200 dark:border-emerald-800'
                      }`}
                    >
                      {isDefault ? 'الافتراضي ✓' : 'تعيين كافتراضي'}
                    </button>
                    <button
                      type="button"
                      disabled={tplPreviewBusy}
                      onClick={async () => {
                        setTplPreviewBusy(true);
                        try {
                          const sampleNode = categories.find((c) => c.kind === 'league') || categories[0];
                          const sampleTeams = new Map(teams.map((t) => [t.id, t]));
                          const sampleStandRows = sampleNode
                            ? calculateStandings(
                                sampleNode.sportType,
                                teams.filter((t) => t.nodeIds.includes(sampleNode.id)),
                                matches.filter((m) => m.nodeId === sampleNode.id),
                                adjustments.filter((a) => a.nodeId === sampleNode.id)
                              )
                            : [];
                          const url = await renderShareCardDataUrl({
                            payload: {
                              kind: 'standings',
                              titleAr: sampleNode?.nameAr || 'البطولة الوطنية الجزائرية',
                              titleLatin: sampleNode?.nameLatin || 'Championnat National',
                              competitionLogoUrl: sampleNode?.logoUrl,
                              sportType: sampleNode?.sportType || 'football',
                              season: sampleNode?.season || '2026/2027',
                              standingsRows: sampleStandRows.slice(0, 8),
                              teamsMap: sampleTeams,
                            },
                            template: tpl,
                            sponsors: (settings.sponsors || []).filter((s) => s.active),
                            lang: 'ar',
                          });
                          setTplPreviewDataUrl(url);
                        } finally {
                          setTplPreviewBusy(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-bold"
                    >
                      معاينة PNG
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="flex items-center justify-between gap-1 rounded-lg bg-white dark:bg-[#06281B] px-2 py-1 border border-slate-200 dark:border-emerald-800">
                    <span>أساسي</span>
                    <input
                      type="color"
                      value={tpl.bgPrimaryHex}
                      onChange={(e) => updateTpl({ bgPrimaryHex: e.target.value })}
                      className="h-5 w-7 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1 rounded-lg bg-white dark:bg-[#06281B] px-2 py-1 border border-slate-200 dark:border-emerald-800">
                    <span>ثانوي</span>
                    <input
                      type="color"
                      value={tpl.bgSecondaryHex}
                      onChange={(e) => updateTpl({ bgSecondaryHex: e.target.value })}
                      className="h-5 w-7 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1 rounded-lg bg-white dark:bg-[#06281B] px-2 py-1 border border-slate-200 dark:border-emerald-800">
                    <span>الذهبي</span>
                    <input
                      type="color"
                      value={tpl.accentHex}
                      onChange={(e) => updateTpl({ accentHex: e.target.value })}
                      className="h-5 w-7 cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1 rounded-lg bg-white dark:bg-[#06281B] px-2 py-1 border border-slate-200 dark:border-emerald-800">
                    <span>النص</span>
                    <input
                      type="color"
                      value={tpl.textHex}
                      onChange={(e) => updateTpl({ textHex: e.target.value })}
                      className="h-5 w-7 cursor-pointer bg-transparent"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.showDzLogo}
                      onChange={(e) => updateTpl({ showDzLogo: e.target.checked })}
                    />
                    <span>لوغو DZ PRO SPORT</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.showCompetitionLogo}
                      onChange={(e) =>
                        updateTpl({ showCompetitionLogo: e.target.checked })
                      }
                    />
                    <span>شعار البطولة</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tpl.showSponsors}
                      onChange={(e) => updateTpl({ showSponsors: e.target.checked })}
                    />
                    <span>شريط الرعاة</span>
                  </label>
                </div>

                <input
                  type="text"
                  value={tpl.customFooterAr || ''}
                  onChange={(e) => updateTpl({ customFooterAr: e.target.value })}
                  placeholder="تذييل القالب بالعربية..."
                  className="w-full rounded-lg border border-slate-200 dark:border-emerald-800 bg-white dark:bg-[#06281B] px-2.5 py-1.5"
                />
              </div>
            );
          })}
        </div>

        {tplPreviewDataUrl && (
          <div className="rounded-xl border border-[#D4AF37]/50 bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between text-white">
              <span className="font-bold">معاينة بطاقة الصورة المولّدة:</span>
              <button
                type="button"
                onClick={() => setTplPreviewDataUrl(null)}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20"
              >
                إغلاق المعاينة
              </button>
            </div>
            <img
              src={tplPreviewDataUrl}
              alt="Template preview"
              className="max-h-[460px] w-auto mx-auto rounded-xl border border-[#D4AF37]/40"
            />
          </div>
        )}
      </div>
    </div>
  );
};
