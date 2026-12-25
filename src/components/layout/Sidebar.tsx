import { LogOut } from 'lucide-react';
import type { AdminProfile, NavSection } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { BrandMark } from '../ui/BrandMark';
import { NAV_ITEMS } from './navItems';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  openTicketCount: number;
  admin: AdminProfile;
  onSignOut: () => void;
}

export function Sidebar({
  activeSection,
  onSelect,
  openTicketCount,
  admin,
  onSignOut,
}: SidebarProps) {
  const roleLabel = 'Platform Admin';

  return (
    <aside className="ttg-glass-sidebar fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r lg:flex">
      <div className="flex h-16 items-center border-b border-border-subtle px-5">
        <BrandMark />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition-all duration-150 ${
                isActive
                  ? 'border border-white/65 bg-primary-soft font-semibold text-primary shadow-[0_6px_18px_-8px_rgba(2,127,194,0.35),inset_0_1px_0_rgba(255,255,255,0.65)] dark:border-primary-container/25 dark:shadow-[0_6px_18px_-8px_rgba(2,127,194,0.45),inset_0_1px_0_rgba(190,232,252,0.16)]'
                  : 'border border-transparent font-medium text-ink-muted hover:border-border-subtle hover:bg-surface/40 hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all duration-150 ${
                    isActive
                      ? 'ttg-icon-badge'
                      : 'text-ink-subtle group-hover:bg-primary-soft/60 group-hover:text-primary'
                  }`}
                >
                  <Icon className="h-[17px] w-[17px]" strokeWidth={isActive ? 2.1 : 1.75} />
                </span>
                <span>{item.label}</span>
              </span>
              {item.id === 'support' && openTicketCount > 0 && (
                <span className="tabular-nums rounded-full bg-info-bg px-2 py-0.5 text-xs font-semibold text-info-ink">
                  {openTicketCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border-subtle p-4">
        <div className="flex items-center gap-3 rounded-xl border border-white/45 bg-surface/35 p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:border-primary-container/15 dark:bg-surface/25 dark:shadow-[inset_0_1px_0_rgba(190,232,252,0.08)]">
          <Avatar src={admin.avatar_url} name={admin.display_name} email={admin.email} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{admin.display_name}</p>
            <p className="truncate text-xs text-ink-muted">{roleLabel}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="ttg-glass-icon-btn h-8 w-8 shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.85} />
          </button>
        </div>
      </div>
    </aside>
  );
}
