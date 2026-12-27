import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, FileText, Package, Plus, Presentation, Search } from 'lucide-react';
import {
  deleteResource,
  fetchResources,
  saveResource,
  type AutoNotificationResult,
  type ResourceInput,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type {
  AdminProfile,
  LearningResourceRecord,
  ResourceFormat,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface ResourcesViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FORMAT_OPTIONS: Array<{ value: ResourceFormat; label: string }> = [
  { value: 'pdf', label: 'PDF Document' },
  { value: 'guide', label: 'Learning Guide' },
  { value: 'kit', label: 'Learning Kit' },
  { value: 'deck', label: 'Presentation Deck' },
];

const DEFAULT_CATEGORIES = [
  'stem',
  'Block Coding',
  'Electronics',
  'Robotics',
  'Web Basics',
  'Safety Guides',
];

const EMPTY_FORM: ResourceInput = {
  title: '',
  summary: '',
  category: 'stem',
  format: 'pdf',
  file_url: '',
  age_group: 'all',
  format_detail: '',
  author_label: '',
  content_markdown: '',
};

export function ResourcesView({ admin, onNotify }: ResourcesViewProps) {
  const [resources, setResources] = useState<LearningResourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | ResourceFormat>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LearningResourceRecord | null>(null);
  const [form, setForm] = useState<ResourceInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<LearningResourceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResources(await fetchResources());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning resources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categoryOptions = useMemo(() => {
    const current = (form.category ?? '').trim();
    if (!current || DEFAULT_CATEGORIES.includes(current)) {
      return DEFAULT_CATEGORIES;
    }
    return [current, ...DEFAULT_CATEGORIES];
  }, [form.category]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      author_label: admin.display_name || admin.email || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (resource: LearningResourceRecord) => {
    setEditing(resource);
    setForm({
      title: resource.title,
      summary: resource.summary,
      category: resource.category,
      format: resource.format,
      file_url: resource.file_url ?? '',
      age_group: resource.age_group,
      format_detail: resource.format_detail,
      author_label: resource.author_label,
      content_markdown: resource.content_markdown,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      let autoNotif: AutoNotificationResult | null = null;
      await saveResource(
        form,
        editing?.id,
        {
          id: admin.id,
          email: admin.email,
          display_name: admin.display_name,
        },
        (result) => {
          autoNotif = result;
        }
      );
      setModalOpen(false);
      const baseMessage = editing ? 'Resource updated.' : 'Resource added to library.';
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
      setFormError(err instanceof Error ? err.message : 'Failed to save resource.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteResource(deleteTarget.id, deleteTarget.title, admin.email);
      setDeleteTarget(null);
      onNotify('Resource deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete resource.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((item) => {
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.age_group.toLowerCase().includes(q)
      );
    });
  }, [resources, search, formatFilter]);

  const renderIcon = (format: ResourceFormat) => {
    if (format === 'pdf') return <BookOpen className="h-5 w-5" />;
    if (format === 'kit') return <Package className="h-5 w-5" />;
    if (format === 'deck') return <Presentation className="h-5 w-5" />;
    return <FileText className="h-5 w-5" />;
  };

  const formatSubtitle = (item: LearningResourceRecord) => {
    if (item.format_detail) return item.format_detail;
    if (item.file_url) return 'File / external link';
    if (item.content_markdown) return 'Markdown guide';
    return 'Resource';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Resource library</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Upload and organize PDFs, guides, kits, and presentation decks.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Add resource
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search resources..."
            className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
        </div>
        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value as 'all' | ResourceFormat)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-48"
        >
          <option value="all">All formats</option>
          {FORMAT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No learning resources found"
          description={
            resources.length === 0
              ? 'Add PDFs, learning guides, kits, or presentation decks for learners.'
              : 'No resources match your current search or filter.'
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3">Resource</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-low/30">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          {renderIcon(item.format)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{item.title}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {formatSubtitle(item)}
                            {item.age_group && item.age_group !== 'all'
                              ? ` · Ages ${item.age_group}`
                              : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={item.format} />
                    </td>
                    <td className="px-4 py-3.5 text-ink-muted">{item.category}</td>
                    <td className="tabular-nums px-4 py-3.5 text-ink-muted">
                      {formatShortDate(item.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-4 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    {renderIcon(item.format)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {item.category} · {formatSubtitle(item)}
                      {item.age_group && item.age_group !== 'all'
                        ? ` · Ages ${item.age_group}`
                        : ''}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <StatusBadge status={item.format} />
                      <span className="tabular-nums text-xs text-ink-muted">
                        {formatShortDate(item.created_at)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-end gap-5 border-t border-border-subtle pt-3 text-xs font-semibold">
                  <button type="button" onClick={() => openEdit(item)} className="text-ink">
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="text-danger"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit resource' : 'Add resource'}
        description="Upload a file to Supabase Storage, link an external resource, or write a markdown guide."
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
              placeholder="e.g., Scratch Logic Workbook (Ages 8–11)"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Format</label>
              <select
                value={form.format}
                onChange={(e) =>
                  setForm((p) => ({ ...p, format: e.target.value as ResourceFormat }))
                }
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Age group</label>
              <input
                type="text"
                value={form.age_group ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, age_group: e.target.value }))}
                placeholder="all"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <FileUploadField
            label="Resource file or external URL (optional)"
            value={form.file_url ?? ''}
            onChange={(url, meta) =>
              setForm((p) => ({
                ...p,
                file_url: url,
                format_detail: p.format_detail || meta?.sizeLabel || '',
              }))
            }
            bucket="resources"
            folder="library"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.csv"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Format detail</label>
              <input
                type="text"
                value={form.format_detail ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, format_detail: e.target.value }))}
                placeholder="e.g., 12 pages · 2.4 MB"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Author label</label>
              <input
                type="text"
                value={form.author_label ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, author_label: e.target.value }))}
                placeholder={admin.display_name || admin.email}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Summary</label>
            <textarea
              rows={2}
              value={form.summary ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              placeholder="Short summary for learners and educators..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Content (Markdown, optional)
            </label>
            <textarea
              rows={4}
              value={form.content_markdown ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, content_markdown: e.target.value }))}
              placeholder="Write optional markdown content for this resource..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add resource'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete resource?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from the library.`}
        confirmLabel="Delete resource"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
