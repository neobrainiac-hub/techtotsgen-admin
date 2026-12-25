import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Flame, Hash, Search } from 'lucide-react';
import {
  deleteTrendingItem,
  fetchTrendingItems,
  saveTrendingItem,
  updateTrendingStatus,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type {
  AdminProfile,
  ContentStatus,
  TrendingCategory,
  TrendingRecord,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface TrendingViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const TRENDING_CATEGORIES: TrendingCategory[] = [
  'Highlight',
  'Challenge',
  'Video',
  'Event',
  'Project',
  'News',
  'Topic',
];

function safeLinkUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function TrendingView({ admin, onNotify }: TrendingViewProps) {
  const [items, setItems] = useState<TrendingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentStatus>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<TrendingCategory>('Highlight');
  const [tag, setTag] = useState('');
  const [priority, setPriority] = useState('1');
  const [mediaUrl, setMediaUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TrendingRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await fetchTrendingItems());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trending items.');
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
    setSummary('');
    setCategory('Highlight');
    setTag('');
    setPriority('1');
    setMediaUrl('');
    setLinkUrl('');
    setFormError(null);
  };

  const startEdit = (item: TrendingRecord) => {
    setEditingId(item.id);
    setTitle(item.title);
    setSummary(item.summary);
    setCategory(item.category);
    setTag(item.tag ?? '');
    setPriority(String(item.priority));
    setMediaUrl(item.media_url ?? '');
    setLinkUrl(item.link_url ?? '');
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (status: ContentStatus) => {
    setFormError(null);
    if (!title.trim() || !summary.trim()) {
      setFormError('Trending title and summary are required.');
      return;
    }
    setSaving(true);
    try {
      await saveTrendingItem(
        {
          title,
          summary,
          category,
          tag: tag.trim() || null,
          media_url: mediaUrl.trim() || null,
          link_url: linkUrl.trim() || null,
          priority: Number(priority) || 0,
          status,
        },
        editingId ?? undefined,
        admin.email
      );
      onNotify(
        status === 'published'
          ? 'Published to Trending in the main app.'
          : 'Trending post saved as draft.',
        'success'
      );
      resetForm();
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trending post.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: TrendingRecord) => {
    const nextStatus: ContentStatus = item.status === 'published' ? 'draft' : 'published';
    setBusyId(item.id);
    try {
      await updateTrendingStatus(item.id, item.title, nextStatus, admin.email);
      onNotify(
        nextStatus === 'published'
          ? `"${item.title}" is now live in Trending.`
          : `"${item.title}" moved to draft.`,
        'success'
      );
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteTrendingItem(deleteTarget.id, deleteTarget.title, admin.email);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onNotify('Trending item deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete trending item.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.tag ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const publishedCount = useMemo(
    () => items.filter((i) => i.status === 'published').length,
    [items]
  );

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Editor Card */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)] xl:col-span-7">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="ttg-icon-badge mt-0.5 h-10 w-10 shrink-0 rounded-xl">
              <Flame className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </span>
            <div>
              <h2 className="text-xl font-bold text-ink">
                {editingId ? 'Edit trending post' : 'Post to Trending'}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Publish highlights, hot topics, and featured moments reflected in the main TechTotsGen app.
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="shrink-0 text-xs font-semibold text-primary hover:underline"
            >
              New post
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
            <label htmlFor="trend-title" className="block text-sm font-medium text-ink">
              Headline <span className="text-danger">*</span>
            </label>
            <input
              id="trend-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Winter Robotics Showcase Hits 500 Builds"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="trend-category" className="block text-sm font-medium text-ink">
                Category
              </label>
              <select
                id="trend-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TrendingCategory)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {TRENDING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trend-tag" className="block text-sm font-medium text-ink">
                Tag
              </label>
              <div className="relative">
                <Hash className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
                <input
                  id="trend-tag"
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="Robotics"
                  className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-8 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trend-priority" className="block text-sm font-medium text-ink">
                Priority rank
              </label>
              <input
                id="trend-priority"
                type="number"
                min={0}
                max={999}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="tabular-nums h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trend-summary" className="block text-sm font-medium text-ink">
              Summary <span className="text-danger">*</span>
            </label>
            <textarea
              id="trend-summary"
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Write a crisp summary learners will see in the Trending feed..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trend-link" className="block text-sm font-medium text-ink">
              Destination link <span className="font-normal text-ink-subtle">(optional)</span>
            </label>
            <input
              id="trend-link"
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <FileUploadField
            label="Cover image"
            value={mediaUrl}
            onChange={setMediaUrl}
            bucket="images"
            folder="trending"
            accept="image/*"
          />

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
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              <Flame className="h-4 w-4" strokeWidth={1.9} />
              {saving ? 'Publishing…' : editingId ? 'Save & publish' : 'Publish to Trending'}
            </button>
          </div>
        </div>
      </section>

      {/* Live Trending List */}
      <section className="space-y-4 xl:col-span-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold text-ink">Currently trending</h3>
          <span className="tabular-nums text-xs font-medium text-ink-muted">
            {publishedCount} live
          </span>
        </div>

        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trending..."
              className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ContentStatus)}
            className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          >
            <option value="all">All</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading ? (
          <LoadingRows count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Flame className="h-5 w-5" />}
            title="No trending posts yet"
            description={
              items.length === 0
                ? 'Publish your first highlight to feature it in the main app’s Trending feed.'
                : 'No trending items match your current filter.'
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const safeUrl = safeLinkUrl(item.link_url);
              const isBusy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-card)]"
                >
                  {item.media_url && (
                    <img
                      src={item.media_url}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-32 w-full object-cover"
                    />
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="text-left text-sm font-bold text-ink hover:text-primary"
                      >
                        {item.title}
                      </button>
                      <StatusBadge status={item.status} />
                    </div>

                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                      {item.summary}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                      <span>{item.category}</span>
                      {item.tag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-primary">{item.tag}</span>
                        </>
                      )}
                      {item.priority > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Rank {item.priority}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatShortDate(item.published_at || item.created_at)}
                      </span>
                    </div>

                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        Open link
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs font-semibold">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleStatus(item)}
                        className="text-primary hover:underline disabled:opacity-50"
                      >
                        {item.status === 'published' ? 'Move to draft' : 'Publish'}
                      </button>
                      <div className="flex items-center gap-4">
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
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete trending post?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from Trending.`}
        confirmLabel="Delete"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
