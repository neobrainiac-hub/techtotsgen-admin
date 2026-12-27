export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeUrlOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!isSafeHttpUrl(trimmed)) {
    throw new Error('URLs must start with https:// or http://.');
  }
  return trimmed;
}

export function requireValidUrl(raw: string, label: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`${label} is required.`);
  }
  if (!isSafeHttpUrl(trimmed)) {
    throw new Error(`${label} must start with https:// or http://.`);
  }
  return trimmed;
}

export function sanitizeText(raw: string | null | undefined, maxLength: number): string {
  return (raw ?? '').trim().slice(0, maxLength);
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

export function formatMonthDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} min ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return formatShortDate(iso);
}

export function getInitials(name: string | null | undefined, email?: string | null): string {
  const source = (name || email || 'AD').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTicketId(ticket: { id: string; ticket_code: string | null }): string {
  if (ticket.ticket_code) {
    return ticket.ticket_code.startsWith('#') ? ticket.ticket_code : `#${ticket.ticket_code}`;
  }
  return `#TTG-${ticket.id.slice(0, 4).toUpperCase()}`;
}

export function isAdminPlatformRole(platformRole: string | null | undefined): boolean {
  if (!platformRole) return false;
  return platformRole.trim().toLowerCase() === 'admin';
}

export function parseDurationToSeconds(raw: string | null | undefined): number {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return 0;

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isSafeInteger(seconds) || seconds < 0) {
      throw new Error('Duration must be a non-negative number of seconds or MM:SS / HH:MM:SS.');
    }
    return seconds;
  }

  const parts = trimmed.split(':');
  if (parts.length !== 2 && parts.length !== 3) {
    throw new Error('Duration must be in MM:SS, HH:MM:SS, or seconds format.');
  }
  if (!parts.every((part) => /^\d+$/.test(part))) {
    throw new Error('Duration must be in MM:SS, HH:MM:SS, or seconds format.');
  }

  const nums = parts.map(Number);
  if (nums.length === 2) {
    const [minutes, seconds] = nums;
    if (seconds >= 60) {
      throw new Error('Duration seconds must be between 00 and 59.');
    }
    return minutes * 60 + seconds;
  }

  const [hours, minutes, seconds] = nums;
  if (minutes >= 60 || seconds >= 60) {
    throw new Error('Duration minutes and seconds must be between 00 and 59.');
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function formatDurationSeconds(totalSeconds: number | null | undefined): string {
  if (totalSeconds === null || totalSeconds === undefined) return '';
  const safe = Math.floor(Number(totalSeconds));
  if (!Number.isFinite(safe) || safe <= 0) return '';

  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

