'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import type { ImageAdjustments } from '../types';
import { cssFilter } from '../utils/geometry';
import { RingOverlay } from './AvatarRenderer';

/** Detected face, in centred avatar units (see utils/geometry). */
export interface FaceMarker {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

interface CropStageProps {
  imageSrc: string;
  adjustments: ImageAdjustments;
  onAdjustmentsChange: (next: ImageAdjustments) => void;
  /** Shows the scanning animation. */
  isScanning?: boolean;
  /** Face found by the automatic framing; flashes when `markerKey` changes. */
  marker?: FaceMarker | null;
  markerKey?: number;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 6;
const MAX_OFFSET = 150;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Interactive framing area: drag to pan, wheel / pinch to zoom, arrow keys to
 * nudge. Offsets are stored as a percentage of the avatar box, which is the
 * same unit AvatarRenderer and the canvas export use.
 */
export const CropStage: React.FC<CropStageProps> = ({
  imageSrc,
  adjustments,
  onAdjustmentsChange,
  isScanning = false,
  marker,
  markerKey = 0,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const adjRef = useRef(adjustments);
  const changeRef = useRef(onAdjustmentsChange);
  useLayoutEffect(() => {
    adjRef.current = adjustments;
    changeRef.current = onAdjustmentsChange;
  });

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; zoom: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  // Wheel zoom needs a non-passive listener so the page doesn't scroll.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const a = adjRef.current;
      const factor = Math.exp(-e.deltaY * 0.0015);
      changeRef.current({ ...a, zoom: clamp(a.zoom * factor, MIN_ZOOM, MAX_ZOOM) });
      setHasInteracted(true);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [p1, p2] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: adjRef.current.zoom };
    }
    setIsDragging(true);
    setHasInteracted(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev || !stageRef.current) return;
    const size = stageRef.current.getBoundingClientRect().width;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = adjRef.current;

    if (pointers.current.size === 2 && gesture.current) {
      const [p1, p2] = [...pointers.current.values()];
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const zoom = clamp(gesture.current.zoom * (dist / gesture.current.dist), MIN_ZOOM, MAX_ZOOM);
      changeRef.current({ ...a, zoom });
      return;
    }

    const dx = ((e.clientX - prev.x) / size) * 100;
    const dy = ((e.clientY - prev.y) / size) * 100;
    changeRef.current({
      ...a,
      x: clamp(a.x + dx, -MAX_OFFSET, MAX_OFFSET),
      y: clamp(a.y + dy, -MAX_OFFSET, MAX_OFFSET),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
    if (pointers.current.size === 0) setIsDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 5 : 1;
    const a = adjustments;
    const moves: Record<string, Partial<ImageAdjustments>> = {
      ArrowLeft: { x: clamp(a.x - step, -MAX_OFFSET, MAX_OFFSET) },
      ArrowRight: { x: clamp(a.x + step, -MAX_OFFSET, MAX_OFFSET) },
      ArrowUp: { y: clamp(a.y - step, -MAX_OFFSET, MAX_OFFSET) },
      ArrowDown: { y: clamp(a.y + step, -MAX_OFFSET, MAX_OFFSET) },
      '+': { zoom: clamp(a.zoom + 0.05, MIN_ZOOM, MAX_ZOOM) },
      '=': { zoom: clamp(a.zoom + 0.05, MIN_ZOOM, MAX_ZOOM) },
      '-': { zoom: clamp(a.zoom - 0.05, MIN_ZOOM, MAX_ZOOM) },
    };
    const patch = moves[e.key];
    if (patch) {
      e.preventDefault();
      onAdjustmentsChange({ ...a, ...patch });
    }
  };

  const transform = `translate(${adjustments.x}%, ${adjustments.y}%) scale(${adjustments.zoom}) rotate(${adjustments.rotation}deg)${
    adjustments.flipHorizontal ? ' scaleX(-1)' : ''
  }`;

  return (
    <div
      ref={stageRef}
      role="application"
      aria-label="Área de enquadramento. Arraste para mover, use a roda do mouse ou pinça para zoom, setas para ajuste fino."
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`group relative aspect-square w-full overflow-hidden rounded-xl checkerboard touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Background fill (same as avatars) */}
      <div className="absolute inset-0" style={{ backgroundColor: adjustments.backgroundColor }} />

      {/* Transformed image, identical math to AvatarRenderer */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <img
          src={imageSrc}
          alt="Foto sendo enquadrada"
          draggable={false}
          className="avatar-img max-w-none origin-center will-change-transform"
          style={{ width: '100%', height: '100%', objectFit: 'contain', transform, filter: cssFilter(adjustments.filters) }}
        />
      </div>

      <RingOverlay ring={adjustments.ring} />

      {/* Dim outside the circle + guides */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        <defs>
          <mask id="crop-circle-mask">
            <rect width="100" height="100" fill="white" />
            <circle cx="50" cy="50" r="50" fill="black" />
          </mask>
        </defs>
        <rect width="100" height="100" fill="rgba(9,9,11,0.62)" mask="url(#crop-circle-mask)" />
        <circle cx="50" cy="50" r="49.7" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.5" />
        <g
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="0.25"
          className={`transition-opacity duration-200 ${isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'}`}
        >
          <line x1="33.33" y1="0" x2="33.33" y2="100" />
          <line x1="66.66" y1="0" x2="66.66" y2="100" />
          <line x1="0" y1="33.33" x2="100" y2="33.33" />
          <line x1="0" y1="66.66" x2="100" y2="66.66" />
        </g>
      </svg>

      {/* Scanning while the photo is analysed */}
      {isScanning && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
          <div className="absolute inset-0 bg-violet-500/[0.06]" />
          <div className="scan-line absolute inset-x-0 top-0 h-1/2">
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-violet-400/25" />
            <div className="absolute inset-x-0 bottom-0 h-px bg-violet-300 shadow-[0_0_12px_2px_rgba(167,139,250,0.8)]" />
          </div>
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur px-3 py-1.5 text-[11px] font-medium text-violet-100 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
            Procurando o rosto…
          </div>
        </div>
      )}

      {/* Face marker after automatic framing */}
      {marker && markerKey > 0 && (
        <div
          key={markerKey}
          className="absolute pointer-events-none"
          aria-hidden
          style={{
            left: `${(0.5 + marker.x - marker.w / 2) * 100}%`,
            top: `${(0.5 + marker.y - marker.h / 2) * 100}%`,
            width: `${marker.w * 100}%`,
            height: `${marker.h * 100}%`,
            transform: `rotate(${marker.rotation}deg)`,
          }}
        >
          <div className="face-mark absolute inset-0">
            {['top-0 left-0 border-t-2 border-l-2 rounded-tl-lg', 'top-0 right-0 border-t-2 border-r-2 rounded-tr-lg', 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-lg', 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-lg'].map((c) => (
              <span key={c} className={`absolute w-[18%] h-[18%] border-violet-300 drop-shadow-[0_0_6px_rgba(167,139,250,0.9)] ${c}`} />
            ))}
          </div>
        </div>
      )}

      {/* First-use hint */}
      {!hasInteracted && !isScanning && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/70 backdrop-blur px-3 py-1.5 text-[11px] font-medium text-white pointer-events-none whitespace-nowrap">
          <Move className="w-3.5 h-3.5" />
          Arraste para mover · role para zoom
        </div>
      )}
    </div>
  );
};
