import type {
  CalculatedStandingRow,
  MatchItem,
  ShareTemplateConfig,
  SponsorItem,
  SportType,
  Team,
} from '../types/dzsport';
import { sportHasDraws } from './standingsEngine';

export interface ShareCardZoneInfo {
  rank: number;
  type: 'champion' | 'african' | 'secondary_continental' | 'promotion' | 'relegation' | 'neutral';
  colorHex: string;
}

export interface ShareCardZoneLegendItem {
  colorHex: string;
  label: string;
}

export interface ShareMatchRowOverride {
  homeName?: string;
  awayName?: string;
  scoreOrTimeText?: string;
  round?: string;
  venueName?: string;
  date?: string;
  statusText?: string;
}

export interface ShareCardPayload {
  kind: 'standings' | 'single_match' | 'matches_list';
  titleAr: string;
  titleLatin: string;
  subtitle?: string;
  roundLabel?: string;
  topBadgeText?: string;
  customFooterText?: string;
  extraHeaderLines?: string[];
  competitionLogoUrl?: string;
  sportType?: SportType;
  season?: string;
  dateLabel?: string;
  standingsRows?: CalculatedStandingRow[];
  standingsZones?: Record<number, ShareCardZoneInfo>;
  zoneLegend?: ShareCardZoneLegendItem[];
  showZoneIndicators?: boolean;
  teamNameOverrides?: Record<string, string>;
  columnHeaderOverrides?: Partial<
    Record<
      'rank' | 'team' | 'played' | 'won' | 'drawn' | 'lost' | 'goalsFor' | 'goalsAgainst' | 'diff' | 'points',
      string
    >
  >;
  statusLabelOverrides?: {
    live?: string;
    finished?: string;
    postponed?: string;
    vs?: string;
  };
  matchRowOverrides?: Record<string, ShareMatchRowOverride>;
  columnToggles?: {
    played?: boolean;
    won?: boolean;
    drawn?: boolean;
    lost?: boolean;
    goalsFor?: boolean;
    goalsAgainst?: boolean;
    diff?: boolean;
    points?: boolean;
  };
  removeSponsorBg?: boolean;
  customBgImageUrl?: string;
  customBgOverlayOpacity?: number;
  layoutDensity?: 'auto' | 'compact' | 'spacious';
  aspectPreset?: ShareTemplateConfig['aspectPreset'];
  showFrameBorder?: boolean;
  matchesLayout?: 'classic' | 'scoreboard';
  showVenue?: boolean;
  showRoundBadge?: boolean;
  tableScale?: number;
  tableOffsetY?: number;
  showTeamLogos?: boolean;
  showScores?: boolean;
  pageIndex?: number;
  match?: MatchItem;
  matches?: MatchItem[];
  teamsMap: Map<string, Team>;
}

export interface ShareColorPalettePreset {
  id: string;
  labelAr: string;
  labelLatin: string;
  layoutStyle: ShareTemplateConfig['layoutStyle'];
  bgPrimaryHex: string;
  bgSecondaryHex: string;
  accentHex: string;
  textHex: string;
  subtitleHex: string;
  scoreBgHex: string;
  scoreTextHex: string;
  dividerHex: string;
}

export const SHARE_COLOR_PRESETS: ShareColorPalettePreset[] = [
  {
    id: 'emerald_gold',
    labelAr: 'أخضر وذهبي',
    labelLatin: 'Emerald Gold',
    layoutStyle: 'emerald_gold',
    bgPrimaryHex: '#072B1C',
    bgSecondaryHex: '#04140D',
    accentHex: '#D4AF37',
    textHex: '#FFFFFF',
    subtitleHex: '#F4D06F',
    scoreBgHex: '#D4AF37',
    scoreTextHex: '#0F172A',
    dividerHex: '#D4AF37',
  },
  {
    id: 'royal_midnight',
    labelAr: 'ليلي ملكي',
    labelLatin: 'Royal Night',
    layoutStyle: 'royal_dark',
    bgPrimaryHex: '#0F172A',
    bgSecondaryHex: '#020617',
    accentHex: '#38BDF8',
    textHex: '#F8FAFC',
    subtitleHex: '#7DD3FC',
    scoreBgHex: '#0284C7',
    scoreTextHex: '#FFFFFF',
    dividerHex: '#38BDF8',
  },
  {
    id: 'clean_light',
    labelAr: 'أبيض احترافي',
    labelLatin: 'Clean White',
    layoutStyle: 'clean_light',
    bgPrimaryHex: '#F8FAFC',
    bgSecondaryHex: '#E2E8F0',
    accentHex: '#066839',
    textHex: '#0F172A',
    subtitleHex: '#066839',
    scoreBgHex: '#066839',
    scoreTextHex: '#FFFFFF',
    dividerHex: '#066839',
  },
  {
    id: 'crimson_derby',
    labelAr: 'ديربي قرمزي',
    labelLatin: 'Crimson Derby',
    layoutStyle: 'crimson_pro',
    bgPrimaryHex: '#450A0A',
    bgSecondaryHex: '#180507',
    accentHex: '#FBBF24',
    textHex: '#FFF7ED',
    subtitleHex: '#FDE68A',
    scoreBgHex: '#FBBF24',
    scoreTextHex: '#180507',
    dividerHex: '#F59E0B',
  },
  {
    id: 'desert_amber',
    labelAr: 'رملي عصري',
    labelLatin: 'Desert Gold',
    layoutStyle: 'royal_dark',
    bgPrimaryHex: '#1C1917',
    bgSecondaryHex: '#0C0A09',
    accentHex: '#F59E0B',
    textHex: '#FAFAF9',
    subtitleHex: '#FCD34D',
    scoreBgHex: '#D97706',
    scoreTextHex: '#FFFFFF',
    dividerHex: '#F59E0B',
  },
  {
    id: 'neon_pitch',
    labelAr: 'ملعب نيون',
    labelLatin: 'Neon Pitch',
    layoutStyle: 'emerald_gold',
    bgPrimaryHex: '#052E16',
    bgSecondaryHex: '#021208',
    accentHex: '#4ADE80',
    textHex: '#F0FDF4',
    subtitleHex: '#86EFAC',
    scoreBgHex: '#4ADE80',
    scoreTextHex: '#052E16',
    dividerHex: '#4ADE80',
  },
];

export function getContrastTextForBg(hex: string): string {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return '#0F172A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#0F172A';
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 150 ? '#0F172A' : '#FFFFFF';
}

export function isColorLightHex(hex: string): boolean {
  return getContrastTextForBg(hex) === '#0F172A';
}

function toCanvasSafeImageUrl(url?: string): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return `/api/proxy-image?url=${encodeURIComponent(trimmed)}`;
  }
  return null;
}

async function loadCanvasImage(url?: string): Promise<HTMLImageElement | null> {
  const safeUrl = toCanvasSafeImageUrl(url);
  if (!safeUrl) return null;

  const loadEl = (src: string, revokeAfter = false): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = window.setTimeout(() => {
        if (revokeAfter) URL.revokeObjectURL(src);
        resolve(null);
      }, 5000);
      img.onload = () => {
        window.clearTimeout(timer);
        if (revokeAfter) {
          // Keep objectURL alive briefly for draw; caller won't fail
          window.setTimeout(() => URL.revokeObjectURL(src), 15000);
        }
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        if (revokeAfter) URL.revokeObjectURL(src);
        resolve(null);
      };
      img.src = src;
    });

  // Data URLs & relative paths can load directly; proxied external URLs convert via Blob to guarantee untainted canvas
  if (safeUrl.startsWith('data:') || safeUrl.startsWith('blob:')) {
    return loadEl(safeUrl, false);
  }

  try {
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(safeUrl, { signal: controller.signal });
    window.clearTimeout(tid);
    if (resp.ok) {
      const blob = await resp.blob();
      if (blob.size > 0 && (blob.type.startsWith('image/') || safeUrl.startsWith('/'))) {
        const objUrl = URL.createObjectURL(blob);
        const img = await loadEl(objUrl, true);
        if (img) return img;
      }
    }
  } catch {
    // Fallback to direct Image element below
  }

  return loadEl(safeUrl, false);
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const body = parts[1] || '';
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(body);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function downloadShareCardFile(dataUrl: string, filename: string): Promise<boolean> {
  if (!dataUrl) return false;
  try {
    const blob = dataUrlToBlob(dataUrl);
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    }, 4000);
    return true;
  } catch {
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch {
      return false;
    }
  }
}

export async function copyShareCardImage(dataUrl: string): Promise<boolean> {
  if (!dataUrl || typeof navigator === 'undefined' || !navigator.clipboard?.write) return false;
  try {
    const blob = dataUrlToBlob(dataUrl);
    const ClipboardItemCtor = (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
    if (!ClipboardItemCtor) return false;
    await navigator.clipboard.write([
      new ClipboardItemCtor({ [blob.type || 'image/png']: blob }),
    ]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Connected 4-edge / corner BFS flood-fill background remover.
 * Removes uniform outer background pixels connected to image borders while
 * strictly preserving interior white text/shapes inside sponsor logos.
 */
function makeImageTransparentBg(img: HTMLImageElement | null): CanvasImageSource | null {
  if (!img) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return img;
    ctx.drawImage(img, 0, 0);
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 3 || h <= 3) return img;

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    const cornerCoords = [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ];
    let opaqueCorners = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    for (const [cx, cy] of cornerCoords) {
      const idx = (cy * w + cx) * 4;
      if (d[idx + 3] > 20) {
        opaqueCorners += 1;
        sumR += d[idx];
        sumG += d[idx + 1];
        sumB += d[idx + 2];
      }
    }
    if (opaqueCorners === 0) {
      return img;
    }

    const bgR = sumR / opaqueCorners;
    const bgG = sumG / opaqueCorners;
    const bgB = sumB / opaqueCorners;

    const colorDist = (pixelIdx: number) => {
      const dr = d[pixelIdx] - bgR;
      const dg = d[pixelIdx + 1] - bgG;
      const db = d[pixelIdx + 2] - bgB;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };

    const hardThresh = 46;
    const softThresh = 74;
    const totalPixels = w * h;
    const visited = new Uint8Array(totalPixels);
    const isBg = new Uint8Array(totalPixels);
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const p = y * w + x;
      if (visited[p]) return;
      visited[p] = 1;
      const idx = p * 4;
      if (d[idx + 3] <= 20 || colorDist(idx) <= hardThresh) {
        isBg[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      tryEnqueue(0, y);
      tryEnqueue(w - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      tryEnqueue(x + 1, y);
      tryEnqueue(x - 1, y);
      tryEnqueue(x, y + 1);
      tryEnqueue(x, y - 1);
    }

    for (let p = 0; p < totalPixels; p++) {
      const idx = p * 4;
      if (isBg[p]) {
        d[idx + 3] = 0;
        continue;
      }
      const x = p % w;
      const y = (p - x) / w;
      const touchesBg =
        (x > 0 && isBg[p - 1]) ||
        (x < w - 1 && isBg[p + 1]) ||
        (y > 0 && isBg[p - w]) ||
        (y < h - 1 && isBg[p + w]);
      if (touchesBg && d[idx + 3] > 0) {
        const dist = colorDist(idx);
        if (dist < softThresh) {
          const factor = Math.max(
            0,
            Math.min(1, (dist - hardThresh * 0.65) / (softThresh - hardThresh * 0.65))
          );
          d[idx + 3] = Math.round(d[idx + 3] * factor);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  } catch {
    return img;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTeamBadgeOrLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  shortCode: string,
  colorHex: string,
  fontStack = 'Cairo, sans-serif'
) {
  if (img) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, size * 0.24);
    ctx.clip();
    ctx.drawImage(img, x, y, size, size);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.fillStyle = colorHex || '#066839';
  drawRoundedRect(ctx, x, y, size, size, size * 0.28);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.max(10, Math.round(size * 0.34))}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((shortCode || 'DZ').slice(0, 3).toUpperCase(), x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

function trimText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 20) return text.slice(0, 4);
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export async function renderShareCardDataUrl(params: {
  payload: ShareCardPayload;
  template: ShareTemplateConfig;
  sponsors: SponsorItem[];
  lang: string;
  format?: 'image/png' | 'image/webp';
}): Promise<string> {
  const { payload, template, sponsors, lang, format = 'image/png' } = params;
  const isAr = lang === 'ar';

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const fontName = template.fontFamily || 'Cairo';
  const fontStack =
    fontName === 'sans-serif'
      ? 'system-ui, -apple-system, sans-serif'
      : `"${fontName}", "Cairo", "Noto Sans Arabic", sans-serif`;
  const fScale = Math.max(0.72, Math.min(1.4, template.fontSizeScale ?? 1));
  const tScale = Math.max(0.78, Math.min(1.25, payload.tableScale ?? 1));
  const logoUserScale = Math.max(0.7, Math.min(1.4, template.teamLogoSize ?? 1));
  const offsetY = Math.max(-40, Math.min(60, payload.tableOffsetY ?? 0));

  const weightTitle =
    template.fontWeightMode === 'normal' ? 600 : template.fontWeightMode === 'heavy' ? 900 : 800;
  const weightRow =
    template.fontWeightMode === 'normal' ? 500 : template.fontWeightMode === 'heavy' ? 800 : 700;
  const weightStat =
    template.fontWeightMode === 'normal' ? 500 : template.fontWeightMode === 'heavy' ? 700 : 600;
  const shadowStrength = Math.max(0, Math.min(1, template.textShadowStrength ?? 0.25));

  const aspectPreset = payload.aspectPreset || template.aspectPreset || 'auto';
  const showFrameBorder = payload.showFrameBorder ?? template.showFrameBorder ?? false;
  const isLandscape = aspectPreset === 'landscape_16_9';

  const width = isLandscape ? 1280 : 1080;

  const activeSponsors = sponsors
    .filter((s) => s.active && ((s.logoUrl && s.logoUrl.trim()) || (s.name && s.name.trim())))
    .sort((a, b) => a.order - b.order)
    .slice(0, 5);
  const sponsorStripHeight =
    template.showSponsors && activeSponsors.length > 0
      ? Math.max(isLandscape ? 72 : 96, Math.round((template.sponsorSize ?? 48) + (isLandscape ? 42 : 64)))
      : isLandscape
      ? 48
      : 64;

  const extraLines = (payload.extraHeaderLines || []).map((l) => l.trim()).filter(Boolean);
  const extraLineStep = Math.round((isLandscape ? 24 : 30) * fScale);
  const extraHeaderHeight = extraLines.length * extraLineStep;
  const roundBadgeText = (payload.roundLabel || '').trim();
  const roundHeaderBonus = roundBadgeText ? Math.round((isLandscape ? 32 : 40) * fScale) : 0;

  const pageSize = 10;
  const pageIdx = Math.max(0, payload.pageIndex || 0);
  const pagedMatches =
    payload.kind === 'matches_list'
      ? (payload.matches || []).slice(pageIdx * pageSize, (pageIdx + 1) * pageSize)
      : [];

  const zoneLegendItems =
    payload.kind === 'standings' &&
    payload.showZoneIndicators !== false &&
    payload.zoneLegend &&
    payload.zoneLegend.length > 0
      ? payload.zoneLegend
      : [];
  const legendHeight = zoneLegendItems.length > 0 ? 44 : 0;

  let contentHeight = 460;
  let dynamicRowH = 54;
  let dynamicRankFont = 21;
  let dynamicNameFont = 21;
  let dynamicStatFont = 20;
  let dynamicLogoSize = 34;

  const rows = payload.kind === 'standings' ? (payload.standingsRows || []).slice(0, 24) : [];

  if (payload.kind === 'standings') {
    const rowCount = rows.length;
    const density = payload.layoutDensity || 'auto';
    if (density === 'spacious' || (density === 'auto' && rowCount <= 6)) {
      dynamicRowH = Math.round(68 * tScale);
      dynamicRankFont = Math.round(24 * fScale);
      dynamicNameFont = Math.round(24 * fScale);
      dynamicStatFont = Math.round(22 * fScale);
      dynamicLogoSize = Math.round(42 * tScale);
    } else if (density === 'compact' || (density === 'auto' && rowCount > 14)) {
      dynamicRowH = Math.round(48 * tScale);
      dynamicRankFont = Math.round(19 * fScale);
      dynamicNameFont = Math.round(19 * fScale);
      dynamicStatFont = Math.round(18 * fScale);
      dynamicLogoSize = Math.round(30 * tScale);
    } else {
      dynamicRowH = Math.round(56 * tScale);
      dynamicRankFont = Math.round(21 * fScale);
      dynamicNameFont = Math.round(21 * fScale);
      dynamicStatFont = Math.round(20 * fScale);
      dynamicLogoSize = Math.round(34 * tScale);
    }
    contentHeight = 112 + Math.max(1, rowCount) * dynamicRowH + legendHeight;
  } else if (payload.kind === 'single_match') {
    contentHeight = isLandscape ? 380 : 520;
  } else if (payload.kind === 'matches_list') {
    const matchCount = pagedMatches.length;
    const rowHeightUnit = matchCount <= 4 ? 106 : 92;
    contentHeight = 96 + Math.max(1, matchCount) * rowHeightUnit;
  }

  const baseHeaderH = isLandscape ? 168 : 224;
  const headerHeight = baseHeaderH + extraHeaderHeight + roundHeaderBonus;

  let height = Math.max(
    isLandscape ? 720 : 760,
    headerHeight + contentHeight + sponsorStripHeight + 60 + Math.max(0, offsetY)
  );
  if (aspectPreset === 'portrait_4_5') {
    height = 1350;
  } else if (aspectPreset === 'story_9_16') {
    height = 1920;
  } else if (aspectPreset === 'landscape_16_9') {
    height = 720;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  // Preload all needed images in parallel
  const dzLogoPromise = template.showDzLogo
    ? loadCanvasImage('/assets/dz-header-logo.png')
    : Promise.resolve(null);
  const compLogoPromise = template.showCompetitionLogo
    ? loadCanvasImage(payload.competitionLogoUrl)
    : Promise.resolve(null);
  const sponsorImgsPromise = Promise.all(
    activeSponsors.map((s) => loadCanvasImage(s.logoUrl))
  );

  const neededTeams = new Map<string, Team>();
  if (payload.kind === 'standings') {
    for (const r of rows) {
      neededTeams.set(r.team.id, r.team);
    }
  } else if (payload.kind === 'single_match' && payload.match) {
    const h = payload.teamsMap.get(payload.match.homeTeamId);
    const a = payload.teamsMap.get(payload.match.awayTeamId);
    if (h) neededTeams.set(h.id, h);
    if (a) neededTeams.set(a.id, a);
  } else if (payload.kind === 'matches_list') {
    for (const m of pagedMatches) {
      const h = payload.teamsMap.get(m.homeTeamId);
      const a = payload.teamsMap.get(m.awayTeamId);
      if (h) neededTeams.set(h.id, h);
      if (a) neededTeams.set(a.id, a);
    }
  }

  const teamEntries = Array.from(neededTeams.values());
  const customBgPromise = payload.customBgImageUrl
    ? loadCanvasImage(payload.customBgImageUrl)
    : Promise.resolve(null);
  const [dzLogoImg, compLogoImg, customBgImg, sponsorImgs, teamImgs] = await Promise.all([
    dzLogoPromise,
    compLogoPromise,
    customBgPromise,
    sponsorImgsPromise,
    Promise.all(teamEntries.map((tm) => loadCanvasImage(tm.logoUrl))),
  ]);

  const teamImgMap = new Map<string, HTMLImageElement | null>();
  teamEntries.forEach((tm, idx) => teamImgMap.set(tm.id, teamImgs[idx]));

  // Background gradient
  const bgPrimary = template.bgPrimaryHex || '#072B1C';
  const bgSecondary = template.bgSecondaryHex || '#04140D';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, bgPrimary);
  grad.addColorStop(1, bgSecondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (customBgImg && customBgImg.width > 0 && customBgImg.height > 0) {
    ctx.save();
    const imgAspect = customBgImg.width / customBgImg.height;
    const canvasAspect = width / height;
    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;
    if (imgAspect > canvasAspect) {
      drawH = height;
      drawW = height * imgAspect;
      drawX = (width - drawW) / 2;
    } else {
      drawW = width;
      drawH = width / imgAspect;
      drawY = (height - drawH) / 2;
    }
    ctx.drawImage(customBgImg, drawX, drawY, drawW, drawH);
    const overlayAlpha = Math.max(0.15, Math.min(0.92, payload.customBgOverlayOpacity ?? 0.65));
    ctx.fillStyle = isColorLightHex(bgPrimary)
      ? `rgba(248, 250, 252, ${overlayAlpha})`
      : `rgba(2, 16, 10, ${overlayAlpha})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const isLight = template.layoutStyle === 'clean_light' || isColorLightHex(bgPrimary);
  const mainTextHex = template.textHex || (isLight ? '#0F172A' : '#FFFFFF');
  const accentHex = template.accentHex || (isLight ? '#066839' : '#D4AF37');
  const subtitleHex = template.subtitleHex || accentHex;
  const dividerHex = template.dividerHex || accentHex;
  const scoreBgHex = template.scoreBgHex || accentHex;
  const scoreTextHex = template.scoreTextHex || getContrastTextForBg(scoreBgHex);
  const cardAlpha = Math.max(0.03, Math.min(0.45, template.matchCardOpacity ?? (isLight ? 0.05 : 0.08)));
  const cardBg = isLight ? `rgba(15,23,42,${cardAlpha})` : `rgba(255,255,255,${cardAlpha})`;
  const cardBorder = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.16)';
  const mutedText = isLight ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.78)';

  // Broadcast background pattern overlay
  const pattern = template.overlayPattern || 'spotlight';
  if (pattern === 'spotlight') {
    const glow = ctx.createRadialGradient(width * 0.5, 160, 20, width * 0.5, 160, 620);
    glow.addColorStop(0, `${accentHex}2A`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  } else if (pattern === 'pitch_lines') {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.54, isLandscape ? 140 : 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(48, height * 0.54);
    ctx.lineTo(width - 48, height * 0.54);
    ctx.stroke();
    ctx.restore();
  } else if (pattern === 'diagonal_stripes') {
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.035)' : 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 28;
    for (let sx = -height; sx < width + height; sx += 96) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + height * 0.55, height);
      ctx.stroke();
    }
    ctx.restore();
  }

  const applyTextShadow = () => {
    if (shadowStrength > 0.02 && !isLight) {
      ctx.shadowColor = `rgba(0,0,0,${(0.55 * shadowStrength).toFixed(2)})`;
      ctx.shadowBlur = Math.round(10 * shadowStrength);
      ctx.shadowOffsetY = Math.round(2 * shadowStrength);
    } else if (shadowStrength > 0.02 && isLight) {
      ctx.shadowColor = `rgba(15,23,42,${(0.14 * shadowStrength).toFixed(2)})`;
      ctx.shadowBlur = Math.round(6 * shadowStrength);
      ctx.shadowOffsetY = 1;
    }
  };
  const clearShadow = () => {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  };

  // Optional luxury double border frame
  if (showFrameBorder) {
    ctx.save();
    drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 28);
    ctx.lineWidth = 3;
    ctx.strokeStyle = `${accentHex}CC`;
    ctx.stroke();

    drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 22);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = `${accentHex}55`;
    ctx.stroke();
    ctx.restore();
  }

  const resolvePosX = (
    pos: 'start' | 'center' | 'end' | undefined,
    boxW: number,
    defaultSide: 'start' | 'end'
  ) => {
    const eff = pos || defaultSide;
    if (eff === 'center') return width / 2 - boxW / 2;
    if (eff === 'start') return isAr ? width - 56 - boxW : 56;
    return isAr ? 56 : width - 56 - boxW;
  };

  // Header bar (DZ Logo & Competition Logo)
  ctx.save();
  const logoTopY = isLandscape ? 26 : 36;
  const dzSize = Math.max(
    40,
    Math.min(isLandscape ? 84 : 120, template.dzLogoSize ?? (isLandscape ? 60 : 76))
  );
  if (dzLogoImg) {
    const aspect = dzLogoImg.width / Math.max(1, dzLogoImg.height);
    const w = Math.min(240, dzSize * aspect);
    const dx = resolvePosX(template.dzLogoPos, w, 'start');
    ctx.drawImage(dzLogoImg, dx, logoTopY, w, dzSize);
  } else if (template.showDzLogo) {
    ctx.fillStyle = accentHex;
    ctx.font = `800 ${Math.round((isLandscape ? 24 : 30) * fScale)}px ${fontStack}`;
    const effPos = template.dzLogoPos || 'start';
    ctx.textAlign =
      effPos === 'center'
        ? 'center'
        : effPos === 'start'
        ? isAr
          ? 'right'
          : 'left'
        : isAr
        ? 'left'
        : 'right';
    const tx =
      effPos === 'center'
        ? width / 2
        : effPos === 'start'
        ? isAr
          ? width - 56
          : 56
        : isAr
        ? 56
        : width - 56;
    ctx.fillText('DZ PRO SPORT', tx, logoTopY + 42);
  }

  const compSize = Math.max(
    42,
    Math.min(isLandscape ? 84 : 120, template.compLogoSize ?? (isLandscape ? 62 : 78))
  );
  if (compLogoImg) {
    ctx.save();
    const cx = resolvePosX(template.compLogoPos, compSize, 'end');
    drawRoundedRect(ctx, cx, logoTopY, compSize, compSize, 18);
    ctx.fillStyle = isLight ? '#FFFFFF' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(compLogoImg, cx + 6, logoTopY + 6, compSize - 12, compSize - 12);
    ctx.restore();
  }

  // Optional top center badge (e.g. حصرياً / مباشر / رسمي)
  if (payload.topBadgeText && payload.topBadgeText.trim()) {
    ctx.save();
    const badgeStr = payload.topBadgeText.trim();
    ctx.font = `800 ${Math.round(15 * fScale)}px ${fontStack}`;
    const bw = Math.min(340, ctx.measureText(badgeStr).width + 36);
    const bx = width / 2 - bw / 2;
    const by = isLandscape ? 16 : 22;
    drawRoundedRect(ctx, bx, by, bw, 30, 15);
    ctx.fillStyle = accentHex;
    ctx.fill();
    ctx.fillStyle = getContrastTextForBg(accentHex);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeStr, width / 2, by + 15.5);
    ctx.restore();
  }

  // Title, Meta, Round Pill & Custom Header Lines (consistent vertical spacing & baseline)
  const align = template.headerTextAlign || 'center';
  const titleX = align === 'center' ? width / 2 : align === 'right' ? width - 64 : 64;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  const rawTitleText = isAr ? payload.titleAr : payload.titleLatin || payload.titleAr;
  const titleText = rawTitleText ?? '';
  const titleFontPx = Math.round((isLandscape ? 30 : 38) * fScale);
  const titleY = isLandscape ? 108 : 148;
  if (titleText.trim()) {
    applyTextShadow();
    ctx.fillStyle = mainTextHex;
    ctx.font = `${weightTitle} ${titleFontPx}px ${fontStack}`;
    ctx.fillText(trimText(ctx, titleText, width - 160), titleX, titleY);
    clearShadow();
  }

  const metaLine = [payload.subtitle, payload.season, payload.dateLabel]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' · ');
  let nextHeaderY = titleText.trim()
    ? titleY + Math.round(titleFontPx * 0.92 + 8)
    : titleY - 12;
  if (metaLine) {
    const subPx = Math.round((isLandscape ? 17 : 21) * fScale);
    ctx.fillStyle = subtitleHex;
    ctx.font = `700 ${subPx}px ${fontStack}`;
    ctx.fillText(trimText(ctx, metaLine, width - 140), titleX, nextHeaderY);
    nextHeaderY += Math.round(subPx * 1.18 + 8);
  }

  if (roundBadgeText) {
    ctx.save();
    const pillFontPx = Math.round((isLandscape ? 14 : 16) * fScale);
    ctx.font = `800 ${pillFontPx}px ${fontStack}`;
    const pillW = Math.min(480, ctx.measureText(roundBadgeText).width + 38);
    const pillH = Math.max(26, Math.round(pillFontPx * 1.65));
    const pillX =
      align === 'center'
        ? width / 2 - pillW / 2
        : align === 'right'
        ? width - 64 - pillW
        : 64;
    drawRoundedRect(ctx, pillX, nextHeaderY - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fillStyle = `${accentHex}28`;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `${accentHex}88`;
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(roundBadgeText, pillX + pillW / 2, nextHeaderY + 0.5);
    ctx.restore();
    nextHeaderY += Math.round(pillH * 0.8 + 10);
  }

  extraLines.forEach((line, idx) => {
    ctx.fillStyle = mutedText;
    ctx.font = `600 ${Math.round((isLandscape ? 15 : 18) * fScale)}px ${fontStack}`;
    ctx.fillText(trimText(ctx, line, width - 140), titleX, nextHeaderY + idx * extraLineStep);
  });
  ctx.restore();

  // Accent divider
  const dividerY = Math.max(headerHeight, nextHeaderY + extraLines.length * extraLineStep - 6);
  ctx.fillStyle = `${dividerHex}90`;
  ctx.fillRect(56, dividerY, width - 112, 2);

  // Body Card Container
  const bodyTop = dividerY + (isLandscape ? 14 : 24) + offsetY;
  const bodyHeight = Math.max(220, height - bodyTop - sponsorStripHeight - (isLandscape ? 16 : 24));
  ctx.save();
  drawRoundedRect(ctx, 48, bodyTop, width - 96, bodyHeight, 24);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = cardBorder;
  ctx.stroke();
  ctx.restore();

  if (payload.kind === 'standings') {
    const hasDraws = sportHasDraws(payload.sportType || 'football');
    const toggles = payload.columnToggles || {};
    const showPlayed = toggles.played ?? true;
    const showWon = toggles.won ?? true;
    const showDrawn = toggles.drawn ?? hasDraws;
    const showLost = toggles.lost ?? true;
    const showGF = toggles.goalsFor ?? false;
    const showGA = toggles.goalsAgainst ?? false;
    const showDiff = toggles.diff ?? true;
    const showPoints = toggles.points ?? true;

    const hdrOverrides = payload.columnHeaderOverrides || {};
    const lblRank = hdrOverrides.rank ?? '#';
    const lblTeam = hdrOverrides.team ?? (isAr ? 'الفريق' : 'Team');
    const lblPlayed = hdrOverrides.played ?? (isAr ? 'ل' : 'P');
    const lblWon = hdrOverrides.won ?? (isAr ? 'ف' : 'W');
    const lblDrawn = hdrOverrides.drawn ?? (isAr ? 'ت' : 'D');
    const lblLost = hdrOverrides.lost ?? (isAr ? 'خ' : 'L');
    const lblGF = hdrOverrides.goalsFor ?? (isAr ? 'له' : 'GF');
    const lblGA = hdrOverrides.goalsAgainst ?? (isAr ? 'عليه' : 'GA');
    const lblDiff = hdrOverrides.diff ?? '+/-';
    const lblPoints = hdrOverrides.points ?? (isAr ? 'ن' : 'Pts');

    const colDefs: { label: string; valFn: (r: CalculatedStandingRow) => string | number; isMain?: boolean }[] = [];
    if (isAr) {
      if (showPoints) colDefs.push({ label: lblPoints, valFn: (r) => r.points, isMain: true });
      if (showDiff) colDefs.push({ label: lblDiff, valFn: (r) => (r.diff > 0 ? `+${r.diff}` : r.diff) });
      if (showGA) colDefs.push({ label: lblGA, valFn: (r) => r.conceded });
      if (showGF) colDefs.push({ label: lblGF, valFn: (r) => r.scored });
      if (showLost) colDefs.push({ label: lblLost, valFn: (r) => r.lost });
      if (showDrawn && hasDraws) colDefs.push({ label: lblDrawn, valFn: (r) => r.drawn });
      if (showWon) colDefs.push({ label: lblWon, valFn: (r) => r.won });
      if (showPlayed) colDefs.push({ label: lblPlayed, valFn: (r) => r.played });
    } else {
      if (showPlayed) colDefs.push({ label: lblPlayed, valFn: (r) => r.played });
      if (showWon) colDefs.push({ label: lblWon, valFn: (r) => r.won });
      if (showDrawn && hasDraws) colDefs.push({ label: lblDrawn, valFn: (r) => r.drawn });
      if (showLost) colDefs.push({ label: lblLost, valFn: (r) => r.lost });
      if (showGF) colDefs.push({ label: lblGF, valFn: (r) => r.scored });
      if (showGA) colDefs.push({ label: lblGA, valFn: (r) => r.conceded });
      if (showDiff) colDefs.push({ label: lblDiff, valFn: (r) => (r.diff > 0 ? `+${r.diff}` : r.diff) });
      if (showPoints) colDefs.push({ label: lblPoints, valFn: (r) => r.points, isMain: true });
    }

    const tableX = 76;
    const tableW = width - 152;
    const headerRowOffset = isLandscape ? 32 : 42;
    const headerY = bodyTop + headerRowOffset;

    // Adapt row height to fit comfortably inside fixed aspect ratios (e.g. 4:5 or 16:9 or 9:16)
    const usableTableH = bodyHeight - headerRowOffset - 36 - legendHeight;
    const fittedRowH =
      rows.length > 0
        ? Math.max(20, Math.floor(usableTableH / rows.length))
        : dynamicRowH;
    const effectiveRowH =
      aspectPreset === 'auto'
        ? dynamicRowH
        : aspectPreset === 'story_9_16'
        ? Math.min(Math.round(dynamicRowH * 1.25), fittedRowH)
        : Math.min(dynamicRowH, fittedRowH);

    const rowScaleRatio = Math.min(1.12, effectiveRowH / Math.max(1, dynamicRowH));
    const showTeamLogosInTable = payload.showTeamLogos !== false;
    const effLogoSize = showTeamLogosInTable
      ? Math.max(18, Math.round(dynamicLogoSize * rowScaleRatio * logoUserScale))
      : 0;
    const effRankFont = Math.max(13, Math.round(dynamicRankFont * rowScaleRatio));
    const effNameFont = Math.max(13, Math.round(dynamicNameFont * rowScaleRatio));
    const effStatFont = Math.max(13, Math.round(dynamicStatFont * rowScaleRatio));

    const maxColsArea = Math.min(440, tableW * 0.44);
    const colStep = Math.min(58, Math.floor(maxColsArea / Math.max(1, colDefs.length)));
    const statsSpanW = colDefs.length * colStep;
    const teamMaxTextW = Math.max(220, tableW - statsSpanW - (showTeamLogosInTable ? 76 + effLogoSize : 64));

    ctx.fillStyle = mutedText;
    ctx.font = `700 ${Math.round((isLandscape ? 16 : 19) * fScale)}px ${fontStack}`;
    ctx.textBaseline = 'middle';

    if (isAr) {
      ctx.textAlign = 'center';
      ctx.fillText(lblRank, tableX + tableW - 24, headerY);
      ctx.textAlign = 'right';
      ctx.fillText(lblTeam, tableX + tableW - 64, headerY);
      ctx.textAlign = 'center';
      colDefs.forEach((col, idx) => {
        ctx.fillText(col.label, tableX + 32 + idx * colStep, headerY);
      });
    } else {
      ctx.textAlign = 'center';
      ctx.fillText(lblRank, tableX + 24, headerY);
      ctx.textAlign = 'left';
      ctx.fillText(lblTeam, tableX + 64, headerY);
      ctx.textAlign = 'center';
      colDefs.forEach((col, idx) => {
        ctx.fillText(col.label, tableX + tableW - 32 - (colDefs.length - 1 - idx) * colStep, headerY);
      });
    }

    ctx.fillStyle = cardBorder;
    ctx.fillRect(tableX, headerY + (isLandscape ? 16 : 22), tableW, 1);

    const firstRowY = headerY + (isLandscape ? 20 : 28) + effectiveRowH / 2;

    rows.forEach((row, idx) => {
      const y = firstRowY + idx * effectiveRowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = isLight ? 'rgba(15,23,42,0.025)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(tableX - 8, y - effectiveRowH / 2, tableW + 16, effectiveRowH);
      }

      const zoneInfo =
        payload.showZoneIndicators !== false ? payload.standingsZones?.[row.rank] : undefined;
      const hasZone = Boolean(zoneInfo && zoneInfo.type !== 'neutral');

      if (hasZone && zoneInfo) {
        ctx.fillStyle = zoneInfo.colorHex;
        const barW = 5;
        const barH = Math.max(14, effectiveRowH - 10);
        const barX = isAr ? tableX + tableW + 4 : tableX - 9;
        drawRoundedRect(ctx, barX, y - barH / 2, barW, barH, 2.5);
        ctx.fill();
      }

      const defaultName = isAr ? row.team.nameAr : row.team.nameLatin || row.team.nameAr;
      const tmName = payload.teamNameOverrides?.[row.team.id] || defaultName;
      const tmImg = teamImgMap.get(row.team.id) || null;

      // Rank pill (if zone indicator active, or highlight rank 1)
      const rankPillSize = Math.max(22, Math.min(34, Math.round(effectiveRowH * 0.68)));
      const rankCenterX = isAr ? tableX + tableW - 24 : tableX + 24;

      if (hasZone && zoneInfo) {
        ctx.save();
        ctx.fillStyle = zoneInfo.colorHex;
        drawRoundedRect(
          ctx,
          rankCenterX - rankPillSize / 2,
          y - rankPillSize / 2,
          rankPillSize,
          rankPillSize,
          8
        );
        ctx.fill();
        ctx.fillStyle = zoneInfo.type === 'champion' ? '#0F172A' : '#FFFFFF';
        ctx.font = `${weightTitle} ${effRankFont}px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(row.rank), rankCenterX, y + 1);
        ctx.restore();
      } else {
        ctx.font = `${weightTitle} ${effRankFont}px ${fontStack}`;
        ctx.fillStyle = idx === 0 ? accentHex : mainTextHex;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(row.rank), rankCenterX, y);
      }

      if (isAr) {
        if (showTeamLogosInTable && effLogoSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            tmImg,
            tableX + tableW - 60 - effLogoSize,
            y - effLogoSize / 2,
            effLogoSize,
            row.team.shortCode,
            row.team.colorHex,
            fontStack
          );
        }
        applyTextShadow();
        ctx.fillStyle = mainTextHex;
        ctx.font = `${weightRow} ${effNameFont}px ${fontStack}`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          trimText(ctx, tmName, teamMaxTextW),
          tableX + tableW - (showTeamLogosInTable ? 70 + effLogoSize : 58),
          y
        );
        clearShadow();

        ctx.textAlign = 'center';
        colDefs.forEach((col, cIdx) => {
          const val = col.valFn(row);
          ctx.fillStyle = col.isMain ? accentHex : mainTextHex;
          ctx.font = col.isMain
            ? `${weightTitle} ${effStatFont + 1}px ${fontStack}`
            : `${weightStat} ${effStatFont}px ${fontStack}`;
          ctx.fillText(String(val), tableX + 32 + cIdx * colStep, y);
        });
      } else {
        if (showTeamLogosInTable && effLogoSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            tmImg,
            tableX + 52,
            y - effLogoSize / 2,
            effLogoSize,
            row.team.shortCode,
            row.team.colorHex,
            fontStack
          );
        }
        applyTextShadow();
        ctx.fillStyle = mainTextHex;
        ctx.font = `${weightRow} ${effNameFont}px ${fontStack}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          trimText(ctx, tmName, teamMaxTextW),
          tableX + (showTeamLogosInTable ? 62 + effLogoSize : 52),
          y
        );
        clearShadow();

        ctx.textAlign = 'center';
        colDefs.forEach((col, cIdx) => {
          const val = col.valFn(row);
          ctx.fillStyle = col.isMain ? accentHex : mainTextHex;
          ctx.font = col.isMain
            ? `${weightTitle} ${effStatFont + 1}px ${fontStack}`
            : `${weightStat} ${effStatFont}px ${fontStack}`;
          ctx.fillText(
            String(val),
            tableX + tableW - 32 - (colDefs.length - 1 - cIdx) * colStep,
            y
          );
        });
      }
    });

    // Zone color-key legend at bottom of table card
    if (zoneLegendItems.length > 0) {
      const legendY = bodyTop + bodyHeight - 22;
      ctx.save();
      ctx.font = `700 ${Math.round(14 * fScale)}px ${fontStack}`;
      ctx.textBaseline = 'middle';
      const itemWidths = zoneLegendItems.map((it) => ctx.measureText(it.label).width + 32);
      const totalLegendW = itemWidths.reduce((s, w) => s + w, 0) + Math.max(0, itemWidths.length - 1) * 18;
      let curX = (width - totalLegendW) / 2;
      zoneLegendItems.forEach((it, idx) => {
        ctx.fillStyle = it.colorHex;
        drawRoundedRect(ctx, curX, legendY - 6, 12, 12, 3);
        ctx.fill();
        ctx.fillStyle = mutedText;
        ctx.textAlign = 'left';
        ctx.fillText(it.label, curX + 18, legendY + 1);
        curX += itemWidths[idx] + 18;
      });
      ctx.restore();
    }
  } else if (payload.kind === 'single_match' && payload.match) {
    const m = payload.match;
    const rowOvr = payload.matchRowOverrides?.[m.id];
    const home = payload.teamsMap.get(m.homeTeamId);
    const away = payload.teamsMap.get(m.awayTeamId);
    const defaultHomeName = home ? (isAr ? home.nameAr : home.nameLatin || home.nameAr) : '—';
    const defaultAwayName = away ? (isAr ? away.nameAr : away.nameLatin || away.nameAr) : '—';
    const homeName =
      rowOvr?.homeName?.trim() ||
      (home && payload.teamNameOverrides?.[home.id]) ||
      defaultHomeName;
    const awayName =
      rowOvr?.awayName?.trim() ||
      (away && payload.teamNameOverrides?.[away.id]) ||
      defaultAwayName;
    const centerY = bodyTop + bodyHeight / 2 - (isLandscape ? 4 : 10);
    const isScoreboard = payload.matchesLayout === 'scoreboard';
    const showRound = payload.showRoundBadge !== false;
    const showVenue = payload.showVenue !== false;
    const stOvr = payload.statusLabelOverrides || {};

    const defaultStatusLabel =
      m.status === 'live'
        ? stOvr.live || (isAr ? 'مباشر الآن' : 'LIVE')
        : m.status === 'finished'
        ? stOvr.finished || (isAr ? 'النتيجة النهائية' : 'FULL TIME')
        : m.status === 'postponed'
        ? stOvr.postponed || (isAr ? 'مؤجلة' : 'POSTPONED')
        : m.time || stOvr.vs || 'VS';
    const statusLabel = rowOvr?.statusText !== undefined ? rowOvr.statusText : defaultStatusLabel;
    const effectiveRound = rowOvr?.round !== undefined ? rowOvr.round : m.round;

    const statusText = [showRound ? effectiveRound : null, statusLabel]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' · ');
    if (statusText) {
      ctx.save();
      ctx.font = `800 ${Math.round((isLandscape ? 20 : 24) * fScale)}px ${fontStack}`;
      const pillW = Math.min(460, ctx.measureText(statusText).width + 54);
      const pillY = centerY - (isLandscape ? 115 : 152);
      drawRoundedRect(ctx, width / 2 - pillW / 2, pillY, pillW, isLandscape ? 38 : 46, 23);
      ctx.fillStyle = `${accentHex}28`;
      ctx.fill();
      ctx.fillStyle = accentHex;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statusText, width / 2, pillY + (isLandscape ? 19 : 23));
      ctx.restore();
    }

    if (isScoreboard) {
      ctx.save();
      drawRoundedRect(ctx, 84, centerY - (isLandscape ? 64 : 84), width - 168, isLandscape ? 132 : 168, 22);
      ctx.fillStyle = isLight ? 'rgba(15,23,42,0.05)' : 'rgba(0,0,0,0.28)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `${accentHex}55`;
      ctx.stroke();
      ctx.restore();
    }

    const crestSize = Math.round((isLandscape ? 116 : 166) * tScale * logoUserScale);
    const sidePad = isLandscape ? 136 : 114;
    const leftX = sidePad;
    const rightX = width - sidePad - crestSize;
    const homeX = isAr ? rightX : leftX;
    const awayX = isAr ? leftX : rightX;
    const crestY = centerY - crestSize / 2 - (isScoreboard ? 8 : 14);

    if (payload.showTeamLogos !== false) {
      drawTeamBadgeOrLogo(
        ctx,
        home ? teamImgMap.get(home.id) || null : null,
        homeX,
        crestY,
        crestSize,
        home?.shortCode || 'H',
        home?.colorHex || '#066839',
        fontStack
      );
      drawTeamBadgeOrLogo(
        ctx,
        away ? teamImgMap.get(away.id) || null : null,
        awayX,
        crestY,
        crestSize,
        away?.shortCode || 'A',
        away?.colorHex || '#1E293B',
        fontStack
      );
    }

    applyTextShadow();
    ctx.fillStyle = mainTextHex;
    ctx.font = `${weightTitle} ${Math.round((isLandscape ? 28 : 36) * fScale)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const nameY = crestY + crestSize + (isLandscape ? 26 : 36);
    ctx.fillText(trimText(ctx, homeName, 340), homeX + crestSize / 2, nameY);
    ctx.fillText(trimText(ctx, awayName, 340), awayX + crestSize / 2, nameY);
    clearShadow();

    const showScores = payload.showScores !== false;
    const defaultScoreStr =
      showScores && m.homeScore !== null && m.awayScore !== null
        ? isAr
          ? `${m.awayScore}  -  ${m.homeScore}`
          : `${m.homeScore}  -  ${m.awayScore}`
        : m.time || payload.statusLabelOverrides?.vs || 'VS';
    const scoreStr =
      rowOvr?.scoreOrTimeText !== undefined && rowOvr.scoreOrTimeText.trim() !== ''
        ? rowOvr.scoreOrTimeText
        : defaultScoreStr;

    if (isScoreboard) {
      ctx.save();
      drawRoundedRect(ctx, width / 2 - 135, centerY - 56, 270, 100, 18);
      ctx.fillStyle = scoreBgHex;
      ctx.fill();
      ctx.fillStyle = scoreTextHex;
      ctx.font = `900 ${Math.round((isLandscape ? 58 : 74) * fScale)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreStr, width / 2, centerY - 4);
      ctx.restore();
    } else {
      applyTextShadow();
      ctx.fillStyle = accentHex;
      ctx.font = `900 ${Math.round((isLandscape ? 72 : 92) * fScale)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreStr, width / 2, centerY - 4);
      clearShadow();
    }

    ctx.fillStyle = subtitleHex;
    ctx.font = `600 ${Math.round((isLandscape ? 18 : 21) * fScale)}px ${fontStack}`;
    const effDate = rowOvr?.date !== undefined ? rowOvr.date : m.date;
    const effVenue = rowOvr?.venueName !== undefined ? rowOvr.venueName : m.venueName;
    const bottomInfo = [effDate, m.time, showVenue ? effVenue : null]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(' · ');
    if (bottomInfo) {
      ctx.fillText(trimText(ctx, bottomInfo, width - 160), width / 2, bodyTop + bodyHeight - 28);
    }
  } else if (payload.kind === 'matches_list') {
    const list = pagedMatches;
    const tableX = 76;
    const tableW = width - 152;
    const isScoreboard = payload.matchesLayout === 'scoreboard';
    const showRound = payload.showRoundBadge !== false;
    const showVenue = payload.showVenue !== false;

    const baseStepY = list.length <= 4 ? 102 : 90;
    const usableH = bodyHeight - 44;
    const fittedStep = list.length > 0 ? Math.floor(usableH / list.length) : baseStepY;
    const stepY =
      aspectPreset === 'auto'
        ? baseStepY
        : aspectPreset === 'story_9_16'
        ? Math.min(Math.round(baseStepY * 1.35), fittedStep)
        : Math.min(baseStepY, Math.max(36, fittedStep));

    const ratio = Math.min(1.15, stepY / baseStepY);
    const showMatchTeamLogos = payload.showTeamLogos !== false;
    const badgeSize = showMatchTeamLogos
      ? Math.max(22, Math.round((list.length <= 4 ? 46 : 40) * ratio * logoUserScale))
      : 0;
    const teamFontPx = Math.max(14, Math.round((list.length <= 4 ? 25 : 22) * fScale * ratio));
    const firstRowY = bodyTop + 26 + stepY / 2;
    const rowBoxH = Math.max(30, Math.min(82, stepY - 10));
    const showScores = payload.showScores !== false;

    list.forEach((m, idx) => {
      const rowY = firstRowY + idx * stepY;
      if (isScoreboard || idx % 2 === 1) {
        ctx.fillStyle = isScoreboard
          ? isLight
            ? `rgba(15,23,42,${Math.min(0.18, cardAlpha + 0.02)})`
            : `rgba(0,0,0,${Math.min(0.45, cardAlpha + 0.16)})`
          : isLight
          ? `rgba(15,23,42,${Math.max(0.03, cardAlpha * 0.5)})`
          : `rgba(255,255,255,${Math.max(0.03, cardAlpha * 0.5)})`;
        drawRoundedRect(ctx, tableX - 10, rowY - rowBoxH / 2, tableW + 20, rowBoxH, 14);
        ctx.fill();
        if (isScoreboard) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = `${accentHex}38`;
          ctx.stroke();
        }
      }

      const rowOvr = payload.matchRowOverrides?.[m.id];
      const home = payload.teamsMap.get(m.homeTeamId);
      const away = payload.teamsMap.get(m.awayTeamId);
      const defaultHomeName = home ? (isAr ? home.nameAr : home.nameLatin || home.nameAr) : '—';
      const defaultAwayName = away ? (isAr ? away.nameAr : away.nameLatin || away.nameAr) : '—';
      const homeName =
        rowOvr?.homeName?.trim() ||
        (home && payload.teamNameOverrides?.[home.id]) ||
        defaultHomeName;
      const awayName =
        rowOvr?.awayName?.trim() ||
        (away && payload.teamNameOverrides?.[away.id]) ||
        defaultAwayName;

      const stOvr = payload.statusLabelOverrides || {};
      const defaultCenterScore =
        showScores && m.homeScore !== null && m.awayScore !== null
          ? isAr
            ? `${m.awayScore} - ${m.homeScore}`
            : `${m.homeScore} - ${m.awayScore}`
          : m.status === 'postponed'
          ? stOvr.postponed || (isAr ? 'مؤجلة' : 'PPD')
          : m.time || stOvr.vs || 'VS';
      const centerScore =
        rowOvr?.scoreOrTimeText !== undefined && rowOvr.scoreOrTimeText.trim() !== ''
          ? rowOvr.scoreOrTimeText
          : defaultCenterScore;

      const effRound = rowOvr?.round !== undefined ? rowOvr.round : m.round;
      const effVenue = rowOvr?.venueName !== undefined ? rowOvr.venueName : m.venueName;
      const effStatus = rowOvr?.statusText?.trim() || null;
      const subMeta = [showRound ? effRound : null, showVenue ? effVenue : null, effStatus]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' · ');
      const mainY = subMeta && rowBoxH >= 54 ? rowY - 7 : rowY;

      ctx.save();
      const scoreBoxW = Math.round(128 * ratio);
      const scoreBoxH = Math.max(24, Math.round(42 * ratio));
      drawRoundedRect(
        ctx,
        width / 2 - scoreBoxW / 2,
        mainY - scoreBoxH / 2,
        scoreBoxW,
        scoreBoxH,
        10
      );
      ctx.fillStyle = isScoreboard ? scoreBgHex : `${scoreBgHex}28`;
      ctx.fill();
      ctx.fillStyle = isScoreboard ? scoreTextHex : accentHex;
      ctx.font = `800 ${Math.max(15, Math.round(23 * fScale * ratio))}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(centerScore, width / 2, mainY);
      ctx.restore();

      if (subMeta && rowBoxH >= 54) {
        ctx.fillStyle = subtitleHex;
        ctx.font = `600 ${Math.max(10, Math.round(12 * fScale))}px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(trimText(ctx, subMeta, 360), width / 2, mainY + scoreBoxH / 2 + 12);
      }

      const homeImg = home ? teamImgMap.get(home.id) || null : null;
      const awayImg = away ? teamImgMap.get(away.id) || null : null;

      applyTextShadow();
      ctx.fillStyle = mainTextHex;
      ctx.font = `${weightRow} ${teamFontPx}px ${fontStack}`;
      ctx.textBaseline = 'middle';

      const maxTeamW = Math.max(
        180,
        Math.floor(width / 2 - scoreBoxW / 2 - (showMatchTeamLogos ? badgeSize + 36 : 24) - 48)
      );

      if (isAr) {
        if (showMatchTeamLogos && badgeSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            homeImg,
            width / 2 + scoreBoxW / 2 + 16,
            mainY - badgeSize / 2,
            badgeSize,
            home?.shortCode || 'H',
            home?.colorHex || '#066839',
            fontStack
          );
        }
        ctx.textAlign = 'left';
        ctx.fillText(
          trimText(ctx, homeName, maxTeamW),
          width / 2 + scoreBoxW / 2 + (showMatchTeamLogos ? 28 + badgeSize : 18),
          mainY
        );

        if (showMatchTeamLogos && badgeSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            awayImg,
            width / 2 - scoreBoxW / 2 - 16 - badgeSize,
            mainY - badgeSize / 2,
            badgeSize,
            away?.shortCode || 'A',
            away?.colorHex || '#1E293B',
            fontStack
          );
        }
        ctx.textAlign = 'right';
        ctx.fillText(
          trimText(ctx, awayName, maxTeamW),
          width / 2 - scoreBoxW / 2 - (showMatchTeamLogos ? 28 + badgeSize : 18),
          mainY
        );
      } else {
        if (showMatchTeamLogos && badgeSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            homeImg,
            width / 2 - scoreBoxW / 2 - 16 - badgeSize,
            mainY - badgeSize / 2,
            badgeSize,
            home?.shortCode || 'H',
            home?.colorHex || '#066839',
            fontStack
          );
        }
        ctx.textAlign = 'right';
        ctx.fillText(
          trimText(ctx, homeName, maxTeamW),
          width / 2 - scoreBoxW / 2 - (showMatchTeamLogos ? 28 + badgeSize : 18),
          mainY
        );

        if (showMatchTeamLogos && badgeSize > 0) {
          drawTeamBadgeOrLogo(
            ctx,
            awayImg,
            width / 2 + scoreBoxW / 2 + 16,
            mainY - badgeSize / 2,
            badgeSize,
            away?.shortCode || 'A',
            away?.colorHex || '#1E293B',
            fontStack
          );
        }
        ctx.textAlign = 'left';
        ctx.fillText(
          trimText(ctx, awayName, maxTeamW),
          width / 2 + scoreBoxW / 2 + (showMatchTeamLogos ? 28 + badgeSize : 18),
          mainY
        );
      }
      clearShadow();
    });
  }

  // Sponsors & Footer Strip
  const footerTop = height - sponsorStripHeight;
  ctx.fillStyle = cardBorder;
  ctx.fillRect(56, footerTop, width - 112, 1.5);

  if (template.showSponsors && activeSponsors.length > 0) {
    const shouldRemoveBg = payload.removeSponsorBg !== false;
    const processedSponsorImgs = sponsorImgs.map((img) =>
      shouldRemoveBg ? makeImageTransparentBg(img) : img
    );

    const sponsorCount = activeSponsors.length;
    const availableW = width - 112;
    const slotWidth = Math.min(200, Math.floor(availableW / sponsorCount));
    const totalW = slotWidth * sponsorCount;
    const startX = (width - totalW) / 2;
    const rowCenterY = footerTop + (sponsorStripHeight - 24) / 2 + 4;
    const maxH = Math.max(24, Math.min(isLandscape ? 54 : 80, template.sponsorSize ?? 48));

    activeSponsors.forEach((sp, idx) => {
      const img = processedSponsorImgs[idx];
      const cx = startX + idx * slotWidth + slotWidth / 2;
      if (img) {
        const imgW = (img as { width?: number }).width || 100;
        const imgH = (img as { height?: number }).height || 50;
        const aspect = imgW / Math.max(1, imgH);
        const maxW = slotWidth - 18;
        let drawW = maxH * aspect;
        let drawH = maxH;
        if (drawW > maxW) {
          drawW = maxW;
          drawH = drawW / Math.max(0.1, aspect);
        }
        ctx.drawImage(
          img as CanvasImageSource,
          cx - drawW / 2,
          rowCenterY - drawH / 2,
          drawW,
          drawH
        );
      } else {
        ctx.fillStyle = template.textHex || '#FFFFFF';
        ctx.font = `700 ${Math.round(17 * fScale)}px ${fontStack}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(trimText(ctx, sp.name, slotWidth - 14), cx, rowCenterY);
      }
    });
  }

  const customFooter =
    payload.customFooterText !== undefined
      ? payload.customFooterText
      : isAr
      ? template.customFooterAr || 'DZ PRO SPORT'
      : template.customFooterLatin || template.customFooterAr || 'DZ PRO SPORT';
  if (customFooter.trim()) {
    ctx.fillStyle = accentHex;
    ctx.font = `700 ${Math.round((isLandscape ? 15 : 18) * fScale)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.fillText(customFooter.trim(), width / 2, height - (isLandscape ? 16 : 20));
  }

  try {
    return format === 'image/webp'
      ? canvas.toDataURL('image/webp', 0.94)
      : canvas.toDataURL('image/png');
  } catch (err) {
    throw new Error(
      isAr
        ? 'تعذر تصدير بعض الشعارات الخارجية — جرب إزالة الشعارات الخارجية أو اختيار شعار محلي'
        : `Canvas export blocked: ${err instanceof Error ? err.message : 'CORS'}`
    );
  }
}
