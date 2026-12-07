import type { ImageAdjustments } from '../types';
import { clamp, containSize, imageToAvatar } from './geometry';
import { detectFaceML, type FaceResult } from './faceDetection';

/** Box in normalized image coordinates (0..1). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type DetectionMethod = 'face' | 'skin' | 'subject' | 'center';

export interface Detection {
  /** Head (or subject) box, normalized. For ML faces it is in the face's upright frame. */
  box: Box;
  method: DetectionMethod;
  imageWidth: number;
  imageHeight: number;
  /** Landmark data when a neural-network face detection succeeded. */
  face?: FaceResult;
}

export interface FramingOptions {
  /** Rotate the photo so the eyes are level (only with landmark detection). */
  straighten?: boolean;
  /** Larger tilts are assumed to be intentional and left alone. Default 12°. */
  maxStraighten?: number;
  /** Keep the current rotation instead of resetting/straightening it. */
  keepRotation?: boolean;
}

// Analysis resolution: short side ~200px, long side capped at 400px.
const ANALYSIS_MIN_SIDE = 200;
const ANALYSIS_MAX_SIDE = 400;

export const loadImage = (src: string) =>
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

const MAX_AUTO_ZOOM = 6;
const MIN_SOURCE_PX = 240;

/**
 * Moves the translation `want` (avatar units) as little as possible so the
 * avatar circle stays fully covered by the (scaled, rotated) photo. Only the
 * circle matters: every network crops the picture to a circle, so the square's
 * corners may show the background colour.
 */
function keepCovered(want: { x: number; y: number }, zoom: number, rotation: number, dw: number, dh: number) {
  const t = (rotation * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  // Avatar centre in the photo's own (unrotated, unscaled) frame.
  const qx = -want.x / zoom;
  const qy = -want.y / zoom;
  let u = qx * cos + qy * sin;
  let v = -qx * sin + qy * cos;
  // The circle (radius 0.5/zoom there) must stay inside the photo rectangle.
  const r = 0.5 / zoom;
  const mu = Math.max(0, dw / 2 - r);
  const mv = Math.max(0, dh / 2 - r);
  u = clamp(u, -mu, mu);
  v = clamp(v, -mv, mv);
  // Back to a translation.
  return { x: -zoom * (u * cos - v * sin), y: -zoom * (u * sin + v * cos) };
}

/** Rotation (degrees) that levels the eyes, or 0 if not needed / unknown. */
export function straightenAngle(detection: Detection, flipHorizontal: boolean, maxAngle = 12) {
  const roll = detection.face?.roll;
  if (roll === undefined || Math.abs(roll) < 1.5 || Math.abs(roll) > maxAngle) return 0;
  // A mirrored photo tilts the other way.
  return Math.round(flipHorizontal ? roll : -roll);
}

/**
 * Computes zoom/offset (and optionally rotation) so the detected head or
 * subject sits nicely inside the circular avatar, using the shared geometry
 * model from ./geometry.
 */
export function framingFor(
  detection: Detection,
  base: ImageAdjustments,
  options: FramingOptions = {},
): ImageAdjustments {
  const { box, method, imageWidth, imageHeight } = detection;
  const { dw, dh } = containSize(imageWidth, imageHeight);
  const rotation = options.keepRotation
    ? base.rotation
    : options.straighten
      ? straightenAngle(detection, base.flipHorizontal, options.maxStraighten ?? 12)
      : 0;

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  // Box size in avatar units at zoom 1 (ML boxes are already upright).
  const bw = Math.max(0.02, Math.min(box.w, 1)) * dw;
  const bh = Math.max(0.02, Math.min(box.h, 1)) * dh;

  const isHead = method === 'face' || method === 'skin';
  // Heads fill ~62% of the circle height and sit slightly above the centre,
  // so the chin and a bit of the shoulders stay visible. Other subjects fit
  // with some margin.
  const target = isHead ? Math.min(0.62 / bh, 0.78 / bw) : 0.86 / Math.max(bw, bh);
  const targetY = isHead ? -0.035 : 0;

  // The photo must cover the circle (at any rotation), and we don't zoom in so
  // far that fewer than ~240 source pixels cover the avatar (it would blur).
  const coverZoom = 1 / Math.min(dw, dh);
  const maxZoom = Math.max(coverZoom, Math.min(MAX_AUTO_ZOOM, Math.max(imageWidth, imageHeight) / MIN_SOURCE_PX));
  const zoom = clamp(target, coverZoom, maxZoom);

  const p = imageToAvatar(cx, cy, { zoom, x: 0, y: 0, rotation, flipHorizontal: base.flipHorizontal }, imageWidth, imageHeight);
  const { x, y } = keepCovered({ x: -p.x, y: targetY - p.y }, zoom, rotation, dw, dh);

  return {
    ...base,
    zoom: Math.round(zoom * 100) / 100,
    x: Math.round(x * 1000) / 10,
    y: Math.round(y * 1000) / 10,
    rotation,
  };
}

/** Runs the detectors from most to least reliable. */
export async function detectInImage(img: HTMLImageElement): Promise<Detection> {
  const imageWidth = img.naturalWidth;
  const imageHeight = img.naturalHeight;

  let mlRan = false;
  try {
    const face = await detectFaceML(img);
    mlRan = true;
    if (face) return { box: face.head, method: 'face', imageWidth, imageHeight, face };
  } catch (err) {
    console.warn('Detecção por IA indisponível, usando método alternativo.', err);
    const native = await detectNativeFace(img);
    if (native) return { box: native, method: 'face', imageWidth, imageHeight };
  }

  const px = readPixels(img);
  if (!px) return { box: { x: 0.15, y: 0.1, w: 0.7, h: 0.7 }, method: 'center', imageWidth, imageHeight };

  // The skin-tone heuristic is only a fallback for when the neural network
  // can't run: if it ran and found no face, trust it (pets, logos, objects).
  if (!mlRan) {
    const skin = detectSkinHead(px);
    if (skin) return { box: skin, method: 'skin', imageWidth, imageHeight };
  }

  return { box: detectSubject(px), method: 'subject', imageWidth, imageHeight };
}

export function detectionLabel(d: Detection) {
  if (d.face && d.face.faceCount > 1) return `${d.face.faceCount} rostos · enquadrado o principal`;
  return DETECTION_LABEL[d.method];
}

export const DETECTION_LABEL: Record<DetectionMethod, string> = {
  face: 'Rosto detectado',
  skin: 'Rosto provável detectado',
  subject: 'Assunto principal detectado',
  center: 'Centralizado',
};
