'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import type { SocialPlatform } from '../types';
import { LayoutGrid } from 'lucide-react';
import { 
  InstagramIcon, 
  TwitterXIcon, 
  DiscordIcon, 
  LinkedInIcon, 
  TikTokIcon, 
  WhatsAppIcon, 
  YouTubeIcon 
} from './icons/BrandIcons';

interface NetworkSelectorProps {
  selectedPlatform: SocialPlatform;
  onSelectPlatform: (platform: SocialPlatform) => void;
}

export const NetworkSelector: React.FC<NetworkSelectorProps> = ({
  selectedPlatform,
  onSelectPlatform,
}) => {
  const networks: { id: SocialPlatform; label: string; icon: React.ReactNode }[] = [
    {
      id: 'instagram',
      label: 'Instagram',
      icon: <InstagramIcon className="w-4 h-4 text-pink-500" />,
    },
    {
      id: 'twitter',
      label: 'X',
      icon: <TwitterXIcon className="w-4 h-4 text-zinc-300" />,
    },
    {
      id: 'discord',
      label: 'Discord',
      icon: <DiscordIcon className="w-4 h-4 text-indigo-400" />,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      icon: <LinkedInIcon className="w-4 h-4 text-sky-400" />,
    },
    {
      id: 'tiktok',
      label: 'TikTok',
      icon: <TikTokIcon className="w-4 h-4 text-rose-400" />,
    },
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      icon: <WhatsAppIcon className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'youtube',
      label: 'YouTube',
      icon: <YouTubeIcon className="w-4 h-4 text-red-500" />,
    },
    {
      id: 'all',
      label: 'Todas',
      icon: <LayoutGrid className="w-4 h-4 text-zinc-400" />,
    },
  ];

  const trackRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  // Measure the selected tab so the pill can slide to it.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const update = () => {
      const el = track.querySelector<HTMLElement>('[aria-current="page"]');
      if (!el) return;
      setPill({ left: el.offsetLeft, width: el.offsetWidth });
      // Keep the selected tab visible in the horizontal scroller (mobile),
      // without scrolling the page itself.
      const nav = track.parentElement;
      if (nav && (el.offsetLeft < nav.scrollLeft || el.offsetLeft + el.offsetWidth > nav.scrollLeft + nav.clientWidth)) {
        nav.scrollTo({ left: el.offsetLeft - 24, behavior: 'smooth' });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(track);
    return () => ro.disconnect();
  }, [selectedPlatform]);

  return (
    <nav aria-label="Redes sociais" className="w-full overflow-x-auto no-scrollbar -mx-1 px-1">
      <div
        ref={trackRef}
        className="relative flex items-center gap-1 p-1 rounded-xl bg-zinc-900/60 border border-white/[0.06] w-max"
      >
        {pill && (
          <span
            aria-hidden
            className="seg-indicator absolute top-1 bottom-1 left-0 rounded-lg bg-zinc-800 ring-1 ring-white/10 shadow-sm"
            style={{ width: pill.width, transform: `translateX(${pill.left}px)` }}
          />
        )}
        {networks.map((net) => {
          const isSelected = selectedPlatform === net.id;
          return (
            <button
              key={net.id}
              onClick={() => onSelectPlatform(net.id)}
              aria-current={isSelected ? 'page' : undefined}
              className={`relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-colors ${
                isSelected ? 'text-white font-medium' : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <span className={`transition-transform duration-300 ${isSelected ? 'scale-110' : ''}`}>{net.icon}</span>
              <span>{net.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
