import { useCallback, useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import {
  backfillAnnouncementPosts,
  deleteAnnouncement,
  fetchAnnouncements,
  saveAnnouncement,
  type AutoNotificationResult,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type {
  AdminProfile,
  AnnouncementRecord,
  AudienceType,
  ContentStatus,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface AnnouncementsViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AUDIENCES: AudienceType[] = [
  'All users',
  'Students',
  'Parents',
  'Educators',
  'Challenge Participants',
];

export function AnnouncementsView({ admin, onNotify }: AnnouncementsViewProps) {
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState<AudienceType>('All users');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AnnouncementRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAnnouncements(await fetchAnnouncements());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAudience('All users');
    setMessage('');
    setFormError(null);
  };

  const handleSave = async (status: ContentStatus) => {
    setFormError(null);
    if (!title.trim() || !message.trim()) {
      setFormError('Announcement title and message are required.');
      return;
    }
    setSaving(true);
    try {
      let autoNotif: AutoNotificationResult | null = null;
      await saveAnnouncement({ title, audience, message, status }, editingId ?? undefined, admin.email, (result) => {
        autoNotif = result;
      });
      const baseMessage =
        status === 'published'
          ? 'Announcement published to TechTotsGen.'
          : 'Announcement saved as draft.';
      const result = autoNotif as AutoNotificationResult | null;
      if (result?.warning) {
        onNotify(`${baseMessage} Notification issue: ${result.warning}`, 'info');
      } else if (result && result.sent > 0) {
        onNotify(
          `${baseMessage} Notified ${result.sent} ${result.sent === 1 ? 'user' : 'users'}.`,
          'success'
        );
      } else {
        onNotify(baseMessage, 'success');
      }
      resetForm();
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save announcement.');
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (item: AnnouncementRecord) => {
    setEditingId(item.id);
    setTitle(item.title);
    setAudience(item.audience);
    setMessage(item.message);
    setFormError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(deleteTarget.id, deleteTarget.title, admin.email);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onNotify('Announcement deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete announcement.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const unlinkedCount = announcements.filter(
    (item) => item.status === 'published' && !item.post_id
  ).length;

  const handleBackfill = async () => {
    setSyncing(true);
    try {
      const result = await backfillAnnouncementPosts(admin.email);
      if (result.failed > 0) {
        onNotify(
          `Linked ${result.linked}, failed ${result.failed}.${result.error_summary ? ` ${result.error_summary}` : ''}`,
          'error'
        );
      } else if (result.linked > 0) {
        onNotify(
          `Linked ${result.linked} published ${result.linked === 1 ? 'announcement' : 'announcements'} to the feed.`,
          'success'
        );
      } else {
        onNotify('No unlinked published announcements found.', 'info');
      }
      await load();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to link existing announcements.',
        'error'
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Editor Card */}
      <section className="rounded-xl border border-border bg-surface p-6 shadow-[var(--shadow-card)] xl:col-span-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink">
              {editingId ? 'Edit announcement' : 'Create announcement'}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Publish platform updates to all users or specific groups.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-primary hover:underline"
            >
              New draft
            </button>
          )}
        </div>

        {formError && (
          <div className="mt-4">
            <ErrorBanner message={formError} />
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ann-title" className="block text-sm font-medium text-ink">
              Announcement title
            </label>
            <input
              id="ann-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Holiday Learning Schedule & Mentor Hours"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ann-audience" className="block text-sm font-medium text-ink">
              Target audience
            </label>
            <select
              id="ann-audience"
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

          <div className="space-y-1.5">
            <label htmlFor="ann-message" className="block text-sm font-medium text-ink">
              Message
            </label>
            <textarea
              id="ann-message"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write clear, concise update details..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="h-10 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('published')}
              className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? 'Publishing…' : 'Publish announcement'}
            </button>
          </div>
        </div>
      </section>

      {/* Recent Announcements List */}
      <section className="space-y-4 xl:col-span-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-ink">Recent announcements</h3>
          {unlinkedCount > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleBackfill}
              className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-low disabled:opacity-60"
            >
              {syncing
                ? 'Syncing…'
                : `Sync ${unlinkedCount} to feed`}
            </button>
          )}
        </div>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading ? (
          <LoadingRows count={2} />
        ) : announcements.length === 0 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title="No announcements yet"
            description="Create a draft or publish your first update for TechTotsGen learners and parents."
          />
        ) : (
          <div className="space-y-3">
            {announcements.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="text-left text-sm font-bold text-ink hover:text-primary"
                  >
                    {item.title}
                  </button>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-2 line-clamp-3 text-sm text-ink-muted">{item.message}</p>
                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="tabular-nums text-ink-muted">
                    {item.audience} · {formatShortDate(item.published_at || item.created_at)}
                  </span>
                  <div className="flex items-center gap-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="text-ink hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="text-danger hover:underline"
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
        title="Delete announcement?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}".`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
