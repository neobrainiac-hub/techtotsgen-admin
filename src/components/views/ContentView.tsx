import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { PlayCircle, Plus, Search } from 'lucide-react';
import {
  deleteVideo,
  fetchVideos,
  saveVideo,
  updateVideoStatus,
  type AutoNotificationResult,
  type VideoInput,
} from '../../lib/adminService';
import {
  formatDurationSeconds,
  formatShortDate,
  parseDurationToSeconds,
} from '../../lib/validators';
import type { AdminProfile, ContentStatus, VideoRecord } from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface ContentViewProps {
  admin: AdminProfile;
  openCreateSignal?: number;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface VideoFormState {
  title: string;
  description: string;
  category: string;
  durationText: string;
  thumbnail_url: string;
  video_url: string;
  status: ContentStatus;
}

const EMPTY_FORM: VideoFormState = {
  title: '',
  description: '',
  category: 'Electronics',
  durationText: '',
  thumbnail_url: '',
  video_url: '',
  status: 'draft',
};

const CATEGORIES = ['Electronics', 'Block Coding', 'Robotics', 'Web Basics', 'AI Literacy', 'Maker Lab'];

export function ContentView({ admin, openCreateSignal = 0, onNotify }: ContentViewProps) {
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VideoRecord | null>(null);
  const [form, setForm] = useState<VideoFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<VideoRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchVideos();
      setVideos(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load educational videos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = useCallback(() => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }, []);

  useEffect(() => {
    if (openCreateSignal > 0) {
      openCreate();
    }
  }, [openCreateSignal, openCreate]);

  const openEdit = (video: VideoRecord) => {
    setEditing(video);
    setForm({
      title: video.title,
      description: video.description ?? '',
      category: video.category,
      durationText: formatDurationSeconds(video.duration_seconds),
      thumbnail_url: video.thumbnail_url ?? '',
      video_url: video.video_url,
      status: video.is_published ? 'published' : 'draft',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload: VideoInput = {
        title: form.title,
        description: form.description,
        category: form.category,
        video_url: form.video_url,
        thumbnail_url: form.thumbnail_url,
        duration_seconds: parseDurationToSeconds(form.durationText),
        is_published: form.status === 'published',
      };
      let autoNotif: AutoNotificationResult | null = null;
      await saveVideo(payload, editing?.id, admin.email, (result) => {
        autoNotif = result;
      });
      setModalOpen(false);
      const baseMessage = editing ? 'Video updated.' : 'Video saved to library.';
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
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save video.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishToggle = async (video: VideoRecord) => {
    const nextPublished = !video.is_published;
    try {
      let autoNotif: AutoNotificationResult | null = null;
      await updateVideoStatus(video.id, video.title, nextPublished, admin.email, (result) => {
        autoNotif = result;
      });
      const baseMessage = nextPublished
        ? 'Video published to TechTotsGen.'
        : 'Video moved to drafts.';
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
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update video status.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteVideo(deleteTarget.id, deleteTarget.title, admin.email);
      setDeleteTarget(null);
      onNotify('Video deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete video.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter((v) => {
      const videoStatus: ContentStatus = v.is_published ? 'published' : 'draft';
      if (statusFilter !== 'all' && videoStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        (v.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [videos, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Educational videos</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Upload, organize, and publish video lessons for the TechTotsGen app.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Upload video
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search videos by title or category..."
            className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ContentStatus)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-44"
        >
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<PlayCircle className="h-5 w-5" />}
          title="No videos found"
          description={
            videos.length === 0
              ? 'Upload your first educational video to make it available in TechTotsGen.'
              : 'Try adjusting your search or status filter.'
          }
          action={
            videos.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                <Plus className="h-4 w-4" />
                Upload video
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-canvas text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  <tr>
                    <th className="px-5 py-3">Video</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Added</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filtered.map((video) => (
                    <tr key={video.id} className="hover:bg-surface-low/30">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {video.thumbnail_url ? (
                            <img
                              src={video.thumbnail_url}
                              alt={video.title}
                              className="h-11 w-16 shrink-0 rounded-md border border-border-subtle object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-16 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                              <PlayCircle className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">{video.title}</p>
                            <p className="tabular-nums truncate text-xs text-ink-muted">
                              {formatDurationSeconds(video.duration_seconds) || 'Video lesson'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-ink-muted">{video.category}</td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={video.is_published ? 'published' : 'draft'} />
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-ink-muted">
                        {formatShortDate(video.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-3 text-xs font-semibold">
                          {!video.is_published && (
                            <button
                              type="button"
                              onClick={() => handlePublishToggle(video)}
                              className="text-primary hover:underline"
                            >
                              Publish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(video)}
                            className="text-ink hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(video)}
                            className="text-danger hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((video) => (
              <div
                key={video.id}
                className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{video.title}</p>
                    <p className="tabular-nums mt-0.5 text-xs text-ink-muted">
                      {video.category}
                      {formatDurationSeconds(video.duration_seconds)
                        ? ` · ${formatDurationSeconds(video.duration_seconds)}`
                        : ''}
                    </p>
                  </div>
                  <StatusBadge status={video.is_published ? 'published' : 'draft'} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="tabular-nums text-ink-muted">
                    {formatShortDate(video.created_at)}
                  </span>
                  <div className="flex items-center gap-4 font-semibold">
                    {!video.is_published && (
                      <button
                        type="button"
                        onClick={() => handlePublishToggle(video)}
                        className="text-primary"
                      >
                        Publish
                      </button>
                    )}
                    <button type="button" onClick={() => openEdit(video)} className="text-ink">
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(video)}
                      className="text-danger"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit video' : 'Upload video'}
        description="Videos marked as Published appear in the main TechTotsGen app."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Title <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Building Your First LED Circuit"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Duration</label>
              <input
                type="text"
                value={form.durationText}
                onChange={(e) => setForm((p) => ({ ...p, durationText: e.target.value }))}
                placeholder="e.g., 08:42"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <FileUploadField
            label="Video file or URL"
            value={form.video_url}
            onChange={(url) => setForm((p) => ({ ...p, video_url: url }))}
            bucket="videos"
            folder="lessons"
            accept="video/*"
            required
          />

          <FileUploadField
            label="Thumbnail image"
            value={form.thumbnail_url ?? ''}
            onChange={(url) => setForm((p) => ({ ...p, thumbnail_url: url }))}
            bucket="videoThumbnails"
            folder="video-thumbnails"
            accept="image/*"
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Description</label>
            <textarea
              rows={3}
              value={form.description ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Brief overview of what learners will build or explore..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Publication status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as ContentStatus }))}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-surface-low"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Save video'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete video?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from the content library.`}
        confirmLabel="Delete video"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
