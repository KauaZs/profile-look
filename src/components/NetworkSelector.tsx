import React from 'react';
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

  return (
    <nav
      aria-label="Redes sociais"
      className="w-full overflow-x-auto no-scrollbar -mx-1 px-1"
    >
      <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-900/60 border border-white/[0.06] w-max">
        {networks.map((net) => {
          const isSelected = selectedPlatform === net.id;
          return (
            <button
              key={net.id}
              onClick={() => onSelectPlatform(net.id)}
              aria-current={isSelected ? 'page' : undefined}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm whitespace-nowrap transition-all ${
                isSelected
                  ? 'bg-zinc-800 text-white font-medium shadow-sm ring-1 ring-white/10'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              {net.icon}
              <span>{net.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
