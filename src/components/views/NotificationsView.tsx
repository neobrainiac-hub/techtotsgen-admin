import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bell } from 'lucide-react';
import {
  createNotification,
  deleteNotification,
  fetchNotifications,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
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
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NotificationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await fetchNotifications());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await createNotification(
        { title, category, audience, message, publishImmediately },
        admin.email
      );
      setTitle('');
      setMessage('');
      onNotify(
        publishImmediately ? 'Notification published.' : 'Notification saved as draft.',
        'success'
      );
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
      await deleteNotification(deleteTarget.id, deleteTarget.title, admin.email);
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
                Category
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
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>Publish immediately</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
          >
            {saving ? 'Sending…' : publishImmediately ? 'Send notification' : 'Save draft'}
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
            {items.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-ink">{item.title}</h4>
                    <p className="mt-1 text-sm text-ink-muted">{item.message}</p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
                  <span className="text-ink-muted">
                    {item.category} · {item.audience}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="tabular-nums text-ink-muted">
                      {formatShortDate(item.sent_at || item.created_at)}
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
            ))}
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
