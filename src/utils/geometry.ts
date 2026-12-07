import type { ImageAdjustments, ImageFilters } from '../types';

/**
 * Shared model for how a photo is placed in the avatar (used by the CSS
 * preview, the canvas export, auto-framing and the automatic checks):
 *
 * 1. the image is fitted with object-fit: contain inside a square of side 1;
 * 2. it is flipped horizontally (optional), rotated, scaled by `zoom`;
 * 3. it is translated by (x%, y%) of the square.
 *
 * Avatar coordinates are centred: (0, 0) is the middle, ±0.5 the edges.
 */

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function containSize(imageWidth: number, imageHeight: number) {
  return imageWidth >= imageHeight
    ? { dw: 1, dh: imageHeight / imageWidth }
    : { dw: imageWidth / imageHeight, dh: 1 };
}

/** Where a point of the image (u, v in 0..1) lands in the avatar. */
export function imageToAvatar(
  u: number,
  v: number,
  adj: Pick<ImageAdjustments, 'zoom' | 'x' | 'y' | 'rotation' | 'flipHorizontal'>,
  imageWidth: number,
  imageHeight: number,
) {
  const { dw, dh } = containSize(imageWidth, imageHeight);
  let px = (u - 0.5) * dw;
  const py = (v - 0.5) * dh;
  if (adj.flipHorizontal) px = -px;
  const t = (adj.rotation * Math.PI) / 180;
  const rx = px * Math.cos(t) - py * Math.sin(t);
  const ry = px * Math.sin(t) + py * Math.cos(t);
  return { x: rx * adj.zoom + adj.x / 100, y: ry * adj.zoom + adj.y / 100 };
}

/** CSS filter string equivalent to `applyFilters`. */
export function cssFilter(f: ImageFilters | undefined) {
  if (!f || (f.brightness === 1 && f.contrast === 1 && f.saturation === 1)) return undefined;
  return `brightness(${f.brightness}) contrast(${f.contrast}) saturate(${f.saturation})`;
}

/**
 * Applies brightness → contrast → saturate to RGBA pixels in place, with the
 * same formulas (and per-step clamping) browsers use for CSS filters, so the
 * downloaded image matches the preview.
 */
export function applyFilters(data: Uint8ClampedArray, f: ImageFilters) {
  const { brightness: b, contrast: c, saturation: s } = f;
  const intercept = (0.5 - 0.5 * c) * 255;
  const m = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ];
  const step = (v: number) => Math.min(255, Math.max(0, Math.min(255, v * b) * c + intercept));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = step(data[i]);
    const g = step(data[i + 1]);
    const bl = step(data[i + 2]);
    data[i] = m[0] * r + m[1] * g + m[2] * bl;
    data[i + 1] = m[3] * r + m[4] * g + m[5] * bl;
    data[i + 2] = m[6] * r + m[7] * g + m[8] * bl;
  }
}
