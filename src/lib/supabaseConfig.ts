/**
 * Centralized Supabase schema & storage bucket mapping.
 *
 * All table and bucket names default to standard TechTotsGen names and can be
 * overridden with VITE_SB_TABLE_* / VITE_SB_BUCKET_* environment variables to
 * match your existing Supabase project without changing UI code.
 */
const configuredResourcesTable = import.meta.env.VITE_SB_TABLE_RESOURCES?.trim();

export const SUPABASE_TABLES = {
  profiles: import.meta.env.VITE_SB_TABLE_PROFILES || 'profiles',
  videos: import.meta.env.VITE_SB_TABLE_VIDEOS || 'videos',
  resources:
    configuredResourcesTable && configuredResourcesTable !== 'learning_resources'
      ? configuredResourcesTable
      : 'resources',
  events: import.meta.env.VITE_SB_TABLE_EVENTS || 'events',
  announcements: import.meta.env.VITE_SB_TABLE_ANNOUNCEMENTS || 'announcements',
  trending: import.meta.env.VITE_SB_TABLE_TRENDING || 'trending_content',
  posts: import.meta.env.VITE_SB_TABLE_POSTS || 'posts',
  notifications: import.meta.env.VITE_SB_TABLE_NOTIFICATIONS || 'notifications',
  tickets: import.meta.env.VITE_SB_TABLE_TICKETS || 'support_tickets',
  settings: import.meta.env.VITE_SB_TABLE_SETTINGS || 'app_settings',
  activity: import.meta.env.VITE_SB_TABLE_ACTIVITY || 'activity_logs',
} as const;

export const SUPABASE_BUCKETS = {
  videos: import.meta.env.VITE_SB_BUCKET_VIDEOS || 'watch-media',
  videoThumbnails: import.meta.env.VITE_SB_BUCKET_VIDEO_THUMBNAILS || 'watch-media',
  images: import.meta.env.VITE_SB_BUCKET_IMAGES || 'avatars',
  resources: import.meta.env.VITE_SB_BUCKET_RESOURCES || 'resource-files',
  eventBanners: import.meta.env.VITE_SB_BUCKET_EVENT_BANNERS || 'resource-files',
} as const;

export type StorageBucketKey = keyof typeof SUPABASE_BUCKETS;

const IMAGE_UPLOAD_LIMIT = {
  maxBytes: 8 * 1024 * 1024,
  allowedMimePrefixes: ['image/'],
  allowedExactMimes: [],
  label: 'PNG, JPG, or WebP up to 8 MB',
};

export const UPLOAD_LIMITS: Record<
  StorageBucketKey,
  { maxBytes: number; allowedMimePrefixes: string[]; allowedExactMimes: string[]; label: string }
> = {
  videos: {
    maxBytes: 250 * 1024 * 1024,
    allowedMimePrefixes: ['video/'],
    allowedExactMimes: [],
    label: 'MP4, WebM, or MOV up to 250 MB',
  },
  videoThumbnails: IMAGE_UPLOAD_LIMIT,
  images: IMAGE_UPLOAD_LIMIT,
  eventBanners: IMAGE_UPLOAD_LIMIT,
  resources: {
    maxBytes: 25 * 1024 * 1024,
    allowedMimePrefixes: [],
    allowedExactMimes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
      'text/csv',
    ],
    label: 'PDF, DOC, DOCX, PPTX, TXT, or CSV up to 25 MB',
  },
};
