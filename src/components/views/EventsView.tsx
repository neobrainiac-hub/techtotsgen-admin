import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Calendar, MapPin, Plus, Video } from 'lucide-react';
import { deleteEvent, fetchEvents, saveEvent } from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type { AdminProfile, EventRecord } from '../../types/admin';
import { EmptyState, ErrorBanner, LoadingCards } from '../ui/EmptyAndLoading';
import { FileUploadField } from '../ui/FileUploadField';
import { ConfirmDialog, Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface EventsViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

interface EventFormState {
  title: string;
  description: string;
  event_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  location_label: string;
  category: string;
  capacity: string;
  banner_url: string;
}

const EMPTY_FORM: EventFormState = {
  title: '',
  description: '',
  event_date: '',
  start_time: '',
  end_date: '',
  end_time: '',
  location_label: '',
  category: '',
  capacity: '',
  banner_url: '',
};

function toLocalDateAndTime(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: '', time: '' };
  const offsetMs = parsed.getTimezoneOffset() * 60000;
  const localIso = new Date(parsed.getTime() - offsetMs).toISOString();
  return {
    date: localIso.slice(0, 10),
    time: localIso.slice(11, 16),
  };
}

function combineDateTimeToIso(date: string, time: string): string | null {
  const cleanDate = date.trim();
  if (!cleanDate) return null;
  const cleanTime = time.trim() || '00:00';
  const parsed = new Date(`${cleanDate}T${cleanTime}`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatEventTimeRange(startsAt: string, endsAt: string | null): string {
  if (!startsAt) return '—';
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime())) return startsAt;

  const startTimeLabel = start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const base = `${formatShortDate(startsAt)} · ${startTimeLabel}`;

  if (!endsAt) return base;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return base;

  const endTimeLabel = end.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  return sameDay
    ? `${base} – ${endTimeLabel}`
    : `${base} – ${formatShortDate(endsAt)} · ${endTimeLabel}`;
}

function getDerivedEventStatus(event: EventRecord): 'upcoming' | 'completed' {
  const endRef = event.ends_at || event.starts_at;
  if (!endRef) return 'upcoming';
  const endMs = new Date(endRef).getTime();
  if (Number.isNaN(endMs)) return 'upcoming';
  return endMs < Date.now() ? 'completed' : 'upcoming';
}

export function EventsView({ admin, onNotify }: EventsViewProps) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventRecord | null>(null);
  const [form, setForm] = useState<EventFormState>(EMPTY_FORM);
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
    const startParts = toLocalDateAndTime(event.starts_at);
    const endParts = toLocalDateAndTime(event.ends_at);
    setEditing(event);
    setForm({
      title: event.title,
      description: event.description,
      event_date: startParts.date,
      start_time: startParts.time,
      end_date: endParts.date,
      end_time: endParts.time,
      location_label: event.location_label ?? '',
      category: event.category ?? '',
      capacity: event.capacity !== null ? String(event.capacity) : '',
      banner_url: event.banner_url ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const startsAtIso = combineDateTimeToIso(form.event_date, form.start_time);
    if (!startsAtIso) {
      setFormError('Please provide a valid event start date and time.');
      return;
    }

    let endsAtIso: string | null = null;
    if (form.end_date.trim() || form.end_time.trim()) {
      const effectiveEndDate = form.end_date.trim() || form.event_date.trim();
      endsAtIso = combineDateTimeToIso(effectiveEndDate, form.end_time);
      if (!endsAtIso) {
        setFormError('Please provide a valid event end date and time.');
        return;
      }
      if (new Date(endsAtIso).getTime() < new Date(startsAtIso).getTime()) {
        setFormError('Event end time must be after the start time.');
        return;
      }
    }

    const trimmedCapacity = form.capacity.trim();
    const parsedCapacity = trimmedCapacity ? Number(trimmedCapacity) : null;
    if (
      parsedCapacity !== null &&
      (!Number.isFinite(parsedCapacity) || parsedCapacity < 1)
    ) {
      setFormError('Capacity must be a positive number.');
      return;
    }

    setSaving(true);
    try {
      await saveEvent(
        {
          title: form.title,
          description: form.description,
          starts_at: startsAtIso,
          ends_at: endsAtIso,
          location_label: form.location_label || null,
          category: form.category || null,
          capacity: parsedCapacity,
          banner_url: form.banner_url || null,
        },
        editing?.id,
        admin.email,
        admin.id
      );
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
            const locationText = (event.location_label ?? '').toLowerCase();
            const isOnline =
              locationText.includes('online') ||
              locationText.includes('zoom') ||
              locationText.includes('meet') ||
              locationText.includes('virtual');
            const derivedStatus = getDerivedEventStatus(event);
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
                    <StatusBadge status={derivedStatus} />
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-ink-muted">{event.description}</p>

                  <div className="mt-4 space-y-1.5 text-xs text-ink-muted">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      <span className="tabular-nums">
                        {formatEventTimeRange(event.starts_at, event.ends_at)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isOnline ? (
                        <Video className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      )}
                      <span>{event.location_label || 'Online session'}</span>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-4 text-xs">
                    <span className="tabular-nums text-ink-muted">
                      {[
                        event.category,
                        event.capacity !== null
                          ? `Capacity ${event.capacity.toLocaleString()}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Open attendance'}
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">
                Start date <span className="text-danger">*</span>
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
              <label className="block text-sm font-medium text-ink">Start time</label>
              <input
                type="time"
                value={form.start_time}
                onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">End date</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">End time</label>
              <input
                type="time"
                value={form.end_time}
                onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Location</label>
            <input
              type="text"
              value={form.location_label}
              onChange={(e) => setForm((p) => ({ ...p, location_label: e.target.value }))}
              placeholder="e.g., Online · Zoom Classroom A"
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Category</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="e.g., Workshop, Q&A, Showcase"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-ink">Capacity</label>
              <input
                type="number"
                min={1}
                step={1}
                value={form.capacity}
                onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                placeholder="e.g., 100"
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <FileUploadField
            label="Event banner"
            value={form.banner_url}
            onChange={(url) => setForm((p) => ({ ...p, banner_url: url }))}
            bucket="eventBanners"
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
