import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, FileText, Link2, Plus, Search } from 'lucide-react';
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
  ContentStatus,
  LearningResourceRecord,
  ResourceType,
} from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface ResourcesViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const EMPTY_FORM: ResourceInput = {
  title: '',
  description: '',
  category: 'Block Coding',
  resource_type: 'pdf',
  file_url: '',
  file_size: '',
  status: 'published',
};

const RESOURCE_CATEGORIES = ['Block Coding', 'Electronics', 'Robotics', 'Web Basics', 'Safety Guides'];

export function ResourcesView({ admin, onNotify }: ResourcesViewProps) {
  const [resources, setResources] = useState<LearningResourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ResourceType>('all');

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

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (resource: LearningResourceRecord) => {
    setEditing(resource);
    setForm({
      title: resource.title,
      description: resource.description ?? '',
      category: resource.category,
      resource_type: resource.resource_type,
      file_url: resource.file_url,
      file_size: resource.file_size ?? '',
      status: resource.status,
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
      await saveResource(form, editing?.id, admin.email, (result) => {
        autoNotif = result;
      });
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
      if (typeFilter !== 'all' && item.resource_type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [resources, search, typeFilter]);

  const renderIcon = (type: ResourceType) => {
    if (type === 'link') return <Link2 className="h-5 w-5" />;
    if (type === 'pdf') return <BookOpen className="h-5 w-5" />;
    return <FileText className="h-5 w-5" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Resource library</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Upload and organize PDFs, documents, and study links.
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
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | ResourceType)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-44"
        >
          <option value="all">All types</option>
          <option value="pdf">PDF</option>
          <option value="document">Document</option>
          <option value="link">Link</option>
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
              ? 'Add worksheets, safety checklists, or interactive web links for learners.'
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
                  <th className="px-4 py-3">Type</th>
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
                          {renderIcon(item.resource_type)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{item.title}</p>
                          <p className="truncate text-xs text-ink-muted">
                            {item.file_size || (item.resource_type === 'link' ? 'Web tool' : 'File')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={item.resource_type} />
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

          {/* Mobile Cards (matches uploaded screenshot) */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    {renderIcon(item.resource_type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {item.category} · {item.file_size || (item.resource_type === 'link' ? 'Web tool' : 'File')}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <StatusBadge status={item.resource_type} />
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
        description="Upload a PDF/document to Supabase Storage or add an external study link."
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
              <label className="block text-sm font-medium text-ink">Type</label>
              <select
                value={form.resource_type}
                onChange={(e) =>
                  setForm((p) => ({ ...p, resource_type: e.target.value as ResourceType }))
                }
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                <option value="pdf">PDF</option>
                <option value="document">Document</option>
                <option value="link">Link</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                {RESOURCE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as ContentStatus }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          {form.resource_type === 'link' ? (
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">
                Resource URL <span className="text-danger">*</span>
              </label>
              <input
                type="url"
                required
                value={form.file_url}
                onChange={(e) => setForm((p) => ({ ...p, file_url: e.target.value }))}
                placeholder="https://example.org/resource"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          ) : (
            <FileUploadField
              label="Resource file or URL"
              value={form.file_url}
              onChange={(url, meta) =>
                setForm((p) => ({
                  ...p,
                  file_url: url,
                  file_size: meta?.sizeLabel || p.file_size,
                }))
              }
              bucket="resources"
              folder="library"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.csv"
              required
            />
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Description</label>
            <textarea
              rows={2}
              value={form.description ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short summary for learners and educators..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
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
