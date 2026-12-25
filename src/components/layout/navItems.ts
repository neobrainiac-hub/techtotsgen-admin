import {
  BellRing,
  BookOpenText,
  CalendarDays,
  Flame,
  Headphones,
  LayoutDashboard,
  Megaphone,
  PlaySquare,
  ShieldAlert,
  SlidersHorizontal,
  Trophy,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import type { NavSection } from '../../types/admin';

export interface NavItemConfig {
  id: NavSection;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'content', label: 'Content', icon: PlaySquare },
  { id: 'challenges', label: 'Challenges', icon: Trophy },
  { id: 'resources', label: 'Learning Resources', icon: BookOpenText },
  { id: 'events', label: 'Events', icon: CalendarDays },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'posts', label: 'Posts', icon: ShieldAlert },
  { id: 'notifications', label: 'Notifications', icon: BellRing },
  { id: 'support', label: 'Support Centre', icon: Headphones },
  { id: 'users', label: 'Users', icon: UsersRound },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

export const NAV_LABEL_MAP: Record<NavSection, string> = {
  ...NAV_ITEMS.reduce(
    (acc, item) => {
      acc[item.id] = item.label;
      return acc;
    },
    {} as Record<NavSection, string>
  ),
  'content-hub': 'Content',
  more: 'More',
};

export const VALID_NAV_SECTIONS: NavSection[] = [
  'overview',
  'content-hub',
  'content',
  'challenges',
  'resources',
  'events',
  'announcements',
  'trending',
  'posts',
  'notifications',
  'support',
  'users',
  'settings',
  'more',
];
