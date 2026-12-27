import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  FileText,
  Film,
  Flame,
  Search,
} from 'lucide-react';
import {
  deleteTrendingEntry,
  fetchPosts,
  fetchTrendingContent,
  fetchVideos,
  updateTrendingEntry,
  upsertTrendingEntry,
} from '../../lib/adminService';
import { formatDurationSeconds, formatShortDate } from '../../lib/validators';
import type {
  AdminProfile,
  PostRecord,
  TrendingContentRecord,
  TrendingTargetType,
  VideoRecord,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface TrendingViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type TrendingFilter = 'all' | 'active' | 'inactive' | 'post' | 'video';

interface SelectableContentItem {
  id: string;
  targetType: TrendingTargetType;
  title: string;
  subtitle: string | null;
  thumbnailUrl: string | null;
  statusLabel: string;
}

function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function localInputToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatScheduleLabel(startsAt: string | null, endsAt: string | null): string | null {
  if (!startsAt && !endsAt) return null;
  if (startsAt && endsAt) return `${formatShortDate(startsAt)} – ${formatShortDate(endsAt)}`;
  if (startsAt) return `Starts ${formatShortDate(startsAt)}`;
  return `Expires ${formatShortDate(endsAt)}`;
}

function isExpired(endsAt: string | null): boolean {
  if (!endsAt) return false;
  const endMs = new Date(endsAt).getTime();
  return !Number.isNaN(endMs) && endMs < Date.now();
}

function ContentThumbnail({
  src,
  alt,
  type,
  className = 'h-12 w-12',
}: {
  src: string | null;
  alt: string;
  type: TrendingTargetType;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-xl border border-border-subtle object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${className} inline-flex shrink-0 items-center justify-center rounded-xl border border-border-subtle bg-canvas text-ink-subtle`}
    >
      {type === 'video' ? (
        <Film className="h-4 w-4" strokeWidth={1.75} />
      ) : (
        <FileText className="h-4 w-4" strokeWidth={1.75} />
      )}
    </span>
  );
}

function mapPostToOption(post: PostRecord): SelectableContentItem {
  const snippet = post.content.trim().slice(0, 72);
  const title =
    post.title?.trim() ||
    (snippet ? `${snippet}${post.content.trim().length > 72 ? '…' : ''}` : 'Untitled post');
  return {
    id: post.id,
    targetType: 'post',
    title,
    subtitle: [post.author_name, post.category].filter(Boolean).join(' · ') || null,
    thumbnailUrl: post.media_type === 'image' ? post.media_url : null,
    statusLabel: post.status,
  };
}

function mapVideoToOption(video: VideoRecord): SelectableContentItem {
  return {
    id: video.id,
    targetType: 'video',
    title: video.title || 'Untitled video',
    subtitle:
      [video.category, formatDurationSeconds(video.duration_seconds)]
        .filter(Boolean)
        .join(' · ') || null,
    thumbnailUrl: video.thumbnail_url ?? null,
    statusLabel: video.is_published ? 'published' : 'draft',
  };
}

export function TrendingView({ admin, onNotify }: TrendingViewProps) {
  const [entries, setEntries] = useState<TrendingContentRecord[]>([]);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [videos, setVideos] = useState<VideoRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [listSearch, setListSearch] = useState('');
  const [filter, setFilter] = useState<TrendingFilter>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<TrendingTargetType>('post');
  const [targetId, setTargetId] = useState('');
  const [pickerSearch, setPickerSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TrendingContentRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setCatalogLoading(true);
    setError(null);
    setCatalogError(null);

    const [trendingRes, postsRes, videosRes] = await Promise.allSettled([
      fetchTrendingContent(),
      fetchPosts(),
      fetchVideos(),
    ]);

    if (trendingRes.status === 'fulfilled') {
      setEntries(trendingRes.value);
    } else {
      const reason = trendingRes.reason;
      setError(
        reason instanceof Error ? reason.message : 'Unable to load trending entries from Supabase.'
      );
    }
    setLoading(false);

    const catalogErrors: string[] = [];
    if (postsRes.status === 'fulfilled') {
      setPosts(postsRes.value);
    } else {
      const reason = postsRes.reason;
      catalogErrors.push(
        reason instanceof Error ? reason.message : 'Unable to load available posts.'
      );
    }

    if (videosRes.status === 'fulfilled') {
      setVideos(videosRes.value);
    } else {
      const reason = videosRes.reason;
      catalogErrors.push(
        reason instanceof Error ? reason.message : 'Unable to load available videos.'
      );
    }

    if (catalogErrors.length > 0) {
      setCatalogError(catalogErrors.join(' '));
    }
    setCatalogLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const entryKeyMap = useMemo(() => {
    const map = new Map<string, TrendingContentRecord>();
    for (const e of entries) {
      map.set(`${e.target_type}:${e.target_id}`, e);
    }
    return map;
  }, [entries]);

  const nextSortOrder = useMemo(() => {
    if (entries.length === 0) return 1;
    const maxOrder = Math.max(...entries.map((e) => e.sort_order));
    return Math.max(1, maxOrder + 1);
  }, [entries]);

  const selectableOptions = useMemo<SelectableContentItem[]>(() => {
    const base =
      targetType === 'video' ? videos.map(mapVideoToOption) : posts.map(mapPostToOption);
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle ?? '').toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [targetType, posts, videos, pickerSearch]);

  const selectedOption = useMemo<SelectableContentItem | null>(() => {
    if (!targetId) return null;
    const source =
      targetType === 'video' ? videos.map(mapVideoToOption) : posts.map(mapPostToOption);
    const found = source.find((item) => item.id === targetId);
    if (found) return found;
    const existing = entries.find((e) => e.id === editingId || (e.target_type === targetType && e.target_id === targetId));
    if (existing) {
      return {
        id: existing.target_id,
        targetType: existing.target_type,
        title: existing.target_title,
        subtitle: existing.target_subtitle,
        thumbnailUrl: existing.target_thumbnail_url,
        statusLabel: existing.target_missing ? 'unavailable' : existing.is_active ? 'active' : 'inactive',
      };
    }
    return null;
  }, [targetType, targetId, posts, videos, entries, editingId]);

  const existingDuplicate = useMemo(() => {
    if (!targetId) return null;
    return entryKeyMap.get(`${targetType}:${targetId}`) ?? null;
  }, [entryKeyMap, targetType, targetId]);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setTargetId('');
    setPickerSearch('');
    setSortOrder(String(nextSortOrder));
    setIsActive(true);
    setStartsAt('');
    setEndsAt('');
    setFormError(null);
  }, [nextSortOrder]);

  useEffect(() => {
    if (!editingId && !targetId && entries.length > 0 && sortOrder === '0') {
      setSortOrder(String(nextSortOrder));
    }
  }, [editingId, targetId, entries.length, nextSortOrder, sortOrder]);

  const startEdit = (entry: TrendingContentRecord) => {
    setEditingId(entry.id);
    setTargetType(entry.target_type);
    setTargetId(entry.target_id);
    setPickerSearch('');
    setSortOrder(String(entry.sort_order));
    setIsActive(entry.is_active);
    setStartsAt(isoToLocalInput(entry.starts_at));
    setEndsAt(isoToLocalInput(entry.ends_at));
    setFormError(null);
    setFormSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectContent = (item: SelectableContentItem) => {
    setFormError(null);
    setFormSuccess(null);
    setTargetType(item.targetType);
    setTargetId(item.id);
    const existing = entryKeyMap.get(`${item.targetType}:${item.id}`);
    if (existing) {
      setEditingId(existing.id);
      setSortOrder(String(existing.sort_order));
      setIsActive(existing.is_active);
      setStartsAt(isoToLocalInput(existing.starts_at));
      setEndsAt(isoToLocalInput(existing.ends_at));
    } else {
      setEditingId(null);
      setSortOrder(String(nextSortOrder));
    }
  };

  const handleTypeChange = (nextType: TrendingTargetType) => {
    if (nextType === targetType) return;
    setTargetType(nextType);
    setTargetId('');
    setEditingId(null);
    setPickerSearch('');
    setFormError(null);
    setFormSuccess(null);
  };

  const handleSave = async () => {
    setFormError(null);
    setFormSuccess(null);

    if (!targetId) {
      setFormError(`Please select a ${targetType} from the list below.`);
      return;
    }

    const parsedStart = localInputToIso(startsAt);
    const parsedEnd = localInputToIso(endsAt);
    if (parsedStart && parsedEnd && new Date(parsedEnd).getTime() < new Date(parsedStart).getTime()) {
      setFormError('Expiry date must be later than or equal to the start date.');
      return;
    }

    const numericOrder = Number(sortOrder);
    const cleanOrder = Number.isFinite(numericOrder) ? Math.max(0, Math.round(numericOrder)) : 0;

    setSaving(true);
    try {
      const result = await upsertTrendingEntry(
        {
          target_type: targetType,
          target_id: targetId,
          sort_order: cleanOrder,
          is_active: isActive,
          starts_at: parsedStart,
          ends_at: parsedEnd,
        },
        admin.id,
        admin.email,
        editingId ?? undefined,
        selectedOption?.title
      );

      const message =
        result.mode === 'updated'
          ? 'Trending entry updated.'
          : `${targetType === 'video' ? 'Video' : 'Post'} added to Trending.`;
      setFormSuccess(message);
      onNotify(message, 'success');
      resetForm();
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trending entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (entry: TrendingContentRecord) => {
    const nextActive = !entry.is_active;
    setBusyId(entry.id);
    try {
      await updateTrendingEntry(
        entry.id,
        { is_active: nextActive },
        entry.target_title,
        admin.email
      );
      onNotify(
        nextActive
          ? `"${entry.target_title}" is now active in Trending.`
          : `"${entry.target_title}" deactivated.`,
        'success'
      );
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update active status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveOrder = async (entry: TrendingContentRecord, direction: 'up' | 'down') => {
    const currentIndex = entries.findIndex((e) => e.id === entry.id);
    const swapIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex < 0 || swapIndex < 0 || swapIndex >= entries.length) return;

    const neighbor = entries[swapIndex];
    const currentOrder = entry.sort_order;
    const neighborOrder = neighbor.sort_order;

    let nextEntryOrder = neighborOrder;
    let nextNeighborOrder = currentOrder;
    if (nextEntryOrder === nextNeighborOrder) {
      nextEntryOrder = direction === 'up' ? Math.max(0, currentOrder - 1) : currentOrder + 1;
      nextNeighborOrder = direction === 'up' ? nextEntryOrder + 1 : Math.max(0, nextEntryOrder - 1);
    }

    setBusyId(entry.id);
    try {
      await Promise.all([
        updateTrendingEntry(entry.id, { sort_order: nextEntryOrder }, entry.target_title, admin.email),
        updateTrendingEntry(
          neighbor.id,
          { sort_order: nextNeighborOrder },
          neighbor.target_title,
          admin.email
        ),
      ]);
      onNotify('Display order updated.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update display order.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteTrendingEntry(deleteTarget.id, deleteTarget.target_title, admin.email);
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      onNotify('Removed from Trending.', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove trending entry.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return entries.filter((item) => {
      if (filter === 'active' && !item.is_active) return false;
      if (filter === 'inactive' && item.is_active) return false;
      if (filter === 'post' && item.target_type !== 'post') return false;
      if (filter === 'video' && item.target_type !== 'video') return false;
      if (!q) return true;
      return (
        item.target_title.toLowerCase().includes(q) ||
        (item.target_subtitle ?? '').toLowerCase().includes(q) ||
        item.target_type.toLowerCase().includes(q) ||
        item.target_id.toLowerCase().includes(q)
      );
    });
  }, [entries, listSearch, filter]);

  const activeCount = useMemo(() => entries.filter((e) => e.is_active).length, [entries]);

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
                Feature existing posts and videos from your app, control display order, and schedule visibility.
              </p>
            </div>
          </div>
          {(editingId || targetId) && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormSuccess(null);
              }}
              className="shrink-0 text-xs font-semibold text-primary hover:underline"
            >
              Clear selection
            </button>
          )}
        </div>

        {formError && (
          <div className="mt-4">
            <ErrorBanner message={formError} />
          </div>
        )}

        {formSuccess && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-success-ink/20 bg-success-bg px-4 py-3 text-sm font-medium text-success-ink"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}

        <div className="mt-6 space-y-5">
          {/* Content Type Switcher */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-ink">
              Content type <span className="text-danger">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {(['post', 'video'] as TrendingTargetType[]).map((type) => {
                const selected = targetType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleTypeChange(type)}
                    className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg border text-sm font-semibold transition-colors ${
                      selected
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-surface text-ink hover:bg-surface-low'
                    }`}
                  >
                    {type === 'video' ? (
                      <Film className="h-4 w-4" strokeWidth={1.85} />
                    ) : (
                      <FileText className="h-4 w-4" strokeWidth={1.85} />
                    )}
                    {type === 'video' ? 'Video' : 'Post'}
                    <span
                      className={`tabular-nums text-xs font-medium ${
                        selected ? 'text-white/85' : 'text-ink-subtle'
                      }`}
                    >
                      ({type === 'video' ? videos.length : posts.length})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Preview */}
          {selectedOption && (
            <div className="flex items-center gap-3 rounded-xl border border-primary/25 bg-canvas p-3">
              <ContentThumbnail
                src={selectedOption.thumbnailUrl}
                alt={selectedOption.title}
                type={selectedOption.targetType}
                className="h-12 w-12"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">{selectedOption.title}</p>
                  <span className="rounded-md bg-info-bg px-2 py-0.5 text-[11px] font-semibold text-info-ink capitalize">
                    {selectedOption.targetType}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-muted">
                  {selectedOption.subtitle || selectedOption.id}
                </p>
                {existingDuplicate && (
                  <p className="mt-1 text-xs font-medium text-primary">
                    Already in Trending — saving will update its existing entry.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Available Posts / Videos Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="trend-picker-search" className="block text-sm font-medium text-ink">
                Select {targetType === 'video' ? 'a video' : 'a post'} <span className="text-danger">*</span>
              </label>
              <span className="tabular-nums text-xs text-ink-subtle">
                {selectableOptions.length} available
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <input
                id="trend-picker-search"
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder={`Search ${targetType === 'video' ? 'videos' : 'posts'} by title or ID...`}
                className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>

            {catalogError && <ErrorBanner message={catalogError} onRetry={loadAll} />}

            <div className="max-h-60 overflow-y-auto rounded-xl border border-border bg-canvas p-1.5">
              {catalogLoading ? (
                <div className="p-2">
                  <LoadingRows count={3} />
                </div>
              ) : selectableOptions.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-ink-muted">
                  No {targetType === 'video' ? 'videos' : 'posts'} found
                  {pickerSearch.trim() ? ' matching your search.' : ' in Supabase.'}
                </p>
              ) : (
                <div className="space-y-1">
                  {selectableOptions.map((item) => {
                    const isSelected = targetId === item.id;
                    const alreadyTrending = entryKeyMap.has(`${item.targetType}:${item.id}`);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectContent(item)}
                        className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-primary/10 ring-1 ring-primary/40'
                            : 'hover:bg-surface'
                        }`}
                      >
                        <ContentThumbnail
                          src={item.thumbnailUrl}
                          alt={item.title}
                          type={item.targetType}
                          className="h-10 w-10"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {item.subtitle || item.statusLabel}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {alreadyTrending && (
                            <span className="rounded-md bg-warning-bg px-2 py-0.5 text-[11px] font-semibold text-warning-ink">
                              Trending
                            </span>
                          )}
                          <StatusBadge status={item.statusLabel} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Sort Order & Active Toggle */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="trend-sort-order" className="block text-sm font-medium text-ink">
                Display order
              </label>
              <input
                id="trend-sort-order"
                type="number"
                min={0}
                max={9999}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="tabular-nums h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
              <p className="text-xs text-ink-subtle">Lower numbers appear first in Trending.</p>
            </div>

            <div className="flex flex-col justify-between space-y-1.5">
              <span className="block text-sm font-medium text-ink">Visibility</span>
              <label className="flex h-10 cursor-pointer items-center justify-between rounded-lg border border-border bg-surface px-3">
                <span className="text-sm font-medium text-ink">
                  {isActive ? 'Active (visible in app)' : 'Inactive (hidden)'}
                </span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
              </label>
              <p className="text-xs text-ink-subtle">Toggle off to pause without removing.</p>
            </div>
          </div>

          {/* Optional Schedule Dates */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="trend-starts-at" className="block text-sm font-medium text-ink">
                Start date <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="trend-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trend-ends-at" className="block text-sm font-medium text-ink">
                Expiry date <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="trend-ends-at"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
            {(editingId || targetId) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  resetForm();
                  setFormSuccess(null);
                }}
                className="h-10 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={saving || !targetId}
              onClick={handleSave}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              <Flame className="h-4 w-4" strokeWidth={1.9} />
              {saving
                ? 'Saving…'
                : editingId || existingDuplicate
                  ? 'Update trending entry'
                  : 'Add to Trending'}
            </button>
          </div>
        </div>
      </section>

      {/* Live Trending List */}
      <section className="space-y-4 xl:col-span-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold text-ink">Currently trending</h3>
          <span className="tabular-nums text-xs font-medium text-ink-muted">
            {activeCount} active · {entries.length} total
          </span>
        </div>

        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="Search trending..."
              className="h-9 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as TrendingFilter)}
            className="h-9 rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="post">Posts</option>
            <option value="video">Videos</option>
          </select>
        </div>

        {error && <ErrorBanner message={error} onRetry={loadAll} />}

        {loading ? (
          <LoadingRows count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Flame className="h-5 w-5" />}
            title="No trending entries yet"
            description={
              entries.length === 0
                ? 'Select a post or video on the left to feature it in the main app’s Trending feed.'
                : 'No trending entries match your current filter.'
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((entry) => {
              const globalIndex = entries.findIndex((e) => e.id === entry.id);
              const isFirst = globalIndex <= 0;
              const isLast = globalIndex >= entries.length - 1;
              const isBusy = busyId === entry.id;
              const scheduleLabel = formatScheduleLabel(entry.starts_at, entry.ends_at);
              const expired = isExpired(entry.ends_at);

              return (
                <article
                  key={entry.id}
                  className="overflow-hidden rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-start gap-3">
                    <ContentThumbnail
                      src={entry.target_thumbnail_url}
                      alt={entry.target_title}
                      type={entry.target_type}
                      className="h-14 w-14"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="line-clamp-2 text-left text-sm font-bold text-ink hover:text-primary"
                        >
                          {entry.target_title}
                        </button>
                        <StatusBadge status={entry.is_active ? 'active' : 'inactive'} />
                      </div>

                      {entry.target_subtitle && (
                        <p className="mt-1 truncate text-xs text-ink-muted">
                          {entry.target_subtitle}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle">
                        <span className="inline-flex items-center gap-1 font-semibold capitalize text-primary">
                          {entry.target_type === 'video' ? (
                            <Film className="h-3 w-3" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          {entry.target_type}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-medium text-ink">
                          Order #{entry.sort_order}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatShortDate(entry.created_at)}</span>
                      </div>

                      {scheduleLabel && (
                        <p
                          className={`mt-1.5 inline-flex items-center gap-1 text-xs ${
                            expired ? 'font-medium text-danger' : 'text-ink-muted'
                          }`}
                        >
                          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {scheduleLabel}
                            {expired ? ' (Expired)' : ''}
                          </span>
                        </p>
                      )}

                      {entry.target_missing && (
                        <p className="mt-1.5 text-xs font-medium text-warning-ink">
                          Referenced {entry.target_type} was deleted or is not accessible.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleActive(entry)}
                        className="text-primary hover:underline disabled:opacity-50"
                      >
                        {entry.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <span className="text-border" aria-hidden="true">
                        |
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || isFirst}
                        onClick={() => handleMoveOrder(entry, 'up')}
                        title="Move up"
                        aria-label={`Move ${entry.target_title} up`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface text-ink hover:bg-surface-low disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || isLast}
                        onClick={() => handleMoveOrder(entry, 'down')}
                        title="Move down"
                        aria-label={`Move ${entry.target_title} down`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface text-ink hover:bg-surface-low disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        className="text-ink hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(entry)}
                        className="text-danger hover:underline"
                      >
                        Remove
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
        title="Remove from Trending?"
        description={`This will remove "${deleteTarget?.target_title ?? ''}" from Trending without deleting the original ${deleteTarget?.target_type ?? 'content'}.`}
        confirmLabel="Remove"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
