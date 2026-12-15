/**
 * Client-side canvas utilities for cropping Gemini-detected logo bounding boxes,
 * removing outer white/solid/checkerboard backgrounds via border-sampled flood-fill
 * with anti-aliased halo feathering and tight bounding-box auto-trimming.
 */

export function resolveCorsSafeImageSrc(src: string): string {
  const trimmed = (src || '').trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return `/api/proxy-image?url=${encodeURIComponent(trimmed)}`;
  }
  return trimmed;
}

export async function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  const safeSrc = resolveCorsSafeImageSrc(src);
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!safeSrc.startsWith('data:') && !safeSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = safeSrc;
  });
}

export async function imageSrcToBase64(
  src: string,
  maxDim = 900
): Promise<{ dataUrl: string; mimeType: string; base64: string } | null> {
  try {
    if (src.startsWith('data:image/') && !src.startsWith('data:image/svg+xml')) {
      const m = src.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (m) return { dataUrl: src, mimeType: m[1], base64: m[2] };
    }
    const img = await loadHtmlImage(src);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;
    const scale = Math.min(1, maxDim / iw, maxDim / ih);
    const w = Math.max(1, Math.round(iw * scale));
    const h = Math.max(1, Math.round(ih * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/png');
    return {
      dataUrl,
      mimeType: 'image/png',
      base64: dataUrl.split(',')[1] || '',
    };
  } catch {
    return null;
  }
}

interface RgbSample {
  r: number;
  g: number;
  b: number;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function detectBorderPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number
): RgbSample[] {
  const borderPixels: RgbSample[] = [];
  const stepX = Math.max(1, Math.floor(width / 28));
  const stepY = Math.max(1, Math.floor(height / 28));

  const pushIfOpaque = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] >= 180) {
      borderPixels.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  };

  for (let x = 0; x < width; x += stepX) {
    pushIfOpaque(x, 0);
    pushIfOpaque(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    pushIfOpaque(0, y);
    pushIfOpaque(width - 1, y);
  }

  if (borderPixels.length === 0) return [{ r: 255, g: 255, b: 255 }];

  // Cluster border pixels (supports solid, 2-tone checkerboard, and camera lighting gradients)
  const clusters: { sumR: number; sumG: number; sumB: number; count: number }[] = [];
  for (const p of borderPixels) {
    let matched = false;
    for (const c of clusters) {
      const cr = c.sumR / c.count;
      const cg = c.sumG / c.count;
      const cb = c.sumB / c.count;
      if (colorDist(p.r, p.g, p.b, cr, cg, cb) <= 28) {
        c.sumR += p.r;
        c.sumG += p.g;
        c.sumB += p.b;
        c.count += 1;
        matched = true;
        break;
      }
    }
    if (!matched && clusters.length < 10) {
      clusters.push({ sumR: p.r, sumG: p.g, sumB: p.b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  const palette: RgbSample[] = [];
  for (const c of clusters) {
    if (c.count >= Math.max(2, borderPixels.length * 0.06)) {
      palette.push({
        r: Math.round(c.sumR / c.count),
        g: Math.round(c.sumG / c.count),
        b: Math.round(c.sumB / c.count),
      });
    }
    if (palette.length >= 6) break;
  }

  return palette.length > 0 ? palette : [{ r: 255, g: 255, b: 255 }];
}

function applyEdgeFloodTransparency(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  threshold = 232
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  // Map threshold (170..252) to color-distance tolerance (~115 down to ~18)
  const clamped = Math.max(170, Math.min(252, threshold));
  const distTolerance = Math.round((256 - clamped) * 1.45 + 16);
  const palette = detectBorderPalette(data, width, height);

  const minBgDistance = (idx4: number): { dist: number; nearest: RgbSample } => {
    const r = data[idx4];
    const g = data[idx4 + 1];
    const b = data[idx4 + 2];
    let best = 999;
    let nearest = palette[0];
    for (const bg of palette) {
      const d = colorDist(r, g, b, bg.r, bg.g, bg.b);
      if (d < best) {
        best = d;
        nearest = bg;
      }
    }
    // Also treat near-white neutral pixels within threshold as white bg
    if (r >= clamped && g >= clamped && b >= clamped && Math.max(r, g, b) - Math.min(r, g, b) < 34) {
      const wd = colorDist(r, g, b, 255, 255, 255);
      if (wd < best) {
        best = Math.min(best, distTolerance * 0.8);
      }
    }
    return { dist: best, nearest };
  };

  const isBackgroundLike = (idx4: number) => {
    const a = data[idx4 + 3];
    if (a < 18) return true;
    return minBgDistance(idx4).dist <= distTolerance;
  };

  const isSmoothGradientNeighbor = (parentIdx4: number, childIdx4: number) => {
    const a = data[childIdx4 + 3];
    if (a < 18) return true;
    const { dist } = minBgDistance(childIdx4);
    if (dist <= distTolerance) return true;
    if (dist > distTolerance * 1.35) return false;
    const step = colorDist(
      data[parentIdx4],
      data[parentIdx4 + 1],
      data[parentIdx4 + 2],
      data[childIdx4],
      data[childIdx4 + 1],
      data[childIdx4 + 2]
    );
    return step <= 14;
  };

  const enqueue = (p: number, parentP?: number) => {
    if (p < 0 || p >= total || visited[p]) return;
    const ok =
      parentP !== undefined
        ? isSmoothGradientNeighbor(parentP * 4, p * 4)
        : isBackgroundLike(p * 4);
    if (!ok) return;
    visited[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    enqueue(y * width);
    enqueue(y * width + (width - 1));
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) enqueue(p - 1, p);
    if (x + 1 < width) enqueue(p + 1, p);
    if (y > 0) enqueue(p - width, p);
    if (y + 1 < height) enqueue(p + width, p);
  }

  // Soft anti-aliased fringe feathering + color decontamination on immediate boundary pixels
  const featherMax = distTolerance * 1.95;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (visited[p]) continue;
      const hasTransparentNeighbor =
        visited[p - 1] ||
        visited[p + 1] ||
        visited[p - width] ||
        visited[p + width] ||
        visited[p - width - 1] ||
        visited[p - width + 1] ||
        visited[p + width - 1] ||
        visited[p + width + 1];

      if (!hasTransparentNeighbor) continue;
      const idx4 = p * 4;
      if (data[idx4 + 3] < 20) continue;
      const { dist, nearest } = minBgDistance(idx4);
      if (dist < featherMax) {
        const alphaRatio = Math.max(0.15, Math.min(1, (dist - distTolerance * 0.75) / (featherMax - distTolerance * 0.75)));
        data[idx4 + 3] = Math.round(data[idx4 + 3] * alphaRatio);
        // Subtle color decontamination away from background tint
        if (alphaRatio < 0.92 && alphaRatio > 0.25) {
          data[idx4] = Math.max(0, Math.min(255, Math.round((data[idx4] - nearest.r * (1 - alphaRatio)) / alphaRatio)));
          data[idx4 + 1] = Math.max(0, Math.min(255, Math.round((data[idx4 + 1] - nearest.g * (1 - alphaRatio)) / alphaRatio)));
          data[idx4 + 2] = Math.max(0, Math.min(255, Math.round((data[idx4 + 2] - nearest.b * (1 - alphaRatio)) / alphaRatio)));
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Compute tight non-transparent bounding box for clean auto-centering
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;
  return { minX, minY, maxX, maxY };
}

export async function cropAndCleanLogoFromImage(
  imgSrc: string,
  box2d?: [number, number, number, number],
  whiteThreshold = 230,
  outputSize = 128
): Promise<string> {
  const img = await loadHtmlImage(imgSrc);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (box2d && box2d.length === 4) {
    const [ymin, xmin, ymax, xmax] = box2d;
    const spanX = Math.max(10, xmax - xmin);
    const spanY = Math.max(10, ymax - ymin);
    const padX = Math.max(2, (spanX / 1000) * iw * 0.04);
    const padY = Math.max(2, (spanY / 1000) * ih * 0.04);
    sx = Math.max(0, Math.floor((xmin / 1000) * iw - padX));
    sy = Math.max(0, Math.floor((ymin / 1000) * ih - padY));
    const ex = Math.min(iw, Math.ceil((xmax / 1000) * iw + padX));
    const ey = Math.min(ih, Math.ceil((ymax / 1000) * ih + padY));
    sw = Math.max(8, ex - sx);
    sh = Math.max(8, ey - sy);
  }

  // Work at higher resolution for clean edge flood-fill & anti-aliased downscaling
  const workSize = Math.max(256, Math.min(480, Math.max(sw, sh)));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workSize;
  workCanvas.height = workSize;
  const wctx = workCanvas.getContext('2d');
  if (!wctx) return imgSrc;

  wctx.clearRect(0, 0, workSize, workSize);
  const scale = Math.min((workSize - 16) / sw, (workSize - 16) / sh);
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));
  const dx = Math.round((workSize - dw) / 2);
  const dy = Math.round((workSize - dh) / 2);

  wctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

  let trimBox: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  try {
    trimBox = applyEdgeFloodTransparency(wctx, workSize, workSize, whiteThreshold);
  } catch {
    return imgSrc;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const octx = outCanvas.getContext('2d');
  if (!octx) return workCanvas.toDataURL('image/png');

  octx.clearRect(0, 0, outputSize, outputSize);
  if (trimBox) {
    const tw = trimBox.maxX - trimBox.minX + 1;
    const th = trimBox.maxY - trimBox.minY + 1;
    const outPad = Math.max(4, Math.round(outputSize * 0.05));
    const fitScale = Math.min((outputSize - outPad * 2) / tw, (outputSize - outPad * 2) / th);
    const rw = Math.max(1, Math.round(tw * fitScale));
    const rh = Math.max(1, Math.round(th * fitScale));
    const rx = Math.round((outputSize - rw) / 2);
    const ry = Math.round((outputSize - rh) / 2);
    octx.drawImage(workCanvas, trimBox.minX, trimBox.minY, tw, th, rx, ry, rw, rh);
  } else {
    octx.drawImage(workCanvas, 0, 0, outputSize, outputSize);
  }

  const pngUrl = outCanvas.toDataURL('image/png');
  try {
    const webpUrl = outCanvas.toDataURL('image/webp', 0.86);
    if (webpUrl.startsWith('data:image/webp') && webpUrl.length < pngUrl.length) {
      return webpUrl;
    }
  } catch {
    // Fallback to PNG
  }
  return pngUrl;
}

export async function fileToResizedBase64(
  file: File,
  maxDim = 1400
): Promise<{ dataUrl: string; mimeType: string; base64: string }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image file'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawDataUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  if (iw <= maxDim && ih <= maxDim) {
    const mimeType = file.type || 'image/jpeg';
    const base64 = rawDataUrl.split(',')[1] || '';
    return { dataUrl: rawDataUrl, mimeType, base64 };
  }

  const scale = Math.min(maxDim / iw, maxDim / ih);
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { dataUrl: rawDataUrl, mimeType: file.type || 'image/jpeg', base64: rawDataUrl.split(',')[1] || '' };
  }
  ctx.drawImage(img, 0, 0, w, h);
  const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const resizedUrl = canvas.toDataURL(outMime, 0.88);
  return {
    dataUrl: resizedUrl,
    mimeType: outMime,
    base64: resizedUrl.split(',')[1] || '',
  };
}

export async function compressAvatarToDataUrl(
  file: File,
  maxChars = 16000
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read avatar file'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawDataUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const cropSide = Math.min(iw, ih);
  const sx = Math.floor((iw - cropSide) / 2);
  const sy = Math.floor((ih - cropSide) / 2);

  const sizes = [128, 96, 72, 56, 40];
  const qualities = [0.8, 0.65, 0.5, 0.38];
  const mimes: ('image/webp' | 'image/jpeg')[] = ['image/webp', 'image/jpeg'];

  for (const size of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);

    for (const mime of mimes) {
      for (const q of qualities) {
        const candidate = canvas.toDataURL(mime, q);
        if (candidate.length <= maxChars) {
          return candidate;
        }
      }
    }
  }

  // Final compact fallback guaranteed within budget
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 36;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, 36, 36);
  return canvas.toDataURL('image/jpeg', 0.45);
}

/**
 * Compresses and resizes a photo (news cover or wide ad banner) while preserving
 * its natural aspect ratio so it fits safely inside Firestore's 1MB document limit.
 */
export async function compressPhotoToDataUrl(
  file: File,
  maxWidth = 1080,
  maxHeight = 720,
  maxChars = 135000
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image file'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawDataUrl);
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;

  const scales = [1, 0.78, 0.6, 0.45];
  const qualities = [0.84, 0.7, 0.56, 0.42];
  const mimes: ('image/webp' | 'image/jpeg')[] = ['image/webp', 'image/jpeg'];

  for (const mult of scales) {
    const baseScale = Math.min(1, maxWidth / iw, maxHeight / ih) * mult;
    const w = Math.max(120, Math.round(iw * baseScale));
    const h = Math.max(80, Math.round(ih * baseScale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, 0, 0, w, h);

    for (const mime of mimes) {
      for (const q of qualities) {
        const candidate = canvas.toDataURL(mime, q);
        if (candidate.length <= maxChars) {
          return candidate;
        }
      }
    }
  }

  const fallbackScale = Math.min(1, 480 / iw, 320 / ih);
  const fw = Math.max(120, Math.round(iw * fallbackScale));
  const fh = Math.max(80, Math.round(ih * fallbackScale));
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, fw, fh);
  return canvas.toDataURL('image/jpeg', 0.42);
}

export async function processLogoDataUrlWithOptions(
  src: string,
  options?: {
    autoRemoveBg?: boolean;
    threshold?: number;
    outputSize?: number;
  }
): Promise<string> {
  const autoRemoveBg = options?.autoRemoveBg ?? true;
  const threshold = options?.threshold ?? 228;
  const outputSize = options?.outputSize ?? 192;

  if (!src) return src;
  if (src.startsWith('data:image/svg+xml')) return src;

  if (!autoRemoveBg) {
    const img = await loadHtmlImage(src);
    const iw = img.naturalWidth || img.width || outputSize;
    const ih = img.naturalHeight || img.height || outputSize;
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return src;
    ctx.clearRect(0, 0, outputSize, outputSize);
    const pad = Math.max(4, Math.round(outputSize * 0.04));
    const scale = Math.min((outputSize - pad * 2) / iw, (outputSize - pad * 2) / ih);
    const dw = Math.max(1, Math.round(iw * scale));
    const dh = Math.max(1, Math.round(ih * scale));
    const dx = Math.round((outputSize - dw) / 2);
    const dy = Math.round((outputSize - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);
    const pngUrl = canvas.toDataURL('image/png');
    try {
      const webpUrl = canvas.toDataURL('image/webp', 0.88);
      if (webpUrl.startsWith('data:image/webp') && webpUrl.length < pngUrl.length) {
        return webpUrl;
      }
    } catch {
      // Fallback to PNG
    }
    return pngUrl;
  }

  // If image already has transparent corners, keep transparency untouched while trimming neatly
  try {
    const img = await loadHtmlImage(src);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const probe = document.createElement('canvas');
    probe.width = Math.min(iw, 64);
    probe.height = Math.min(ih, 64);
    const pctx = probe.getContext('2d');
    if (pctx && iw > 0 && ih > 0) {
      pctx.drawImage(img, 0, 0, probe.width, probe.height);
      const corners = [
        pctx.getImageData(0, 0, 1, 1).data[3],
        pctx.getImageData(probe.width - 1, 0, 1, 1).data[3],
        pctx.getImageData(0, probe.height - 1, 1, 1).data[3],
        pctx.getImageData(probe.width - 1, probe.height - 1, 1, 1).data[3],
      ];
      if (corners.filter((a) => a < 48).length >= 3) {
        return await cropAndCleanLogoFromImage(src, undefined, 252, outputSize);
      }
    }
  } catch {
    // Fallback to normal border cleaning
  }

  return await cropAndCleanLogoFromImage(src, undefined, threshold, outputSize);
}

export async function processLogoFileWithOptions(
  file: File,
  options?: {
    autoRemoveBg?: boolean;
    threshold?: number;
    outputSize?: number;
  }
): Promise<{ processedDataUrl: string; originalDataUrl: string }> {
  if (file.type === 'image/svg+xml') {
    const rawSvgUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read SVG'));
      };
      reader.onerror = () => reject(new Error('SVG read error'));
      reader.readAsDataURL(file);
    });
    if (rawSvgUrl.length <= 45000) {
      return { processedDataUrl: rawSvgUrl, originalDataUrl: rawSvgUrl };
    }
  }

  const { dataUrl } = await fileToResizedBase64(file, 960);
  const processedDataUrl = await processLogoDataUrlWithOptions(dataUrl, options);
  return { processedDataUrl, originalDataUrl: dataUrl };
}

/**
 * Processes an uploaded competition/section logo cleanly:
 * preserves existing transparent PNG/SVG/WebP emblems at high sharpness (224px)
 * or optionally strips solid white/checkerboard borders for JPG badges.
 */
export async function processCompetitionLogoUpload(
  file: File,
  cleanSolidBackground = true,
  threshold = 230
): Promise<string> {
  const { processedDataUrl } = await processLogoFileWithOptions(file, {
    autoRemoveBg: cleanSolidBackground,
    threshold,
    outputSize: 224,
  });
  return processedDataUrl;
}

export interface ManualImageEditOptions {
  removeBg?: boolean;
  threshold?: number;
  autoTrim?: boolean;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
  rotateDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  sharpen?: number;
  paddingPct?: number;
  frameShape?: 'none' | 'rounded' | 'circle';
  backdropColor?: 'transparent' | '#FFFFFF' | '#04140D';
  outputSize?: number;
  exportFormat?: 'auto' | 'png';
}

function applyColorAndSharpenInPlace(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: { brightness: number; contrast: number; saturation: number; sharpen: number }
) {
  const { brightness, contrast, saturation, sharpen } = opts;
  const hasColorShift = brightness !== 100 || contrast !== 100 || saturation !== 100;
  if (!hasColorShift && sharpen <= 0) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  if (hasColorShift) {
    const bFactor = brightness / 100;
    const cFactor = contrast / 100;
    const sFactor = saturation / 100;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      let r = data[i] * bFactor;
      let g = data[i + 1] * bFactor;
      let b = data[i + 2] * bFactor;

      r = (r - 128) * cFactor + 128;
      g = (g - 128) * cFactor + 128;
      b = (b - 128) * cFactor + 128;

      if (sFactor !== 1) {
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = lum + (r - lum) * sFactor;
        g = lum + (g - lum) * sFactor;
        b = lum + (b - lum) * sFactor;
      }

      data[i] = Math.max(0, Math.min(255, Math.round(r)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  if (sharpen > 0) {
    const amount = Math.min(1, sharpen / 100) * 0.75;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        if (copy[idx + 3] < 20) continue;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const neighbors =
            (copy[((y - 1) * width + x) * 4 + c] +
              copy[((y + 1) * width + x) * 4 + c] +
              copy[(y * width + (x - 1)) * 4 + c] +
              copy[(y * width + (x + 1)) * 4 + c]) *
            0.25;
          const sharpened = center + (center - neighbors) * amount * 2.2;
          data[idx + c] = Math.max(0, Math.min(255, Math.round(sharpened)));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Full manual studio pipeline for logos, crests, badges, and downloadable square/circular assets.
 */
export async function applyManualImageTransform(
  src: string,
  options: ManualImageEditOptions = {}
): Promise<string> {
  if (!src) return src;
  const outputSize = Math.max(128, Math.min(1024, options.outputSize ?? 320));
  const removeBg = options.removeBg ?? false;
  const threshold = options.threshold ?? 228;
  const autoTrim = options.autoTrim ?? removeBg;
  const zoom = Math.max(0.4, Math.min(2.8, options.zoom ?? 1));
  const offsetX = Math.max(-100, Math.min(100, options.offsetX ?? 0));
  const offsetY = Math.max(-100, Math.min(100, options.offsetY ?? 0));
  const rotateDeg = options.rotateDeg ?? 0;
  const flipH = Boolean(options.flipH);
  const flipV = Boolean(options.flipV);
  const brightness = Math.max(40, Math.min(160, options.brightness ?? 100));
  const contrast = Math.max(40, Math.min(160, options.contrast ?? 100));
  const saturation = Math.max(0, Math.min(200, options.saturation ?? 100));
  const sharpen = Math.max(0, Math.min(100, options.sharpen ?? 0));
  const paddingPct = Math.max(0, Math.min(24, options.paddingPct ?? 5));
  const frameShape = options.frameShape ?? 'none';
  const backdropColor = options.backdropColor ?? 'transparent';

  const img = await loadHtmlImage(src);
  const iw = img.naturalWidth || img.width || outputSize;
  const ih = img.naturalHeight || img.height || outputSize;

  // Stage 1: Prepare cleaned/trimmed working canvas
  const workDim = Math.max(320, Math.min(640, Math.max(iw, ih, outputSize)));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workDim;
  workCanvas.height = workDim;
  const wctx = workCanvas.getContext('2d');
  if (!wctx) return src;

  const baseScale = Math.min((workDim - 12) / iw, (workDim - 12) / ih);
  const dw = Math.max(1, Math.round(iw * baseScale));
  const dh = Math.max(1, Math.round(ih * baseScale));
  wctx.drawImage(
    img,
    Math.round((workDim - dw) / 2),
    Math.round((workDim - dh) / 2),
    dw,
    dh
  );

  let trimBox: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  if (removeBg) {
    try {
      trimBox = applyEdgeFloodTransparency(wctx, workDim, workDim, threshold);
    } catch {
      trimBox = null;
    }
  } else if (autoTrim) {
    try {
      const idata = wctx.getImageData(0, 0, workDim, workDim).data;
      let minX = workDim;
      let minY = workDim;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < workDim; y++) {
        for (let x = 0; x < workDim; x++) {
          if (idata[(y * workDim + x) * 4 + 3] > 16) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        trimBox = { minX, minY, maxX, maxY };
      }
    } catch {
      trimBox = null;
    }
  }

  // Stage 2: Render transformed asset at outputSize
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const octx = outCanvas.getContext('2d');
  if (!octx) return src;

  octx.clearRect(0, 0, outputSize, outputSize);
  octx.save();

  if (frameShape === 'circle') {
    octx.beginPath();
    octx.arc(outputSize / 2, outputSize / 2, outputSize / 2, 0, Math.PI * 2);
    octx.clip();
  } else if (frameShape === 'rounded') {
    const r = Math.round(outputSize * 0.16);
    octx.beginPath();
    octx.roundRect(0, 0, outputSize, outputSize, r);
    octx.clip();
  }

  if (backdropColor !== 'transparent') {
    octx.fillStyle = backdropColor;
    octx.fillRect(0, 0, outputSize, outputSize);
  }

  const sx = trimBox ? trimBox.minX : Math.round((workDim - dw) / 2);
  const sy = trimBox ? trimBox.minY : Math.round((workDim - dh) / 2);
  const sw = trimBox ? trimBox.maxX - trimBox.minX + 1 : dw;
  const sh = trimBox ? trimBox.maxY - trimBox.minY + 1 : dh;

  const padPx = (paddingPct / 100) * outputSize;
  const avail = Math.max(16, outputSize - padPx * 2);
  const fitScale = Math.min(avail / sw, avail / sh) * zoom;
  const rw = sw * fitScale;
  const rh = sh * fitScale;

  const shiftX = (offsetX / 100) * (outputSize * 0.45);
  const shiftY = (offsetY / 100) * (outputSize * 0.45);

  octx.translate(outputSize / 2 + shiftX, outputSize / 2 + shiftY);
  if (rotateDeg !== 0) {
    octx.rotate((rotateDeg * Math.PI) / 180);
  }
  octx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  octx.drawImage(workCanvas, sx, sy, sw, sh, -rw / 2, -rh / 2, rw, rh);
  octx.restore();

  // Stage 3: Color & Sharpness pass
  try {
    applyColorAndSharpenInPlace(octx, outputSize, outputSize, {
      brightness,
      contrast,
      saturation,
      sharpen,
    });
  } catch {
    // Ignore pixel filter errors on tainted canvases
  }

  const pngUrl = outCanvas.toDataURL('image/png');
  if (options.exportFormat === 'png') {
    return pngUrl;
  }
  try {
    const webpUrl = outCanvas.toDataURL('image/webp', 0.9);
    if (webpUrl.startsWith('data:image/webp') && webpUrl.length < pngUrl.length) {
      return webpUrl;
    }
  } catch {
    // Fallback to PNG
  }
  return pngUrl;
}

/**
 * Bakes a 3:1 edited banner (crop, zoom, fitMode, brightness, contrast, saturation)
 * into a downloadable crisp 1500x500 PNG/WebP data URL.
 */
export async function renderBannerCropDataUrl(
  src: string,
  opts: {
    cropX?: number;
    cropY?: number;
    cropZoom?: number;
    fitMode?: 'cover' | 'contain';
    brightness?: number;
    contrast?: number;
    saturation?: number;
    width?: number;
    height?: number;
  } = {}
): Promise<string> {
  const width = opts.width ?? 1500;
  const height = opts.height ?? 500;
  const img = await loadHtmlImage(src);
  const iw = img.naturalWidth || img.width || width;
  const ih = img.naturalHeight || img.height || height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src;

  const isContain = opts.fitMode !== 'cover';
  ctx.fillStyle = isContain ? '#041A11' : '#0F172A';
  ctx.fillRect(0, 0, width, height);

  const cropX = (opts.cropX ?? 50) / 100;
  const cropY = (opts.cropY ?? 50) / 100;
  const zoom = Math.max(1, opts.cropZoom ?? 1);

  const baseScale = isContain
    ? Math.min(width / iw, height / ih)
    : Math.max(width / iw, height / ih);
  const drawW = iw * baseScale * zoom;
  const drawH = ih * baseScale * zoom;
  const dx = (width - drawW) * cropX;
  const dy = (height - drawH) * cropY;

  ctx.drawImage(img, dx, dy, drawW, drawH);

  try {
    applyColorAndSharpenInPlace(ctx, width, height, {
      brightness: opts.brightness ?? 100,
      contrast: opts.contrast ?? 100,
      saturation: opts.saturation ?? 100,
      sharpen: 0,
    });
  } catch {
    // Ignore CORS pixel errors
  }

  return canvas.toDataURL('image/png');
}
