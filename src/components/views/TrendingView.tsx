import { useCallback, useEffect, useMemo, useState } from 'react';
import { Flame, Search } from 'lucide-react';
import {
  deleteTrendingItem,
  fetchTrendingItems,
  saveTrendingItem,
  updateTrendingStatus,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type { AdminProfile, ContentStatus, TrendingRecord } from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface TrendingViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

// Values stored in public.trending_content.target_type.
const TARGET_TYPES: Array<{ value: string; label: string }> = [
  { value: 'video', label: 'Video' },
  { value: 'event', label: 'Event' },
  { value: 'resource', label: 'Learning Resource' },
  { value: 'post', label: 'Community Post' },
  { value: 'challenge', label: 'Challenge' },
];

function targetTypeLabel(value: string): string {
  return TARGET_TYPES.find((t) => t.value === value)?.label ?? value;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function TrendingView({ admin, onNotify }: TrendingViewProps) {
  const [items, setItems] = useState<TrendingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetType, setTargetType] = useState('video');
  const [targetId, setTargetId] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [isActive, setIsActive] = useState(true);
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
    setTargetType('video');
    setTargetId('');
    setSortOrder('1');
    setStartsAt('');
    setEndsAt('');
    setIsActive(true);
    setFormError(null);
  };

  const startEdit = (item: TrendingRecord) => {
    setEditingId(item.id);
    setTargetType(item.target_type);
    setTargetId(item.target_id);
    setSortOrder(String(item.sort_order));
    setStartsAt(toLocalInput(item.starts_at));
    setEndsAt(toLocalInput(item.ends_at));
    setIsActive(item.is_active);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async () => {
    setFormError(null);
    if (!targetId.trim()) {
      setFormError('Paste the ID of the content you want to feature.');
      return;
    }
    const startIso = fromLocalInput(startsAt);
    const endIso = fromLocalInput(endsAt);
    if (startIso && endIso && new Date(endIso) <= new Date(startIso)) {
      setFormError('End time must be after the start time.');
      return;
    }

    setSaving(true);
    try {
      await saveTrendingItem(
        {
          target_type: targetType,
          target_id: targetId.trim(),
          sort_order: Number(sortOrder) || 0,
          is_active: isActive,
          starts_at: startIso,
          ends_at: endIso,
        },
        editingId ?? undefined,
        admin
      );
      onNotify(
        editingId ? 'Trending entry updated.' : 'Added to Trending in the main app.',
        'success'
      );
      resetForm();
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trending entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: TrendingRecord) => {
    const nextStatus: ContentStatus = item.is_active ? 'draft' : 'published';
    setBusyId(item.id);
    try {
      await updateTrendingStatus(item.id, item.title, nextStatus, admin);
      onNotify(
        nextStatus === 'published'
          ? `"${item.title}" is now live in Trending.`
          : `"${item.title}" hidden from Trending.`,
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
      onNotify('Trending entry removed.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete trending entry.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeFilter === 'active' && !item.is_active) return false;
      if (activeFilter === 'inactive' && item.is_active) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.target_type.toLowerCase().includes(q) ||
        item.target_id.toLowerCase().includes(q)
      );
    });
  }, [items, search, activeFilter]);

  const activeCount = useMemo(() => items.filter((i) => i.is_active).length, [items]);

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
                {editingId ? 'Edit trending entry' : 'Add to Trending'}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Feature existing videos, events, resources, posts, or challenges in the main
                app’s Trending feed.
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="shrink-0 text-xs font-semibold text-primary hover:underline"
            >
              New entry
            </button>
          )}
        </div>

        {formError && (
          <div className="mt-4">
            <ErrorBanner message={formError} />
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="trend-type" className="block text-sm font-medium text-ink">
                Content type
              </label>
              <select
                id="trend-type"
                value={targetType}
                onChange={(e) => setTargetType(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {TARGET_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="trend-target" className="block text-sm font-medium text-ink">
                Content ID <span className="text-danger">*</span>
              </label>
              <input
                id="trend-target"
                type="text"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                placeholder="Paste the video, event, resource, or post ID"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 font-mono text-sm text-ink placeholder:font-sans placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="trend-order" className="block text-sm font-medium text-ink">
                Sort order
              </label>
              <input
                id="trend-order"
                type="number"
                min={0}
                max={999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="tabular-nums h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
              <p className="text-xs text-ink-subtle">Lower numbers appear first.</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trend-starts" className="block text-sm font-medium text-ink">
                Starts at <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="trend-starts"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trend-ends" className="block text-sm font-medium text-ink">
                Ends at <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="trend-ends"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            <span>Show in Trending now</span>
          </label>

          <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
            {editingId && (
              <button
                type="button"
                disabled={saving}
                onClick={resetForm}
                className="h-10 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              <Flame className="h-4 w-4" strokeWidth={1.9} />
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add to Trending'}
            </button>
          </div>
        </div>
      </section>

      {/* Live Trending List */}
      <section className="space-y-4 xl:col-span-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold text-ink">Currently trending</h3>
          <span className="tabular-nums text-xs font-medium text-ink-muted">
            {activeCount} active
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
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {loading ? (
          <LoadingRows count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Flame className="h-5 w-5" />}
            title="No trending entries yet"
            description={
              items.length === 0
                ? 'Feature your first video, event, or post to show it in the main app’s Trending feed.'
                : 'No trending entries match your current filter.'
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="text-left text-sm font-bold text-ink hover:text-primary"
                    >
                      {item.title}
                    </button>
                    <StatusBadge status={item.is_active ? 'active' : 'Inactive'} />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                    <span>{targetTypeLabel(item.target_type)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.target_id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Order {item.sort_order}</span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                    <span className="tabular-nums">Added {formatShortDate(item.created_at)}</span>
                    {item.starts_at && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          From {formatShortDate(item.starts_at)}
                        </span>
                      </>
                    )}
                    {item.ends_at && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Until {formatShortDate(item.ends_at)}</span>
                      </>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs font-semibold">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleStatus(item)}
                      className="text-primary hover:underline disabled:opacity-50"
                    >
                      {item.is_active ? 'Hide from Trending' : 'Show in Trending'}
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
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete trending entry?"
        description={`This will remove "${deleteTarget?.title ?? ''}" from Trending.`}
        confirmLabel="Delete"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
