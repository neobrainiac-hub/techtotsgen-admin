import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Headset, Search } from 'lucide-react';
import { fetchSupportTickets, updateSupportTicket } from '../../lib/adminService';
import { formatShortDate, formatTicketId } from '../../lib/validators';
import type { AdminProfile, SupportTicketRecord, TicketStatus } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { Drawer } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface SupportCentreViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  onOpenTicketCountChange: (count: number) => void;
}

export function SupportCentreView({
  admin,
  onNotify,
  onOpenTicketCountChange,
}: SupportCentreViewProps) {
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');

  const [selected, setSelected] = useState<SupportTicketRecord | null>(null);
  const [replyText, setReplyText] = useState('');
  const [nextStatus, setNextStatus] = useState<TicketStatus>('open');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchSupportTickets();
      setTickets(rows);
      onOpenTicketCountChange(rows.filter((t) => t.status !== 'resolved').length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [onOpenTicketCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const openTicket = (ticket: SupportTicketRecord) => {
    setSelected(ticket);
    setReplyText(ticket.admin_reply ?? '');
    setNextStatus(ticket.status);
  };

  const handleSaveTicket = async (e: FormEvent, overrideStatus?: TicketStatus) => {
    e.preventDefault();
    if (!selected) return;
    const statusToSave = overrideStatus ?? nextStatus;
    setSaving(true);
    try {
      const updated = await updateSupportTicket(
        selected.id,
        formatTicketId(selected),
        { status: statusToSave, admin_reply: replyText },
        admin.email
      );
      setSelected(updated);
      setNextStatus(updated.status);
      onNotify(
        statusToSave === 'resolved'
          ? `Ticket ${formatTicketId(selected)} marked resolved.`
          : `Ticket ${formatTicketId(selected)} updated.`,
        'success'
      );
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update ticket.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.user_name.toLowerCase().includes(q) ||
        t.user_email.toLowerCase().includes(q) ||
        formatTicketId(t).toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-ink">Support requests</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Review learner, parent, and educator inquiries and post responses.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ticket ID, subject, or user..."
            className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | TicketStatus)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-44"
        >
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Headset className="h-5 w-5" />}
          title="No support tickets found"
          description={
            tickets.length === 0
              ? 'Incoming support inquiries from TechTotsGen users will appear here.'
              : 'Try clearing your search or status filter.'
          }
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3">Ticket</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Submitted by</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((ticket) => (
                  <tr key={ticket.id} className="hover:bg-surface-low/30">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-ink-subtle">
                      {formatTicketId(ticket)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-ink">{ticket.subject}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          src={ticket.user_avatar_url}
                          name={ticket.user_name}
                          email={ticket.user_email}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{ticket.user_name}</p>
                          <p className="truncate text-xs text-ink-muted">{ticket.user_email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-ink-muted">
                      {formatShortDate(ticket.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openTicket(ticket)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((ticket) => (
              <button
                key={ticket.id}
                type="button"
                onClick={() => openTicket(ticket)}
                className="block w-full rounded-xl border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-medium text-ink-subtle">
                    {formatTicketId(ticket)}
                  </span>
                  <StatusBadge status={ticket.status} />
                </div>
                <p className="mt-1.5 font-semibold text-ink">{ticket.subject}</p>
                <div className="mt-2.5 flex items-center gap-2">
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
        </>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? formatTicketId(selected) : ''}
        subtitle={selected ? `${selected.user_name} · ${selected.user_email}` : undefined}
      >
        {selected && (
          <form onSubmit={handleSaveTicket} className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  src={selected.user_avatar_url}
                  name={selected.user_name}
                  email={selected.user_email}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{selected.user_name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    Submitted {formatShortDate(selected.created_at)}
                  </p>
                </div>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            <div className="rounded-xl border border-border-subtle bg-canvas p-4">
              <h3 className="text-sm font-bold text-ink">{selected.subject}</h3>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-ink-muted">
                {selected.message}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Status</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as TicketStatus)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Admin reply</label>
              <textarea
                rows={5}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a helpful response for the learner or parent..."
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2.5 border-t border-border-subtle pt-4">
              <button
                type="submit"
                disabled={saving}
                className="h-10 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Save reply & status'}
              </button>
              {selected.status !== 'resolved' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={(e) => handleSaveTicket(e, 'resolved')}
                  className="h-10 w-full rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-success hover:bg-surface-low disabled:opacity-60"
                >
                  Mark as resolved
                </button>
              )}
            </div>
          </form>
        )}
      </Drawer>
    </div>
  );
}
