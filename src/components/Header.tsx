import React from 'react';
import { GitHubIcon } from './icons/BrandIcons';

export const Header: React.FC = () => {
  return (
    <header className="w-full border-b border-white/[0.06] bg-[#09090b]/80 backdrop-blur-xl sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        <a href="/" className="flex items-center gap-2.5">
          <span className="relative w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 p-[2px]">
            <span className="flex w-full h-full rounded-full bg-[#09090b] items-end justify-center overflow-hidden">
              <span className="w-3.5 h-3.5 rounded-full bg-zinc-200 translate-y-1.5" />
            </span>
          </span>
          <span className="font-semibold tracking-tight text-zinc-100">Profile Look</span>
        </a>

        <a
          href="https://github.com/KauaZs/profile-look"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <GitHubIcon className="w-4 h-4" />
          <span className="hidden sm:inline">GitHub</span>
        </a>
      </div>
    </header>
  );
};
