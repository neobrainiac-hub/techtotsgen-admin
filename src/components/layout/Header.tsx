import { Bell, ChevronLeft, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../../lib/theme';
import type { AdminProfile, NavSection } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { NAV_LABEL_MAP } from './navItems';

interface HeaderProps {
  activeSection: NavSection;
  admin: AdminProfile;
  theme: ThemeMode;
  unreadNotificationCount: number;
  onToggleTheme: () => void;
  onNavigate: (section: NavSection) => void;
}

const PARENT_HUB_MAP: Partial<Record<NavSection, NavSection>> = {
  content: 'content-hub',
  challenges: 'content-hub',
  resources: 'content-hub',
  announcements: 'content-hub',
  trending: 'content-hub',
  posts: 'content-hub',
  notifications: 'more',
  support: 'more',
  settings: 'more',
};

export function Header({
  activeSection,
  admin,
  theme,
  unreadNotificationCount,
  onToggleTheme,
  onNavigate,
}: HeaderProps) {
  const formattedDate = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

  const parentHub = PARENT_HUB_MAP[activeSection];
  const isOverview = activeSection === 'overview';
  const badgeLabel = unreadNotificationCount > 99 ? '99+' : String(unreadNotificationCount);

  return (
    <header className="ttg-glass-nav relative z-20 flex h-14 shrink-0 items-center justify-between border-b px-4 sm:px-6 lg:h-16 lg:px-8">
      <div className="flex items-center gap-2.5">
        {parentHub && (
          <button
            type="button"
            onClick={() => onNavigate(parentHub)}
            aria-label={`Back to ${NAV_LABEL_MAP[parentHub]}`}
            className="ttg-glass-icon-btn -ml-0.5 h-9 w-9 lg:hidden"
          >
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('notifications')}
          aria-label={
            unreadNotificationCount > 0
              ? `Open notifications (${unreadNotificationCount} unread)`
              : 'Open notifications'
          }
          title={
            unreadNotificationCount > 0
              ? `${unreadNotificationCount} unread notification${unreadNotificationCount === 1 ? '' : 's'}`
              : 'Notifications'
          }
          className={`ttg-glass-icon-btn relative h-9 w-9 shrink-0 ${
            activeSection === 'notifications'
              ? '!border-primary-container/60 !bg-primary-soft !text-primary'
              : ''
          }`}
        >
          <Bell className="h-[17px] w-[17px]" strokeWidth={1.85} />
          {unreadNotificationCount > 0 && (
            <span
              aria-hidden="true"
              className="tabular-nums absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-white shadow-[0_2px_8px_-1px_rgba(2,127,194,0.55)] ring-2 ring-white/85 dark:ring-[#0b1929]"
            >
              {badgeLabel}
            </span>
          )}
        </button>

        {!isOverview && (
          <h1
            className={`text-[17px] font-bold tracking-tight text-ink lg:text-lg ${
              parentHub ? '' : 'hidden lg:block'
            }`}
          >
            {NAV_LABEL_MAP[activeSection]}
          </h1>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <span className="tabular-nums hidden text-sm font-medium text-ink-muted sm:inline">
          {formattedDate}
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="ttg-glass-icon-btn h-9 w-9"
        >
          {theme === 'dark' ? (
            <Sun className="h-[17px] w-[17px]" strokeWidth={1.85} />
          ) : (
            <Moon className="h-[17px] w-[17px]" strokeWidth={1.85} />
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Open admin profile settings"
          className="ml-0.5 rounded-full ring-2 ring-white/60 transition-transform active:scale-95 dark:ring-primary-container/30 lg:hidden"
        >
          <Avatar src={admin.avatar_url} name={admin.display_name} email={admin.email} size="sm" />
        </button>
      </div>
    </header>
  );
}
