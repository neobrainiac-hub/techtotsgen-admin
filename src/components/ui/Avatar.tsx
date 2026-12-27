import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { SUPABASE_BUCKETS } from '../../lib/supabaseConfig';
import { getInitials } from '../../lib/validators';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  email?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-16 w-16 text-lg',
};

function resolveAvatarUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
    return trimmed;
  }

  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }

  // Relative Supabase Storage object path (e.g. "<uid>/photo.png" or legacy "avatars/<uid>/photo.png")
  if (!supabase) return null;
  const bucketName = SUPABASE_BUCKETS.images;
  let cleanPath = trimmed.replace(/^\/+/, '');
  if (cleanPath.startsWith(`${bucketName}/`)) {
    cleanPath = cleanPath.slice(bucketName.length + 1);
  } else if (bucketName === 'avatars' && cleanPath.startsWith('avatars/')) {
    cleanPath = cleanPath.slice('avatars/'.length);
  }
  if (!cleanPath) return null;
  const { data } = supabase.storage.from(bucketName).getPublicUrl(cleanPath);
  return data.publicUrl || null;
}

export function Avatar({ src, name, email, size = 'md' }: AvatarProps) {
  const resolvedSrc = useMemo(() => resolveAvatarUrl(src), [src]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc) && !failed;

  if (showImage) {
    return (
      <img
        src={resolvedSrc as string}
        alt={name || email || 'User avatar'}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-full border border-border-subtle object-cover`}
      />
    );
  }

  return (
    <div
      aria-label={name || email || 'User avatar'}
      className={`${SIZE_CLASSES[size]} flex shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary-soft font-semibold text-primary`}
    >
      {getInitials(name, email)}
    </div>
  );
}
