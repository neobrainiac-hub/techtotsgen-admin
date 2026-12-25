import { AlertTriangle, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { BrandMark } from '../ui/BrandMark';

interface AccessDeniedProps {
  reason: 'profile_error' | 'profile_missing' | 'not_authorized';
  email: string;
  message: string;
  platformRole?: string | null;
  status?: string | null;
  onRetry?: () => void;
  onSignOut: () => void;
}

export function AccessDenied({
  reason,
  email,
  message,
  platformRole,
  status,
  onRetry,
  onSignOut,
}: AccessDeniedProps) {
  const isError = reason === 'profile_error' || reason === 'profile_missing';
  const heading =
    reason === 'profile_error'
      ? 'Could not load admin profile'
      : reason === 'profile_missing'
        ? 'Profile record not found'
        : 'Admin access required';

  return (
    <div className="ttg-glass-backdrop flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="mb-7">
        <BrandMark />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 text-center shadow-[var(--shadow-card)]">
        <div
          className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
            isError ? 'bg-warning-bg text-warning' : 'bg-danger-bg text-danger'
          }`}
        >
          {isError ? <AlertTriangle className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
        </div>
        <h1 className="text-xl font-bold text-ink">{heading}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{message}</p>

        <div className="mt-4 space-y-1 rounded-lg border border-border-subtle bg-canvas px-4 py-3 text-left text-xs text-ink-muted">
          <div className="flex items-center justify-between gap-2">
            <span>Signed in as</span>
            <span className="truncate font-semibold text-ink">{email || 'Unknown user'}</span>
          </div>
          {!isError && (
            <>
              <div className="flex items-center justify-between gap-2">
                <span>platform_role</span>
                <span className="font-mono font-medium text-ink">{platformRole || 'unset'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>status</span>
                <span className="font-mono font-medium text-ink">{status || 'unset'}</span>
              </div>
            </>
          )}
        </div>

        <p className="mt-3 text-xs text-ink-subtle">
          {isError
            ? 'Verify that your Supabase RLS policy allows authenticated users to read their own row in public.profiles, then retry.'
            : 'Administrator access requires platform_role = "admin" and status = "active" in public.profiles.'}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-low"
            >
              <RefreshCw className="h-4 w-4" />
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
