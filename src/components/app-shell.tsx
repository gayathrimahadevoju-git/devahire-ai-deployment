
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  BookOpenCheck,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Settings2,
  Sparkles,
} from "lucide-react";
import { supabase } from "../supabase";
import type { User } from "@supabase/supabase-js";

const navigation = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard },
  { label: "My Resume", to: "/resume", icon: FileText },
  { label: "Start Interview", to: "/start-interview", icon: Sparkles },
  { label: "Interview History", to: "/history", icon: ClipboardList },
  { label: "Performance", to: "/performance", icon: ChartNoAxesCombined },
  { label: "Settings", to: "/settings", icon: Settings2 },
] as const;

function NavItems({ pathname }: { pathname: string }) {
  return (
    <>
      {navigation.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.to;

        return (
          <Link
            key={item.label}
            to={item.to}
            className={active ? "nav-link nav-link-active" : "nav-link"}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

function getInitials(email: string) {
  const name = email.split("@")[0] || "User";
  const parts = name.split(/[._-]+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }

  return name.slice(0, 2).toUpperCase();
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({
    select: (router) => router.location.pathname,
  });

  const navigate = useNavigate();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const currentPage = navigation.find((item) => item.to === pathname);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error) {
        console.error("Unable to load session:", error.message);
      }

      setUser(data.session?.user ?? null);
      setAuthLoaded(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setUser(session?.user ?? null);
      setAuthLoaded(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authLoaded && !user && pathname !== "/auth") {
      navigate({ to: "/auth", replace: true });
    }
  }, [authLoaded, user, pathname, navigate]);

  async function handleLogout() {
    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error.message);
      setLoggingOut(false);
      return;
    }

    setProfileOpen(false);
    await navigate({ to: "/auth", replace: true });
  }

  // Authentication and interview room use their own standalone layouts.
  if (pathname === "/interview-room" || pathname === "/auth") {
    return <>{children}</>;
  }

  if (!authLoaded || !user) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#F5F1E8",
        color: "#101D35",
      }}>
        Loading your account...
      </div>
    );
  }

  const email = user.email ?? "No email available";
  const initials = getInitials(email);

  return (
    <div className="app-frame">
      <aside className="sidebar" aria-label="Main navigation">
        <Link to="/" className="brand" aria-label="DevaHire AI dashboard">
          <span className="brand-mark" aria-hidden="true">AI</span>
          <span>
            <span className="brand-name">AI Interviewer</span>
            <span className="brand-subtitle">CAREER PRACTICE STUDIO</span>
          </span>
        </Link>

        <div className="nav-section-label">YOUR WORKSPACE</div>

        <nav className="main-nav" aria-label="Workspace pages">
          <NavItems pathname={pathname} />
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="sidebar-tip-label">
              <BookOpenCheck size={14} aria-hidden="true" />
              A NOTE TO KEEP
            </div>
            <p>Great interviews begin with a little room to think.</p>
          </div>

          <p className="sidebar-footnote">
            Your personal interview practice space.
          </p>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <Link to="/" className="mobile-brand" aria-label="DevaHire AI home">
            <span className="brand-mark" aria-hidden="true">AI</span>
            <span>AI Interviewer</span>
          </Link>

          <div className="topbar-left">
            <span className="topbar-kicker">PRACTICE STUDIO</span>
            <span className="topbar-divider" aria-hidden="true" />
            <span className="topbar-section">
              {currentPage?.label ?? "Interview preview"}
            </span>
          </div>

          <div className="topbar-right">
            <span className="prototype-badge">DevaHire AI · Account</span>

            <div className="popover-wrap">
              <button
                type="button"
                className="icon-button"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell size={17} strokeWidth={1.7} aria-hidden="true" />
              </button>

              {notificationsOpen && (
                <div className="notification-panel" role="status">
                  <strong>Notifications</strong>
                  <p>
                    You are signed in. Reminder delivery will be available
                    after email scheduling is configured.
                  </p>
                </div>
              )}
            </div>

            <div className="popover-wrap">
              <button
                type="button"
                className="profile-button"
                aria-label="Account menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
              >
                <span className="profile-avatar" aria-hidden="true">
                  {initials}
                </span>

                <span>
                  <span className="profile-name">{email}</span>
                  <span className="profile-meta">Signed in</span>
                </span>

                <ChevronDown
                  className="profile-chevron"
                  size={13}
                  aria-hidden="true"
                />
              </button>

              {profileOpen && (
                <div className="profile-menu" role="menu">
                  <strong>Signed-in account</strong>
                  <p>{email}</p>

                  <Link
                    role="menuitem"
                    to="/settings"
                    className="profile-menu-link"
                    onClick={() => setProfileOpen(false)}
                  >
                    Open settings
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    className="profile-menu-link"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    style={{
                      width: "100%",
                      border: 0,
                      background: "transparent",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      font: "inherit",
                    }}
                  >
                    <LogOut size={15} />
                    {loggingOut ? "Signing out..." : "Log out / Switch account"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Workspace pages">
          <NavItems pathname={pathname} />
        </nav>

        <main className="app-content" id="main-content">
          {children}
        </main>

        <footer className="app-footer">
          <span>DevaHire AI · Career Practice Studio</span>
          <span>Your account and interview data are protected by Supabase authentication.</span>
        </footer>
      </div>
    </div>
  );
}
