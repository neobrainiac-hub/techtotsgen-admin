import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldBan,
  Trash2,
  Video as VideoIcon,
} from 'lucide-react';
import { deletePost, fetchPosts, setPostRestriction } from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type { AdminProfile, PostRecord, PostStatus } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog, Drawer, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface PostsViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const RESTRICTION_PRESETS = [
  'Inappropriate content for young learners',
  'Safety or privacy concern',
  'Spam or off-topic promotion',
  'Unverified or misleading information',
];

function getPostLabel(post: PostRecord): string {
  if (post.title) return post.title;
  const trimmed = post.content.trim();
  if (trimmed) return trimmed.length > 54 ? `${trimmed.slice(0, 54)}…` : trimmed;
  return `Post ${post.id.slice(0, 8)}`;
}

function safeExternalUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function PostMediaPreview({
  url,
  type,
  compact = false,
}: {
  url: string | null;
  type: PostRecord['media_type'];
  compact?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = safeExternalUrl(url);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  if (!safeUrl) return null;

  if (compact) {
    if (type === 'image' && !imgFailed) {
      return (
        <img
          src={safeUrl}
          alt="Post attachment"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-12 w-12 shrink-0 rounded-lg border border-border-subtle object-cover"
        />
      );
    }
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-canvas text-ink-muted">
        {type === 'video' ? (
          <VideoIcon className="h-5 w-5" />
        ) : type === 'image' ? (
          <ImageIcon className="h-5 w-5" />
        ) : (
          <ExternalLink className="h-4 w-4" />
        )}
      </div>
    );
  }

  if (type === 'image' && !imgFailed) {
    return (
      <div className="overflow-hidden rounded-xl border border-border-subtle bg-canvas">
        <img
          src={safeUrl}
          alt="Post media attachment"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="max-h-72 w-full object-contain"
        />
      </div>
    );
  }

  if (type === 'video') {
    return (
      <div className="overflow-hidden rounded-xl border border-border-subtle bg-canvas">
        <video
          src={safeUrl}
          controls
          preload="metadata"
          className="max-h-72 w-full bg-black/90"
        />
      </div>
    );
  }

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-sm font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary-soft/40"
    >
      <span className="truncate">{safeUrl}</span>
      <ExternalLink className="h-4 w-4 shrink-0" />
    </a>
  );
}

export function PostsView({ admin, onNotify }: PostsViewProps) {
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PostStatus>('all');

  const [selected, setSelected] = useState<PostRecord | null>(null);
  const [restrictTarget, setRestrictTarget] = useState<PostRecord | null>(null);
  const [restrictReason, setRestrictReason] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<PostRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PostRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPosts(await fetchPosts());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load community posts from Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    let restricted = 0;
    let flagged = 0;
    for (const p of posts) {
      if (p.is_restricted || p.status === 'restricted' || p.status === 'hidden') {
        restricted += 1;
      }
      if (p.status === 'flagged' || p.report_count > 0) {
        flagged += 1;
      }
    }
    return { total: posts.length, restricted, flagged };
  }, [posts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((post) => {
      if (statusFilter === 'flagged') {
        if (post.status !== 'flagged' && post.report_count === 0) return false;
      } else if (statusFilter !== 'all' && post.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        post.author_name.toLowerCase().includes(q) ||
        (post.author_username ?? '').toLowerCase().includes(q) ||
        (post.title ?? '').toLowerCase().includes(q) ||
        post.content.toLowerCase().includes(q) ||
        (post.category ?? '').toLowerCase().includes(q) ||
        post.id.toLowerCase().includes(q)
      );
    });
  }, [posts, search, statusFilter]);

  const openRestrictModal = (post: PostRecord) => {
    setRestrictTarget(post);
    setRestrictReason(post.restriction_reason ?? '');
  };

  const handleConfirmRestrict = async (e: FormEvent) => {
    e.preventDefault();
    if (!restrictTarget) return;
    setBusy(true);
    try {
      const updated = await setPostRestriction(
        restrictTarget,
        true,
        restrictReason.trim() || null,
        admin.email
      );
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSelected((prev) => (prev?.id === updated.id ? updated : prev));
      setRestrictTarget(null);
      setRestrictReason('');
      onNotify('Post restricted and hidden from learners.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to restrict this post.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    try {
      const updated = await setPostRestriction(
        restoreTarget,
        false,
        null,
        admin.email
      );
      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSelected((prev) => (prev?.id === updated.id ? updated : prev));
      setRestoreTarget(null);
      onNotify('Post restored to published status.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to restore this post.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deletePost(deleteTarget.id, getPostLabel(deleteTarget), admin.email);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setSelected((prev) => (prev?.id === deleteTarget.id ? null : prev));
      setDeleteTarget(null);
      onNotify('Post permanently deleted.', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to delete this post.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Community posts</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Review, restrict, or permanently remove posts published across the main TechTotsGen app.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-low disabled:opacity-60 sm:w-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Compact moderation summary strip */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-[var(--shadow-card)] sm:p-4">
          <p className="text-xs font-medium text-ink-muted">Total posts</p>
          <p className="tabular-nums mt-1 font-display text-xl font-bold text-ink sm:text-2xl">
            {loading ? '—' : counts.total.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-[var(--shadow-card)] sm:p-4">
          <p className="text-xs font-medium text-ink-muted">Restricted</p>
          <p className="tabular-nums mt-1 font-display text-xl font-bold text-danger-ink sm:text-2xl">
            {loading ? '—' : counts.restricted.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3.5 shadow-[var(--shadow-card)] sm:p-4">
          <p className="text-xs font-medium text-ink-muted">Flagged</p>
          <p className="tabular-nums mt-1 font-display text-xl font-bold text-warning-ink sm:text-2xl">
            {loading ? '—' : counts.flagged.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by author, content, title, or category..."
            className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | PostStatus)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-44"
        >
          <option value="all">All statuses</option>
          <option value="published">Published</option>
          <option value="restricted">Restricted</option>
          <option value="flagged">Flagged / Reported</option>
          <option value="hidden">Hidden</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5" />}
          title="No posts found"
          description={
            posts.length === 0
              ? 'Posts published by learners, parents, and educators across the main app will appear here for moderation.'
              : 'No posts match your current search or status filter.'
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3">Post</th>
                  <th className="px-4 py-3">Author</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Posted</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((post) => (
                  <tr
                    key={post.id}
                    className={
                      post.is_restricted
                        ? 'bg-danger-bg/15 hover:bg-danger-bg/25'
                        : 'hover:bg-surface-low/30'
                    }
                  >
                    <td className="max-w-sm px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setSelected(post)}
                        className="flex w-full items-start gap-3 text-left"
                      >
                        <PostMediaPreview url={post.media_url} type={post.media_type} compact />
                        <div className="min-w-0 flex-1">
                          {post.title && (
                            <p className="truncate font-semibold text-ink">{post.title}</p>
                          )}
                          <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
                            {post.content || (post.media_url ? 'Media attachment' : 'Empty post')}
                          </p>
                          {post.category && (
                            <span className="mt-1 inline-block text-[11px] font-medium capitalize text-primary">
                              {post.category.replace(/_/g, ' ')}
                            </span>
                          )}
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          src={post.author_avatar_url}
                          name={post.author_name}
                          email={post.author_username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{post.author_name}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {post.author_username ? `@${post.author_username}` : 'Member'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="tabular-nums flex items-center gap-3 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1" title="Likes">
                          <Heart className="h-3.5 w-3.5" />
                          {post.like_count}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Comments">
                          <MessageSquare className="h-3.5 w-3.5" />
                          {post.comment_count}
                        </span>
                        {post.report_count > 0 && (
                          <span
                            className="inline-flex items-center gap-1 font-semibold text-warning-ink"
                            title="Reports"
                          >
                            <Flag className="h-3.5 w-3.5" />
                            {post.report_count}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={post.status} />
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-ink-muted">
                      {formatShortDate(post.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelected(post)}
                          className="rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-soft"
                        >
                          Inspect
                        </button>
                        {post.is_restricted ? (
                          <button
                            type="button"
                            onClick={() => setRestoreTarget(post)}
                            className="rounded-md px-2 py-1 text-xs font-semibold text-success hover:bg-success-bg/60"
                          >
                            Restore
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openRestrictModal(post)}
                            className="rounded-md px-2 py-1 text-xs font-semibold text-warning-ink hover:bg-warning-bg/70"
                          >
                            Restrict
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(post)}
                          aria-label="Delete post"
                          title="Delete post"
                          className="rounded-md p-1.5 text-ink-subtle transition-colors hover:bg-danger-bg hover:text-danger-ink"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="space-y-3 md:hidden">
            {filtered.map((post) => (
              <div
                key={post.id}
                className={`rounded-xl border bg-surface p-4 shadow-[var(--shadow-card)] ${
                  post.is_restricted ? 'border-danger/35' : 'border-border'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      src={post.author_avatar_url}
                      name={post.author_name}
                      email={post.author_username}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{post.author_name}</p>
                      <p className="tabular-nums truncate text-xs text-ink-muted">
                        {formatShortDate(post.created_at)}
                        {post.category ? ` · ${post.category.replace(/_/g, ' ')}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={post.status} />
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(post)}
                  className="mt-3 flex w-full items-start gap-3 text-left"
                >
                  <PostMediaPreview url={post.media_url} type={post.media_type} compact />
                  <div className="min-w-0 flex-1">
                    {post.title && (
                      <p className="truncate text-sm font-semibold text-ink">{post.title}</p>
                    )}
                    <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
                      {post.content || (post.media_url ? 'Media attachment' : 'Empty post')}
                    </p>
                  </div>
                </button>

                <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3">
                  <div className="tabular-nums flex items-center gap-3 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5" />
                      {post.like_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {post.comment_count}
                    </span>
                    {post.report_count > 0 && (
                      <span className="inline-flex items-center gap-1 font-semibold text-warning-ink">
                        <Flag className="h-3.5 w-3.5" />
                        {post.report_count}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    {post.is_restricted ? (
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(post)}
                        className="text-success"
                      >
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openRestrictModal(post)}
                        className="text-warning-ink"
                      >
                        Restrict
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(post)}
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

      {/* Inspect post drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Inspect post"
        subtitle={selected ? `Posted ${formatShortDate(selected.created_at)}` : undefined}
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  src={selected.author_avatar_url}
                  name={selected.author_name}
                  email={selected.author_username}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{selected.author_name}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {selected.author_username ? `@${selected.author_username}` : 'Community Member'}
                  </p>
                </div>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {selected.is_restricted && (
              <div className="rounded-xl border border-danger/30 bg-danger-bg/40 p-3.5">
                <p className="text-xs font-semibold text-danger-ink">
                  This post is currently restricted
                </p>
                {selected.restriction_reason && (
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Reason: {selected.restriction_reason}
                  </p>
                )}
              </div>
            )}

            <PostMediaPreview url={selected.media_url} type={selected.media_type} />

            <div className="rounded-xl border border-border-subtle bg-canvas p-4">
              {selected.title && (
                <h3 className="mb-2 text-base font-bold text-ink">{selected.title}</h3>
              )}
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-muted">
                {selected.content || 'No text content provided.'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-border-subtle bg-canvas px-3 py-2.5 text-center">
                <p className="tabular-nums text-base font-bold text-ink">{selected.like_count}</p>
                <p className="text-[11px] text-ink-muted">Likes</p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-canvas px-3 py-2.5 text-center">
                <p className="tabular-nums text-base font-bold text-ink">
                  {selected.comment_count}
                </p>
                <p className="text-[11px] text-ink-muted">Comments</p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-canvas px-3 py-2.5 text-center">
                <p
                  className={`tabular-nums text-base font-bold ${
                    selected.report_count > 0 ? 'text-warning-ink' : 'text-ink'
                  }`}
                >
                  {selected.report_count}
                </p>
                <p className="text-[11px] text-ink-muted">Reports</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 border-t border-border-subtle pt-4">
              {selected.is_restricted ? (
                <button
                  type="button"
                  onClick={() => setRestoreTarget(selected)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restore post
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openRestrictModal(selected)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-warning/40 bg-warning-bg/50 px-4 text-sm font-semibold text-warning-ink transition-colors hover:bg-warning-bg"
                >
                  <ShieldBan className="h-4 w-4" />
                  Restrict post
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteTarget(selected)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-danger/30 bg-danger-bg/40 px-4 text-sm font-semibold text-danger-ink transition-colors hover:bg-danger-bg"
              >
                <Trash2 className="h-4 w-4" />
                Delete permanently
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Restrict modal with reason */}
      <Modal
        open={Boolean(restrictTarget)}
        title="Restrict post?"
        description="Restricted posts are hidden from learners across the main TechTotsGen app until restored."
        onClose={() => {
          if (!busy) {
            setRestrictTarget(null);
            setRestrictReason('');
          }
        }}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmRestrict} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-ink">
              Reason <span className="font-normal text-ink-subtle">(optional)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RESTRICTION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRestrictReason(preset)}
                  className={`rounded-md border px-2.5 py-1 text-left text-xs transition-colors ${
                    restrictReason === preset
                      ? 'border-primary bg-primary-soft font-semibold text-primary'
                      : 'border-border bg-canvas text-ink-muted hover:border-primary/40 hover:text-ink'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={restrictReason}
              onChange={(e) => setRestrictReason(e.target.value)}
              placeholder="Add a moderation note explaining why this post is restricted..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={() => {
                setRestrictTarget(null);
                setRestrictReason('');
              }}
              disabled={busy}
              className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-warning px-4 py-2 text-sm font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-60"
            >
              {busy ? 'Restricting…' : 'Restrict post'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Restore confirmation */}
      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore post?"
        description={`"${restoreTarget ? getPostLabel(restoreTarget) : ''}" will be visible again across the main TechTotsGen app.`}
        confirmLabel="Restore post"
        tone="primary"
        busy={busy}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete post permanently?"
        description={`Permanently remove "${deleteTarget ? getPostLabel(deleteTarget) : ''}" by ${deleteTarget?.author_name ?? 'this user'}? This action cannot be undone.`}
        confirmLabel="Delete post"
        tone="danger"
        busy={busy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
