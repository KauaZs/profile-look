'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, Pause, Play, SlidersHorizontal, Undo2, Sparkles, LayoutGrid, Check } from 'lucide-react';
import type { ImageAdjustments, SocialPlatform, UserProfileData } from '../types';
import { PLATFORM_SPECS } from '../constants/presets';
import { AvatarRenderer } from './AvatarRenderer';
import {
  InstagramIcon,
  TwitterXIcon,
  DiscordIcon,
  LinkedInIcon,
  TikTokIcon,
  WhatsAppIcon,
  YouTubeIcon,
} from './icons/BrandIcons';
import { InstagramMockup } from './mockups/InstagramMockup';
import { TwitterMockup } from './mockups/TwitterMockup';
import { DiscordMockup } from './mockups/DiscordMockup';
import { LinkedInMockup } from './mockups/LinkedInMockup';
import { TikTokMockup } from './mockups/TikTokMockup';
import { WhatsAppMockup } from './mockups/WhatsAppMockup';
import { YouTubeMockup } from './mockups/YouTubeMockup';
import { MatrixOverview } from './mockups/MatrixOverview';

type StoryId = Exclude<SocialPlatform, 'all'> | 'summary';

const STORIES: { id: StoryId; icon: React.ReactNode }[] = [
  { id: 'instagram', icon: <InstagramIcon className="w-4 h-4 text-white" /> },
  { id: 'twitter', icon: <TwitterXIcon className="w-4 h-4 text-white" /> },
  { id: 'discord', icon: <DiscordIcon className="w-4 h-4 text-white" /> },
  { id: 'linkedin', icon: <LinkedInIcon className="w-4 h-4 text-white" /> },
  { id: 'tiktok', icon: <TikTokIcon className="w-4 h-4 text-white" /> },
  { id: 'whatsapp', icon: <WhatsAppIcon className="w-4 h-4 text-white" /> },
  { id: 'youtube', icon: <YouTubeIcon className="w-4 h-4 text-white" /> },
  { id: 'summary', icon: <LayoutGrid className="w-4 h-4 text-white" /> },
];

const STORY_DURATION = 4500;
const HOLD_THRESHOLD = 220;

interface StoriesPlayerProps {
  imageSrc: string;
  adjustments: ImageAdjustments;
  profile: UserProfileData;
  /** Short note shown in the header, e.g. "Rosto detectado". */
  note?: string;
  canUndo: boolean;
  onUndo: () => void;
  onClose: () => void;
  onEdit: (platform: SocialPlatform) => void;
}

/** Scales its child down so it always fits inside the available box. */
const FitToBox: React.FC<{ children: React.ReactNode; width: number }> = ({ children, width }) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const update = () => {
      const s = Math.min(1, outer.clientWidth / inner.offsetWidth, outer.clientHeight / inner.offsetHeight);
      setScale(Number.isFinite(s) && s > 0 ? s : 1);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(outer);
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outerRef} className="relative w-full h-full flex items-center justify-center overflow-hidden">
      <div
        ref={innerRef}
        className="shrink-0 origin-center"
        style={{ width, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
};

export const StoriesPlayer: React.FC<StoriesPlayerProps> = ({
  imageSrc,
  adjustments,
  profile,
  note,
  canUndo,
  onUndo,
  onClose,
  onEdit,
}) => {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const wasHold = useRef(false);

  const story = STORIES[index];
  const isSummary = story.id === 'summary';
  const isRunning = !paused && !held && !isSummary;

  const progressRef = useRef(0);
  const goTo = useCallback((next: (i: number) => number) => {
    progressRef.current = 0;
    setProgress(0);
    setIndex((i) => Math.min(STORIES.length - 1, Math.max(0, next(i))));
  }, []);
  const go = useCallback((delta: number) => goTo((i) => i + delta), [goTo]);

  // Progress clock.
  useEffect(() => {
    if (!isRunning) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      progressRef.current += (now - last) / STORY_DURATION;
      last = now;
      if (progressRef.current >= 1) {
        goTo((i) => i + 1);
        return;
      }
      setProgress(progressRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isRunning, index, goTo]);

  // Keyboard + scroll lock.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose]);

  // Tap left = previous, tap right = next, press and hold = pause.
  const onZoneDown = () => {
    wasHold.current = false;
    holdTimer.current = window.setTimeout(() => {
      wasHold.current = true;
      setHeld(true);
    }, HOLD_THRESHOLD);
  };
  const onZoneUp = (delta: number) => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    setHeld(false);
    if (!wasHold.current) go(delta);
  };
  const onZoneCancel = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    setHeld(false);
  };

  const mockupProps = { imageSrc, adjustments, profile };
  const spec = !isSummary ? PLATFORM_SPECS[story.id as Exclude<StoryId, 'summary'>] : null;
  const title = spec ? spec.name : 'Todas as redes';

  const renderStory = () => {
    switch (story.id) {
      case 'instagram':
        return <InstagramMockup {...mockupProps} />;
      case 'twitter':
        return <TwitterMockup {...mockupProps} />;
      case 'discord':
        return <DiscordMockup {...mockupProps} />;
      case 'linkedin':
        return <LinkedInMockup {...mockupProps} onProfileChange={() => {}} />;
      case 'tiktok':
        return <TikTokMockup {...mockupProps} />;
      case 'whatsapp':
        return <WhatsAppMockup {...mockupProps} />;
      case 'youtube':
        return <YouTubeMockup {...mockupProps} />;
      default:
        return null;
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização em todas as redes"
      className="fixed inset-0 z-[90] bg-black flex items-center justify-center story-mode"
    >
      {/* Blurred ambience from the current avatar */}
      <div aria-hidden className="absolute inset-0 overflow-hidden opacity-50">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 blur-3xl scale-150">
          <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={600} />
        </div>
        <div className="absolute inset-0 bg-black/50" />
      </div>

      <div className="relative w-full h-full sm:h-[min(94dvh,920px)] sm:max-w-[520px] sm:rounded-3xl overflow-hidden bg-[#0b0b0e]/90 sm:border sm:border-white/10 shadow-2xl flex flex-col">
        {/* Progress bars */}
        <div className="flex gap-1 px-3 pt-3">
          {STORIES.map((s, i) => (
            <button
              key={s.id}
              onClick={() => goTo(() => i)}
              aria-label={`Ir para ${s.id === 'summary' ? 'resumo' : PLATFORM_SPECS[s.id].name}`}
              className="flex-1 h-4 flex items-center"
            >
              <span className="block w-full h-[3px] rounded-full bg-white/25 overflow-hidden">
                <span
                  className="block h-full bg-white rounded-full"
                  style={{ width: i < index ? '100%' : i === index ? `${isSummary ? 100 : progress * 100}%` : '0%' }}
                />
              </span>
            </button>
          ))}
        </div>

        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-2.5">
          <div className="relative">
            <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={36} className="ring-2 ring-white/20" />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center [&>svg]:w-3 [&>svg]:h-3">
              {story.icon}
            </span>
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-sm font-semibold text-white truncate">{title}</div>
            <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1">
              {note && (
                <>
                  <Sparkles className="w-3 h-3 text-violet-300 shrink-0" />
                  <span className="text-violet-200">{note}</span>
                  <span className="text-zinc-600">·</span>
                </>
              )}
              <span>{spec ? spec.recommendedSize : 'Toque em uma rede para ajustar'}</span>
            </div>
          </div>
          {!isSummary && (
            <button
              onClick={() => setPaused((p) => !p)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              aria-label={paused ? 'Continuar' : 'Pausar'}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Story content */}
        <div className="relative flex-1 min-h-0 px-3">
          <div key={story.id} className="w-full h-full animate-story-in">
            {isSummary ? (
              <div className="w-full h-full overflow-y-auto py-2">
                <MatrixOverview
                  {...mockupProps}
                  onSelectPlatform={(p) => onEdit(p)}
                />
              </div>
            ) : (
              <div className="w-full h-full pointer-events-none">
                <FitToBox width={story.id === 'tiktok' || story.id === 'discord' || story.id === 'whatsapp' ? 384 : 460}>
                  {renderStory()}
                </FitToBox>
              </div>
            )}
          </div>

          {/* Tap zones (not on the summary, which is interactive) */}
          {!isSummary && (
            <>
              <div
                className="absolute inset-y-0 left-0 w-1/3 cursor-w-resize"
                onPointerDown={onZoneDown}
                onPointerUp={() => onZoneUp(-1)}
                onPointerLeave={onZoneCancel}
                onPointerCancel={onZoneCancel}
                aria-hidden
              />
              <div
                className="absolute inset-y-0 right-0 w-2/3 cursor-e-resize"
                onPointerDown={onZoneDown}
                onPointerUp={() => onZoneUp(1)}
                onPointerLeave={onZoneCancel}
                onPointerCancel={onZoneCancel}
                aria-hidden
              />
            </>
          )}

          {(paused || held) && !isSummary && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-[11px] text-white pointer-events-none">
              Pausado
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center gap-2 p-3 border-t border-white/[0.06] bg-black/30">
          {canUndo && (
            <button
              onClick={onUndo}
              aria-label="Desfazer enquadramento automático"
              className="h-10 px-3 rounded-xl border border-white/10 text-zinc-300 hover:text-white hover:bg-white/5 text-sm flex items-center gap-1.5 transition-colors"
            >
              <Undo2 className="w-4 h-4" />
              <span className="hidden sm:inline">Desfazer</span>
            </button>
          )}
          <button
            onClick={() => onEdit(isSummary ? 'all' : (story.id as SocialPlatform))}
            className="flex-1 h-10 rounded-xl border border-white/10 text-zinc-200 hover:text-white hover:bg-white/5 text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="sm:hidden">Ajustar</span>
            <span className="hidden sm:inline">Ajustar manualmente</span>
          </button>
          <button
            onClick={onClose}
            className="flex-1 h-10 rounded-xl bg-white hover:bg-zinc-200 text-zinc-900 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Check className="w-4 h-4" />
            Ficou ótimo
          </button>
        </div>
      </div>
    </div>
  );
};
