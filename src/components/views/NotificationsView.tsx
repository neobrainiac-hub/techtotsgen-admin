import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell, ExternalLink } from 'lucide-react';
import {
  createNotification,
  deleteNotification,
  fetchNotifications,
} from '../../lib/adminService';
import { formatShortDate, isSafeHttpUrl } from '../../lib/validators';
import type {
  AdminProfile,
  AudienceType,
  NotificationCategory,
  NotificationRecord,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface NotificationsViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const CATEGORIES: NotificationCategory[] = [
  'New Video',
  'Challenge',
  'Event',
  'Learning Resource',
  'Announcement',
  'Platform Update',
];

const AUDIENCES: AudienceType[] = [
  'All users',
  'Students',
  'Parents',
  'Educators',
  'Challenge Participants',
];

export function NotificationsView({ admin, onNotify }: NotificationsViewProps) {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('New Video');
  const [audience, setAudience] = useState<AudienceType>('All users');
  const [message, setMessage] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NotificationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await fetchNotifications(admin.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [admin.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const sent = await createNotification(
        {
          title,
          category,
          audience,
          message,
          reference_url: referenceUrl.trim() || null,
        },
        admin
      );
      setTitle('');
      setMessage('');
      setReferenceUrl('');

      if (sent.failed_count > 0) {
        const warning = `Delivered to ${sent.recipient_count} ${sent.recipient_count === 1 ? 'user' : 'users'}, but ${sent.failed_count} failed.${sent.error_summary ? ` ${sent.error_summary}` : ''}`;
        setFormError(warning);
        onNotify(warning, 'info');
      } else {
        onNotify(
          `Notification sent to ${sent.recipient_count} ${sent.recipient_count === 1 ? 'user' : 'users'}.`,
          'success'
        );
      }
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to send notification.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteNotification(deleteTarget.row_ids, admin.id, deleteTarget.title, admin.email);
      setDeleteTarget(null);
      onNotify('Notification removed.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete notification.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Compose Card */}
      <section className="rounded-xl border border-border bg-surface p-6 shadow-[var(--shadow-card)] xl:col-span-5">
        <h2 className="text-xl font-bold text-ink">Send in-app notification</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Alert users about new videos, challenges, or events.
        </p>

        {formError && (
          <div className="mt-4">
            <ErrorBanner message={formError} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="notif-title" className="block text-sm font-medium text-ink">
              Notification title
            </label>
            <input
              id="notif-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., New LED Circuit Video Live"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="notif-cat" className="block text-sm font-medium text-ink">
                Type
              </label>
              <select
                id="notif-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="notif-aud" className="block text-sm font-medium text-ink">
                Audience
              </label>
              <select
                id="notif-aud"
                value={audience}
                onChange={(e) => setAudience(e.target.value as AudienceType)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {AUDIENCES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="notif-msg" className="block text-sm font-medium text-ink">
              Message
            </label>
            <textarea
              id="notif-msg"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Short in-app alert message..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
            <p className="text-xs text-ink-subtle">
              Appended to the title, since the shared notifications table has no message column.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="notif-ref-url" className="block text-sm font-medium text-ink">
              Reference URL <span className="font-normal text-ink-subtle">(optional)</span>
            </label>
            <input
              id="notif-ref-url"
              type="url"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="https://..."
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {saving ? 'Sending…' : 'Send notification'}
          </button>
        </form>
      </section>

      {/* History List */}
      <section className="space-y-4 xl:col-span-7">
        <h3 className="text-lg font-bold text-ink">Sent notifications</h3>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading ? (
          <LoadingRows count={3} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="No notifications sent yet"
            description="Alerts you send appear here for quick tracking."
          />
        ) : (
          <div className="space-y-3">
            {items.map((item) => {
              const safeRef =
                item.reference_url && isSafeHttpUrl(item.reference_url)
                  ? item.reference_url
                  : null;
              return (
                <article
                  key={item.id}
                  className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-ink">{item.title}</h4>
                      {safeRef && (
                        <a
                          href={safeRef}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          Open link
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <StatusBadge status="published" />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
                    <span className="text-ink-muted">
                      {item.type} · {item.recipient_count}{' '}
                      {item.recipient_count === 1 ? 'recipient' : 'recipients'} · {item.read_count}{' '}
                      read
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="tabular-nums text-ink-muted">
                        {formatShortDate(item.created_at)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className="font-semibold text-danger hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete notification?"
        description={`Remove "${deleteTarget?.title ?? ''}" from notification history?`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
