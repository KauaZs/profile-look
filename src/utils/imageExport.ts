import type { AvatarRing, ImageAdjustments } from '../types';
import { applyFilters, containSize } from './geometry';

/**
 * Renders the avatar exactly like the preview (see ./geometry): background,
 * transformed photo with colour filters, then the optional ring.
 */
export async function generateCroppedImage(
  imageSrc: string,
  adjustments: ImageAdjustments,
  outputSize: number = 800,
  circular: boolean = false,
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = imageSrc;
  });

  const S = outputSize;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível obter o contexto 2D do Canvas');

  if (circular) {
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    ctx.clip();
  }

  ctx.fillStyle = adjustments.backgroundColor || '#000000';
  ctx.fillRect(0, 0, S, S);

  // Photo on its own layer so the filters don't touch the background or ring.
  const layer = document.createElement('canvas');
  layer.width = S;
  layer.height = S;
  const lctx = layer.getContext('2d', { willReadFrequently: true });
  if (!lctx) throw new Error('Não foi possível obter o contexto 2D do Canvas');
  lctx.imageSmoothingQuality = 'high';
  lctx.translate(S / 2, S / 2);
  lctx.translate((adjustments.x / 100) * S, (adjustments.y / 100) * S);
  lctx.scale(adjustments.zoom, adjustments.zoom);
  lctx.rotate((adjustments.rotation * Math.PI) / 180);
  if (adjustments.flipHorizontal) lctx.scale(-1, 1);
  const { dw, dh } = containSize(img.naturalWidth, img.naturalHeight);
  lctx.drawImage(img, (-dw * S) / 2, (-dh * S) / 2, dw * S, dh * S);

  const f = adjustments.filters;
  if (f && (f.brightness !== 1 || f.contrast !== 1 || f.saturation !== 1)) {
    const data = lctx.getImageData(0, 0, S, S);
    applyFilters(data.data, f);
    lctx.putImageData(data, 0, 0);
  }
  ctx.drawImage(layer, 0, 0);

  drawRing(ctx, adjustments.ring, S);

  return canvas.toDataURL('image/png');
}

function drawRing(ctx: CanvasRenderingContext2D, ring: AvatarRing | undefined, S: number) {
  if (!ring || ring.style === 'none' || ring.width <= 0) return;
  const w = (ring.width / 100) * S;
  ctx.save();
  ctx.lineWidth = w;
  if (ring.style === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, ring.color);
    g.addColorStop(1, ring.color2);
    ctx.strokeStyle = g;
  } else {
    ctx.strokeStyle = ring.color;
  }
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - w / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function downloadDataUrl(dataUrl: string, filename: string = 'avatar-preview.png') {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
