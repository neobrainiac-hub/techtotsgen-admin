import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { fetchUsers, updateUserStatus } from '../../lib/adminService';
import { formatShortDate } from '../../lib/validators';
import type { AdminProfile, UserRecord, UserStatus } from '../../types/admin';
import { Avatar } from '../ui/Avatar';
import { EmptyState, ErrorBanner, LoadingRows } from '../ui/EmptyAndLoading';
import { ConfirmDialog, Drawer } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';

interface UsersViewProps {
  admin: AdminProfile;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function UsersView({ admin, onNotify }: UsersViewProps) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');

  const [selected, setSelected] = useState<UserRecord | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    user: UserRecord;
    nextStatus: UserStatus;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await fetchUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load registered users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirmStatus = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await updateUserStatus(
        confirmTarget.user.id,
        confirmTarget.user.display_name,
        confirmTarget.nextStatus,
        admin.email
      );
      const updatedUser = { ...confirmTarget.user, status: confirmTarget.nextStatus };
      setSelected((prev) => (prev?.id === updatedUser.id ? updatedUser : prev));
      setConfirmTarget(null);
      onNotify(
        `Account ${confirmTarget.nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`,
        'success'
      );
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update user status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.display_name.toLowerCase().includes(q) ||
        (u.username ?? '').toLowerCase().includes(q) ||
        (u.first_name ?? '').toLowerCase().includes(q) ||
        (u.last_name ?? '').toLowerCase().includes(q) ||
        (u.primary_role ?? '').toLowerCase().includes(q) ||
        u.platform_role.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const getSecondaryLabel = (user: UserRecord) => {
    if (user.username) return `@${user.username}`;
    if (user.primary_role) return user.primary_role.replace('_', ' ');
    return user.platform_role;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-ink">Registered users</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Search learners, parents, and educators, and manage status.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by display name, username, or role..."
            className="h-10 w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | UserStatus)}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-sm text-ink focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none sm:w-44"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingRows count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No users found"
          description={
            users.length === 0
              ? 'Registered TechTotsGen accounts will appear here.'
              : 'No accounts match your current search or filter.'
          }
        />
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border bg-surface shadow-[var(--shadow-card)] md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border-subtle bg-canvas text-xs font-semibold tracking-wide text-ink-muted uppercase">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-low/30">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar
                          src={user.avatar_url}
                          name={user.display_name}
                          email={user.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{user.display_name}</p>
                          <p className="truncate text-xs text-ink-muted">{getSecondaryLabel(user)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 capitalize text-ink-muted">
                      {user.platform_role}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={user.status} />
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-ink-muted">
                      {formatShortDate(user.created_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(user)}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((user) => (
              <div
                key={user.id}
                className="rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={user.avatar_url}
                      name={user.display_name}
                      email={user.username}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{user.display_name}</p>
                      <p className="truncate text-xs text-ink-muted">{getSecondaryLabel(user)}</p>
                    </div>
                  </div>
                  <StatusBadge status={user.status} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="tabular-nums text-ink-muted">
                    Joined {formatShortDate(user.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelected(user)}
                    className="font-semibold text-primary"
                  >
                    View details
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.display_name ?? ''}
        subtitle={selected ? getSecondaryLabel(selected) : undefined}
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar
                src={selected.avatar_url}
                name={selected.display_name}
                email={selected.username}
                size="lg"
              />
              <div>
                <p className="text-base font-bold text-ink">{selected.display_name}</p>
                <p className="text-sm text-ink-muted">{getSecondaryLabel(selected)}</p>
                <div className="mt-2">
                  <StatusBadge status={selected.status} />
                </div>
              </div>
            </div>

            {selected.bio && (
              <p className="rounded-xl border border-border-subtle bg-canvas px-4 py-3 text-sm text-ink-muted">
                {selected.bio}
              </p>
            )}

            <dl className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-canvas text-sm">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-ink-muted">Platform role</dt>
                <dd className="font-semibold capitalize text-ink">{selected.platform_role}</dd>
              </div>
              {selected.primary_role && (
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-ink-muted">Primary role</dt>
                  <dd className="font-medium capitalize text-ink">
                    {selected.primary_role.replace('_', ' ')}
                  </dd>
                </div>
              )}
              {(selected.first_name || selected.last_name) && (
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-ink-muted">Name</dt>
                  <dd className="font-medium text-ink">
                    {[selected.first_name, selected.last_name].filter(Boolean).join(' ')}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-ink-muted">Onboarding</dt>
                <dd className="font-medium text-ink">
                  {selected.onboarding_completed ? 'Completed' : 'Incomplete'}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-ink-muted">Joined</dt>
                <dd className="tabular-nums font-medium text-ink">
                  {formatShortDate(selected.created_at)}
                </dd>
              </div>
            </dl>

            {selected.id !== admin.id && (
              <div className="border-t border-border-subtle pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmTarget({
                      user: selected,
                      nextStatus: selected.status === 'suspended' ? 'active' : 'suspended',
                    })
                  }
                  className={`h-10 w-full rounded-lg px-4 text-sm font-semibold transition-colors ${
                    selected.status === 'suspended'
                      ? 'bg-primary text-white hover:bg-primary-hover'
                      : 'border border-danger/30 bg-danger-bg/40 text-danger-ink hover:bg-danger-bg'
                  }`}
                >
                  {selected.status === 'suspended' ? 'Reactivate account' : 'Suspend account'}
                </button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.nextStatus === 'suspended' ? 'Suspend account?' : 'Reactivate account?'
        }
        description={
          confirmTarget?.nextStatus === 'suspended'
            ? `"${confirmTarget?.user.display_name}" will lose access to TechTotsGen until reactivated.`
            : `Restore access for "${confirmTarget?.user.display_name}"?`
        }
        confirmLabel={
          confirmTarget?.nextStatus === 'suspended' ? 'Suspend account' : 'Reactivate'
        }
        tone={confirmTarget?.nextStatus === 'suspended' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={handleConfirmStatus}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
