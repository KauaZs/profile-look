import type { ImageAdjustments } from '../types';

/** Box in normalized image coordinates (0..1). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type DetectionMethod = 'face' | 'skin' | 'subject' | 'center';

export interface Detection {
  box: Box;
  method: DetectionMethod;
  imageWidth: number;
  imageHeight: number;
}

export interface AutoFrameResult {
  adjustments: ImageAdjustments;
  detection: Detection;
}

const MAX_ZOOM = 4;
// Analysis resolution: short side ~200px, long side capped at 400px.
const ANALYSIS_MIN_SIDE = 200;
const ANALYSIS_MAX_SIDE = 400;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

// ---------------------------------------------------------------------------
// 1. Native face detection (Chromium Shape Detection API, when available)
// ---------------------------------------------------------------------------

interface NativeFace {
  boundingBox: DOMRectReadOnly;
}

async function detectNativeFace(img: HTMLImageElement): Promise<Box | null> {
  const FaceDetectorCtor = (globalThis as unknown as {
    FaceDetector?: new (opts: { fastMode: boolean; maxDetectedFaces: number }) => {
      detect: (src: CanvasImageSource) => Promise<NativeFace[]>;
    };
  }).FaceDetector;
  if (!FaceDetectorCtor) return null;
  try {
    const faces = await new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 5 }).detect(img);
    if (!faces.length) return null;
    const { x, y, width, height } = faces.reduce((a, b) =>
      a.boundingBox.width * a.boundingBox.height >= b.boundingBox.width * b.boundingBox.height ? a : b,
    ).boundingBox;
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    // The detector returns a tight face box: grow it to include hair and chin.
    return expandFaceToHead({ x: x / W, y: y / H, w: width / W, h: height / H });
  } catch {
    return null;
  }
}

function expandFaceToHead(face: Box): Box {
  const top = face.y - face.h * 0.38;
  const bottom = face.y + face.h * 1.08;
  const left = face.x - face.w * 0.14;
  const right = face.x + face.w * 1.14;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

// ---------------------------------------------------------------------------
// 2. Pixel analysis fallbacks
// ---------------------------------------------------------------------------

function readPixels(img: HTMLImageElement) {
  const short = Math.min(img.naturalWidth, img.naturalHeight);
  const long = Math.max(img.naturalWidth, img.naturalHeight);
  const scale = Math.min(1, ANALYSIS_MIN_SIDE / short, ANALYSIS_MAX_SIDE / long);
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  try {
    return { data: ctx.getImageData(0, 0, w, h).data, w, h };
  } catch {
    // Tainted canvas (cross-origin image without CORS headers).
    return null;
  }
}

function isSkin(r: number, g: number, b: number) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  // Hue (r is the max channel here): skin of any tone sits around 5–30°,
  // blond / light-brown hair and wood are more yellow (35°+).
  const hue = (60 * (g - b)) / Math.max(1, r - Math.min(g, b));
  return (
    hue > -8 && hue < 31 &&
    y > 45 &&
    cb >= 77 && cb <= 127 &&
    cr >= 135 && cr <= 173 &&
    r > 80 && g > 35 && b > 20 &&
    r > g && r > b &&
    r - g > 12 &&
    // Skin is noticeably warmer than beige walls / paper.
    r - b > 38
  );
}

/**
 * 3x3 closing (fills holes such as eyes, mouth and glare) followed by an
 * opening (drops 1–2px lines such as edges and reflections).
 */
function cleanMask(mask: Uint8Array, w: number, h: number) {
  const pass = (src: Uint8Array, wantAll: boolean) => {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let all = true;
        let any = false;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            const v = nx >= 0 && ny >= 0 && nx < w && ny < h ? src[ny * w + nx] : 0;
            if (v) any = true;
            else all = false;
          }
        }
        out[y * w + x] = (wantAll ? all : any) ? 1 : 0;
      }
    }
    return out;
  };
  const closed = pass(pass(mask, false), true);
  mask.set(pass(pass(closed, true), false));
}

/** Finds the most face-like skin-coloured blob and estimates the head box. */
function detectSkinHead(px: { data: Uint8ClampedArray; w: number; h: number }): Box | null {
  const { data, w, h } = px;
  const n = w * h;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (isSkin(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])) mask[i] = 1;
  }

  cleanMask(mask, w, h);

  // Connected components (4-neighbour flood fill).
  const label = new Int32Array(n);
  const queue = new Int32Array(n);
  const candidates: { score: number; pixels: number[] }[] = [];
  let next = 1;
  for (let start = 0; start < n; start++) {
    if (!mask[start] || label[start]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    label[start] = next;
    const pixels: number[] = [];
    while (head < tail) {
      const p = queue[head++];
      pixels.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      const neighbours = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of neighbours) {
        if (q >= 0 && mask[q] && !label[q]) {
          label[q] = next;
          queue[tail++] = q;
        }
      }
    }
    next++;

    const area = pixels.length / n;
    if (area < 0.004 || pixels.length < 60) continue;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    for (const p of pixels) {
      const x = p % w;
      const y = (p / w) | 0;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    // Faces are solid blobs; outlines and reflections are thin and sparse.
    const fill = pixels.length / ((maxX - minX + 1) * (maxY - minY + 1));
    if (fill < 0.22) continue;
    // Profile photos almost never have the face in the bottom third.
    if (minY > h * 0.62) continue;
    const cx = sx / pixels.length / w;
    const cy = sy / pixels.length / h;
    // Prefer big, solid blobs near the horizontal centre and in the upper part of the photo.
    const score = Math.sqrt(area) * Math.sqrt(fill) * (1.15 - Math.abs(cx - 0.5)) * (1.2 - cy * 0.6);
    candidates.push({ score, pixels });
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const candidate of candidates.slice(0, 4)) {
    const head = headFromBlob(candidate.pixels, w, h);
    if (head) return head;
  }
  return null;
}

/** Estimates the head box from a skin blob, ignoring neck / shoulders below the face. */
function headFromBlob(pixels: number[], w: number, h: number): Box | null {

  // Row-wise extents of the blob, top to bottom.
  const rows = new Map<number, { min: number; max: number; sum: number; count: number }>();
  let top = h;
  for (const p of pixels) {
    const x = p % w;
    const y = (p / w) | 0;
    top = Math.min(top, y);
    const r = rows.get(y) ?? { min: x, max: x, sum: 0, count: 0 };
    r.min = Math.min(r.min, x);
    r.max = Math.max(r.max, x);
    r.sum += x;
    r.count++;
    rows.set(y, r);
  }

  // Walk down from the top; the face is roughly 1.35x taller than wide, so stop
  // there to avoid swallowing the neck, shoulders or arms.
  let faceW = 0;
  let stableRows = 0;
  let sumX = 0;
  let count = 0;
  let bottom = top;
  for (let y = top; y < h; y++) {
    const r = rows.get(y);
    if (!r) {
      if (y - bottom > 2) break;
      continue;
    }
    // Ignore rows that suddenly get much wider (shoulders).
    const rowW = r.max - r.min + 1;
    if (faceW > 0 && rowW > faceW * 1.8 && y - top > faceW * 0.9) break;
    // The forehead tapers, so only trust the width once it stops growing.
    if (rowW > faceW) {
      faceW = rowW;
      stableRows = 0;
    } else {
      stableRows++;
    }
    sumX += r.sum;
    count += r.count;
    bottom = y;
    if (y - top + 1 >= faceW * 1.35 && stableRows >= 3) break;
  }
  if (count < 12 || faceW < 4) return null;

  const faceH = bottom - top + 1;
  const cx = sumX / count / w;
  const fw = Math.min(faceW, faceH * 1.1) / w;
  const face: Box = { x: cx - fw / 2, y: top / h, w: fw, h: faceH / h };
  return expandFaceToHead(face);
}

/** Generic subject detection: colour distance from the background + edges, with a centre prior. */
function detectSubject(px: { data: Uint8ClampedArray; w: number; h: number }): Box {
  const { data, w, h } = px;
  const lum = new Float32Array(w * h);
  let br = 0;
  let bg = 0;
  let bb = 0;
  let bc = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      lum[y * w + x] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const border = Math.min(x, y, w - 1 - x, h - 1 - y) < Math.max(2, Math.round(Math.min(w, h) * 0.06));
      if (border) {
        br += data[i];
        bg += data[i + 1];
        bb += data[i + 2];
        bc++;
      }
    }
  }
  br /= bc;
  bg /= bc;
  bb /= bc;

  let total = 0;
  let mx = 0;
  let my = 0;
  const weights = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const i = p * 4;
      const dist = Math.hypot(data[i] - br, data[i + 1] - bg, data[i + 2] - bb) / 441;
      const grad = (Math.abs(lum[p + 1] - lum[p - 1]) + Math.abs(lum[p + w] - lum[p - w])) / 510;
      const nx = x / w - 0.5;
      const ny = y / h - 0.45;
      const prior = Math.exp(-(nx * nx + ny * ny) / 0.18);
      const wgt = (dist * 0.75 + grad * 0.6) ** 2 * prior;
      weights[p] = wgt;
      total += wgt;
      mx += wgt * x;
      my += wgt * y;
    }
  }
  if (total <= 0) return { x: 0.15, y: 0.15, w: 0.7, h: 0.7 };
  mx /= total;
  my /= total;
  let vx = 0;
  let vy = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const wgt = weights[y * w + x];
      vx += wgt * (x - mx) ** 2;
      vy += wgt * (y - my) ** 2;
    }
  }
  const sx = Math.sqrt(vx / total) * 1.7;
  const sy = Math.sqrt(vy / total) * 1.7;
  return { x: (mx - sx) / w, y: (my - sy) / h, w: (2 * sx) / w, h: (2 * sy) / h };
}

// ---------------------------------------------------------------------------
// 3. Turn a box into adjustments
// ---------------------------------------------------------------------------

/**
 * Computes zoom/offset so `box` sits nicely inside the circular avatar.
 * Uses the same model as AvatarRenderer: the image is drawn with
 * object-fit: contain inside a square of side S, then scaled by `zoom` and
 * translated by (x%, y%) of S.
 */
export function framingForBox(
  detection: Detection,
  base: ImageAdjustments,
): ImageAdjustments {
  const { box, method, imageWidth, imageHeight } = detection;
  const landscape = imageWidth >= imageHeight;
  const dw = landscape ? 1 : imageWidth / imageHeight;
  const dh = landscape ? imageHeight / imageWidth : 1;

  // Clip the box to the image.
  const x0 = clamp(box.x, 0, 1);
  const y0 = clamp(box.y, 0, 1);
  const x1 = clamp(box.x + box.w, 0, 1);
  const y1 = clamp(box.y + box.h, 0, 1);
  const bw = Math.max(0.02, x1 - x0) * dw;
  const bh = Math.max(0.02, y1 - y0) * dh;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  const isHead = method === 'face' || method === 'skin';
  // Heads: fill ~60% of the circle height, sitting a little above centre so
  // the chin and some shoulders stay visible. Other subjects: fit with margin.
  const target = isHead ? Math.min(0.6 / bh, 0.76 / bw) : 0.86 / Math.max(bw, bh);
  const targetY = isHead ? -0.03 : 0;

  // Never leave empty bands around the photo.
  const coverZoom = 1 / Math.min(dw, dh);
  const zoom = clamp(target, coverZoom, MAX_ZOOM);

  const maxX = Math.max(0, (zoom * dw) / 2 - 0.5);
  const maxY = Math.max(0, (zoom * dh) / 2 - 0.5);
  const x = clamp(-zoom * (cx - 0.5) * dw, -maxX, maxX);
  const y = clamp(targetY - zoom * (cy - 0.5) * dh, -maxY, maxY);

  return {
    ...base,
    zoom: Math.round(zoom * 100) / 100,
    x: Math.round(x * 1000) / 10,
    y: Math.round(y * 1000) / 10,
    rotation: 0,
    flipHorizontal: base.flipHorizontal,
  };
}

export async function detect(imageSrc: string): Promise<Detection> {
  const img = await loadImage(imageSrc);
  const imageWidth = img.naturalWidth;
  const imageHeight = img.naturalHeight;

  const native = await detectNativeFace(img);
  if (native) return { box: native, method: 'face', imageWidth, imageHeight };

  const px = readPixels(img);
  if (!px) return { box: { x: 0.15, y: 0.1, w: 0.7, h: 0.7 }, method: 'center', imageWidth, imageHeight };

  const skin = detectSkinHead(px);
  if (skin) return { box: skin, method: 'skin', imageWidth, imageHeight };

  return { box: detectSubject(px), method: 'subject', imageWidth, imageHeight };
}

export async function autoFrame(imageSrc: string, base: ImageAdjustments): Promise<AutoFrameResult> {
  const detection = await detect(imageSrc);
  return { detection, adjustments: framingForBox(detection, base) };
}

export const DETECTION_LABEL: Record<DetectionMethod, string> = {
  face: 'Rosto detectado',
  skin: 'Rosto detectado',
  subject: 'Assunto principal detectado',
  center: 'Centralizado',
};
