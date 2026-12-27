import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AccessDenied } from './components/auth/AccessDenied';
import { SignInPage } from './components/auth/SignInPage';
import { BottomNav } from './components/layout/BottomNav';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { VALID_NAV_SECTIONS } from './components/layout/navItems';
import { AdminLoadingScreen } from './components/ui/AdminLoadingScreen';
import { ToastStack, type ToastItem } from './components/ui/Toast';
import { AnnouncementsView } from './components/views/AnnouncementsView';
import { ChallengesView } from './components/views/ChallengesView';
import { ContentHubView } from './components/views/ContentHubView';
import { ContentView } from './components/views/ContentView';
import { EventsView } from './components/views/EventsView';
import { MoreHubView } from './components/views/MoreHubView';
import { NotificationsView } from './components/views/NotificationsView';
import { OverviewView } from './components/views/OverviewView';
import { PostsView } from './components/views/PostsView';
import { ResourcesView } from './components/views/ResourcesView';
import { SettingsView } from './components/views/SettingsView';
import { SupportCentreView } from './components/views/SupportCentreView';
import { TrendingView } from './components/views/TrendingView';
import { UsersView } from './components/views/UsersView';
import { fetchOpenTicketCount, fetchUnreadNotificationCount } from './lib/adminService';
import {
  isSupabaseConfigured,
  signOutAdmin,
  supabase,
  verifyAdminProfile,
} from './lib/supabase';
import type { AdminVerificationResult } from './lib/supabase';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import type { AdminProfile, NavSection } from './types/admin';

type DeniedVerification = Extract<AdminVerificationResult, { ok: false }>;

type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated' }
  | { status: 'denied'; details: DeniedVerification; session: Session }
  | { status: 'authenticated'; profile: AdminProfile };

const LAST_SEEN_NOTIFICATIONS_KEY = 'ttg-last-seen-notifications';

function readSectionFromHash(): NavSection {
  if (typeof window === 'undefined') return 'overview';
  const raw = window.location.hash.replace(/^#/, '').trim() as NavSection;
  return VALID_NAV_SECTIONS.includes(raw) ? raw : 'overview';
}

function getLastSeenNotifications(): string | null {
  try {
    return window.localStorage.getItem(LAST_SEEN_NOTIFICATIONS_KEY);
  } catch {
    return null;
  }
}

function markNotificationsSeenNow(): void {
  try {
    window.localStorage.setItem(LAST_SEEN_NOTIFICATIONS_KEY, new Date().toISOString());
  } catch {
    // Ignore storage access errors.
  }
}

export default function App() {
  const [auth, setAuth] = useState<AuthState>(
    isSupabaseConfigured ? { status: 'loading' } : { status: 'unauthenticated' }
  );
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeSection, setActiveSection] = useState<NavSection>(readSectionFromHash);
  const [openTicketCount, setOpenTicketCount] = useState(0);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [contentUploadSignal, setContentUploadSignal] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleSetTheme = useCallback((next: ThemeMode) => {
    setTheme(next);
  }, []);

  const navigate = useCallback((section: NavSection, replace = false) => {
    setActiveSection(section);
    if (section === 'notifications') {
      markNotificationsSeenNow();
      setUnreadNotificationCount(0);
    }
    if (typeof window !== 'undefined') {
      const nextHash = `#${section}`;
      if (window.location.hash !== nextHash) {
        if (replace) {
          window.history.replaceState({ section }, '', nextHash);
        } else {
          window.history.pushState({ section }, '', nextHash);
        }
      }
      mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const syncFromHistory = () => {
      const nextSection = readSectionFromHash();
      setActiveSection(nextSection);
      if (nextSection === 'notifications') {
        markNotificationsSeenNow();
        setUnreadNotificationCount(0);
      }
    };

    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', syncFromHistory);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', syncFromHistory);
    };
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastItem['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const hydrateSession = useCallback(async (session: Session | null) => {
    if (!session?.user) {
      setAuth({ status: 'unauthenticated' });
      return;
    }
    try {
      const result = await verifyAdminProfile(session.user);
      if (result.ok) {
        setAuth({ status: 'authenticated', profile: result.profile });
      } else {
        setAuth({ status: 'denied', details: result, session });
      }
    } catch (err) {
      setAuth({
        status: 'denied',
        session,
        details: {
          ok: false,
          reason: 'profile_error',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to verify administrator profile from Supabase.',
          email: session.user.email ?? '',
        },
      });
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuth({ status: 'unauthenticated' });
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) hydrateSession(data.session);
      })
      .catch(() => {
        if (mounted) setAuth({ status: 'unauthenticated' });
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        hydrateSession(session);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [hydrateSession]);

  useEffect(() => {
    if (auth.status !== 'authenticated') return;
    let active = true;
    const sinceIso = getLastSeenNotifications();
    const adminId = auth.profile.id;
    Promise.all([
      fetchUnreadNotificationCount(adminId, sinceIso),
      fetchOpenTicketCount(),
    ]).then(([unreadCount, ticketCount]) => {
      if (active) {
        setUnreadNotificationCount(activeSection === 'notifications' ? 0 : unreadCount);
        setOpenTicketCount(ticketCount);
      }
    });
    return () => {
      active = false;
    };
  }, [auth, activeSection]);

  const handleSignOut = async () => {
    try {
      await signOutAdmin();
      setAuth({ status: 'unauthenticated' });
      setActiveSection('overview');
      setOpenTicketCount(0);
      setUnreadNotificationCount(0);
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to sign out.', 'error');
    }
  };

  const handleQuickUploadVideo = () => {
    navigate('content');
    setContentUploadSignal((prev) => prev + 1);
  };

  if (auth.status === 'loading') {
    return <AdminLoadingScreen />;
  }

  if (auth.status === 'unauthenticated') {
    return (
      <>
        <SignInPage />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (auth.status === 'denied') {
    return (
      <AccessDenied
        reason={auth.details.reason}
        email={auth.details.email}
        message={auth.details.message}
        platformRole={auth.details.platformRole}
        status={auth.details.status}
        onRetry={() => {
          setAuth({ status: 'loading' });
          hydrateSession(auth.session);
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const admin = auth.profile;

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden text-ink">
      {/* Atmospheric fixed backdrop layer (keeps isolation away from modals & bottom nav) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
        <div className="ttg-glass-backdrop h-full w-full" />
      </div>

      {/* Desktop sidebar — frosted transparent glass */}
      <Sidebar
        activeSection={activeSection}
        onSelect={navigate}
        openTicketCount={openTicketCount}
        admin={admin}
        onSignOut={handleSignOut}
      />

      <div className="flex min-h-0 flex-1 flex-col lg:pl-60">
        <Header
          activeSection={activeSection}
          admin={admin}
          theme={theme}
          unreadNotificationCount={unreadNotificationCount}
          onToggleTheme={handleToggleTheme}
          onNavigate={navigate}
        />

        <main ref={mainRef} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div className="mx-auto w-full max-w-7xl px-4 pt-5 pb-[calc(6.25rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-7 lg:pb-8">
            <div key={activeSection} className="ttg-view-enter">
            {activeSection === 'overview' && (
              <OverviewView
                admin={admin}
                onNavigate={navigate}
                onQuickUploadVideo={handleQuickUploadVideo}
                onOpenTicketCountChange={setOpenTicketCount}
              />
            )}
            {activeSection === 'content-hub' && (
              <ContentHubView onNavigate={navigate} />
            )}
            {activeSection === 'content' && (
              <ContentView
                admin={admin}
                openCreateSignal={contentUploadSignal}
                onNotify={notify}
              />
            )}
            {activeSection === 'challenges' && (
              <ChallengesView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'resources' && (
              <ResourcesView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'events' && (
              <EventsView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'announcements' && (
              <AnnouncementsView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'trending' && (
              <TrendingView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'posts' && (
              <PostsView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'notifications' && (
              <NotificationsView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'support' && (
              <SupportCentreView
                admin={admin}
                onNotify={notify}
                onOpenTicketCountChange={setOpenTicketCount}
              />
            )}
            {activeSection === 'users' && (
              <UsersView admin={admin} onNotify={notify} />
            )}
            {activeSection === 'settings' && (
              <SettingsView
                admin={admin}
                theme={theme}
                onToggleTheme={handleSetTheme}
                onAdminUpdated={(next) =>
                  setAuth({ status: 'authenticated', profile: next })
                }
                onNotify={notify}
              />
            )}
            {activeSection === 'more' && (
              <MoreHubView
                admin={admin}
                openTicketCount={openTicketCount}
                unreadNotificationCount={unreadNotificationCount}
                theme={theme}
                onToggleTheme={handleSetTheme}
                onNavigate={navigate}
                onSignOut={handleSignOut}
              />
            )}
            </div>
          </div>
        </main>
      </div>

      {/* Pinned bottom navigation bar on mobile */}
      <BottomNav
        activeSection={activeSection}
        onSelect={navigate}
        openTicketCount={openTicketCount}
        unreadNotificationCount={unreadNotificationCount}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
