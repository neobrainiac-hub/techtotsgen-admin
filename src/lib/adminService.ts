import type {
  ActivityLogRecord,
  AdminProfile,
  AnnouncementRecord,
  AppSettingsRecord,
  AudienceType,
  ChallengeRecord,
  ChallengeStatus,
  ContentStatus,
  EventRecord,
  LearningResourceRecord,
  NotificationCategory,
  NotificationRecord,
  OverviewMetrics,
  PostRecord,
  PostStatus,
  ResourceType,
  SupportTicketRecord,
  TicketStatus,
  TrendingContentRecord,
  TrendingTargetType,
  UserRecord,
  UserStatus,
  VideoRecord,
} from '../types/admin';
import { requireSupabase } from './supabase';
import { SUPABASE_TABLES } from './supabaseConfig';
import {
  formatDurationSeconds,
  normalizeUrlOrNull,
  requireValidUrl,
  sanitizeText,
} from './validators';

function toSupabaseError(err: unknown, context?: string): Error {
  if (err instanceof Error) return err;
  if (err && typeof err === 'object') {
    const obj = err as { message?: string; code?: string; hint?: string; details?: string };
    const base = obj.message || obj.details || 'Supabase request failed.';
    const extra: string[] = [];
    if (obj.code) extra.push(`code: ${obj.code}`);
    if (obj.hint) extra.push(obj.hint);
    const code = obj.code ?? '';
    const lower = base.toLowerCase();
    let guidance = '';
    if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) {
      guidance =
        ' — Check Supabase RLS policies for this table and verify public.is_platform_admin() returns true for this account.';
    } else if (code === '42703' || (lower.includes('column') && lower.includes('does not exist'))) {
      guidance = ' — A column sent by the dashboard does not exist on this Supabase table.';
    } else if (code === '42P01' || code === 'PGRST205') {
      guidance = ' — Table not found or missing from the Supabase API schema cache.';
    } else if (code === '23514') {
      guidance = ' — A value failed a table CHECK constraint (e.g., allowed status or type).';
    } else if (code === '23505') {
      guidance = ' — A matching record already exists (unique constraint).';
    } else if (code === '23502') {
      guidance = ' — A required (NOT NULL) column is missing a value.';
    }
    const prefix = context ? `${context}: ` : '';
    const detail = extra.length > 0 ? ` (${extra.join(' · ')})` : '';
    return new Error(`${prefix}${base}${detail}${guidance}`);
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
      .eq('is_published', true),
    client
      .from(SUPABASE_TABLES.videos)
      .select('id', { count: 'exact', head: true })
      .eq('is_published', false),
    client.from(SUPABASE_TABLES.challenges).select('participant_count').eq('status', 'active'),
    client
      .from(SUPABASE_TABLES.events)
      .select('id', { count: 'exact', head: true })
      .gte('starts_at', new Date().toISOString()),
    client
      .from(SUPABASE_TABLES.events)
      .select('starts_at')
      .gte('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: true })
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
      nextEventDate: (nextEvent.data?.starts_at as string | undefined) ?? null,
      openTickets: ticketsOpenCount.count ?? 0,
      inProgressTickets: ticketsInProgressCount.count ?? 0,
    },
    recentActivity: (activityRes.data ?? []) as ActivityLogRecord[],
    openTickets: await attachTicketAvatars((openTicketsRes.data ?? []) as SupportTicketRecord[]),
  };
}

// ---------- Videos / Content ----------
const VIDEO_SELECT_COLUMNS =
  'id, creator_id, title, description, category, video_url, thumbnail_url, duration_seconds, views_count, is_published, created_at';

function normalizeVideoRow(row: Record<string, unknown>): VideoRecord {
  const durationRaw = Number(row.duration_seconds);
  const viewsRaw = Number(row.views_count);
  return {
    id: String(row.id ?? ''),
    creator_id: typeof row.creator_id === 'string' ? row.creator_id : null,
    title: String(row.title ?? ''),
    description: typeof row.description === 'string' ? row.description : '',
    category: String(row.category ?? ''),
    video_url: String(row.video_url ?? ''),
    thumbnail_url: typeof row.thumbnail_url === 'string' ? row.thumbnail_url : null,
    duration_seconds: Number.isFinite(durationRaw) ? Math.max(0, Math.floor(durationRaw)) : 0,
    views_count: Number.isFinite(viewsRaw) ? Math.max(0, Math.floor(viewsRaw)) : 0,
    is_published: Boolean(row.is_published),
    created_at: String(row.created_at ?? ''),
  };
}

export async function fetchVideos(): Promise<VideoRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.videos)
    .select(VIDEO_SELECT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.videos}"`);
  return ((data ?? []) as Array<Record<string, unknown>>).map(normalizeVideoRow);
}

export interface VideoInput {
  title: string;
  description: string;
  category: string;
  video_url: string;
  thumbnail_url?: string | null;
  duration_seconds: number;
  is_published: boolean;
}

export async function saveVideo(
  input: VideoInput,
  id?: string,
  actorEmail?: string | null,
  onAutoNotify?: (result: AutoNotificationResult) => void
): Promise<VideoRecord> {
  const client = requireSupabase();
  const durationSeconds = Number.isFinite(input.duration_seconds)
    ? Math.max(0, Math.floor(input.duration_seconds))
    : 0;
  const basePayload = {
    title: sanitizeText(input.title, 160),
    description: sanitizeText(input.description, 2000),
    category: sanitizeText(input.category, 80),
    video_url: requireValidUrl(input.video_url, 'Video URL'),
    thumbnail_url: normalizeUrlOrNull(input.thumbnail_url),
    duration_seconds: durationSeconds,
    is_published: Boolean(input.is_published),
  };

  if (!basePayload.title) throw new Error('Video title is required.');

  if (id) {
    const { data: existingRow } = await client
      .from(SUPABASE_TABLES.videos)
      .select('is_published')
      .eq('id', id)
      .maybeSingle();
    const wasPublished = existingRow?.is_published === true;

    const { data, error } = await client
      .from(SUPABASE_TABLES.videos)
      .update(basePayload)
      .eq('id', id)
      .select(VIDEO_SELECT_COLUMNS)
      .single();
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.videos}"`);
    const saved = normalizeVideoRow(data as Record<string, unknown>);
    await logActivity(
      'Content',
      `${basePayload.is_published ? 'Published' : 'Updated'} video "${basePayload.title}"`,
      actorEmail
    );

    if (!wasPublished && saved.is_published) {
      const notifResult = await sendAutoPublishNotification({
        actorEmail,
        type: 'New Video',
        title: `New video: ${saved.title}`,
        message: saved.category ? `Watch now in ${saved.category}.` : 'Watch it now in TechTotsGen.',
        audience: 'All users',
        referenceUrl: `/learning/courses/${saved.id}`,
      });
      onAutoNotify?.(notifResult);
    }

    return saved;
  }

  const { data: userData, error: userError } = await client.auth.getUser();
  const creatorId = userData?.user?.id;
  if (userError || !creatorId) {
    throw new Error('Could not determine the authenticated admin user for creator_id.');
  }

  const insertPayload = {
    ...basePayload,
    creator_id: creatorId,
  };

  const { data, error } = await client
    .from(SUPABASE_TABLES.videos)
    .insert(insertPayload)
    .select(VIDEO_SELECT_COLUMNS)
    .single();
  if (error) throw toSupabaseError(error, `Could not create video in "${SUPABASE_TABLES.videos}"`);
  const saved = normalizeVideoRow(data as Record<string, unknown>);
  await logActivity(
    'Content',
    `${basePayload.is_published ? 'Published' : 'Created draft'} video "${basePayload.title}"`,
    actorEmail
  );

  if (saved.is_published) {
    const notifResult = await sendAutoPublishNotification({
      actorId: creatorId,
      actorEmail,
      type: 'New Video',
      title: `New video: ${saved.title}`,
      message: saved.category ? `Watch now in ${saved.category}.` : 'Watch it now in TechTotsGen.',
      audience: 'All users',
      referenceUrl: `/learning/courses/${saved.id}`,
    });
    onAutoNotify?.(notifResult);
  }

  return saved;
}

export async function updateVideoStatus(
  id: string,
  title: string,
  isPublished: boolean,
  actorEmail?: string | null,
  onAutoNotify?: (result: AutoNotificationResult) => void
) {
  const client = requireSupabase();
  const { data: existingRow } = await client
    .from(SUPABASE_TABLES.videos)
    .select('title, category, is_published')
    .eq('id', id)
    .maybeSingle();
  const wasPublished = existingRow?.is_published === true;

  const { error } = await client
    .from(SUPABASE_TABLES.videos)
    .update({ is_published: isPublished })
    .eq('id', id);
  if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.videos}"`);
  await logActivity(
    'Content',
    `${isPublished ? 'Published' : 'Moved to draft'} video "${title}"`,
    actorEmail
  );

  if (!wasPublished && isPublished) {
    const resolvedTitle =
      typeof existingRow?.title === 'string' && existingRow.title.trim()
        ? existingRow.title.trim()
        : title;
    const resolvedCategory =
      typeof existingRow?.category === 'string' ? existingRow.category.trim() : '';
    const notifResult = await sendAutoPublishNotification({
      actorEmail,
      type: 'New Video',
      title: `New video: ${resolvedTitle}`,
      message: resolvedCategory ? `Watch now in ${resolvedCategory}.` : 'Watch it now in TechTotsGen.',
      audience: 'All users',
      referenceUrl: `/learning/courses/${id}`,
    });
    onAutoNotify?.(notifResult);
  }
}

export async function deleteVideo(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.videos).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.videos}"`);
  await logActivity('Content', `Deleted video "${title}"`, actorEmail);
}

// ---------- Challenges ----------
export async function fetchChallenges(): Promise<ChallengeRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.challenges)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.challenges}"`);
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
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.challenges}"`);
    await logActivity('Challenges', `Updated challenge "${payload.title}"`, actorEmail);
    return data as ChallengeRecord;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.challenges)
    .insert({ ...payload, participant_count: 0 })
    .select()
    .single();
  if (error) throw toSupabaseError(error, `Could not create challenge in "${SUPABASE_TABLES.challenges}"`);
  await logActivity('Challenges', `Created challenge "${payload.title}"`, actorEmail);
  return data as ChallengeRecord;
}

export async function deleteChallenge(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.challenges).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.challenges}"`);
  await logActivity('Challenges', `Deleted challenge "${title}"`, actorEmail);
}

// ---------- Learning Resources ----------
export async function fetchResources(): Promise<LearningResourceRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.resources)
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.resources}"`);
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const rawType = typeof row.resource_type === 'string' ? row.resource_type.trim().toLowerCase() : '';
    const resourceType: ResourceType =
      rawType === 'pdf' || rawType === 'document' || rawType === 'link' ? rawType : 'link';
    const rawStatus = typeof row.status === 'string' ? row.status.trim().toLowerCase() : '';
    return {
      ...(row as unknown as LearningResourceRecord),
      resource_type: resourceType,
      status: rawStatus === 'draft' ? 'draft' : 'published',
    };
  });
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
  actorEmail?: string | null,
  onAutoNotify?: (result: AutoNotificationResult) => void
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

  const notifyForResource = async (saved: LearningResourceRecord) => {
    const isMaterial = saved.resource_type === 'pdf' || saved.resource_type === 'document';
    const type: NotificationCategory = isMaterial ? 'New Learning Material' : 'New Resource';
    const prefix = isMaterial ? 'New learning material' : 'New resource';
    const detail = saved.category
      ? `Available now in ${saved.category}.`
      : 'Check it out in TechTotsGen.';
    const notifResult = await sendAutoPublishNotification({
      actorEmail,
      type,
      title: `${prefix}: ${saved.title}`,
      message: detail,
      audience: 'All users',
      referenceUrl: saved.file_url,
    });
    onAutoNotify?.(notifResult);
  };

  if (id) {
    const { data: existingRow } = await client
      .from(SUPABASE_TABLES.resources)
      .select('status')
      .eq('id', id)
      .maybeSingle();
    const prevStatus =
      typeof existingRow?.status === 'string' ? existingRow.status.trim().toLowerCase() : '';
    const wasPublished = prevStatus === 'published';

    const { data, error } = await client
      .from(SUPABASE_TABLES.resources)
      .update(payload)
      .eq('id', id)
      .select()
      .single();
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.resources}"`);
    const saved = data as LearningResourceRecord;
    await logActivity('Learning Resources', `Updated resource "${payload.title}"`, actorEmail);

    if (!wasPublished && saved.status === 'published') {
      await notifyForResource(saved);
    }

    return saved;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.resources)
    .insert(payload)
    .select()
    .single();
  if (error) throw toSupabaseError(error, `Could not create resource in "${SUPABASE_TABLES.resources}"`);
  const saved = data as LearningResourceRecord;
  await logActivity('Learning Resources', `Added resource "${payload.title}"`, actorEmail);

  if (saved.status === 'published') {
    await notifyForResource(saved);
  }

  return saved;
}

export async function deleteResource(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.resources).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.resources}"`);
  await logActivity('Learning Resources', `Deleted resource "${title}"`, actorEmail);
}

// ---------- Events ----------
function normalizeEventRow(row: Record<string, unknown>): EventRecord {
  const rawCapacity = row.capacity;
  const parsedCapacity =
    rawCapacity !== null && rawCapacity !== undefined && rawCapacity !== '' && Number.isFinite(Number(rawCapacity))
      ? Math.max(0, Math.round(Number(rawCapacity)))
      : null;

  return {
    id: String(row.id ?? ''),
    organizer_id: typeof row.organizer_id === 'string' && row.organizer_id ? row.organizer_id : null,
    title: typeof row.title === 'string' ? row.title : 'Untitled event',
    description: typeof row.description === 'string' ? row.description : '',
    starts_at: typeof row.starts_at === 'string' ? row.starts_at : '',
    ends_at: typeof row.ends_at === 'string' && row.ends_at ? row.ends_at : null,
    location_label:
      typeof row.location_label === 'string' && row.location_label.trim()
        ? row.location_label.trim()
        : null,
    capacity: parsedCapacity,
    banner_url: typeof row.banner_url === 'string' && row.banner_url.trim() ? row.banner_url.trim() : null,
    category: typeof row.category === 'string' && row.category.trim() ? row.category.trim() : null,
    schedule_json: row.schedule_json ?? null,
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
  };
}

export async function fetchEvents(): Promise<EventRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.events)
    .select(
      'id, organizer_id, title, description, starts_at, ends_at, location_label, capacity, banner_url, created_at, category, schedule_json'
    )
    .order('starts_at', { ascending: true });

  if (error) {
    throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.events}"`);
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map(normalizeEventRow);
}

export interface EventInput {
  title: string;
  description: string;
  starts_at: string;
  ends_at?: string | null;
  location_label?: string | null;
  capacity?: number | null;
  category?: string | null;
  banner_url?: string | null;
}

export async function saveEvent(
  input: EventInput,
  id?: string,
  actorEmail?: string | null,
  organizerId?: string | null
): Promise<EventRecord> {
  const client = requireSupabase();

  const title = sanitizeText(input.title, 160);
  const description = sanitizeText(input.description, 1800);
  if (!title) {
    throw new Error('Event title is required.');
  }
  if (!input.starts_at) {
    throw new Error('Event start date and time are required.');
  }

  const startDate = new Date(input.starts_at);
  if (Number.isNaN(startDate.getTime())) {
    throw new Error('Please provide a valid start date and time.');
  }

  let endsAtIso: string | null = null;
  if (input.ends_at) {
    const endDate = new Date(input.ends_at);
    if (Number.isNaN(endDate.getTime())) {
      throw new Error('Please provide a valid end date and time.');
    }
    if (endDate.getTime() < startDate.getTime()) {
      throw new Error('Event end time must be after the start time.');
    }
    endsAtIso = endDate.toISOString();
  }

  const capacity =
    input.capacity !== null && input.capacity !== undefined && Number.isFinite(Number(input.capacity))
      ? Math.max(1, Math.round(Number(input.capacity)))
      : null;

  const payload = {
    title,
    description,
    starts_at: startDate.toISOString(),
    ends_at: endsAtIso,
    location_label: sanitizeText(input.location_label, 160) || null,
    capacity,
    category: sanitizeText(input.category, 80) || null,
    banner_url: normalizeUrlOrNull(input.banner_url),
  };

  if (id) {
    const { data, error } = await client
      .from(SUPABASE_TABLES.events)
      .update(payload)
      .eq('id', id)
      .select(
        'id, organizer_id, title, description, starts_at, ends_at, location_label, capacity, banner_url, created_at, category, schedule_json'
      )
      .single();
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.events}"`);
    await logActivity('Events', `Updated event "${payload.title}"`, actorEmail);
    return normalizeEventRow(data as Record<string, unknown>);
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.events)
    .insert({
      ...payload,
      organizer_id: organizerId ?? null,
    })
    .select(
      'id, organizer_id, title, description, starts_at, ends_at, location_label, capacity, banner_url, created_at, category, schedule_json'
    )
    .single();
  if (error) throw toSupabaseError(error, `Could not create event in "${SUPABASE_TABLES.events}"`);
  await logActivity('Events', `Scheduled event "${payload.title}"`, actorEmail);
  return normalizeEventRow(data as Record<string, unknown>);
}

export async function deleteEvent(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.events).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.events}"`);
  await logActivity('Events', `Deleted event "${title}"`, actorEmail);
}

// ---------- Announcements (public.announcements) ----------
const ANNOUNCEMENT_COLUMNS =
  'id, title, message, audience, status, published_at, created_at, updated_at, post_id';

export interface AnnouncementBackfillResult {
  linked: number;
  skipped: number;
  failed: number;
  error_summary: string | null;
}

async function resolveAuthenticatedAdminId(): Promise<string> {
  const client = requireSupabase();
  const { data: userData, error: userError } = await client.auth.getUser();
  const adminId = userData?.user?.id;
  if (userError || !adminId) {
    throw new Error('Could not determine the authenticated administrator ID.');
  }
  return adminId;
}

async function createLinkedAnnouncementPost(params: {
  authorId: string;
  title: string;
  body: string;
  createdAt?: string;
  updatedAt: string;
}): Promise<string> {
  const client = requireSupabase();
  const insertPayload: Record<string, unknown> = {
    author_id: params.authorId,
    community_id: null,
    title: params.title,
    body: params.body,
    media_urls: [],
    topic_tags: [],
    is_announcement: true,
    visibility: 'public',
    moderation_status: 'approved',
    updated_at: params.updatedAt,
  };
  if (params.createdAt) {
    insertPayload.created_at = params.createdAt;
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.posts)
    .insert(insertPayload)
    .select('id')
    .single();
  if (error || !data?.id) {
    throw toSupabaseError(
      error ?? new Error('Created announcement post did not return an ID.'),
      `Could not create announcement post in "${SUPABASE_TABLES.posts}"`
    );
  }
  return String(data.id);
}

async function markAnnouncementPostRemoved(postId: string, updatedAt: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from(SUPABASE_TABLES.posts)
    .update({
      moderation_status: 'removed',
      updated_at: updatedAt,
    })
    .eq('id', postId);
  if (error) {
    throw toSupabaseError(
      error,
      `Could not remove announcement post from "${SUPABASE_TABLES.posts}"`
    );
  }
}

async function bestEffortRemoveOrphanPost(postId: string): Promise<void> {
  try {
    await markAnnouncementPostRemoved(postId, new Date().toISOString());
  } catch {
    // Preserve the original failure error for the caller.
  }
}

export async function fetchAnnouncements(): Promise<AnnouncementRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.announcements)
    .select(ANNOUNCEMENT_COLUMNS)
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.announcements}"`);
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    ...(row as unknown as AnnouncementRecord),
    post_id: typeof row.post_id === 'string' && row.post_id ? row.post_id : null,
  }));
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
  actorEmail?: string | null,
  onAutoNotify?: (result: AutoNotificationResult) => void
): Promise<AnnouncementRecord> {
  const client = requireSupabase();
  const nowIso = new Date().toISOString();
  const cleanTitle = sanitizeText(input.title, 160);
  const cleanMessage = sanitizeText(input.message, 3000);

  if (!cleanTitle || !cleanMessage) {
    throw new Error('Announcement title and message are required.');
  }

  const notifyForAnnouncement = async (saved: AnnouncementRecord, actorId?: string | null) => {
    if (!saved.post_id) {
      onAutoNotify?.({
        sent: 0,
        failed: 0,
        skipped: true,
        warning: 'Announcement post link is missing; notification was not sent.',
      });
      return;
    }
    const notifResult = await sendAutoPublishNotification({
      actorId,
      actorEmail,
      type: 'Announcement',
      title: `New announcement: ${saved.title}`,
      message: saved.message,
      audience: saved.audience || 'All users',
      referenceUrl: `/posts/${saved.post_id}`,
    });
    onAutoNotify?.(notifResult);
  };

  if (id) {
    const { data: existingRow, error: readErr } = await client
      .from(SUPABASE_TABLES.announcements)
      .select('status, published_at, post_id')
      .eq('id', id)
      .maybeSingle();
    if (readErr) {
      throw toSupabaseError(readErr, `Could not load "${SUPABASE_TABLES.announcements}"`);
    }

    const wasPublished =
      existingRow?.status === 'published' || Boolean(existingRow?.published_at);
    const existingPostId =
      typeof existingRow?.post_id === 'string' && existingRow.post_id
        ? existingRow.post_id
        : null;

    let linkedPostId: string | null = existingPostId;
    let newlyCreatedPostId: string | null = null;
    let actorIdForNotify: string | null = null;

    if (input.status === 'published') {
      if (existingPostId) {
        const { data: updatedPost, error: postUpdateErr } = await client
          .from(SUPABASE_TABLES.posts)
          .update({
            title: cleanTitle,
            body: cleanMessage,
            is_announcement: true,
            visibility: 'public',
            moderation_status: 'approved',
            updated_at: nowIso,
          })
          .eq('id', existingPostId)
          .select('id')
          .maybeSingle();
        if (postUpdateErr) {
          throw toSupabaseError(
            postUpdateErr,
            `Could not update linked announcement post in "${SUPABASE_TABLES.posts}"`
          );
        }
        if (!updatedPost?.id) {
          actorIdForNotify = await resolveAuthenticatedAdminId();
          linkedPostId = await createLinkedAnnouncementPost({
            authorId: actorIdForNotify,
            title: cleanTitle,
            body: cleanMessage,
            updatedAt: nowIso,
          });
          newlyCreatedPostId = linkedPostId;
        }
      } else {
        actorIdForNotify = await resolveAuthenticatedAdminId();
        linkedPostId = await createLinkedAnnouncementPost({
          authorId: actorIdForNotify,
          title: cleanTitle,
          body: cleanMessage,
          updatedAt: nowIso,
        });
        newlyCreatedPostId = linkedPostId;
      }
    } else if (existingPostId) {
      const { error: unpublishPostErr } = await client
        .from(SUPABASE_TABLES.posts)
        .update({
          title: cleanTitle,
          body: cleanMessage,
          moderation_status: 'removed',
          updated_at: nowIso,
        })
        .eq('id', existingPostId);
      if (unpublishPostErr) {
        throw toSupabaseError(
          unpublishPostErr,
          `Could not hide unpublished announcement post in "${SUPABASE_TABLES.posts}"`
        );
      }
    }

    const updatePayload = {
      title: cleanTitle,
      message: cleanMessage,
      audience: input.audience,
      status: input.status,
      published_at:
        input.status === 'published'
          ? (typeof existingRow?.published_at === 'string' && existingRow.published_at
              ? existingRow.published_at
              : nowIso)
          : null,
      updated_at: nowIso,
      post_id: linkedPostId,
    };

    const { data, error } = await client
      .from(SUPABASE_TABLES.announcements)
      .update(updatePayload)
      .eq('id', id)
      .select(ANNOUNCEMENT_COLUMNS)
      .single();
    if (error) {
      if (newlyCreatedPostId) {
        await bestEffortRemoveOrphanPost(newlyCreatedPostId);
      }
      throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.announcements}"`);
    }

    const saved = {
      ...(data as AnnouncementRecord),
      post_id: typeof data?.post_id === 'string' && data.post_id ? data.post_id : null,
    };
    await logActivity(
      'Announcements',
      `${updatePayload.status === 'published' ? 'Published' : 'Saved draft'} announcement "${updatePayload.title}"`,
      actorEmail
    );

    if (!wasPublished && saved.status === 'published') {
      await notifyForAnnouncement(saved, actorIdForNotify);
    }

    return saved;
  }

  let createdPostId: string | null = null;
  let actorIdForNotify: string | null = null;
  if (input.status === 'published') {
    actorIdForNotify = await resolveAuthenticatedAdminId();
    createdPostId = await createLinkedAnnouncementPost({
      authorId: actorIdForNotify,
      title: cleanTitle,
      body: cleanMessage,
      updatedAt: nowIso,
    });
  }

  const insertPayload = {
    title: cleanTitle,
    message: cleanMessage,
    audience: input.audience,
    status: input.status,
    published_at: input.status === 'published' ? nowIso : null,
    updated_at: nowIso,
    post_id: createdPostId,
  };

  const { data, error } = await client
    .from(SUPABASE_TABLES.announcements)
    .insert(insertPayload)
    .select(ANNOUNCEMENT_COLUMNS)
    .single();
  if (error) {
    if (createdPostId) {
      await bestEffortRemoveOrphanPost(createdPostId);
    }
    throw toSupabaseError(error, `Could not create announcement in "${SUPABASE_TABLES.announcements}"`);
  }

  const saved = {
    ...(data as AnnouncementRecord),
    post_id: typeof data?.post_id === 'string' && data.post_id ? data.post_id : null,
  };
  await logActivity(
    'Announcements',
    `${insertPayload.status === 'published' ? 'Published' : 'Saved draft'} announcement "${insertPayload.title}"`,
    actorEmail
  );

  if (saved.status === 'published') {
    await notifyForAnnouncement(saved, actorIdForNotify);
  }

  return saved;
}

export async function backfillAnnouncementPosts(
  actorEmail?: string | null
): Promise<AnnouncementBackfillResult> {
  const client = requireSupabase();
  const adminId = await resolveAuthenticatedAdminId();

  const { data, error } = await client
    .from(SUPABASE_TABLES.announcements)
    .select(ANNOUNCEMENT_COLUMNS)
    .eq('status', 'published')
    .is('post_id', null)
    .order('created_at', { ascending: true });
  if (error) {
    throw toSupabaseError(error, `Could not load unlinked "${SUPABASE_TABLES.announcements}"`);
  }

  const pending = (data ?? []) as AnnouncementRecord[];
  let linked = 0;
  let skipped = 0;
  let failed = 0;
  let firstError: string | null = null;

  for (const row of pending) {
    const cleanTitle = sanitizeText(row.title, 160);
    const cleanMessage = sanitizeText(row.message, 3000);
    if (!cleanTitle || !cleanMessage) {
      skipped += 1;
      continue;
    }

    const nowIso = new Date().toISOString();
    let createdPostId: string | null = null;
    try {
      createdPostId = await createLinkedAnnouncementPost({
        authorId: adminId,
        title: cleanTitle,
        body: cleanMessage,
        createdAt: row.published_at || row.created_at,
        updatedAt: nowIso,
      });

      const { data: updatedRows, error: linkError } = await client
        .from(SUPABASE_TABLES.announcements)
        .update({ post_id: createdPostId, updated_at: nowIso })
        .eq('id', row.id)
        .is('post_id', null)
        .select('id');

      if (linkError) {
        await bestEffortRemoveOrphanPost(createdPostId);
        throw toSupabaseError(linkError, `Could not link post to "${SUPABASE_TABLES.announcements}"`);
      }

      if (!updatedRows || updatedRows.length === 0) {
        await bestEffortRemoveOrphanPost(createdPostId);
        skipped += 1;
      } else {
        linked += 1;
      }
    } catch (err) {
      failed += 1;
      if (!firstError) {
        firstError = err instanceof Error ? err.message : 'Unable to backfill announcement post.';
      }
    }
  }

  if (linked > 0) {
    await logActivity(
      'Announcements',
      `Linked ${linked} published announcement${linked === 1 ? '' : 's'} to the public feed`,
      actorEmail
    );
  }

  return {
    linked,
    skipped,
    failed,
    error_summary: firstError,
  };
}

export async function deleteAnnouncement(id: string, title: string, actorEmail?: string | null) {
  const client = requireSupabase();
  if (!id) {
    throw new Error('Announcement ID is required to delete.');
  }

  const { data: existingRow, error: readErr } = await client
    .from(SUPABASE_TABLES.announcements)
    .select('post_id')
    .eq('id', id)
    .maybeSingle();
  if (readErr) {
    throw toSupabaseError(readErr, `Could not load "${SUPABASE_TABLES.announcements}"`);
  }

  const linkedPostId =
    typeof existingRow?.post_id === 'string' && existingRow.post_id
      ? existingRow.post_id
      : null;

  if (linkedPostId) {
    await markAnnouncementPostRemoved(linkedPostId, new Date().toISOString());
  }

  const { error } = await client.from(SUPABASE_TABLES.announcements).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.announcements}"`);
  await logActivity('Announcements', `Deleted announcement "${title}"`, actorEmail);
}

// ---------- Trending (public.trending_content) ----------
interface RawTrendingContentRow {
  id: string;
  target_type: TrendingTargetType;
  target_id: string;
  sort_order: number | null;
  is_active: boolean | null;
  starts_at: string | null;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
}

function hydrateTrendingRow(
  row: RawTrendingContentRow,
  postMap: Map<string, PostRecord>,
  videoMap: Map<string, VideoRecord>
): TrendingContentRecord {
  const targetType: TrendingTargetType = row.target_type === 'video' ? 'video' : 'post';

  if (targetType === 'video') {
    const video = videoMap.get(row.target_id);
    if (video) {
      return {
        id: row.id,
        target_type: 'video',
        target_id: row.target_id,
        sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
        is_active: row.is_active !== false,
        starts_at: row.starts_at ?? null,
        ends_at: row.ends_at ?? null,
        created_by: row.created_by ?? null,
        created_at: row.created_at,
        target_title: video.title || 'Untitled video',
        target_subtitle:
          [video.category, formatDurationSeconds(video.duration_seconds)]
            .filter(Boolean)
            .join(' · ') || null,
        target_thumbnail_url: video.thumbnail_url ?? null,
        target_media_url: video.video_url ?? null,
        target_media_type: 'video',
        target_missing: false,
      };
    }
  } else {
    const post = postMap.get(row.target_id);
    if (post) {
      const fallbackTitle = post.content.trim().slice(0, 72);
      return {
        id: row.id,
        target_type: 'post',
        target_id: row.target_id,
        sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
        is_active: row.is_active !== false,
        starts_at: row.starts_at ?? null,
        ends_at: row.ends_at ?? null,
        created_by: row.created_by ?? null,
        created_at: row.created_at,
        target_title: post.title?.trim() || (fallbackTitle ? `${fallbackTitle}${post.content.trim().length > 72 ? '…' : ''}` : 'Untitled post'),
        target_subtitle: post.author_name || post.category || null,
        target_thumbnail_url: post.media_type === 'image' ? post.media_url : null,
        target_media_url: post.media_url ?? null,
        target_media_type: post.media_type,
        target_missing: false,
      };
    }
  }

  return {
    id: row.id,
    target_type: targetType,
    target_id: row.target_id,
    sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    is_active: row.is_active !== false,
    starts_at: row.starts_at ?? null,
    ends_at: row.ends_at ?? null,
    created_by: row.created_by ?? null,
    created_at: row.created_at,
    target_title: `${targetType === 'video' ? 'Video' : 'Post'} unavailable`,
    target_subtitle: `ID: ${row.target_id.slice(0, 8)}…`,
    target_thumbnail_url: null,
    target_media_url: null,
    target_media_type: null,
    target_missing: true,
  };
}

export async function fetchTrendingContent(): Promise<TrendingContentRecord[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from(SUPABASE_TABLES.trending)
    .select('id, target_type, target_id, sort_order, is_active, starts_at, ends_at, created_by, created_at')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.trending}"`);
  }

  const rows = (data ?? []) as RawTrendingContentRow[];
  const postIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'post').map((r) => r.target_id).filter(Boolean))
  );
  const videoIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'video').map((r) => r.target_id).filter(Boolean))
  );

  const postMap = new Map<string, PostRecord>();
  const videoMap = new Map<string, VideoRecord>();

  await Promise.all([
    (async () => {
      if (postIds.length === 0) return;
      try {
        const { data: postRows, error: postError } = await client
          .from(SUPABASE_TABLES.posts)
          .select('*')
          .in('id', postIds);
        if (postError || !postRows) return;
        const typedRows = postRows as Array<Record<string, unknown>>;
        const authorIds = typedRows
          .map((r) => r.author_id ?? r.user_id ?? r.profile_id ?? r.created_by)
          .filter((id): id is string => typeof id === 'string' && id.length > 0);
        const profileMap = await fetchProfileMapByIds(authorIds);
        for (const r of typedRows) {
          const normalized = normalizePostRow(r, profileMap);
          if (normalized.id) postMap.set(normalized.id, normalized);
        }
      } catch {
        // Keep trending rows visible even if post metadata lookup fails.
      }
    })(),
    (async () => {
      if (videoIds.length === 0) return;
      try {
        const { data: videoRows, error: videoError } = await client
          .from(SUPABASE_TABLES.videos)
          .select(VIDEO_SELECT_COLUMNS)
          .in('id', videoIds);
        if (videoError || !videoRows) return;
        for (const row of videoRows as Array<Record<string, unknown>>) {
          const v = normalizeVideoRow(row);
          if (v.id) videoMap.set(v.id, v);
        }
      } catch {
        // Keep trending rows visible even if video metadata lookup fails.
      }
    })(),
  ]);

  return rows.map((row) => hydrateTrendingRow(row, postMap, videoMap));
}

export interface TrendingContentInput {
  target_type: TrendingTargetType;
  target_id: string;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

export async function upsertTrendingEntry(
  input: TrendingContentInput,
  adminId: string,
  actorEmail?: string | null,
  existingId?: string,
  targetLabel?: string
): Promise<{ row: RawTrendingContentRow; mode: 'created' | 'updated' }> {
  const client = requireSupabase();

  if (!input.target_id.trim()) {
    throw new Error(`Select a ${input.target_type} to add to Trending.`);
  }
  if (!adminId) {
    throw new Error('Administrator user ID is required to save a trending entry.');
  }

  if (input.starts_at && input.ends_at) {
    const startMs = new Date(input.starts_at).getTime();
    const endMs = new Date(input.ends_at).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs < startMs) {
      throw new Error('Expiry date must be after the start date.');
    }
  }

  const sortOrder = Number.isFinite(Number(input.sort_order))
    ? Math.max(0, Math.min(9999, Math.round(Number(input.sort_order))))
    : 0;

  const updateFields = {
    target_type: input.target_type,
    target_id: input.target_id.trim(),
    sort_order: sortOrder,
    is_active: Boolean(input.is_active),
    starts_at: input.starts_at || null,
    ends_at: input.ends_at || null,
  };

  const label = targetLabel || `${input.target_type} ${updateFields.target_id.slice(0, 8)}`;

  const updateById = async (id: string) => {
    const { data, error } = await client
      .from(SUPABASE_TABLES.trending)
      .update(updateFields)
      .eq('id', id)
      .select('id, target_type, target_id, sort_order, is_active, starts_at, ends_at, created_by, created_at')
      .single();
    if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.trending}"`);
    await logActivity(
      'Trending',
      `Updated trending ${input.target_type} "${label}" (order ${sortOrder}, ${updateFields.is_active ? 'active' : 'inactive'})`,
      actorEmail
    );
    return { row: data as RawTrendingContentRow, mode: 'updated' as const };
  };

  if (existingId) {
    return updateById(existingId);
  }

  // Avoid duplicate rows for the same (target_type, target_id) even if no composite unique index exists.
  const { data: existingMatch, error: lookupError } = await client
    .from(SUPABASE_TABLES.trending)
    .select('id')
    .eq('target_type', updateFields.target_type)
    .eq('target_id', updateFields.target_id)
    .maybeSingle();

  if (lookupError && lookupError.code !== 'PGRST116') {
    throw toSupabaseError(lookupError, `Could not check existing "${SUPABASE_TABLES.trending}" entries`);
  }

  if (existingMatch?.id) {
    return updateById(existingMatch.id as string);
  }

  const { data, error } = await client
    .from(SUPABASE_TABLES.trending)
    .insert({ ...updateFields, created_by: adminId })
    .select('id, target_type, target_id, sort_order, is_active, starts_at, ends_at, created_by, created_at')
    .single();

  if (error) {
    // Handle concurrent insert race if table enforces a unique constraint on (target_type, target_id).
    if (error.code === '23505') {
      const { data: raceMatch } = await client
        .from(SUPABASE_TABLES.trending)
        .select('id')
        .eq('target_type', updateFields.target_type)
        .eq('target_id', updateFields.target_id)
        .maybeSingle();
      if (raceMatch?.id) {
        return updateById(raceMatch.id as string);
      }
    }
    throw toSupabaseError(error, `Could not add to "${SUPABASE_TABLES.trending}"`);
  }

  await logActivity(
    'Trending',
    `Added ${input.target_type} "${label}" to Trending (order ${sortOrder})`,
    actorEmail
  );
  return { row: data as RawTrendingContentRow, mode: 'created' };
}

export async function updateTrendingEntry(
  id: string,
  updates: Partial<Pick<TrendingContentInput, 'is_active' | 'sort_order' | 'starts_at' | 'ends_at'>>,
  label: string,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  const payload: Record<string, unknown> = {};
  if (updates.is_active !== undefined) payload.is_active = Boolean(updates.is_active);
  if (updates.sort_order !== undefined) {
    payload.sort_order = Math.max(0, Math.min(9999, Math.round(Number(updates.sort_order) || 0)));
  }
  if (updates.starts_at !== undefined) payload.starts_at = updates.starts_at || null;
  if (updates.ends_at !== undefined) payload.ends_at = updates.ends_at || null;

  const { error } = await client
    .from(SUPABASE_TABLES.trending)
    .update(payload)
    .eq('id', id);
  if (error) throw toSupabaseError(error, `Could not update "${SUPABASE_TABLES.trending}"`);

  const summary =
    updates.is_active !== undefined
      ? `${updates.is_active ? 'Activated' : 'Deactivated'} trending "${label}"`
      : updates.sort_order !== undefined
        ? `Reordered trending "${label}" to #${payload.sort_order}`
        : `Updated schedule for trending "${label}"`;
  await logActivity('Trending', summary, actorEmail);
}

export async function deleteTrendingEntry(id: string, label: string, actorEmail?: string | null) {
  const client = requireSupabase();
  const { error } = await client.from(SUPABASE_TABLES.trending).delete().eq('id', id);
  if (error) throw toSupabaseError(error, `Could not remove from "${SUPABASE_TABLES.trending}"`);
  await logActivity('Trending', `Removed "${label}" from Trending`, actorEmail);
}

// ---------- Notifications (public.notifications) ----------
const NOTIFICATION_COLUMNS =
  'id, user_id, actor_id, type, title, reference_url, is_read, created_at';
const NOTIFICATION_INSERT_BATCH_SIZE = 50;

export async function fetchNotifications(actorId: string): Promise<NotificationRecord[]> {
  const client = requireSupabase();
  if (!actorId) return [];

  const { data, error } = await client
    .from(SUPABASE_TABLES.notifications)
    .select(NOTIFICATION_COLUMNS)
    .eq('actor_id', actorId)
    .order('created_at', { ascending: false });
  if (error) throw toSupabaseError(error, `Could not load "${SUPABASE_TABLES.notifications}"`);

  const rows = (data ?? []) as Array<{
    id: string;
    user_id: string;
    actor_id: string | null;
    type: string | null;
    title: string | null;
    reference_url: string | null;
    is_read: boolean | null;
    created_at: string;
  }>;

  const groups = new Map<string, NotificationRecord>();

  for (const row of rows) {
    const id = String(row.id ?? '');
    const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'Notification';
    const type = typeof row.type === 'string' && row.type.trim() ? row.type.trim() : 'Platform Update';
    const referenceUrl =
      typeof row.reference_url === 'string' && row.reference_url.trim()
        ? row.reference_url.trim()
        : null;
    const isRead = row.is_read === true;
    const createdAt =
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString();

    // Group rows belonging to the same admin send (same title, type, reference URL, and minute).
    const minuteBucket = createdAt.slice(0, 16);
    const groupKey = `${title}::${type}::${referenceUrl ?? ''}::${minuteBucket}`;

    const existing = groups.get(groupKey);
    if (existing) {
      existing.recipient_count += 1;
      if (isRead) existing.read_count += 1;
      existing.is_read = existing.read_count === existing.recipient_count;
      if (id) existing.row_ids.push(id);
    } else {
      groups.set(groupKey, {
        id: id || groupKey,
        user_id: row.user_id,
        actor_id: row.actor_id ?? null,
        type,
        title,
        reference_url: referenceUrl,
        is_read: isRead,
        created_at: createdAt,
        recipient_count: 1,
        read_count: isRead ? 1 : 0,
        row_ids: id ? [id] : [],
      });
    }
  }

  return Array.from(groups.values()).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface NotificationInput {
  title: string;
  category: NotificationCategory;
  audience: AudienceType;
  message: string;
  reference_url?: string | null;
}

export interface NotificationSendResult {
  recipient_count: number;
  failed_count: number;
  error_summary: string | null;
  skipped?: boolean;
}

export interface AutoNotificationResult {
  sent: number;
  failed: number;
  skipped: boolean;
  warning: string | null;
}

function matchesNotificationAudience(primaryRole: string | null, audience: AudienceType): boolean {
  if (audience === 'All users' || audience === 'Challenge Participants') return true;
  const role = (primaryRole ?? '').toLowerCase();
  if (audience === 'Students') {
    return role.includes('student') || role.includes('kid') || role.includes('learner');
  }
  if (audience === 'Parents') {
    return role.includes('parent') || role.includes('guardian');
  }
  if (audience === 'Educators') {
    return role.includes('educator') || role.includes('teacher') || role.includes('mentor');
  }
  return true;
}

async function fanoutNotifications(params: {
  actorId: string;
  actorEmail?: string | null;
  type: NotificationCategory;
  title: string;
  message?: string | null;
  audience: AudienceType;
  referenceUrl?: string | null;
  dedupe?: boolean;
}): Promise<NotificationSendResult> {
  const client = requireSupabase();

  if (!params.actorId) {
    throw new Error('Authenticated administrator ID is required to send notifications.');
  }

  const cleanTitle = sanitizeText(params.title, 160);
  const cleanMessage = sanitizeText(params.message, 500);
  if (!cleanTitle) {
    throw new Error('Notification title is required.');
  }

  const combinedTitle = cleanMessage
    ? `${cleanTitle} — ${cleanMessage}`.slice(0, 500)
    : cleanTitle;
  const safeReferenceUrl = normalizeUrlOrNull(params.referenceUrl);

  if (params.dedupe) {
    let dupQuery = client
      .from(SUPABASE_TABLES.notifications)
      .select('id')
      .eq('actor_id', params.actorId)
      .eq('type', params.type)
      .limit(1);
    dupQuery = safeReferenceUrl
      ? dupQuery.eq('reference_url', safeReferenceUrl)
      : dupQuery.eq('title', combinedTitle);

    const { data: existingNotif, error: dupErr } = await dupQuery;
    if (dupErr) {
      throw toSupabaseError(dupErr, `Could not check existing "${SUPABASE_TABLES.notifications}"`);
    }
    if ((existingNotif ?? []).length > 0) {
      return {
        recipient_count: 0,
        failed_count: 0,
        error_summary: null,
        skipped: true,
      };
    }
  }

  const { data: profiles, error: profileErr } = await client
    .from(SUPABASE_TABLES.profiles)
    .select('id, primary_role')
    .eq('status', 'active');
  if (profileErr) {
    throw toSupabaseError(profileErr, `Could not load recipients from "${SUPABASE_TABLES.profiles}"`);
  }

  const matchedIds = ((profiles ?? []) as Array<{ id: string; primary_role: string | null }>)
    .filter((p) => matchesNotificationAudience(p.primary_role, params.audience))
    .map((p) => p.id)
    .filter(Boolean);

  const recipientIds = Array.from(new Set(matchedIds));
  if (recipientIds.length === 0) {
    if (params.dedupe) {
      return {
        recipient_count: 0,
        failed_count: 0,
        error_summary: `No active recipients matched "${params.audience}".`,
        skipped: true,
      };
    }
    throw new Error(`No active recipients matched "${params.audience}".`);
  }

  const rowsToInsert = recipientIds.map((userId) => ({
    user_id: userId,
    actor_id: params.actorId,
    type: params.type,
    title: combinedTitle,
    reference_url: safeReferenceUrl,
    is_read: false,
  }));

  let succeededCount = 0;
  let failedCount = 0;
  let firstError: unknown = null;

  for (let i = 0; i < rowsToInsert.length; i += NOTIFICATION_INSERT_BATCH_SIZE) {
    const batch = rowsToInsert.slice(i, i + NOTIFICATION_INSERT_BATCH_SIZE);
    const { error: batchError } = await client
      .from(SUPABASE_TABLES.notifications)
      .insert(batch);

    if (!batchError) {
      succeededCount += batch.length;
      continue;
    }

    // Retry per row when a batch fails so partial successes/failures are reported accurately.
    if (batch.length === 1) {
      failedCount += 1;
      if (!firstError) firstError = batchError;
      continue;
    }

    for (const row of batch) {
      const { error: rowError } = await client
        .from(SUPABASE_TABLES.notifications)
        .insert(row);
      if (rowError) {
        failedCount += 1;
        if (!firstError) firstError = rowError;
      } else {
        succeededCount += 1;
      }
    }
  }

  if (succeededCount === 0) {
    throw toSupabaseError(
      firstError ?? new Error('All notification inserts failed.'),
      `Could not create notifications in "${SUPABASE_TABLES.notifications}"`
    );
  }

  const errorSummary = firstError
    ? toSupabaseError(firstError).message
    : null;

  await logActivity(
    'Notifications',
    failedCount > 0
      ? `Partially sent "${cleanTitle}" (${succeededCount} delivered, ${failedCount} failed)`
      : `Sent notification "${cleanTitle}" to ${succeededCount} recipient${succeededCount === 1 ? '' : 's'}`,
    params.actorEmail
  );

  return {
    recipient_count: succeededCount,
    failed_count: failedCount,
    error_summary: errorSummary,
  };
}

async function sendAutoPublishNotification(params: {
  actorId?: string | null;
  actorEmail?: string | null;
  type: NotificationCategory;
  title: string;
  message?: string | null;
  audience: AudienceType;
  referenceUrl?: string | null;
}): Promise<AutoNotificationResult> {
  try {
    const client = requireSupabase();
    let actorId = params.actorId ?? null;
    if (!actorId) {
      const { data: userData, error: userError } = await client.auth.getUser();
      if (userError || !userData?.user?.id) {
        return {
          sent: 0,
          failed: 0,
          skipped: false,
          warning: 'Could not determine authenticated admin ID for automatic notifications.',
        };
      }
      actorId = userData.user.id;
    }

    const result = await fanoutNotifications({
      actorId,
      actorEmail: params.actorEmail,
      type: params.type,
      title: params.title,
      message: params.message,
      audience: params.audience,
      referenceUrl: params.referenceUrl,
      dedupe: true,
    });

    if (result.skipped) {
      return {
        sent: 0,
        failed: 0,
        skipped: true,
        warning: result.error_summary,
      };
    }

    return {
      sent: result.recipient_count,
      failed: result.failed_count,
      skipped: false,
      warning:
        result.failed_count > 0
          ? `${result.failed_count} notification${result.failed_count === 1 ? '' : 's'} failed.${result.error_summary ? ` ${result.error_summary}` : ''}`
          : null,
    };
  } catch (err) {
    return {
      sent: 0,
      failed: 0,
      skipped: false,
      warning: err instanceof Error ? err.message : 'Unable to send automatic notifications.',
    };
  }
}

export async function createNotification(
  input: NotificationInput,
  actor: AdminProfile
): Promise<NotificationSendResult> {
  return fanoutNotifications({
    actorId: actor.id,
    actorEmail: actor.email,
    type: input.category,
    title: input.title,
    message: input.message,
    audience: input.audience,
    referenceUrl: input.reference_url,
    dedupe: false,
  });
}

export async function deleteNotification(
  ids: string | string[],
  actorId: string,
  title: string,
  actorEmail?: string | null
) {
  const client = requireSupabase();
  if (!actorId) {
    throw new Error('Authenticated administrator ID is required to delete notifications.');
  }
  const idList = Array.isArray(ids) ? ids.filter(Boolean) : [ids].filter(Boolean);
  if (idList.length === 0) return;

  const base = client.from(SUPABASE_TABLES.notifications).delete().eq('actor_id', actorId);
  const { error } =
    idList.length === 1 ? await base.eq('id', idList[0]) : await base.in('id', idList);
  if (error) throw toSupabaseError(error, `Could not delete from "${SUPABASE_TABLES.notifications}"`);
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

export async function fetchUnreadNotificationCount(
  userId: string,
  sinceIso?: string | null
): Promise<number> {
  if (!userId) return 0;
  try {
    const client = requireSupabase();
    let query = client
      .from(SUPABASE_TABLES.notifications)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);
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
