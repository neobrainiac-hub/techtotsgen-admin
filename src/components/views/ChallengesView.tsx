import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, Plus, Trophy, Users } from 'lucide-react';
import {
  deleteChallenge,
  fetchChallenges,
  saveChallenge,
  type ChallengeInput,
} from '../../lib/adminService';
import { formatMonthDay } from '../../lib/validators';
import type { AdminProfile, ChallengeRecord, ChallengeStatus } from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingCards } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface ChallengesViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const EMPTY_FORM: ChallengeInput = {
  title: '',
  description: '',
  instructions: '',
  banner_url: '',
  start_date: '',
  end_date: '',
  status: 'upcoming',
};

export function ChallengesView({ admin, onNotify }: ChallengesViewProps) {
  const [challenges, setChallenges] = useState<ChallengeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ChallengeRecord | null>(null);
  const [form, setForm] = useState<ChallengeInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ChallengeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setChallenges(await fetchChallenges());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load challenges.');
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

  const openEdit = (challenge: ChallengeRecord) => {
    setEditing(challenge);
    setForm({
      title: challenge.title,
      description: challenge.description,
      instructions: challenge.instructions ?? '',
      banner_url: challenge.banner_url ?? '',
      start_date: challenge.start_date ?? '',
      end_date: challenge.end_date ?? '',
      status: challenge.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await saveChallenge(form, editing?.id, admin.email);
      setModalOpen(false);
      onNotify(editing ? 'Challenge updated.' : 'Challenge created.', 'success');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save challenge.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteChallenge(deleteTarget.id, deleteTarget.title, admin.email);
      setDeleteTarget(null);
      onNotify('Challenge deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete challenge.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Learning challenges</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Create sprints, upload banners, and manage learner participation windows.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Create challenge
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingCards count={3} />
      ) : challenges.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="No challenges yet"
          description="Launch your first hands-on STEM sprint to engage learners."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Create challenge
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {challenges.map((challenge) => (
            <article
              key={challenge.id}
              className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)]"
            >
              {challenge.banner_url ? (
                <img
                  src={challenge.banner_url}
                  alt={challenge.title}
                  className="h-44 w-full object-cover"
                />
              ) : (
                <div className="flex h-44 w-full items-center justify-center bg-surface-low text-primary">
                  <Trophy className="h-10 w-10 opacity-70" />
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base font-bold text-ink">{challenge.title}</h3>
                  <StatusBadge status={challenge.status} />
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{challenge.description}</p>

                <div className="mt-4 space-y-1.5 text-xs text-ink-muted">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    <span className="tabular-nums">
                      {challenge.start_date || challenge.end_date
                        ? `${formatMonthDay(challenge.start_date)} – ${formatMonthDay(challenge.end_date)}`
                        : 'Dates to be announced'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    <span className="tabular-nums">
                      {challenge.participant_count.toLocaleString()} participants
                    </span>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-end gap-4 border-t border-border-subtle pt-4 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => openEdit(challenge)}
                    className="text-ink hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(challenge)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit challenge' : 'Create challenge'}
        description="Configure challenge dates, instructions, and banner image."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Challenge title <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Winter Robotics Sprint"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Short description <span className="text-danger">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Describe the goal of this challenge..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Instructions</label>
            <textarea
              rows={3}
              value={form.instructions ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, instructions: e.target.value }))}
              placeholder="Step-by-step rules and submission criteria..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Start date</label>
              <input
                type="date"
                value={form.start_date ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">End date</label>
              <input
                type="date"
                value={form.end_date ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, status: e.target.value as ChallengeStatus }))
                }
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                <option value="draft">Draft</option>
                <option value="upcoming">Upcoming</option>
                <option value="active">Active</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          <FileUploadField
            label="Banner image"
            value={form.banner_url ?? ''}
            onChange={(url) => setForm((p) => ({ ...p, banner_url: url }))}
            bucket="images"
            folder="challenges"
            accept="image/*"
          />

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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create challenge'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete challenge?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from TechTotsGen.`}
        confirmLabel="Delete challenge"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
