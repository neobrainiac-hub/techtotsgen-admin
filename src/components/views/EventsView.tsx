import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, MapPin, Plus, Video } from 'lucide-react';
import {
  deleteEvent,
  fetchEvents,
  saveEvent,
  type EventInput,
} from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type { AdminProfile, EventRecord, EventStatus } from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingCards } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface EventsViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const EMPTY_FORM: EventInput = {
  title: '',
  description: '',
  event_date: '',
  event_time: '',
  venue: '',
  meeting_url: '',
  registration_url: '',
  banner_url: '',
  status: 'upcoming',
};

export function EventsView({ admin, onNotify }: EventsViewProps) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventRecord | null>(null);
  const [form, setForm] = useState<EventInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<EventRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await fetchEvents());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load events.');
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

  const openEdit = (event: EventRecord) => {
    setEditing(event);
    setForm({
      title: event.title,
      description: event.description,
      event_date: event.event_date,
      event_time: event.event_time ?? '',
      venue: event.venue ?? '',
      meeting_url: event.meeting_url ?? '',
      registration_url: event.registration_url ?? '',
      banner_url: event.banner_url ?? '',
      status: event.status,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await saveEvent(form, editing?.id, admin.email);
      setModalOpen(false);
      onNotify(editing ? 'Event updated.' : 'Event created.', 'success');
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEvent(deleteTarget.id, deleteTarget.title, admin.email);
      setDeleteTarget(null);
      onNotify('Event deleted.', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete event.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">Upcoming events</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Schedule live workshops, mentor Q&amp;As, and community showcase days.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Create event
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingCards count={2} />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="No events scheduled"
          description="Create your first workshop, mentor Q&A, or showcase session."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Create event
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {events.map((event) => {
            const isOnline =
              Boolean(event.meeting_url) ||
              (event.venue ?? '').toLowerCase().includes('online') ||
              (event.venue ?? '').toLowerCase().includes('zoom');
            return (
              <article
                key={event.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)]"
              >
                {event.banner_url ? (
                  <img
                    src={event.banner_url}
                    alt={event.title}
                    className="h-48 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-48 w-full items-center justify-center bg-surface-low text-primary">
                    <Calendar className="h-10 w-10 opacity-70" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-bold text-ink">{event.title}</h3>
                    <StatusBadge status={event.status} />
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{event.description}</p>

                  <div className="mt-4 space-y-1.5 text-xs text-ink-muted">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      <span className="tabular-nums">
                        {formatShortDate(event.event_date)}
                        {event.event_time ? ` · ${event.event_time}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isOnline ? (
                        <Video className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      )}
                      <span>{event.venue || 'Online session'}</span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-4 text-xs">
                    <span className="tabular-nums text-ink-muted">
                      {event.registered_count.toLocaleString()} registered
                    </span>
                    <div className="flex items-center gap-4 font-semibold">
                      <button
                        type="button"
                        onClick={() => openEdit(event)}
                        className="text-ink hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(event)}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit event' : 'Create event'}
        description="Schedule a live workshop or community showcase for TechTotsGen."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Event title <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g., Live Robotics Q&A Workshop"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">
              Description <span className="text-danger">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="What attendees will learn or present..."
              className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">
                Date <span className="text-danger">*</span>
              </label>
              <input
                type="date"
                required
                value={form.event_date}
                onChange={(e) => setForm((p) => ({ ...p, event_date: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Time</label>
              <input
                type="text"
                value={form.event_time ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, event_time: e.target.value }))}
                placeholder="4:00 PM EST"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as EventStatus }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              >
                <option value="draft">Draft</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Venue / platform</label>
            <input
              type="text"
              value={form.venue ?? ''}
              onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
              placeholder="e.g., Online · Zoom Classroom A"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Meeting link</label>
              <input
                type="url"
                value={form.meeting_url ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, meeting_url: e.target.value }))}
                placeholder="https://..."
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Registration link</label>
              <input
                type="url"
                value={form.registration_url ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, registration_url: e.target.value }))}
                placeholder="https://..."
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <FileUploadField
            label="Event banner"
            value={form.banner_url ?? ''}
            onChange={(url) => setForm((p) => ({ ...p, banner_url: url }))}
            bucket="images"
            folder="events"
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete event?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" from the schedule.`}
        confirmLabel="Delete event"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
