import {
  Bell,
  ChevronRight,
  Headset,
  LogOut,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import type { ThemeMode } from '../../lib/theme';
import type { AdminProfile, NavSection } from '../../types/admin';
import { Avatar } from '../ui/Avatar';

interface MoreHubViewProps {
  admin: AdminProfile;
  openTicketCount: number;
  unreadNotificationCount: number;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  onNavigate: (section: NavSection) => void;
  onSignOut: () => void;
}

export function MoreHubView({
  admin,
  openTicketCount,
  unreadNotificationCount,
  theme,
  onToggleTheme,
  onNavigate,
  onSignOut,
}: MoreHubViewProps) {
  return (
    <div className="space-y-6">
      {/* Compact profile summary card */}
      <button
        type="button"
        onClick={() => onNavigate('settings')}
        className="flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)] transition-colors hover:border-primary/40 active:scale-[0.99]"
      >
        <Avatar src={admin.avatar_url} name={admin.display_name} email={admin.email} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold text-ink">{admin.display_name}</p>
          <p className="truncate text-xs text-ink-muted">{admin.email}</p>
          <span className="mt-1.5 inline-flex items-center rounded-md bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">
            Platform Admin
          </span>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle" />
      </button>

      {/* Primary destinations */}
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-semibold tracking-wider text-ink-subtle uppercase">
          Workspace
        </h3>
        <div className="divide-y divide-border-subtle overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-card)]">
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-low/50 active:bg-surface-low"
          >
            <div className="ttg-icon-badge h-10 w-10 shrink-0 rounded-xl">
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Notifications</p>
              <p className="text-xs text-ink-muted">Send and review in-app alerts</p>
            </div>
            {unreadNotificationCount > 0 && (
              <span className="tabular-nums rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
                {unreadNotificationCount} new
              </span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-low/50 active:bg-surface-low"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning-bg/75 text-warning backdrop-blur-md">
              <Headset className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Support Centre</p>
              <p className="text-xs text-ink-muted">Inspect tickets and reply to users</p>
            </div>
            {openTicketCount > 0 && (
              <span className="tabular-nums rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning-ink">
                {openTicketCount} open
              </span>
            )}
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-low/50 active:bg-surface-low"
          >
            <div className="ttg-icon-badge h-10 w-10 shrink-0 rounded-xl">
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Settings</p>
              <p className="text-xs text-ink-muted">Profile image, appearance, and platform rules</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle" />
          </button>
        </div>
      </section>

      {/* Appearance switcher */}
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-semibold tracking-wider text-ink-subtle uppercase">
          Appearance
        </h3>
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <div>
            <p className="text-sm font-semibold text-ink">Theme</p>
            <p className="text-xs text-ink-muted">
              {theme === 'dark' ? 'Dark mode active' : 'Light mode active'}
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-border-subtle bg-surface-low/60 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => onToggleTheme('light')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === 'light'
                  ? 'bg-surface text-primary shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onToggleTheme('dark')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                theme === 'dark'
                  ? 'bg-surface text-primary shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>
      </section>

      {/* Sign out */}
      <button
        type="button"
        onClick={onSignOut}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-danger/30 bg-surface text-sm font-semibold text-danger transition-colors hover:bg-danger-bg/40 active:scale-[0.99]"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
    </div>
  );
}
