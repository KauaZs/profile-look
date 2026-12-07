'use client';

import React from 'react';
import { ShieldCheck, Sparkles, LayoutGrid, BadgeCheck } from 'lucide-react';
import type { ImageAdjustments, UserProfileData } from '../types';
import { AvatarRenderer } from './AvatarRenderer';
import { DiscordIcon, InstagramIcon, TwitterXIcon, WhatsAppIcon } from './icons/BrandIcons';

interface HeroProps {
  imageSrc: string;
  adjustments: ImageAdjustments;
  profile: UserProfileData;
}

const FEATURES = [
  { icon: Sparkles, label: 'Enquadramento automático' },
  { icon: LayoutGrid, label: '7 redes sociais' },
  { icon: ShieldCheck, label: '100% no seu navegador' },
];

type FloatStyle = React.CSSProperties & Record<'--t' | '--fd' | '--r', string>;

/**
 * Intro with a live collage: the current photo, as it is being edited,
 * floating in the shape of a few networks.
 */
export const Hero: React.FC<HeroProps> = ({ imageSrc, adjustments, profile }) => {
  const avatar = (size: number, extra?: React.ReactNode) => (
    <div className="relative">
      <AvatarRenderer imageSrc={imageSrc} adjustments={adjustments} size={size} />
      {extra}
    </div>
  );

  return (
    <section className="relative pt-8 pb-8 sm:pt-14 sm:pb-12 grid lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-7">
        <div
          className="reveal inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200"
          style={{ '--d': 0 } as React.CSSProperties}
        >
          <span className="relative flex w-2 h-2">
            <span className="absolute inset-0 rounded-full bg-violet-400 animate-ping opacity-60" />
            <span className="relative w-2 h-2 rounded-full bg-violet-400" />
          </span>
          Novo: detecção de rosto com IA, direto no navegador
        </div>

        <h1
          className="reveal mt-5 text-[2rem] leading-[1.08] sm:text-5xl lg:text-[3.6rem] font-semibold tracking-[-0.035em] text-white text-balance"
          style={{ '--d': 1 } as React.CSSProperties}
        >
          Veja como sua foto de perfil fica{' '}
          <span className="text-shimmer bg-gradient-to-r from-violet-300 via-fuchsia-300 via-50% to-violet-300 bg-clip-text text-transparent">
            antes de publicar.
          </span>
        </h1>

        <p
          className="reveal mt-5 max-w-xl text-base sm:text-lg text-zinc-400 leading-relaxed text-pretty"
          style={{ '--d': 2 } as React.CSSProperties}
        >
          Envie uma foto e veja o corte no Instagram, X, Discord, LinkedIn, TikTok, WhatsApp e YouTube. O enquadramento
          é automático, e você ajusta o que quiser.
        </p>

        <ul className="reveal mt-6 flex flex-wrap gap-2" style={{ '--d': 3 } as React.CSSProperties}>
          {FEATURES.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-300"
            >
              <Icon className="w-3.5 h-3.5 text-violet-300" />
              {label}
            </li>
          ))}
        </ul>
      </div>

      {/* Live collage (desktop) */}
      <div className="hidden lg:block lg:col-span-5 reveal" style={{ '--d': 2 } as React.CSSProperties} aria-hidden>
        <div className="relative h-[320px]">
          {/* Instagram, centre */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="float relative" style={{ '--t': '7s', '--fd': '0s', '--r': '0deg' } as FloatStyle}>
            <div className="rounded-full p-[4px] bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 shadow-[0_20px_60px_-15px_rgba(217,70,239,0.55)]">
              <div className="rounded-full p-[4px] bg-[#09090b]">{avatar(168)}</div>
            </div>
            <span className="absolute -top-1 -right-1 w-9 h-9 rounded-full bg-[#09090b] border border-white/10 flex items-center justify-center">
              <InstagramIcon className="w-4 h-4 text-pink-400" />
            </span>
          </div>
          </div>

          {/* Discord card */}
          <div
            className="float absolute left-0 top-4"
            style={{ '--t': '6s', '--fd': '-2s', '--r': '-4deg' } as FloatStyle}
          >
            <div className="w-44 rounded-2xl overflow-hidden bg-[#232428] border border-white/10 shadow-2xl">
              <div className="h-10 bg-[#5865F2]" />
              <div className="px-3 pb-3 -mt-6">
                {avatar(
                  48,
                  <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-[#23a55a] border-[3px] border-[#232428]" />,
                )}
                <div className="mt-1.5 text-xs font-semibold text-white truncate">{profile.displayName}</div>
                <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                  <DiscordIcon className="w-3 h-3 text-indigo-300" /> online
                </div>
              </div>
            </div>
          </div>

          {/* X post */}
          <div
            className="float absolute right-0 top-0"
            style={{ '--t': '8s', '--fd': '-4s', '--r': '3deg' } as FloatStyle}
          >
            <div className="w-52 rounded-2xl bg-black border border-white/10 p-3 shadow-2xl flex gap-2.5">
              {avatar(36)}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[11px] text-white font-semibold truncate">
                  {profile.displayName}
                  {profile.isVerified && <BadgeCheck className="w-3 h-3 text-sky-400 shrink-0" />}
                </div>
                <div className="text-[10px] text-zinc-500 truncate">@{profile.username}</div>
                <div className="mt-1.5 h-1.5 w-full rounded bg-zinc-800" />
                <div className="mt-1 h-1.5 w-2/3 rounded bg-zinc-800" />
              </div>
              <TwitterXIcon className="w-3 h-3 text-zinc-500 shrink-0" />
            </div>
          </div>

          {/* WhatsApp row */}
          <div
            className="float absolute right-6 bottom-2"
            style={{ '--t': '6.5s', '--fd': '-1s', '--r': '-2deg' } as FloatStyle}
          >
            <div className="w-48 rounded-2xl bg-[#111b21] border border-white/10 px-3 py-2.5 shadow-2xl flex items-center gap-2.5">
              {avatar(40)}
              <div className="min-w-0 flex-1">
                <div className="text-[11px] text-white font-medium truncate">{profile.displayName}</div>
                <div className="text-[10px] text-emerald-400">online</div>
              </div>
              <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          </div>

          {/* Tiny comment avatar */}
          <div
            className="float absolute left-10 bottom-6"
            style={{ '--t': '5.5s', '--fd': '-3s', '--r': '0deg' } as FloatStyle}
          >
            <div className="rounded-full bg-zinc-900 border border-white/10 pl-1 pr-3 py-1 shadow-xl flex items-center gap-2">
              {avatar(26)}
              <span className="text-[10px] text-zinc-400">Ficou ótima! 🔥</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
