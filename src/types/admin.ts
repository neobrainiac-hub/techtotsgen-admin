export type NavSection =
  | 'overview'
  | 'content-hub'
  | 'content'
  | 'resources'
  | 'events'
  | 'announcements'
  | 'trending'
  | 'posts'
  | 'notifications'
  | 'support'
  | 'users'
  | 'settings'
  | 'more';

export type ContentStatus = 'draft' | 'published';
export type ResourceFormat = 'pdf' | 'guide' | 'kit' | 'deck';
export type AudienceType =
  | 'All users'
  | 'Students'
  | 'Parents'
  | 'Educators';
export type NotificationCategory =
  | 'New Video'
  | 'New Learning Material'
  | 'New Resource'
  | 'Event'
  | 'Learning Resource'
  | 'Announcement'
  | 'Platform Update';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type UserStatus = 'active' | 'pending' | 'suspended';
export type PlatformRole = 'user' | 'moderator' | 'admin';
export type PostStatus = 'published' | 'restricted' | 'flagged' | 'hidden' | 'removed' | 'draft';
export type TrendingTargetType = 'post' | 'video';

export interface AdminProfile {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string;
  email: string;
  bio: string | null;
  avatar_url: string | null;
  primary_role: string | null;
  platform_role: PlatformRole;
  status: UserStatus;
}

export interface VideoRecord {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  category: string;
  video_url: string;
  thumbnail_url: string | null;
  duration_seconds: number;
  views_count: number;
  is_published: boolean;
  created_at: string;
}

export interface LearningResourceRecord {
  id: string;
  author_id: string | null;
  title: string;
  summary: string;
  category: string;
  format: ResourceFormat;
  file_url: string | null;
  age_group: string;
  created_at: string;
  format_detail: string;
  author_label: string;
  content_markdown: string;
}

export interface EventRecord {
  id: string;
  organizer_id: string | null;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  location_label: string | null;
  capacity: number | null;
  banner_url: string | null;
  category: string | null;
  schedule_json: unknown | null;
  created_at: string;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  audience: AudienceType;
  status: ContentStatus;
  published_at: string | null;
  created_at: string;
  updated_at?: string;
  post_id: string | null;
}

export interface TrendingContentRecord {
  id: string;
  target_type: TrendingTargetType;
  target_id: string;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
  /** Resolved metadata from public.posts or public.videos */
  target_title: string;
  target_subtitle: string | null;
  target_thumbnail_url: string | null;
  target_media_url: string | null;
  target_media_type: 'image' | 'video' | 'link' | null;
  target_missing?: boolean;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: string;
  title: string;
  reference_url: string | null;
  is_read: boolean;
  created_at: string;
  /** Computed UI-only fields (never sent to Supabase). */
  recipient_count: number;
  read_count: number;
  row_ids: string[];
}

export interface SupportTicketRecord {
  id: string;
  ticket_code: string | null;
  subject: string;
  message: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  user_avatar_url?: string | null;
  status: TicketStatus;
  admin_reply: string | null;
  created_at: string;
  updated_at?: string;
}

export interface PostRecord {
  id: string;
  author_id: string | null;
  author_name: string;
  author_username: string | null;
  author_avatar_url: string | null;
  title: string | null;
  content: string;
  media_url: string | null;
  media_type: 'image' | 'video' | 'link' | null;
  category: string | null;
  status: PostStatus;
  is_restricted: boolean;
  restriction_reason: string | null;
  report_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string | null;
  /** Detected source column names so moderation updates only touch real columns. */
  _schemaKeys?: string[];
}

export interface UserRecord {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  primary_role: string | null;
  platform_role: PlatformRole;
  status: UserStatus;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface AppSettingsRecord {
  id: string;
  require_parent_consent: boolean;
  support_ticket_email_alerts: boolean;
  updated_at?: string;
}

export interface ActivityLogRecord {
  id: string;
  action: string;
  module: string;
  actor_email: string | null;
  created_at: string;
}

export interface OverviewMetrics {
  totalUsers: number;
  newUsersThisWeek: number;
  publishedVideos: number;
  draftVideos: number;
  upcomingEvents: number;
  nextEventDate: string | null;
  openTickets: number;
  inProgressTickets: number;
}
