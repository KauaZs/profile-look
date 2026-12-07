import type { ImageAdjustments, SocialPlatform, UserProfileData } from '../types';
import type { Detection } from './autoFrame';
import { containSize, imageToAvatar } from './geometry';

export type CheckStatus = 'ok' | 'warn' | 'info';
export type CheckFix = 'autoframe' | 'straighten';

export interface FramingCheck {
  id: string;
  status: CheckStatus;
  title: string;
  detail?: string;
  fix?: CheckFix;
}

// Discord's status dot sits on the bottom-right of the avatar (see DiscordMockup).
const DISCORD_DOT = { x: 0.37, y: 0.37, r: 0.175 };

/**
 * Evaluates the current framing against the detected face, live. Coordinates
 * are avatar units: (0,0) centre, ±0.5 edges (see ./geometry).
 */
export function computeChecks(
  detection: Detection | null,
  adj: ImageAdjustments,
  profile: UserProfileData,
  platform: SocialPlatform,
  recommendedPx: number,
): FramingCheck[] {
  if (!detection) return [];
  const checks: FramingCheck[] = [];
  const { box, imageWidth: W, imageHeight: H } = detection;
  const isHead = detection.method === 'face' || detection.method === 'skin';
  const ringW = adj.ring.style === 'none' ? 0 : adj.ring.width / 100;
  const R = 0.5 - ringW;

  // Resolution: how many source pixels end up across the avatar.
  const sourcePx = Math.round(Math.max(W, H) / adj.zoom);
  if (sourcePx < 200) {
    checks.push({
      id: 'res',
      status: 'warn',
      title: 'Resolução baixa',
      detail: `Só ~${sourcePx}px da foto viram o avatar; pode ficar borrada. Diminua o zoom ou use uma foto maior.`,
    });
  } else if (sourcePx < recommendedPx * 0.8) {
    checks.push({
      id: 'res',
      status: 'info',
      title: 'Resolução abaixo do ideal',
      detail: `~${sourcePx}px de foto no avatar (ideal: ${recommendedPx}px). Fica bom em miniaturas.`,
    });
  } else {
    checks.push({ id: 'res', status: 'ok', title: 'Resolução boa', detail: `~${sourcePx}px de foto no avatar` });
  }

  if (!isHead) {
    checks.unshift({
      id: 'noface',
      status: 'info',
      title: detection.method === 'subject' ? 'Nenhum rosto encontrado' : 'Foto não analisada',
      detail:
        detection.method === 'subject'
          ? 'O automático vai centralizar o assunto principal da imagem.'
          : 'Não foi possível ler os pixels desta imagem.',
    });
    return checks;
  }

  const { dw, dh } = containSize(W, H);
  const c = imageToAvatar(box.x + box.w / 2, box.y + box.h / 2, adj, W, H);
  const hw = (box.w * dw * adj.zoom) / 2;
  const hh = (box.h * dh * adj.zoom) / 2;
  // Points on the head ellipse, in the head's own orientation.
  const tilt = (adj.rotation * Math.PI) / 180;
  const at = (ex: number, ey: number) => ({
    x: c.x + ex * Math.cos(tilt) - ey * Math.sin(tilt),
    y: c.y + ex * Math.sin(tilt) + ey * Math.cos(tilt),
  });
  const outside = (p: { x: number; y: number }) => Math.hypot(p.x, p.y) > R + 0.015;
  const top = [at(0, -hh), at(-hw * 0.7, -hh * 0.7), at(hw * 0.7, -hh * 0.7)];
  const sides = [at(-hw, 0), at(hw, 0)];
  const chin = at(0, hh * 0.85);

  const cut: string[] = [];
  if (top.some(outside)) cut.push('o topo da cabeça');
  if (sides.some(outside)) cut.push('as laterais do rosto');
  if (outside(chin)) cut.push('o queixo');
  if (cut.length) {
    checks.unshift({
      id: 'cut',
      status: 'warn',
      title: 'Rosto cortado pelo círculo',
      detail: `O corte está pegando ${cut.join(' e ')}.`,
      fix: 'autoframe',
    });
  } else {
    checks.unshift({ id: 'cut', status: 'ok', title: 'Rosto inteiro dentro do círculo' });
  }

  const headHeight = hh * 2;
  if (headHeight < 0.34) {
    checks.splice(1, 0, {
      id: 'size',
      status: 'warn',
      title: 'Rosto pequeno',
      detail: 'Em miniaturas (comentários, listas de chat) vai ficar difícil de reconhecer.',
      fix: 'autoframe',
    });
  } else if (Math.abs(c.x) > 0.13) {
    checks.splice(1, 0, {
      id: 'center',
      status: 'warn',
      title: 'Rosto fora do centro',
      detail: 'O rosto está deslocado para o lado.',
      fix: 'autoframe',
    });
  } else {
    checks.splice(1, 0, { id: 'size', status: 'ok', title: 'Tamanho e posição do rosto ok' });
  }

  if (detection.face) {
    const roll = adj.flipHorizontal ? -detection.face.roll : detection.face.roll;
    const tiltNow = Math.round(roll + adj.rotation);
    if (Math.abs(tiltNow) >= 4) {
      checks.push({
        id: 'tilt',
        status: 'info',
        title: `Cabeça inclinada ${Math.abs(tiltNow)}°`,
        detail: 'Pode ser intencional, mas dá para endireitar automaticamente.',
        fix: 'straighten',
      });
    }
  }

  if (platform === 'discord' || platform === 'all') {
    const dot = DISCORD_DOT;
    // Distance from the dot centre to the face ellipse (approximate with the box).
    const nx = Math.max(Math.abs(dot.x - c.x) - hw * 0.85, 0);
    const ny = Math.max(Math.abs(dot.y - c.y) - hh * 0.85, 0);
    if (Math.hypot(nx, ny) < dot.r * 0.6) {
      checks.push({
        id: 'discord',
        status: 'info',
        title: 'Discord: status cobre parte do rosto',
        detail: 'O indicador de online fica no canto inferior direito.',
      });
    }
  }

  if ((platform === 'linkedin' || platform === 'all') && profile.openToWork) {
    if (chin.y > 0.28 && Math.hypot(chin.x, chin.y) > 0.36) {
      checks.push({
        id: 'otw',
        status: 'warn',
        title: 'LinkedIn: #OpenToWork cobre o queixo',
        detail: 'A moldura verde ocupa a parte de baixo do círculo.',
        fix: 'autoframe',
      });
    }
  }

  return checks;
}

/** Head box in avatar units, for the face marker drawn over the crop stage. */
export function faceMarkerFor(detection: Detection | null, adj: ImageAdjustments) {
  if (!detection || (detection.method !== 'face' && detection.method !== 'skin')) return null;
  const { box, imageWidth: W, imageHeight: H } = detection;
  const { dw, dh } = containSize(W, H);
  const c = imageToAvatar(box.x + box.w / 2, box.y + box.h / 2, adj, W, H);
  const roll = detection.face ? (adj.flipHorizontal ? -detection.face.roll : detection.face.roll) : 0;
  return {
    x: c.x,
    y: c.y,
    w: box.w * dw * adj.zoom * 0.92,
    h: box.h * dh * adj.zoom * 0.92,
    rotation: roll + adj.rotation,
  };
}
