import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { AdminProfile } from '../types/admin';
import {
  SUPABASE_BUCKETS,
  SUPABASE_TABLES,
  UPLOAD_LIMITS,
  type StorageBucketKey,
} from './supabaseConfig';
import { formatFileSize, isAdminPlatformRole } from './validators';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

const rawAllowedAdminEmails =
  (import.meta.env.VITE_ADMIN_EMAILS as string | undefined)?.trim() ?? '';

export const allowedAdminEmails: string[] = rawAllowedAdminEmails
  .split(',')
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);

export const adminContactEmail: string =
  (import.meta.env.VITE_ADMIN_CONTACT_EMAIL as string | undefined)?.trim() ||
  allowedAdminEmails[0] ||
  'techtotsteam@gmail.com';

export function isAllowedAdminEmail(email: string | null | undefined): boolean {
  if (allowedAdminEmails.length === 0) return true;
  if (!email) return false;
  return allowedAdminEmails.includes(email.trim().toLowerCase());
}

function hasValidConfig(): boolean {
  if (!supabaseUrl || !supabaseAnonKey) return false;
  if (
    supabaseUrl.includes('YOUR_PROJECT_REF') ||
    supabaseAnonKey.includes('YOUR_SUPABASE_PUBLISHABLE')
  ) {
    return false;
  }
  try {
    const parsed = new URL(supabaseUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = hasValidConfig();

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment variables.'
    );
  }
  return supabase;
}

export async function signInWithEmail(email: string, password: string) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function sendPasswordReset(email: string) {
  const client = requireSupabase();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
}

export async function signOutAdmin() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export type AdminVerificationResult =
  | { ok: true; profile: AdminProfile }
  | {
      ok: false;
      reason: 'profile_error' | 'profile_missing' | 'not_authorized';
      message: string;
      email: string;
      platformRole?: string | null;
      status?: string | null;
    };

export async function verifyAdminProfile(user: User): Promise<AdminVerificationResult> {
  const client = requireSupabase();

  const fallbackDisplayName =
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    (user.email ? user.email.split('@')[0] : 'Admin');

  const fallbackAvatar =
    (user.user_metadata?.avatar_url as string | undefined) ||
    (user.user_metadata?.picture as string | undefined) ||
    null;

  const { data, error } = await client
    .from(SUPABASE_TABLES.profiles)
    .select(
      'id, username, first_name, last_name, display_name, bio, avatar_url, primary_role, platform_role, status'
    )
    .eq('id', user.id)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return {
        ok: false,
        reason: 'profile_missing',
        message: `No matching profile record was found in public.${SUPABASE_TABLES.profiles} for this authenticated user ID.`,
        email: user.email ?? '',
      };
    }
    return {
      ok: false,
      reason: 'profile_error',
      message: `Unable to load your profile from public.${SUPABASE_TABLES.profiles}: ${error.message}`,
      email: user.email ?? '',
    };
  }

  if (!data) {
    return {
      ok: false,
      reason: 'profile_missing',
      message: `No matching profile record was found in public.${SUPABASE_TABLES.profiles} for this authenticated user ID.`,
      email: user.email ?? '',
    };
  }

  const rawPlatformRole =
    typeof data.platform_role === 'string' ? data.platform_role.trim().toLowerCase() : null;
  const rawStatus =
    typeof data.status === 'string' ? data.status.trim().toLowerCase() : null;
  const resolvedEmail = user.email ?? '';

  if (!isAllowedAdminEmail(user.email)) {
    return {
      ok: false,
      reason: 'not_authorized',
      message: 'This email address is not listed in the authorized administrator allowlist.',
      email: resolvedEmail,
      platformRole: rawPlatformRole,
      status: rawStatus,
    };
  }

  if (!isAdminPlatformRole(rawPlatformRole)) {
    return {
      ok: false,
      reason: 'not_authorized',
      message: `This account's platform_role (${rawPlatformRole || 'unset'}) does not have administrator access. Required: admin.`,
      email: resolvedEmail,
      platformRole: rawPlatformRole,
      status: rawStatus,
    };
  }

  if (rawStatus !== 'active') {
    return {
      ok: false,
      reason: 'not_authorized',
      message: `This administrator account status is "${rawStatus || 'unset'}". Account status must be "active" to access TechTotsGen Admin.`,
      email: resolvedEmail,
      platformRole: rawPlatformRole,
      status: rawStatus,
    };
  }

  const firstName = typeof data.first_name === 'string' ? data.first_name.trim() || null : null;
  const lastName = typeof data.last_name === 'string' ? data.last_name.trim() || null : null;
  const combinedName = [firstName, lastName].filter(Boolean).join(' ');
  const displayName =
    (typeof data.display_name === 'string' ? data.display_name.trim() : '') ||
    combinedName ||
    (typeof data.username === 'string' ? data.username.trim() : '') ||
    fallbackDisplayName;

  return {
    ok: true,
    profile: {
      id: data.id as string,
      username: typeof data.username === 'string' ? data.username : null,
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
      email: resolvedEmail,
      bio: typeof data.bio === 'string' ? data.bio : null,
      avatar_url: (data.avatar_url as string | null) ?? fallbackAvatar,
      primary_role: typeof data.primary_role === 'string' ? data.primary_role : null,
      platform_role: 'admin',
      status: 'active',
    },
  };
}

export interface UploadResult {
  url: string;
  path: string;
  sizeLabel: string;
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/mp4',
  ogg: 'video/ogg',
  ogv: 'video/ogg',
  mkv: 'video/x-matroska',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
};

function inferMimeType(file: File): string {
  const rawType = (file.type || '').trim().toLowerCase();
  if (rawType && rawType !== 'application/octet-stream') return rawType;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_MIME_MAP[ext] ?? rawType;
}

export async function uploadToSupabaseStorage(
  bucketKey: StorageBucketKey,
  folder: string,
  file: File
): Promise<UploadResult> {
  const client = requireSupabase();
  const limit = UPLOAD_LIMITS[bucketKey];

  if (file.size > limit.maxBytes) {
    throw new Error(`File exceeds the limit for ${bucketKey} (${limit.label}).`);
  }

  const resolvedMime = inferMimeType(file);
  const mimeOk =
    limit.allowedMimePrefixes.some((prefix) => resolvedMime.startsWith(prefix)) ||
    limit.allowedExactMimes.includes(resolvedMime);

  if (!mimeOk) {
    throw new Error(
      `Unsupported file type (${resolvedMime || 'unknown'}). Allowed: ${limit.label}.`
    );
  }

  const safeBaseName = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);

  const uniqueId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const cleanFolder = folder.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9/\-_]/gi, '');
  const objectPath = `${cleanFolder ? `${cleanFolder}/` : ''}${uniqueId}-${safeBaseName}`;
  const bucketName = SUPABASE_BUCKETS[bucketKey];

  const { error: uploadError } = await client.storage.from(bucketName).upload(objectPath, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: resolvedMime || undefined,
  });

  if (uploadError) {
    const rawMsg = uploadError.message || 'Upload rejected by storage backend.';
    const lower = rawMsg.toLowerCase();
    let hint = '';
    if (lower.includes('bucket not found')) {
      const bucketEnvVars: Record<StorageBucketKey, string> = {
        videos: 'VITE_SB_BUCKET_VIDEOS',
        videoThumbnails: 'VITE_SB_BUCKET_VIDEO_THUMBNAILS',
        images: 'VITE_SB_BUCKET_IMAGES',
        resources: 'VITE_SB_BUCKET_RESOURCES',
        eventBanners: 'VITE_SB_BUCKET_EVENT_BANNERS',
      };
      const envName = bucketEnvVars[bucketKey];
      hint = ` Create the public "${bucketName}" bucket in Supabase Storage (or set ${envName}).`;
    } else if (lower.includes('row-level security') || lower.includes('unauthorized') || lower.includes('403')) {
      hint = ` Check storage.objects INSERT policy on bucket "${bucketName}" and ensure public.is_platform_admin() returns true for this account.`;
    } else if (lower.includes('mime') || lower.includes('type')) {
      hint = ` Verify the "${bucketName}" bucket allows ${resolvedMime || 'this file type'}.`;
    } else if (lower.includes('size') || lower.includes('payload') || lower.includes('too large')) {
      hint = ` Check the "${bucketName}" bucket file size limit in Supabase Storage.`;
    }
    throw new Error(`Storage upload failed (${bucketName}): ${rawMsg}${hint}`);
  }

  const { data } = client.storage.from(bucketName).getPublicUrl(objectPath);

  return {
    url: data.publicUrl,
    path: objectPath,
    sizeLabel: formatFileSize(file.size),
  };
}
