export type NavSection =
  | 'overview'
  | 'content-hub'
  | 'content'
  | 'challenges'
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
export type ChallengeStatus = 'draft' | 'active' | 'upcoming' | 'closed';
export type ResourceType = 'pdf' | 'document' | 'link';
export type EventStatus = 'draft' | 'upcoming' | 'completed' | 'cancelled';
export type AudienceType =
  | 'All users'
  | 'Students'
  | 'Parents'
  | 'Educators'
  | 'Challenge Participants';
export type NotificationCategory =
  | 'New Video'
  | 'Challenge'
  | 'Event'
  | 'Learning Resource'
  | 'Announcement'
  | 'Platform Update';
export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type UserStatus = 'active' | 'pending' | 'suspended';
export type PlatformRole = 'user' | 'moderator' | 'admin';
export type PostStatus = 'published' | 'restricted' | 'flagged' | 'hidden' | 'removed' | 'draft';
export type TrendingCategory =
  | 'Highlight'
  | 'Challenge'
  | 'Video'
  | 'Event'
  | 'Project'
  | 'News'
  | 'Topic';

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
  title: string;
  description: string | null;
  category: string;
  age_group: string | null;
  duration: string | null;
  thumbnail_url: string | null;
  video_url: string;
  status: ContentStatus;
  created_at: string;
  updated_at?: string;
}

export interface ChallengeRecord {
  id: string;
  title: string;
  description: string;
  instructions: string | null;
  banner_url: string | null;
  start_date: string | null;
  end_date: string | null;
  participant_count: number;
  status: ChallengeStatus;
  created_at: string;
  updated_at?: string;
}

export interface LearningResourceRecord {
  id: string;
  title: string;
  description: string | null;
  category: string;
  resource_type: ResourceType;
  file_url: string;
  file_size: string | null;
  status: ContentStatus;
  created_at: string;
  updated_at?: string;
}

export interface EventRecord {
  id: string;
  title: string;
  description: string;
  event_date: string;
  event_time: string | null;
  venue: string | null;
  meeting_url: string | null;
  registration_url: string | null;
  banner_url: string | null;
  registered_count: number;
  status: EventStatus;
  created_at: string;
  updated_at?: string;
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
}

export interface TrendingRecord {
  id: string;
  target_type: string;
  target_id: string;
  /** Resolved from the referenced content row when it can be read. */
  title: string;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface NotificationRecord {
  /** First underlying row id of the grouped send. */
  id: string;
  /** Every per-user row that belongs to this send. */
  row_ids: string[];
  title: string;
  category: string;
  recipient_count: number;
  read_count: number;
  status: ContentStatus;
  sent_at: string | null;
  created_at: string;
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
  enable_challenge_submissions: boolean;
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
  activeChallenges: number;
  challengeParticipants: number;
  upcomingEvents: number;
  nextEventDate: string | null;
  openTickets: number;
  inProgressTickets: number;
}
