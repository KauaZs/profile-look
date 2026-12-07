export type SocialPlatform = 
  | 'instagram' 
  | 'twitter' 
  | 'discord' 
  | 'linkedin' 
  | 'tiktok' 
  | 'whatsapp'
  | 'youtube'
  | 'all';

export type DiscordStatus = 'online' | 'idle' | 'dnd' | 'offline';

/** Colour adjustments, applied in this order like CSS filters. 1 = unchanged. */
export interface ImageFilters {
  brightness: number;
  contrast: number;
  saturation: number;
}

export type RingStyle = 'none' | 'solid' | 'gradient';

/** Decorative ring drawn inside the edge of the circular avatar. */
export interface AvatarRing {
  style: RingStyle;
  color: string;
  color2: string;
  /** Thickness as a percentage of the avatar diameter. */
  width: number;
}

export interface ImageAdjustments {
  zoom: number; // 0.5 to 4
  x: number; // offset in % of the avatar size
  y: number; // offset in % of the avatar size
  rotation: number; // in degrees
  flipHorizontal: boolean;
  backgroundColor: string;
  filters: ImageFilters;
  ring: AvatarRing;
}

export interface UserProfileData {
  displayName: string;
  username: string;
  bio: string;
  location?: string;
  website?: string;
  // Specific toggles
  isVerified: boolean;
  // LinkedIn specific
  openToWork: boolean;
  jobTitle: string;
  company: string;
  // Discord specific
  discordStatus: DiscordStatus;
  discordAboutMe: string;
  customBannerColor: string;
  customBannerImage?: string;
  // Counts
  followersCount: string;
  followingCount: string;
  postsCount: string;
  likesCount: string;
}

export interface PresetAvatar {
  id: string;
  name: string;
  url: string;
  category: string;
}
