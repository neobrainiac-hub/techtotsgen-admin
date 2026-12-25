import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  FilePlus2,
  Headset,
  PlayCircle,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import { fetchOverviewMetrics } from '../../lib/adminService';
import { formatMonthDay, formatRelativeTime, formatShortDate, formatTicketId } from '../../lib/validators';
import type {
  ActivityLogRecord,
  AdminProfile,
  NavSection,
  OverviewMetrics,
  SupportTicketRecord,
} from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { StatusBadge } from '../ui/StatusBadge';

interface OverviewViewProps {
  admin: AdminProfile;
  onNavigate: (section: NavSection) => void;
  onQuickUploadVideo: () => void;
  onOpenTicketCountChange: (count: number) => void;
}

const DEFAULT_METRICS: OverviewMetrics = {
  totalUsers: 0,
  newUsersThisWeek: 0,
  publishedVideos: 0,
  draftVideos: 0,
  activeChallenges: 0,
  challengeParticipants: 0,
  upcomingEvents: 0,
  nextEventDate: null,
  openTickets: 0,
  inProgressTickets: 0,
};

export function OverviewView({
  admin,
  onNavigate,
  onQuickUploadVideo,
  onOpenTicketCountChange,
}: OverviewViewProps) {
  const [metrics, setMetrics] = useState<OverviewMetrics>(DEFAULT_METRICS);
  const [activity, setActivity] = useState<ActivityLogRecord[]>([]);
  const [openTickets, setOpenTickets] = useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverviewMetrics();
      setMetrics(data.metrics);
      setActivity(data.recentActivity);
      setOpenTickets(data.openTickets);
      onOpenTicketCountChange(data.metrics.openTickets + data.metrics.inProgressTickets);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard metrics from Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [onOpenTicketCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const firstName =
    admin.first_name?.trim() || admin.display_name.trim().split(/\s+/)[0] || 'Admin';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

  const awaitingReply = metrics.openTickets + metrics.inProgressTickets;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="tabular-nums text-xs font-medium text-ink-muted sm:hidden">{todayLabel}</p>
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-[26px]">
            Welcome back, {firstName}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Here is what is happening across TechTotsGen today.
          </p>
        </div>
        <button
          type="button"
          onClick={onQuickUploadVideo}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
        >
          <Video className="h-4 w-4" />
          Upload video
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* KPI Row: 5 glass cards across on desktop, 2-col + full-width on mobile */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Registered users</span>
            <span className="ttg-icon-badge h-8 w-8 shrink-0 rounded-xl">
              <Users className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-2 font-display text-2xl font-bold text-ink">
            {loading ? '—' : metrics.totalUsers.toLocaleString()}
          </p>
          <p className="tabular-nums mt-1 text-xs text-ink-muted">
            +{metrics.newUsersThisWeek} this week
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Published content</span>
            <span className="ttg-icon-badge h-8 w-8 shrink-0 rounded-xl">
              <PlayCircle className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-2 font-display text-2xl font-bold text-ink">
            {loading ? '—' : metrics.publishedVideos.toLocaleString()}
          </p>
          <p className="tabular-nums mt-1 text-xs text-ink-muted">
            {metrics.draftVideos} draft{metrics.draftVideos === 1 ? '' : 's'} pending
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Active challenges</span>
            <span className="ttg-icon-badge h-8 w-8 shrink-0 rounded-xl">
              <Trophy className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-2 font-display text-2xl font-bold text-ink">
            {loading ? '—' : metrics.activeChallenges.toLocaleString()}
          </p>
          <p className="tabular-nums mt-1 text-xs text-ink-muted">
            {metrics.challengeParticipants.toLocaleString()} participants
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Upcoming events</span>
            <span className="ttg-icon-badge h-8 w-8 shrink-0 rounded-xl">
              <Calendar className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-2 font-display text-2xl font-bold text-ink">
            {loading ? '—' : metrics.upcomingEvents.toLocaleString()}
          </p>
          <p className="tabular-nums mt-1 text-xs text-ink-muted">
            {metrics.nextEventDate ? `Next on ${formatMonthDay(metrics.nextEventDate)}` : 'None scheduled'}
          </p>
        </div>

        <div className="col-span-2 flex items-center justify-between rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] lg:col-span-1 lg:block">
          <div className="lg:flex lg:items-center lg:justify-between lg:gap-2">
            <span className="text-xs font-medium text-ink-muted">New support requests</span>
            <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning-bg/70 text-warning backdrop-blur-md lg:inline-flex">
              <Headset className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-0.5 text-xs text-ink-muted lg:hidden">
            {metrics.openTickets} awaiting reply
          </p>
          <div className="flex items-center gap-2.5 lg:mt-2 lg:block">
            <p className="tabular-nums font-display text-2xl font-bold text-ink">
              {loading ? '—' : awaitingReply}
            </p>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-warning/25 bg-warning-bg/70 text-warning backdrop-blur-md lg:hidden">
              <Headset className="h-4 w-4" strokeWidth={1.85} />
            </span>
          </div>
          <p className="tabular-nums mt-1 hidden text-xs text-ink-muted lg:block">
            {metrics.openTickets} awaiting reply
          </p>
        </div>
      </div>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-ink">Quick actions</h3>
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4 lg:grid-cols-4">
          {[
            {
              title: 'Upload Video',
              subtitle: 'Add a new lesson',
              icon: Video,
              onClick: onQuickUploadVideo,
            },
            {
              title: 'Create Challenge',
              subtitle: 'Launch a sprint',
              icon: Trophy,
              onClick: () => onNavigate('challenges'),
            },
            {
              title: 'Add Resource',
              subtitle: 'Upload PDF or link',
              icon: FilePlus2,
              onClick: () => onNavigate('resources'),
            },
            {
              title: 'Create Event',
              subtitle: 'Schedule live session',
              icon: CalendarPlus,
              onClick: () => onNavigate('events'),
            },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={action.onClick}
                className="group flex flex-col items-start rounded-2xl border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)] transition-all duration-150 hover:border-primary-container/50 hover:bg-surface-low/60 active:scale-[0.985]"
              >
                <div className="ttg-icon-badge h-11 w-11 rounded-xl group-hover:scale-105">
                  <Icon className="h-5 w-5" strokeWidth={1.85} />
                </div>
                <p className="mt-3 text-sm font-bold text-ink">{action.title}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{action.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity & Open Support Tickets */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="space-y-3 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">Recent activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              View content
            </button>
          </div>
          {loading ? (
            <LoadingRows count={3} />
          ) : activity.length === 0 ? (
            <EmptyState
              icon={<PlayCircle className="h-5 w-5" />}
              title="No recent activity yet"
              description="Actions like publishing videos, launching challenges, and resolving tickets appear here."
            />
          ) : (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)]">
              {activity.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{item.action}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{item.module}</p>
                  </div>
                  <span className="tabular-nums shrink-0 text-xs text-ink-subtle">
                    {formatRelativeTime(item.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">Open support tickets</h3>
            <button
              type="button"
              onClick={() => onNavigate('support')}
              className="text-xs font-semibold text-primary hover:underline"
            >
              View all
            </button>
          </div>
          {loading ? (
            <LoadingRows count={2} />
          ) : openTickets.length === 0 ? (
            <EmptyState
              icon={<Headset className="h-5 w-5" />}
              title="Inbox is clear"
              description="There are no open or in-progress support tickets right now."
            />
          ) : (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)]">
              {openTickets.map((ticket) => (
                <button
                  key={ticket.id}
                  type="button"
                  onClick={() => onNavigate('support')}
                  className="block w-full px-5 py-4 text-left transition-colors hover:bg-surface-low/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-ink-subtle">
                      {formatTicketId(ticket)}
                    </span>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <p className="mt-1.5 truncate text-sm font-semibold text-ink">
                    {ticket.subject}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Avatar
                      src={ticket.user_avatar_url}
                      name={ticket.user_name}
                      email={ticket.user_email}
                      size="sm"
                    />
                    <p className="truncate text-xs text-ink-muted">
                      {ticket.user_name} · {formatShortDate(ticket.created_at)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
