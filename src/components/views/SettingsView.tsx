import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Loader2, Moon, Sun, Trash2, Upload } from 'lucide-react';
import {
  fetchAppSettings,
  saveAppSettings,
  updateAdminAvatar,
  updateAdminProfile,
} from '../../lib/adminService';
import { uploadToSupabaseStorage } from '../../lib/supabase';
import { UPLOAD_LIMITS } from '../../lib/supabaseConfig';
import type { ThemeMode } from '../../lib/theme';
import type { AdminProfile, AppSettingsRecord } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { ErrorBanner } from '../ui/EmptyAndLoading';

interface SettingsViewProps {
  admin: AdminProfile;
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  onAdminUpdated: (next: AdminProfile) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SettingsView({
  admin,
  theme,
  onToggleTheme,
  onAdminUpdated,
  onNotify,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(admin.display_name);
  const [firstName, setFirstName] = useState(admin.first_name ?? '');
  const [lastName, setLastName] = useState(admin.last_name ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettingsRecord>({
    id: 'default',
    require_parent_consent: true,
    enable_challenge_submissions: true,
    support_ticket_email_alerts: true,
  });
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(admin.display_name);
    setFirstName(admin.first_name ?? '');
    setLastName(admin.last_name ?? '');
  }, [admin]);

  const load = useCallback(async () => {
    setLoadingSettings(true);
    setError(null);
    try {
      setSettings(await fetchAppSettings());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform settings.');
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const result = await uploadToSupabaseStorage('images', `avatars/${admin.id}`, file);
      await updateAdminAvatar(admin.id, result.url);
      onAdminUpdated({ ...admin, avatar_url: result.url });
      onNotify('Profile image updated.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not upload profile image.';
      setAvatarError(message);
      onNotify(message, 'error');
    } finally {
      setAvatarBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await updateAdminAvatar(admin.id, null);
      onAdminUpdated({ ...admin, avatar_url: null });
      onNotify('Profile image removed.', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not remove profile image.';
      setAvatarError(message);
      onNotify(message, 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateAdminProfile(admin.id, {
        display_name: displayName,
        first_name: firstName,
        last_name: lastName,
        bio: admin.bio,
      });
      onAdminUpdated({
        ...admin,
        display_name: displayName.trim(),
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
      });
      onNotify('Admin profile updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const saved = await saveAppSettings(settings, admin.email);
      setSettings(saved);
      onNotify('Platform settings saved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save platform settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const roleLabel = 'Platform Admin';

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* Admin Profile Card */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative w-fit shrink-0">
            <Avatar src={admin.avatar_url} name={admin.display_name} email={admin.email} size="lg" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarBusy}
              aria-label="Upload profile image"
              className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface bg-primary text-white shadow-xs transition-colors hover:bg-primary-hover disabled:opacity-60"
            >
              {avatarBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Camera className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-ink">Admin profile</h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              Manage your avatar and personal administrator details.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-surface-low disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5 text-primary" />
                {admin.avatar_url ? 'Change photo' : 'Upload photo'}
              </button>
              {admin.avatar_url && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-bg/40 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-ink-subtle">{UPLOAD_LIMITS.images.label}</p>
            {avatarError && <p className="mt-1 text-xs font-medium text-danger">{avatarError}</p>}
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="profile-display-name" className="block text-sm font-medium text-ink">
              Display name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="profile-first-name" className="block text-sm font-medium text-ink">
                First name
              </label>
              <input
                id="profile-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="profile-last-name" className="block text-sm font-medium text-ink">
                Last name
              </label>
              <input
                id="profile-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-email" className="block text-sm font-medium text-ink">
              Email address
            </label>
            <input
              id="profile-email"
              type="email"
              value={admin.email}
              disabled
              className="h-10 w-full rounded-lg border border-border-subtle bg-surface-low px-3 text-sm text-ink-muted"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-role" className="block text-sm font-medium text-ink">
              Role
            </label>
            <input
              id="profile-role"
              type="text"
              value={roleLabel}
              disabled
              className="h-10 w-full rounded-lg border border-border-subtle bg-surface-low px-3 text-sm text-ink-muted"
            />
          </div>

          <div className="border-t border-border-subtle pt-4">
            <button
              type="submit"
              disabled={savingProfile}
              className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 sm:w-auto sm:px-6"
            >
              {savingProfile ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </form>
      </section>

      {/* Right Column: Appearance + Platform Management */}
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-ink">Appearance</h2>
              <p className="mt-0.5 text-sm text-ink-muted">
                Choose your preferred workspace theme.
              </p>
            </div>
            <div className="inline-flex w-fit rounded-xl border border-border-subtle bg-canvas p-1">
              <button
                type="button"
                onClick={() => onToggleTheme('light')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  theme === 'light'
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => onToggleTheme('dark')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  theme === 'dark'
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)]">
          <h2 className="text-xl font-bold text-ink">Platform management</h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Configure registration, moderation, and alerts.
          </p>

          {error && (
            <div className="mt-4">
              <ErrorBanner message={error} onRetry={load} />
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="mt-6 space-y-5">
            <div className="divide-y divide-border-subtle">
              <label className="flex cursor-pointer items-start justify-between gap-4 py-3.5 first:pt-0">
                <div>
                  <p className="text-sm font-semibold text-ink">Require parent consent</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Verify guardians before activating accounts under age 13.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={loadingSettings}
                  checked={settings.require_parent_consent}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, require_parent_consent: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-ink">Enable challenge submissions</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Allow learners to upload project videos to active challenges.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={loadingSettings}
                  checked={settings.enable_challenge_submissions}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, enable_challenge_submissions: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
                />
              </label>

              <label className="flex cursor-pointer items-start justify-between gap-4 py-3.5 last:pb-0">
                <div>
                  <p className="text-sm font-semibold text-ink">Support ticket email alerts</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Notify admins when a new ticket is submitted.
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={loadingSettings}
                  checked={settings.support_ticket_email_alerts}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, support_ticket_email_alerts: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-primary"
                />
              </label>
            </div>

            <div className="border-t border-border-subtle pt-4">
              <button
                type="submit"
                disabled={savingSettings || loadingSettings}
                className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60 sm:w-auto sm:px-6"
              >
                {savingSettings ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
