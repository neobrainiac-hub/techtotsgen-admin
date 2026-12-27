import { CalendarDays, Home, Layers3, LayoutGrid, UsersRound } from 'lucide-react';
import type { NavSection } from '../../types/admin';

interface BottomNavProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  openTicketCount: number;
  unreadNotificationCount: number;
}

const CONTENT_SECTIONS: NavSection[] = [
  'content-hub',
  'content',
  'challenges',
  'resources',
  'announcements',
  'trending',
  'posts',
];

const MORE_SECTIONS: NavSection[] = ['more', 'notifications', 'support', 'settings'];

export function BottomNav({
  activeSection,
  onSelect,
  openTicketCount,
  unreadNotificationCount,
}: BottomNavProps) {
  const items: Array<{
    id: NavSection;
    label: string;
    icon: typeof Home;
    isActive: boolean;
  }> = [
    {
      id: 'overview',
      label: 'Home',
      icon: Home,
      isActive: activeSection === 'overview',
    },
    {
      id: 'content-hub',
      label: 'Content',
      icon: Layers3,
      isActive: CONTENT_SECTIONS.includes(activeSection),
    },
    {
      id: 'events',
      label: 'Events',
      icon: CalendarDays,
      isActive: activeSection === 'events',
    },
    {
      id: 'users',
      label: 'Users',
      icon: UsersRound,
      isActive: activeSection === 'users',
    },
    {
      id: 'more',
      label: 'More',
      icon: LayoutGrid,
      isActive: MORE_SECTIONS.includes(activeSection),
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-40 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:hidden"
    >
      <div className="ttg-glass-nav pointer-events-auto mx-auto grid max-w-md grid-cols-5 rounded-2xl border px-1.5 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isMore = item.id === 'more';
          const showTicketBadge = isMore && openTicketCount > 0;
          const showUnreadDot = isMore && unreadNotificationCount > 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={item.isActive ? 'page' : undefined}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-all duration-150 active:scale-[0.96] ${
                item.isActive ? 'text-primary' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <span
                className={`relative flex h-8 w-11 items-center justify-center rounded-xl transition-all duration-200 ${
                  item.isActive
                    ? 'ttg-icon-badge scale-[1.03]'
                    : 'bg-transparent'
                }`}
              >
                <Icon
                  className="h-[18px] w-[18px]"
                  strokeWidth={item.isActive ? 2.15 : 1.75}
                />

                {showTicketBadge && (
                  <span
                    aria-label={`${openTicketCount} open support tickets`}
                    className="tabular-nums absolute -top-1 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[10px] font-bold leading-none text-white shadow-xs"
                  >
                    {openTicketCount > 99 ? '99+' : openTicketCount}
                  </span>
                )}

                {showUnreadDot && (
                  <span
                    aria-label={`${unreadNotificationCount} unread notifications`}
                    className={`absolute h-2 w-2 rounded-full bg-primary-container ring-2 ring-white/85 dark:ring-[#0b1929] ${
                      showTicketBadge ? 'bottom-0 right-1' : 'top-0.5 right-2'
                    }`}
                  />
                )}
              </span>

              <span
                className={`text-[11px] leading-none tracking-tight ${
                  item.isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
