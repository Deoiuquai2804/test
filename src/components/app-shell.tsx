
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  BookOpen,
  Users,
  CalendarDays,
  ClipboardList,
  Settings,
  Bell,
  ChevronDown,
  UserRound,
  X,
  LogOut,
  CheckCheck,
  Info,
  CircleAlert,
  CheckCircle2,
} from "lucide-react";

const navigation = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Departments", href: "/departments", icon: Building2 },
  { label: "Students", href: "/students", icon: GraduationCap },
  { label: "Courses", href: "/courses", icon: BookOpen },
  { label: "Lecturers", href: "/lecturers", icon: Users },
  { label: "Offerings", href: "/offerings", icon: CalendarDays },
  { label: "Enrollments", href: "/enrollments", icon: ClipboardList },
];

type AppShellProps = {
  title: string;
  children: ReactNode;
};

type NotificationItem = {
  id: number;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: "info" | "success" | "warning";
};

type ActivityRecord = {
  ActivityID: number;
  AdminName: string;
  Action: string;
  EntityType: string;
  RecordID: string | null;
  Description: string;
  CreatedAt: string;
};

export default function AppShell({ title, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [authLoading, setAuthLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUserId, setCurrentUserId] = useState("");

  const [adminName, setAdminName] = useState("Admin User");
  const [adminEmail, setAdminEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const unreadCount = notifications.filter((item) => !item.read).length;

  const initials =
    adminName
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "AD";

  function getAvatarUrl(userId: string) {
    const { data } = supabase.storage
      .from("admin-avatars")
      .getPublicUrl(`${userId}/avatar`);

    return `${data.publicUrl}?v=${Date.now()}`;
  }

  // Authentication
  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (!mounted) return;

      if (error || !data.session) {
        setIsAuthenticated(false);
        setCurrentUserId("");
        setAuthLoading(false);
        router.replace("/login");
        return;
      }

      setIsAuthenticated(true);
      setCurrentUserId(data.session.user.id);
      setAdminEmail(data.session.user.email || "");
      setAuthLoading(false);
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;

      setIsAuthenticated(!!session);
      setCurrentUserId(session?.user.id || "");
      setAdminEmail(session?.user.email || "");
      setAuthLoading(false);

      if (!session) {
        setAvatarUrl(null);
        router.replace("/login");
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  // Load administrator profile and avatar
  useEffect(() => {
    if (!isAuthenticated || !currentUserId) return;

    let mounted = true;

    async function loadAdminProfile() {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!mounted || userError || !user) return;

      setAdminEmail(user.email || "");

      const { data: profile, error } = await supabase
        .from("AdminProfile")
        .select("AdminName")
        .eq("UserID", user.id)
        .maybeSingle();

      if (!mounted) return;

      if (error) {
        console.error("Unable to load administrator profile:", error);
      } else {
        setAdminName(profile?.AdminName || "Admin User");
      }

      setAvatarUrl(getAvatarUrl(user.id));
    }

    loadAdminProfile();

    function handleProfileUpdate(event: Event) {
      const customEvent = event as CustomEvent<{
        adminName: string;
        adminEmail: string;
        avatarUrl?: string | null;
      }>;

      setAdminName(customEvent.detail.adminName);
      setAdminEmail(customEvent.detail.adminEmail);

      if (customEvent.detail.avatarUrl !== undefined) {
        setAvatarUrl(customEvent.detail.avatarUrl);
      }
    }

    window.addEventListener(
      "unimanage-settings-updated",
      handleProfileUpdate
    );

    return () => {
      mounted = false;
      window.removeEventListener(
        "unimanage-settings-updated",
        handleProfileUpdate
      );
    };
  }, [isAuthenticated, currentUserId]);

  // Notifications
  useEffect(() => {
    if (!isAuthenticated || !currentUserId) return;

    let mounted = true;
    const storageKey = `unimanage-read-notifications-${currentUserId}`;

    function getReadIds(): number[] {
      try {
        const saved = localStorage.getItem(storageKey);
        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    }

    async function loadNotifications() {
      const { data, error } = await supabase
        .from("AdminActivity")
        .select(
          "ActivityID, AdminName, Action, EntityType, RecordID, Description, CreatedAt"
        )
        .order("CreatedAt", { ascending: false })
        .limit(20);

      if (!mounted) return;

      if (error) {
        console.error("Unable to load notifications:", error);
        return;
      }

      const readIds = getReadIds();

      const mappedNotifications: NotificationItem[] = (
        (data ?? []) as ActivityRecord[]
      ).map((item) => {
        const action = item.Action.toLowerCase();

        let type: NotificationItem["type"] = "info";

        if (action === "added") type = "success";
        else if (action === "deleted") type = "warning";

        return {
          id: item.ActivityID,
          title: `${item.Action} ${item.EntityType}`,
          message: `${item.AdminName}: ${item.Description}`,
          time: new Date(item.CreatedAt).toLocaleString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          read: readIds.includes(item.ActivityID),
          type,
        };
      });

      setNotifications(mappedNotifications);
    }

    loadNotifications();

    const intervalId = window.setInterval(loadNotifications, 15000);

    return () => {
      mounted = false;
      window.clearInterval(intervalId);
    };
  }, [isAuthenticated, currentUserId]);

  function markAsRead(id: number) {
    setNotifications((previous) => {
      const updated = previous.map((item) =>
        item.id === id ? { ...item, read: true } : item
      );

      if (currentUserId) {
        const storageKey = `unimanage-read-notifications-${currentUserId}`;

        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify(
              updated.filter((item) => item.read).map((item) => item.id)
            )
          );
        } catch (error) {
          console.error("Unable to save notification status:", error);
        }
      }

      return updated;
    });
  }

  function markAllAsRead() {
    setNotifications((previous) => {
      const updated = previous.map((item) => ({ ...item, read: true }));

      if (currentUserId) {
        const storageKey = `unimanage-read-notifications-${currentUserId}`;

        try {
          localStorage.setItem(
            storageKey,
            JSON.stringify(updated.map((item) => item.id))
          );
        } catch (error) {
          console.error("Unable to save notification status:", error);
        }
      }

      return updated;
    });
  }

  async function handleSignOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Unable to sign out. Please try again.");
      return;
    }

    setMenuOpen(false);
    router.replace("/login");
    router.refresh();
  }

  if (authLoading || !isAuthenticated) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Checking authentication...</p>
      </div>
    );
  }

  const avatarStyle = {
    background: "#eaf2fb",
    color: "#3670b0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden" as const,
    flexShrink: 0,
  };

  function Avatar({
    size,
    className,
  }: {
    size: number;
    className?: string;
  }) {
    return (
      <div
        className={className}
        style={{
          ...avatarStyle,
          width: size,
          height: size,
          borderRadius: "50%",
          fontWeight: 700,
          fontSize: size * 0.34,
        }}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt="Administrator avatar"
            onError={() => setAvatarUrl(null)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          initials
        )}
      </div>
    );
  }

  return (
    <div className="app-shell unimanage-responsive">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">U</div>
          <div>
            <div className="brand-name">UniManage</div>
            <div className="brand-caption">ACADEMIC ADMINISTRATION</div>
          </div>
        </div>

        <div className="sidebar-divider" />
        <div className="nav-section-label">WORKSPACE</div>

        <nav className="navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.label}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={`nav-item ${active ? "active" : ""}`}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="nav-section-label system-label">SYSTEM</div>

        <Link
          href="/settings"
          title="Settings"
          aria-label="Settings"
          className={`nav-item settings-link ${
            pathname.startsWith("/settings") ? "active" : ""
          }`}
        >
          <Settings size={17} strokeWidth={1.8} />
          <span>Settings</span>
        </Link>

        {/* Administrator sidebar profile */}
        <div
          style={{
            marginTop: "auto",
            padding: "16px 12px",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            display: "flex",
            alignItems: "center",
            gap: 10,
            minWidth: 0,
          }}
        >
          <Avatar size={34} />
          <div style={{ minWidth: 0, color: "#fff" }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {adminName}
            </div>
            <div style={{ fontSize: 10, opacity: 0.7, marginTop: 3 }}>
              Academic Administrator
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="page-heading">
            <div className="breadcrumb">Workspace / {title}</div>
            <h1>{title}</h1>
          </div>

          <div className="topbar-actions">
            {/* Notifications */}
            <div className="notification-wrapper">
              <button
                className="icon-button"
                aria-label="Notifications"
                type="button"
                aria-expanded={notificationOpen}
                onClick={() => {
                  setNotificationOpen(!notificationOpen);
                  setMenuOpen(false);
                }}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="notification-dot" />
                )}
              </button>

              {notificationOpen && (
                <div className="notification-dropdown">
                  <div className="notification-header">
                    <div>
                      <h3>Notifications</h3>
                      <p>
                        {unreadCount > 0
                          ? `${unreadCount} unread notifications`
                          : "You're all caught up"}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="notification-close"
                      onClick={() => setNotificationOpen(false)}
                      aria-label="Close notifications"
                    >
                      <X size={17} />
                    </button>
                  </div>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="mark-all-read"
                      onClick={markAllAsRead}
                    >
                      <CheckCheck size={15} />
                      Mark all as read
                    </button>
                  )}

                  <div className="notification-list">
                    {notifications.length === 0 ? (
                      <div className="notification-empty">
                        <Bell size={25} />
                        <p>No notifications yet</p>
                      </div>
                    ) : (
                      notifications.map((item) => {
                        const Icon =
                          item.type === "warning"
                            ? CircleAlert
                            : item.type === "success"
                              ? CheckCircle2
                              : Info;

                        return (
                          <div
                            key={item.id}
                            className={`notification-item ${
                              !item.read ? "unread" : ""
                            }`}
                            onClick={() => markAsRead(item.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") markAsRead(item.id);
                            }}
                          >
                            <div className={`notification-icon ${item.type}`}>
                              <Icon size={17} />
                            </div>
                            <div className="notification-content">
                              <strong>{item.title}</strong>
                              <p>{item.message}</p>
                              <small>{item.time}</small>
                            </div>
                            {!item.read && (
                              <span className="unread-indicator" />
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="notification-footer">
                    <span>UniManage Notifications</span>
                  </div>
                </div>
              )}
            </div>

            {/* Account menu */}
            <div className="profile-menu-wrapper">
              <button
                className="profile-button"
                type="button"
                aria-label={`Account menu: ${adminName}`}
                onClick={() => {
                  setMenuOpen(!menuOpen);
                  setNotificationOpen(false);
                }}
                aria-expanded={menuOpen}
              >
                <Avatar size={34} />
                <div className="profile-text">
                  <span>{adminName}</span>
                  <small>Administrator</small>
                </div>
                <ChevronDown size={15} />
              </button>

              {menuOpen && (
                <div className="profile-dropdown">
                  <div className="dropdown-heading">
                    <Avatar size={38} />
                    <div>
                      <strong>{adminName}</strong>
                      <small>{adminEmail}</small>
                    </div>
                  </div>

                  <div className="dropdown-divider" />

                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setProfileOpen(true);
                    }}
                  >
                    <UserRound size={16} />
                    My Profile
                  </button>

                  <Link
                    href="/settings"
                    className="dropdown-item"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Settings size={16} />
                    System Settings
                  </Link>

                  <div className="dropdown-divider" />

                  <button
                    type="button"
                    className="dropdown-item logout-item"
                    onClick={handleSignOut}
                  >
                    <LogOut size={16} />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {children}
      </main>

      {/* My Profile modal */}
      {profileOpen && (
        <div
          className="profile-modal-overlay"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="profile-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="profile-modal-header">
              <div>
                <h2>My Profile</h2>
                <p>Administrator account information</p>
              </div>
              <button
                type="button"
                className="profile-modal-close"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
              >
                <X size={19} />
              </button>
            </div>

            <div className="profile-modal-body">
              <Avatar size={88} className="profile-large-avatar" />
              <h3>{adminName}</h3>
              <span className="profile-role-badge">
                Academic Administrator
              </span>

              <div className="profile-detail">
                <span>Full Name</span>
                <strong>{adminName}</strong>
              </div>
              <div className="profile-detail">
                <span>Email Address</span>
                <strong>{adminEmail || "Not provided"}</strong>
              </div>
              <div className="profile-detail">
                <span>Account Role</span>
                <strong>Administrator</strong>
              </div>
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  setProfileOpen(false);
                  router.push("/settings");
                }}
              >
                Edit Profile in Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
