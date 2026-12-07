import type { AvatarRing, ImageFilters } from '../types';
import { clamp } from './geometry';

export interface ColorAnalysis {
  /** Most representative colours of the photo, most common first. */
  palette: string[];
  /** Colour that blends with the photo's edges (for zoom-out / transparent areas). */
  background: string;
  /** Suggested ring colours: vivid colours present in the photo. */
  accents: [string, string];
  /** "Auto" colour correction for this photo. */
  autoFilters: ImageFilters;
}

const SIZE = 120;

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToHex(h: number, s: number, l: number) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

interface Bucket {
  count: number;
  r: number;
  g: number;
  b: number;
}

function quantize(data: Uint8ClampedArray, filter?: (i: number) => boolean) {
  const buckets = new Map<number, Bucket>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128 || (filter && !filter(i / 4))) continue;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const bk = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bk.count++;
    bk.r += data[i];
    bk.g += data[i + 1];
    bk.b += data[i + 2];
    buckets.set(key, bk);
  }
  return [...buckets.values()]
    .map((bk) => ({ count: bk.count, rgb: [bk.r / bk.count, bk.g / bk.count, bk.b / bk.count] }))
    .sort((a, b) => b.count - a.count);
}

/** Picks distinct colours from the quantized buckets. */
function distinct(colors: { count: number; rgb: number[] }[], n: number, minDist: number) {
  const out: { count: number; rgb: number[] }[] = [];
  for (const c of colors) {
    const near = out.find((o) => dist(o.rgb, c.rgb) < minDist);
    if (near) {
      near.count += c.count;
      continue;
    }
    out.push({ ...c, rgb: [...c.rgb] });
    if (out.length >= n * 3) break;
  }
  return out.sort((a, b) => b.count - a.count).slice(0, n);
}

export function analyzeColors(img: HTMLImageElement): ColorAnalysis | null {
  const scale = Math.min(1, SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return null;
  }

  // Palette
  const all = quantize(data);
  const palette = distinct(all, 6, 48).map((c) => hex(c.rgb[0], c.rgb[1], c.rgb[2]));

  // Background: dominant colour along the edges.
  const edge = Math.max(1, Math.round(Math.min(w, h) * 0.08));
  const border = quantize(data, (p) => {
    const x = p % w;
    const y = (p / w) | 0;
    return x < edge || y < edge || x >= w - edge || y >= h - edge;
  });
  const bg = distinct(border, 1, 40)[0]?.rgb ?? [0, 0, 0];
  const background = hex(bg[0], bg[1], bg[2]);

  // Accents: vivid colours, boosted a little so the ring stands out.
  const vivid = distinct(all, 12, 40)
    .map((c) => ({ ...c, hsl: rgbToHsl(c.rgb[0], c.rgb[1], c.rgb[2]) }))
    .filter((c) => c.hsl.s > 0.25 && c.hsl.l > 0.15 && c.hsl.l < 0.85)
    .sort((a, b) => Math.sqrt(b.count) * (b.hsl.s + 0.2) - Math.sqrt(a.count) * (a.hsl.s + 0.2));
  const boost = (c: { h: number; s: number; l: number }) => hslToHex(c.h, clamp(c.s * 1.25, 0.55, 0.95), clamp(c.l, 0.45, 0.62));
  let accents: [string, string];
  if (vivid.length >= 2 && Math.abs(vivid[0].hsl.h - vivid[1].hsl.h) > 25) {
    accents = [boost(vivid[0].hsl), boost(vivid[1].hsl)];
  } else if (vivid.length >= 1) {
    // Pair the main colour with an analogous hue.
    const c = vivid[0].hsl;
    accents = [boost(c), boost({ ...c, h: (c.h + 40) % 360 })];
  } else {
    accents = ['#8b5cf6', '#f59e0b'];
  }

  // Auto colour correction from the luminance histogram.
  const lum: number[] = [];
  let satSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    lum.push((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255);
    satSum += rgbToHsl(data[i], data[i + 1], data[i + 2]).s;
  }
  lum.sort((a, b) => a - b);
  const p = (q: number) => lum[Math.min(lum.length - 1, Math.floor(q * lum.length))];
  const lo = p(0.02);
  const hi = p(0.98);
  const median = p(0.5);
  const meanSat = satSum / (data.length / 4);

  // brightness(b) then contrast(c): out = (x·b − 0.5)·c + 0.5
  const brightness = clamp(0.5 / clamp((lo + hi) / 2 * 0.6 + median * 0.4, 0.2, 0.8), 0.85, 1.25);
  const contrast = clamp(0.94 / Math.max(0.2, (hi - lo) * brightness), 0.95, 1.3);
  const saturation = meanSat < 0.05 ? 1 : clamp(1 + (0.35 - meanSat) * 0.8, 0.95, 1.25);
  const round = (v: number) => Math.round(v * 100) / 100;

  return {
    palette,
    background,
    accents,
    autoFilters: { brightness: round(brightness), contrast: round(contrast), saturation: round(saturation) },
  };
}

export function autoRing(colors: ColorAnalysis, current: AvatarRing): AvatarRing {
  return {
    style: 'gradient',
    color: colors.accents[0],
    color2: colors.accents[1],
    width: current.style === 'none' ? 4 : current.width,
  };
}
