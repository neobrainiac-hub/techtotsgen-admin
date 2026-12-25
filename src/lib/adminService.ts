import type {
  ActivityLogRecord,
  AnnouncementRecord,
  AppSettingsRecord,
  AudienceType,
  ChallengeRecord,
  ChallengeStatus,
  ContentStatus,
  EventRecord,
  EventStatus,
  LearningResourceRecord,
  NotificationCategory,
  NotificationRecord,
  OverviewMetrics,
  PostRecord,
  PostStatus,
  ResourceType,
  SupportTicketRecord,
  TicketStatus,
  TrendingCategory,
  TrendingRecord,
  UserRecord,
  UserStatus,
  VideoRecord,
} from '../types/admin';
import { requireSupabase } from './supabase';
import { SUPABASE_TABLES } from './supabaseConfig';
import { normalizeUrlOrNull, requireValidUrl, sanitizeText } from './validators';

function toSupabaseError(err: unknown, context?: string): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === 'object') {
    const obj = err as { message?: string; code?: string; hint?: string; details?: string };
    const base = obj.message || obj.details || 'Supabase request failed.';
    const extra: string[] = [];
    if (obj.code) extra.push(`code: ${obj.code}`);
    if (obj.hint) extra.push(obj.hint);
    const prefix = context ? `${context}: ` : '';
    return new Error(extra.length > 0 ? `${prefix}${base} (${extra.join(' · ')})` : `${prefix}${base}`);
  }
  return new Error(context ? `${context}: Unexpected database error.` : 'Unexpected database error.');
}

async function logActivity(module: string, action: string, actorEmail?: string | null) {
  try {
    const client = requireSupabase();
    await client.from(SUPABASE_TABLES.activity).insert({
      module: sanitizeText(module, 60),
      action: sanitizeText(action, 240),
      actor_email: actorEmail ?? null,
    });
  } catch {
    // Do not block primary admin operations if optional activity log table is absent.
  }
}

async function fetchProfileMapByIds(ids: string[]): Promise<
  Map<
    string,
    {
      display_name: string;
      username: string | null;
      avatar_url: string | null;
    }
  >
> {
  const map = new Map<
    string,
    { display_name: string; username: string | null; avatar_url: string | null }
  >();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (uniqueIds.length === 0) return map;

  try {
    const client = requireSupabase();
    const { data, error } = await client
      .from(SUPABASE_TABLES.profiles)
      .select('id, username, first_name, last_name, display_name, avatar_url')
      .in('id', uniqueIds);
    if (error || !data) return map;

    for (const row of data as Array<{
      id: string;
      username: string | null;
      first_name: string | null;
      last_name: string | null;
      display_name: string | null;
      avatar_url: string | null;
    }>) {
      const combined = [row.first_name?.trim(), row.last_name?.trim()].filter(Boolean).join(' ');
      map.set(row.id, {
        display_name:
          row.display_name?.trim() || combined || row.username?.trim() || 'TechTotsGen User',
        username: row.username?.trim() || null,
        avatar_url: row.avatar_url ?? null,
      });
    }
  } catch {
    // Gracefully skip avatar enrichment if profile lookup is unavailable.
  }
  return map;
}

async function attachTicketAvatars(
  tickets: SupportTicketRecord[]
): Promise<SupportTicketRecord[]> {
  const userIds = tickets.map((t) => t.user_id).filter((id): id is string => Boolean(id));
  if (userIds.length === 0) return tickets;
  const profileMap = await fetchProfileMapByIds(userIds);
  return tickets.map((ticket) => {
    const profile = ticket.user_id ? profileMap.get(ticket.user_id) : undefined;
    return {
      ...ticket,
      user_avatar_url: profile?.avatar_url ?? ticket.user_avatar_url ?? null,
    };
  });
}

export async function fetchOverviewMetrics(): Promise<{
  metrics: OverviewMetrics;
  recentActivity: ActivityLogRecord[];
  openTickets: SupportTicketRecord[];
}> {
  const client = requireSupabase();
  const weekAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    usersTotal,
    usersWeek,
    videosPublished,
    videosDraft,
    challengesActive,
    eventsUpcoming,
    nextEvent,
    ticketsOpenCount,
    ticketsInProgressCount,
    activityRes,
    openTicketsRes,
  ] = await Promise.all([
    client.from(SUPABASE_TABLES.profiles).select('id', { count: 'exact', head: true }),
    client
      .from(SUPABASE_TABLES.profiles)
      .select('id', { count: 'exact', head: true })
      .gte('created_at', weekAgoIso),
    client
      .from(SUPABASE_TABLES.videos)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    client
      .from(SUPABASE_TABLES.videos)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'draft'),
    client.from(SUPABASE_TABLES.challenges).select('participant_count').eq('status', 'active'),
    client
      .from(SUPABASE_TABLES.events)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'upcoming'),
    client
      .from(SUPABASE_TABLES.events)
      .select('event_date')
      .eq('status', 'upcoming')
      .order('event_date', { ascending: true })
      .limit(1)
      .maybeSingle(),
    client
      .from(SUPABASE_TABLES.tickets)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'open'),
    client
      .from(SUPABASE_TABLES.tickets)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'in_progress'),
    client
      .from(SUPABASE_TABLES.activity)
      .select('id, action, module, actor_email, created_at')
      .order('created_at', { ascending: false })
      .limit(6),
    client
      .from(SUPABASE_TABLES.tickets)
      .select('*')
      .in('status', ['open', 'in_progress'])
      .order('created_at', { ascending: false })
      .limit(4),
  ]);

  const activeChallengeRows = (challengesActive.data ?? []) as Array<{
    participant_count?: number | null;
  }>;
  const challengeParticipants = activeChallengeRows.reduce(
    (sum, row) => sum + (Number(row.participant_count) || 0),
    0
  );

  return {
    metrics: {
      totalUsers: usersTotal.count ?? 0,
      newUsersThisWeek: usersWeek.count ?? 0,
      publishedVideos: videosPublished.count ?? 0,
      draftVideos: videosDraft.count ?? 0,
      activeChallenges: activeChallengeRows.length,
      challengeParticipants,
      upcomingEvents: eventsUpcoming.count ?? 0,
      nextEventDate: (nextEvent.data?.event_date as string | undefined) ?? null,
      openTickets: ticketsOpenCount.count ?? 0,
      inProgressTickets: ticketsInProgressCount.count ?? 0,
    },
    recentActivity: (activityRes.data ?? []) as ActivityLogRecord[],
    openTickets: await attachTicketAvatars((openTicketsRes.data ?? []) as SupportTicketRecord[]),
  };
}

// ---------- Videos / Content ----------
export async function fetchVideos(): Promise<VideoRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.videos)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return (data ?? []) as VideoRecord[];
}

export interface VideoInput {
  title: string;
  description?: string | null;
  category: string;
  age_group?: string | null;
  duration?: string | null;
  thumbnail_url?: string | null;
  video_url: string;
  status: ContentStatus;
}

export async function saveVideo(
  input: VideoInput,
  id?: string,
  actorEmail?: string | null
): Promise<VideoRecord> {
  const client = requireSupabase();
  const payload = {
    title: sanitizeText(input.title, 160),
    description: sanitizeText(input.description, 2000) || null,
    category: sanitizeText(input.category, 80),
    age_group: sanitizeText(input.age_group, 40) || null,
    duration: sanitizeText(input.duration, 24) || null,
    thumbnail_url: normalizeUrlOrNull(input.thumbnail_url),
    video_url: requireValidUrl(input.video_url, 'Video URL'),
    status: input.status,
    updated_at: new Date().toISOString(),
  };

  if (!payload.title) throw new Error('Video title is required.');

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.videos)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error);
    await logActivity(
      'Content',
      `${payload.status === 'published' ? 'Published' : 'Updated'} video "${payload.title}"`,
      actorEmail
    );
    return data as VideoRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.videos)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity(
    'Content',
    `${payload.status === 'published' ? 'Published' : 'Created draft'} video "${payload.title}"`,
    actorEmail
  );
  return data as VideoRecord;
}

export async function updateVideoStatus(
  id: string,
  title: string,
  status: ContentStatus,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  const { error } = await client
    .from(SUPABASE_TABLES.videos)
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity(
    'Content',
    `${status === 'published' ? 'Published' : 'Moved to draft'} video "${title}"`,
    actorEmail
  );
}

export async function deleteVideo(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.videos).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Content', `Deleted video "${title}"`, actorEmail);
}

// ---------- Challenges ----------
export async function fetchChallenges(): Promise<ChallengeRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.challenges)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return (data ?? []) as ChallengeRecord[];
}

export interface ChallengeInput {
  title: string;
  description: string;
  instructions?: string | null;
  banner_url?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status: ChallengeStatus;
}

export async function saveChallenge(
  input: ChallengeInput,
  id?: string,
  actorEmail?: string | null
): Promise<ChallengeRecord> {
  const client = requireSupabase();
  const payload = {
    title: sanitizeText(input.title, 160),
    description: sanitizeText(input.description, 1500),
    instructions: sanitizeText(input.instructions, 4000) || null,
    banner_url: normalizeUrlOrNull(input.banner_url),
    start_date: input.start_date || null,
    end_date: input.end_date || null,
    status: input.status,
    updated_at: new Date().toISOString(),
  };

  if (!payload.title || !payload.description) {
    throw new Error('Challenge title and description are required.');
  }

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.challenges)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error);
    await logActivity('Challenges', `Updated challenge "${payload.title}"`, actorEmail);
    return data as ChallengeRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.challenges)
    .insert({ ...payload, participant_count: 0 })
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity('Challenges', `Created challenge "${payload.title}"`, actorEmail);
  return data as ChallengeRecord;
}

export async function deleteChallenge(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.challenges).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Challenges', `Deleted challenge "${title}"`, actorEmail);
}

// ---------- Learning Resources ----------
export async function fetchResources(): Promise<LearningResourceRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.resources)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return (data ?? []) as LearningResourceRecord[];
}

export interface ResourceInput {
  title: string;
  description?: string | null;
  category: string;
  resource_type: ResourceType;
  file_url: string;
  file_size?: string | null;
  status: ContentStatus;
}

export async function saveResource(
  input: ResourceInput,
  id?: string,
  actorEmail?: string | null
): Promise<LearningResourceRecord> {
  const client = requireSupabase();
  const payload = {
    title: sanitizeText(input.title, 160),
    description: sanitizeText(input.description, 1500) || null,
    category: sanitizeText(input.category, 80),
    resource_type: input.resource_type,
    file_url: requireValidUrl(input.file_url, 'Resource file or link URL'),
    file_size: sanitizeText(input.file_size, 32) || null,
    status: input.status,
    updated_at: new Date().toISOString(),
  };

  if (!payload.title) throw new Error('Resource title is required.');

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.resources)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error);
    await logActivity('Learning Resources', `Updated resource "${payload.title}"`, actorEmail);
    return data as LearningResourceRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.resources)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity('Learning Resources', `Added resource "${payload.title}"`, actorEmail);
  return data as LearningResourceRecord;
}

export async function deleteResource(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.resources).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Learning Resources', `Deleted resource "${title}"`, actorEmail);
}

// ---------- Events ----------
function normalizeEventRow(row: Record<string, unknown>): EventRecord {
  const dateCandidate =
    row.event_date ??
    row.start_date ??
    row.starts_at ??
    row.date ??
    row.scheduled_at ??
    row.created_at ??
    '';
  const rawDate = typeof dateCandidate === 'string' ? dateCandidate : '';
  const eventDate = rawDate.includes('T') ? rawDate.split('T')[0] : rawDate;

  const statusCandidate = String(row.status ?? 'upcoming').trim().toLowerCase();
  const validStatuses: EventStatus[] = ['draft', 'upcoming', 'completed', 'cancelled'];
  const status: EventStatus = validStatuses.includes(statusCandidate as EventStatus)
    ? (statusCandidate as EventStatus)
    : 'upcoming';

  return {
    id: String(row.id ?? ''),
    title: typeof row.title === 'string' ? row.title : typeof row.name === 'string' ? row.name : 'Untitled event',
    description: typeof row.description === 'string' ? row.description : '',
    event_date: eventDate,
    event_time:
      typeof row.event_time === 'string'
        ? row.event_time
        : typeof row.time === 'string'
          ? row.time
          : null,
    venue:
      typeof row.venue === 'string'
        ? row.venue
        : typeof row.location === 'string'
          ? row.location
          : null,
    meeting_url: typeof row.meeting_url === 'string' ? row.meeting_url : null,
    registration_url: typeof row.registration_url === 'string' ? row.registration_url : null,
    banner_url:
      typeof row.banner_url === 'string'
        ? row.banner_url
        : typeof row.image_url === 'string'
          ? row.image_url
          : null,
    registered_count: Number(row.registered_count ?? row.attendees_count ?? 0) || 0,
    status,
    created_at:
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

export async function fetchEvents(): Promise<EventRecord[]> {
  const client = requireSupabase();
  let { data, error } = await client
    .from(SUPABASE_TABLES.events)
    .select('*')
    .order('event_date', { ascending: true });

  // Fallback if the existing events table uses a different date column name (e.g. starts_at / start_date).
  if (
    error &&
    (error.code === '42703' || (error.message ?? '').toLowerCase().includes('event_date'))
  ) {
    const fallback = await client.from(SUPABASE_TABLES.events).select('*');
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.events}"`);
  }

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map(normalizeEventRow)
    .sort((a, b) => (a.event_date || '').localeCompare(b.event_date || ''));
}

export interface EventInput {
  title: string;
  description: string;
  event_date: string;
  event_time?: string | null;
  venue?: string | null;
  meeting_url?: string | null;
  registration_url?: string | null;
  banner_url?: string | null;
  status: EventStatus;
}

export async function saveEvent(
  input: EventInput,
  id?: string,
  actorEmail?: string | null
): Promise<EventRecord> {
  const client = requireSupabase();
  const payload = {
    title: sanitizeText(input.title, 160),
    description: sanitizeText(input.description, 1800),
    event_date: input.event_date,
    event_time: sanitizeText(input.event_time, 60) || null,
    venue: sanitizeText(input.venue, 160) || null,
    meeting_url: normalizeUrlOrNull(input.meeting_url),
    registration_url: normalizeUrlOrNull(input.registration_url),
    banner_url: normalizeUrlOrNull(input.banner_url),
    status: input.status,
    updated_at: new Date().toISOString(),
  };

  if (!payload.title || !payload.event_date) {
    throw new Error('Event title and date are required.');
  }

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.events)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error);
    await logActivity('Events', `Updated event "${payload.title}"`, actorEmail);
    return data as EventRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.events)
    .insert({ ...payload, registered_count: 0 })
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity('Events', `Scheduled event "${payload.title}"`, actorEmail);
  return data as EventRecord;
}

export async function deleteEvent(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.events).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Events', `Deleted event "${title}"`, actorEmail);
}

// ---------- Announcements ----------
export async function fetchAnnouncements(): Promise<AnnouncementRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.announcements)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return (data ?? []) as AnnouncementRecord[];
}

export interface AnnouncementInput {
  title: string;
  message: string;
  audience: AudienceType;
  status: ContentStatus;
}

export async function saveAnnouncement(
  input: AnnouncementInput,
  id?: string,
  actorEmail?: string | null
): Promise<AnnouncementRecord> {
  const client = requireSupabase();
  const payload = {
    title: sanitizeText(input.title, 160),
    message: sanitizeText(input.message, 3000),
    audience: input.audience,
    status: input.status,
    published_at: input.status === 'published' ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  if (!payload.title || !payload.message) {
    throw new Error('Announcement title and message are required.');
  }

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.announcements)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error);
    await logActivity(
      'Announcements',
      `${payload.status === 'published' ? 'Published' : 'Saved draft'} announcement "${payload.title}"`,
      actorEmail
    );
    return data as AnnouncementRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.announcements)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity(
    'Announcements',
    `${payload.status === 'published' ? 'Published' : 'Saved draft'} announcement "${payload.title}"`,
    actorEmail
  );
  return data as AnnouncementRecord;
}

export async function deleteAnnouncement(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.announcements).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Announcements', `Deleted announcement "${title}"`, actorEmail);
}

// ---------- Trending ----------
const VALID_TRENDING_CATEGORIES: TrendingCategory[] = [
  'Highlight',
  'Challenge',
  'Video',
  'Event',
  'Project',
  'News',
  'Topic',
];

function normalizeTrendingRow(row: Record<string, unknown>): TrendingRecord {
  const rawCategory = typeof row.category === 'string' ? row.category.trim() : 'Highlight';
  const matchedCategory = VALID_TRENDING_CATEGORIES.find(
    (c) => c.toLowerCase() === rawCategory.toLowerCase()
  );

  const summaryCandidate = row.summary ?? row.description ?? row.message ?? row.content ?? row.body ?? '';
  const mediaCandidate = row.media_url ?? row.image_url ?? row.banner_url ?? row.thumbnail_url ?? null;
  const linkCandidate = row.link_url ?? row.url ?? row.action_url ?? null;
  const rawStatus = String(row.status ?? '').trim().toLowerCase();
  const isPublished =
    rawStatus === 'published' ||
    rawStatus === 'active' ||
    rawStatus === 'live' ||
    (rawStatus === '' && row.is_published !== false && row.published !== false);

  return {
    id: String(row.id ?? ''),
    title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'Untitled trending item',
    summary: typeof summaryCandidate === 'string' ? summaryCandidate : '',
    category: matchedCategory ?? 'Highlight',
    tag: typeof row.tag === 'string' && row.tag.trim() ? row.tag.trim() : null,
    media_url: typeof mediaCandidate === 'string' && mediaCandidate.trim() ? mediaCandidate.trim() : null,
    link_url: typeof linkCandidate === 'string' && linkCandidate.trim() ? linkCandidate.trim() : null,
    priority: Number.isFinite(Number(row.priority)) ? Number(row.priority) : 0,
    status: isPublished ? 'published' : 'draft',
    published_at: typeof row.published_at === 'string' ? row.published_at : null,
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

export async function fetchTrendingItems(): Promise<TrendingRecord[]> {
  const client = requireSupabase();
  let { data, error } = await client
    .from(SUPABASE_TABLES.trending)
    .select('*')
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false });

  if (
    error &&
    (error.code === '42703' || (error.message ?? '').toLowerCase().includes('priority'))
  ) {
    const fallback = await client
      .from(SUPABASE_TABLES.trending)
      .select('*')
      .order('created_at', { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.trending}"`);
  }

  return ((data ?? []) as Array<Record<string, unknown>>)
    .map(normalizeTrendingRow)
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.created_at.localeCompare(a.created_at);
    });
}

export interface TrendingInput {
  title: string;
  summary: string;
  category: TrendingCategory;
  tag?: string | null;
  media_url?: string | null;
  link_url?: string | null;
  priority: number;
  status: ContentStatus;
}

export async function saveTrendingItem(
  input: TrendingInput,
  id?: string,
  actorEmail?: string | null
): Promise<TrendingRecord> {
  const client = requireSupabase();
  const title = sanitizeText(input.title, 160);
  const summary = sanitizeText(input.summary, 2000);
  if (!title || !summary) {
    throw new Error('Trending title and summary are required.');
  }

  const rawTag = sanitizeText(input.tag, 48).replace(/\s+/g, '');
  const normalizedTag = rawTag ? (rawTag.startsWith('#') ? rawTag : `#${rawTag}`) : null;
  const priority = Number.isFinite(Number(input.priority))
    ? Math.max(0, Math.min(999, Math.round(Number(input.priority))))
    : 0;

  const payload = {
    title,
    summary,
    category: input.category,
    tag: normalizedTag,
    media_url: normalizeUrlOrNull(input.media_url),
    link_url: normalizeUrlOrNull(input.link_url),
    priority,
    status: input.status,
    published_at: input.status === 'published' ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.trending)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.trending}"`);
    await logActivity(
      'Trending',
      `${payload.status === 'published' ? 'Published' : 'Updated'} trending "${payload.title}"`,
      actorEmail
    );
    return normalizeTrendingRow(data as Record<string, unknown>);
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.trending)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error, `Could not save to "${SUPABASE_TABLES.trending}"`);
  await logActivity(
    'Trending',
    `${payload.status === 'published' ? 'Published' : 'Saved draft'} trending "${payload.title}"`,
    actorEmail
  );
  return normalizeTrendingRow(data as Record<string, unknown>);
}

export async function updateTrendingStatus(
  id: string,
  title: string,
  status: ContentStatus,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  const { error } = await client
    .from(SUPABASE_TABLES.trending)
    .update({
      status,
      published_at: status === 'published' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.trending}"`);
  await logActivity(
    'Trending',
    `${status === 'published' ? 'Published' : 'Unpublished'} trending "${title}"`,
    actorEmail
  );
}

export async function deleteTrendingItem(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.trending).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.trending}"`);
  await logActivity('Trending', `Deleted trending "${title}"`, actorEmail);
}

// ---------- Notifications ----------
export async function fetchNotifications(): Promise<NotificationRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.notifications)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return (data ?? []) as NotificationRecord[];
}

export interface NotificationInput {
  title: string;
  category: NotificationCategory;
  audience: AudienceType;
  message: string;
  publishImmediately: boolean;
}

export async function createNotification(
  input: NotificationInput,
  actorEmail?: string | null
): Promise<NotificationRecord> {
  const client = requireSupabase();
  const status: ContentStatus = input.publishImmediately ? 'published' : 'draft';
  const payload = {
    title: sanitizeText(input.title, 160),
    category: input.category,
    audience: input.audience,
    message: sanitizeText(input.message, 1000),
    status,
    sent_at: input.publishImmediately ? new Date().toISOString() : null,
  };

  if (!payload.title || !payload.message) {
    throw new Error('Notification title and message are required.');
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.notifications)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity(
    'Notifications',
    `${input.publishImmediately ? 'Sent' : 'Drafted'} notification "${payload.title}"`,
    actorEmail
  );
  return data as NotificationRecord;
}

export async function deleteNotification(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.notifications).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Notifications', `Deleted notification "${title}"`, actorEmail);
}

// ---------- Support Centre ----------
export async function fetchSupportTickets(): Promise<SupportTicketRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.tickets)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return attachTicketAvatars((data ?? []) as SupportTicketRecord[]);
}

export async function updateSupportTicket(
  id: string,
  ticketLabel: string,
  updates: { status: TicketStatus; admin_reply?: string | null },
  actorEmail?: string | null
): Promise<SupportTicketRecord> {
  const client = requireSupabase();
  const payload = {
    status: updates.status,
    admin_reply:
      updates.admin_reply !== undefined ? sanitizeText(updates.admin_reply, 3000) || null : undefined,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from(SUPABASE_TABLES.tickets)
    .update(payload)
    .eq('id', id)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity(
    'Support Centre',
    `${updates.status === 'resolved' ? 'Resolved' : 'Updated'} ticket ${ticketLabel}`,
    actorEmail
  );
  return data as SupportTicketRecord;
}

// ---------- Community Posts (Moderation) ----------
function inferPostMediaType(
  rawUrl: string | null,
  explicitType: unknown
): 'image' | 'video' | 'link' | null {
  if (!rawUrl) return null;
  if (typeof explicitType === 'string') {
    const lower = explicitType.toLowerCase();
    if (lower.includes('video')) return 'video';
    if (lower.includes('image') || lower.includes('photo')) return 'image';
    if (lower.includes('link')) return 'link';
  }
  const cleanUrl = rawUrl.split('?')[0].toLowerCase();
  if (/\.(mp4|webm|mov|m4v|ogg)$/.test(cleanUrl)) return 'video';
  if (/\.(png|jpg|jpeg|webp|gif|avif|svg)$/.test(cleanUrl)) return 'image';
  return 'link';
}

function normalizePostRow(
  row: Record<string, unknown>,
  profileMap: Map<
    string,
    { display_name: string; username: string | null; avatar_url: string | null }
  >
): PostRecord {
  const schemaKeys = Object.keys(row);
  const authorIdRaw =
    row.author_id ?? row.user_id ?? row.profile_id ?? row.created_by ?? null;
  const authorId = typeof authorIdRaw === 'string' && authorIdRaw ? authorIdRaw : null;
  const profile = authorId ? profileMap.get(authorId) : undefined;

  const mediaCandidate =
    row.media_url ??
    row.image_url ??
    row.video_url ??
    (Array.isArray(row.media_urls) && typeof row.media_urls[0] === 'string'
      ? row.media_urls[0]
      : null);
  const mediaUrl = typeof mediaCandidate === 'string' && mediaCandidate.trim() ? mediaCandidate.trim() : null;

  const explicitMediaType =
    row.media_type ?? (row.video_url ? 'video' : row.image_url ? 'image' : null);

  const rawStatus = String(
    row.moderation_status ?? row.status ?? row.visibility ?? ''
  )
    .trim()
    .toLowerCase();

  const restrictedFlag =
    row.is_restricted === true ||
    row.restricted === true ||
    row.is_hidden === true ||
    rawStatus === 'restricted' ||
    rawStatus === 'hidden' ||
    rawStatus === 'removed' ||
    rawStatus === 'private';

  const reportCount = Number(row.report_count ?? row.reports_count ?? row.flag_count ?? 0) || 0;

  let status: PostStatus = 'published';
  if (rawStatus === 'removed' || rawStatus === 'deleted') {
    status = 'removed';
  } else if (rawStatus === 'hidden') {
    status = 'hidden';
  } else if (restrictedFlag) {
    status = 'restricted';
  } else if (rawStatus === 'flagged' || rawStatus === 'reported' || reportCount > 0) {
    status = 'flagged';
  } else if (rawStatus === 'draft') {
    status = 'draft';
  }

  const contentCandidate = row.content ?? row.body ?? row.caption ?? row.description ?? row.text ?? '';
  const titleCandidate = row.title ?? null;
  const reasonCandidate =
    row.restriction_reason ?? row.moderation_reason ?? row.moderation_note ?? null;
  const categoryCandidate = row.category ?? row.post_type ?? row.type ?? row.channel ?? null;

  return {
    id: String(row.id ?? ''),
    author_id: authorId,
    author_name:
      profile?.display_name ||
      (typeof row.author_name === 'string' && row.author_name.trim()) ||
      'Community Member',
    author_username: profile?.username ?? null,
    author_avatar_url: profile?.avatar_url ?? null,
    title: typeof titleCandidate === 'string' && titleCandidate.trim() ? titleCandidate.trim() : null,
    content: typeof contentCandidate === 'string' ? contentCandidate : '',
    media_url: mediaUrl,
    media_type: inferPostMediaType(mediaUrl, explicitMediaType),
    category:
      typeof categoryCandidate === 'string' && categoryCandidate.trim()
        ? categoryCandidate.trim()
        : null,
    status,
    is_restricted: restrictedFlag,
    restriction_reason:
      typeof reasonCandidate === 'string' && reasonCandidate.trim()
        ? reasonCandidate.trim()
        : null,
    report_count: reportCount,
    like_count: Number(row.like_count ?? row.likes_count ?? 0) || 0,
    comment_count: Number(row.comment_count ?? row.comments_count ?? 0) || 0,
    created_at:
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
    _schemaKeys: schemaKeys,
  };
}

export async function fetchPosts(): Promise<PostRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.posts)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const authorIds = rows
    .map((r) => r.author_id ?? r.user_id ?? r.profile_id ?? r.created_by)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
  const profileMap = await fetchProfileMapByIds(authorIds);

  return rows.map((row) => normalizePostRow(row, profileMap));
}

export async function setPostRestriction(
  post: PostRecord,
  restricted: boolean,
  reason: string | null,
  actorEmail?: string | null
): Promise<PostRecord> {
  const client = requireSupabase();
  const keys = new Set(post._schemaKeys ?? []);
  const cleanReason = sanitizeText(reason, 500) || null;
  const payload: Record<string, unknown> = {};

  if (keys.has('is_restricted')) payload.is_restricted = restricted;
  if (keys.has('restricted')) payload.restricted = restricted;
  if (keys.has('is_hidden')) payload.is_hidden = restricted;
  if (keys.has('status')) payload.status = restricted ? 'restricted' : 'published';
  if (keys.has('moderation_status')) {
    payload.moderation_status = restricted ? 'restricted' : 'approved';
  }
  if (keys.has('visibility')) {
    payload.visibility = restricted ? 'restricted' : 'public';
  }
  if (keys.has('restriction_reason')) {
    payload.restriction_reason = restricted ? cleanReason : null;
  }
  if (keys.has('moderation_reason')) {
    payload.moderation_reason = restricted ? cleanReason : null;
  }
  if (keys.has('moderation_note')) {
    payload.moderation_note = restricted ? cleanReason : null;
  }
  if (keys.has('updated_at')) {
    payload.updated_at = new Date().toISOString();
  }

  const moderationFieldCount = Object.keys(payload).filter((k) => k !== 'updated_at').length;
  if (moderationFieldCount === 0) {
    throw new Error(
      `Your "${SUPABASE_TABLES.posts}" table does not include a restriction column (such as is_restricted, is_hidden, status, moderation_status, or visibility). You can still delete the post directly.`
    );
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.posts)
    .update(payload)
    .eq('id', post.id)
    .select()
    .single();
  if (error) throw toSupabaseError(error);

  const label = post.title || post.content.slice(0, 48) || post.id.slice(0, 8);
  await logActivity(
    'Posts',
    `${restricted ? 'Restricted' : 'Restored'} post "${label}"${restricted && cleanReason ? ` (${cleanReason})` : ''}`,
    actorEmail
  );

  const profileMap = post.author_id
    ? await fetchProfileMapByIds([post.author_id])
    : new Map<
        string,
        { display_name: string; username: string | null; avatar_url: string | null }
      >();
  return normalizePostRow(data as Record<string, unknown>, profileMap);
}

export async function deletePost(
  id: string,
  label: string,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.posts).delete().eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Posts', `Deleted post "${sanitizeText(label, 80)}"`, actorEmail);
}

// ---------- Users ----------
export async function fetchUsers(): Promise<UserRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.profiles)
    .select(
      'id, username, first_name, last_name, display_name, bio, avatar_url, primary_role, platform_role, status, onboarding_completed, created_at, updated_at'
    )
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error);
  return ((data ?? []) as Partial<UserRecord>[]).map((u) => {
    const firstName = u.first_name?.trim() || null;
    const lastName = u.last_name?.trim() || null;
    const combinedName = [firstName, lastName].filter(Boolean).join(' ');
    return {
      id: u.id ?? '',
      username: u.username ?? null,
      first_name: firstName,
      last_name: lastName,
      display_name: u.display_name?.trim() || combinedName || u.username || 'TechTotsGen User',
      bio: u.bio ?? null,
      avatar_url: u.avatar_url ?? null,
      primary_role: u.primary_role ?? null,
      platform_role: u.platform_role ?? 'user',
      status: u.status ?? 'active',
      onboarding_completed: Boolean(u.onboarding_completed),
      created_at: u.created_at || new Date().toISOString(),
      updated_at: u.updated_at ?? null,
    };
  });
}

export async function updateUserStatus(
  id: string,
  name: string,
  status: UserStatus,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  const { error } = await client
    .from(SUPABASE_TABLES.profiles)
    .update({ status })
    .eq('id', id);
  if (error) throw toSupabaseError(error);
  await logActivity('Users', `Set status of "${name}" to ${status}`, actorEmail);
}

// ---------- Settings & Admin Profile ----------
export async function fetchAppSettings(): Promise<AppSettingsRecord> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.settings)
    .select('*')
    .limit(1)
    .maybeSingle();
  if (error) throw toSupabaseError(error);
  if (!data) {
    return {
      id: 'default',
      require_parent_consent: true,
      enable_challenge_submissions: true,
      support_ticket_email_alerts: true,
    };
  }
  return data as AppSettingsRecord;
}

export async function saveAppSettings(
  settings: Omit<AppSettingsRecord, 'updated_at'>,
  actorEmail?: string | null
): Promise<AppSettingsRecord> {
  const client = requireSupabase();
  const payload = {
    id: settings.id || 'default',
    require_parent_consent: Boolean(settings.require_parent_consent),
    enable_challenge_submissions: Boolean(settings.enable_challenge_submissions),
    support_ticket_email_alerts: Boolean(settings.support_ticket_email_alerts),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from(SUPABASE_TABLES.settings)
    .upsert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error);
  await logActivity('Settings', 'Updated platform management settings', actorEmail);
  return data as AppSettingsRecord;
}

export async function updateAdminProfile(
  id: string,
  updates: {
    display_name: string;
    first_name?: string | null;
    last_name?: string | null;
    bio?: string | null;
    avatar_url?: string | null;
  }
) {
  const client = requireSupabase();
  const displayName = sanitizeText(updates.display_name, 120);
  if (!displayName) {
    throw new Error('Display name is required.');
  }

  const firstName = sanitizeText(updates.first_name, 80) || null;
  const lastName = sanitizeText(updates.last_name, 80) || null;
  const bio = sanitizeText(updates.bio, 500) || null;

  const payload: Record<string, unknown> = {
    display_name: displayName,
    first_name: firstName,
    last_name: lastName,
    bio,
    updated_at: new Date().toISOString(),
  };

  if (updates.avatar_url !== undefined) {
    payload.avatar_url = normalizeUrlOrNull(updates.avatar_url);
  }

  const { error } = await client
    .from(SUPABASE_TABLES.profiles)
    .update(payload)
    .eq('id', id);
  if (error) throw toSupabaseError(error);
}

export async function updateAdminAvatar(id: string, avatarUrl: string | null) {
  const client = requireSupabase();
  const safeUrl = normalizeUrlOrNull(avatarUrl);
  const { error } = await client
    .from(SUPABASE_TABLES.profiles)
    .update({
      avatar_url: safeUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throw toSupabaseError(error);
}

export async function fetchUnreadNotificationCount(sinceIso: string | null): Promise<number> {
  try {
    const client = requireSupabase();
    let query = client
      .from(SUPABASE_TABLES.notifications)
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published');
    if (sinceIso) {
      query = query.gt('created_at', sinceIso);
    }
    const { count, error } = await query;
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export async function fetchOpenTicketCount(): Promise<number> {
  try {
    const client = requireSupabase();
    const { count, error } = await client
      .from(SUPABASE_TABLES.tickets)
      .select('id', { count: 'exact', head: true })
      .in('status', ['open', 'in_progress']);
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}
