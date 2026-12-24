
"use client";

import { useEffect, useRef, useState } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

import {
  Bell,
  Database,
  Save,
  CheckCircle2,
  Building2,
  UserRound,
  Mail,
  ShieldCheck,
  Camera,
  Trash2,
  LoaderCircle,
} from "lucide-react";

type SettingsData = {
  institutionName: string;
  adminName: string;
  adminEmail: string;
  notifications: boolean;
};

const defaultSettings: SettingsData = {
  institutionName: "UniManage University",
  adminName: "Admin User",
  adminEmail: "",
  notifications: true,
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData>(defaultSettings);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [userId, setUserId] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const initials =
    settings.adminName
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "AD";

  function getAvatarUrl(id: string) {
    const { data } = supabase.storage
      .from("admin-avatars")
      .getPublicUrl(`${id}/avatar`);

    return `${data.publicUrl}?v=${Date.now()}`;
  }

  function notifyAppShell(
    adminName: string,
    adminEmail: string,
    newAvatarUrl: string | null
  ) {
    window.dispatchEvent(
      new CustomEvent("unimanage-settings-updated", {
        detail: {
          adminName,
          adminEmail,
          avatarUrl: newAvatarUrl,
        },
      })
    );
  }

  useEffect(() => {
    async function loadSettings() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          throw new Error("Unable to identify administrator. Please sign in again.");
        }

        setUserId(user.id);

        const { data: profile, error } = await supabase
          .from("AdminProfile")
          .select("AdminName")
          .eq("UserID", user.id)
          .maybeSingle();

        if (error) throw error;

        let institutionName = defaultSettings.institutionName;
        let notifications = defaultSettings.notifications;

        const stored = localStorage.getItem("unimanage-settings");

        if (stored) {
          try {
            const parsed = JSON.parse(stored);

            institutionName =
              parsed.institutionName || institutionName;

            notifications =
              parsed.notifications ?? notifications;
          } catch {
            localStorage.removeItem("unimanage-settings");
          }
        }

        const adminName = profile?.AdminName || "Admin User";

        setSettings({
          institutionName,
          adminName,
          adminEmail: user.email || "",
          notifications,
        });

        const url = getAvatarUrl(user.id);

        setAvatarUrl(url);

        notifyAppShell(adminName, user.email || "", url);
      } catch (error) {
        console.error("Unable to load settings:", error);

        alert(
          error instanceof Error
            ? error.message
            : "Unable to load settings."
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  function updateSetting<K extends keyof SettingsData>(
    key: K,
    value: SettingsData[K]
  ) {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSaved(false);
  }

  // ==========================================
  // AVATAR UPLOAD
  // ==========================================

  async function handleAvatarUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setAvatarError("");

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setAvatarError(
        "Please select a JPG, PNG or WebP image."
      );

      event.target.value = "";
      return;
    }

    // Maximum image size: 50 MB
    if (file.size > 50 * 1024 * 1024) {
      setAvatarError(
        "Image size must not exceed 50 MB."
      );

      event.target.value = "";
      return;
    }

    setAvatarLoading(true);

    try {
      // 1. Verify authenticated session
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      if (!session?.user) {
        throw new Error(
          "Your session has expired. Please sign in again."
        );
      }

      // 2. Get authenticated user ID
      const currentUserId = session.user.id;

      if (userId && currentUserId !== userId) {
        throw new Error(
          "Account mismatch. Please sign in again."
        );
      }

      // 3. Create storage path
      const filePath = `${currentUserId}/avatar`;

      // 4. Log diagnostic information
      console.log("Avatar upload diagnostics:", {
        authenticated: !!session.user,
        currentUserId,
        settingsUserId: userId,
        filePath,
        bucket: "admin-avatars",
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type,
      });

      // 5. Upload image
      const {
        data: uploadedFile,
        error: uploadError,
      } = await supabase.storage
        .from("admin-avatars")
        .upload(filePath, file, {
          upsert: true,
          contentType: file.type,
          cacheControl: "0",
        });

      if (uploadError) {
        console.error(
          "Supabase Storage upload error:",
          uploadError
        );

        throw uploadError;
      }

      // 6. Get public URL
      const newUrl = getAvatarUrl(currentUserId);

      // 7. Update local state
      setAvatarUrl(newUrl);

      // 8. Notify AppShell
      notifyAppShell(
        settings.adminName,
        settings.adminEmail,
        newUrl
      );

      console.log(
        "Avatar uploaded successfully:",
        uploadedFile
      );
    } catch (error) {
      console.error("Avatar upload failed:", error);

      setAvatarError(
        error instanceof Error
          ? error.message
          : "Unable to upload avatar."
      );
    } finally {
      setAvatarLoading(false);
      event.target.value = "";
    }
  }

  // ==========================================
  // REMOVE AVATAR
  // ==========================================

  async function handleRemoveAvatar() {
    if (!userId || !avatarUrl) return;

    setAvatarError("");
    setAvatarLoading(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error(
          "Please sign in again before removing your avatar."
        );
      }

      if (user.id !== userId) {
        throw new Error(
          "Account mismatch. Please sign in again."
        );
      }

      const { error } = await supabase.storage
        .from("admin-avatars")
        .remove([`${user.id}/avatar`]);

      if (error) throw error;

      setAvatarUrl(null);

      notifyAppShell(
        settings.adminName,
        settings.adminEmail,
        null
      );
    } catch (error) {
      console.error("Avatar removal failed:", error);

      setAvatarError(
        error instanceof Error
          ? error.message
          : "Unable to remove avatar."
      );
    } finally {
      setAvatarLoading(false);
    }
  }

  // ==========================================
  // SAVE SETTINGS
  // ==========================================

  async function handleSave() {
    if (!settings.institutionName.trim()) {
      alert("Institution Name cannot be empty.");
      return;
    }

    if (!settings.adminName.trim()) {
      alert("Administrator Name cannot be empty.");
      return;
    }

    setSaving(true);
    setSaved(false);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please sign in again.");
      }

      const { error: profileError } = await supabase
        .from("AdminProfile")
        .upsert(
          {
            UserID: user.id,
            AdminName: settings.adminName.trim(),
            UpdatedAt: new Date().toISOString(),
          },
          { onConflict: "UserID" }
        );

      if (profileError) throw profileError;

      localStorage.setItem(
        "unimanage-settings",
        JSON.stringify({
          institutionName: settings.institutionName.trim(),
          notifications: settings.notifications,
        })
      );

      setSettings((previous) => ({
        ...previous,
        institutionName: previous.institutionName.trim(),
        adminName: previous.adminName.trim(),
      }));

      notifyAppShell(
        settings.adminName.trim(),
        user.email || "",
        avatarUrl
      );

      setSaved(true);
    } catch (error) {
      console.error("Unable to save settings:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Unable to save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <AppShell title="System Settings">
        <div className="page-content">
          <div className="content-card" style={{ padding: 30 }}>
            Loading settings...
          </div>
        </div>
      </AppShell>
    );
  }

  // ==========================================
  // STYLES
  // ==========================================

  const cardStyle = {
    background: "#fff",
    border: "1px solid #e3e8f0",
    borderRadius: 12,
    padding: 20,
    boxShadow: "0 2px 8px rgba(25, 45, 70, 0.035)",
    minWidth: 0,
  } as const;

  const headingStyle = {
    display: "flex",
    alignItems: "center",
    gap: 12,
    marginBottom: 22,
  } as const;

  const iconStyle = {
    width: 38,
    height: 38,
    borderRadius: 10,
    background: "#edf4fc",
    color: "#3670b0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  } as const;

  const titleStyle = {
    fontSize: 15,
    fontWeight: 700,
    color: "#1f2e40",
    margin: 0,
  } as const;

  const subtitleStyle = {
    fontSize: 12,
    color: "#6e7d91",
    margin: "5px 0 0",
  } as const;

  const fieldStyle = {
    display: "block",
    fontSize: 12,
    fontWeight: 650,
    color: "#27364a",
    marginBottom: 16,
  } as const;

  const inputStyle = {
    width: "100%",
    height: 42,
    marginTop: 7,
    border: "1px solid #dce3eb",
    borderRadius: 8,
    padding: "0 12px",
    fontSize: 13,
    color: "#27364a",
    background: "#fff",
    outlineColor: "#3670b0",
    boxSizing: "border-box" as const,
  };

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <AppShell title="System Settings">
      <div className="page-content">
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(100%, 420px), 1fr))",
            gap: 18,
            alignItems: "start",
          }}
        >
          {/* General Information */}
          <section style={cardStyle}>
            <div style={headingStyle}>
              <div style={iconStyle}>
                <Building2 size={19} />
              </div>

              <div>
                <h3 style={titleStyle}>
                  General Information
                </h3>

                <p style={subtitleStyle}>
                  Manage your institution and administrator details.
                </p>
              </div>
            </div>

            <label style={fieldStyle}>
              Institution Name

              <input
                style={inputStyle}
                value={settings.institutionName}
                onChange={(e) =>
                  updateSetting("institutionName", e.target.value)
                }
                placeholder="Enter institution name"
              />
            </label>

            <label style={fieldStyle}>
              Administrator Name

              <input
                style={inputStyle}
                value={settings.adminName}
                onChange={(e) =>
                  updateSetting("adminName", e.target.value)
                }
                placeholder="Enter administrator name"
              />
            </label>

            <label style={{ ...fieldStyle, marginBottom: 0 }}>
              Administrator Email

              <input
                style={{
                  ...inputStyle,
                  background: "#f8fafc",
                  color: "#7b8795",
                }}
                type="email"
                value={settings.adminEmail}
                readOnly
              />

              <small
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  color: "#7c8795",
                  fontSize: 11,
                  fontWeight: 400,
                  marginTop: 8,
                }}
              >
                <ShieldCheck size={13} />
                Email is linked to your login account and cannot be changed here.
              </small>
            </label>
          </section>

          {/* Right Column */}
          <div style={{ display: "grid", gap: 18 }}>
            {/* Notifications */}
            <section style={cardStyle}>
              <div style={headingStyle}>
                <div style={iconStyle}>
                  <Bell size={19} />
                </div>

                <div>
                  <h3 style={titleStyle}>Notifications</h3>

                  <p style={subtitleStyle}>
                    Control how notification indicators appear.
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 16,
                }}
              >
                <div>
                  <strong
                    style={{ fontSize: 13, color: "#1f2e40" }}
                  >
                    Enable Notifications
                  </strong>

                  <p style={subtitleStyle}>
                    Show notification indicators in the application.
                  </p>
                </div>

                <label
                  style={{
                    position: "relative",
                    display: "inline-flex",
                    width: 40,
                    height: 22,
                    flexShrink: 0,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={settings.notifications}
                    onChange={(e) =>
                      updateSetting("notifications", e.target.checked)
                    }
                    style={{
                      position: "absolute",
                      opacity: 0,
                      width: 0,
                      height: 0,
                    }}
                  />

                  <span
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 20,
                      background: settings.notifications
                        ? "#2857d5"
                        : "#cbd5e1",
                      transition: "0.2s",
                    }}
                  />

                  <span
                    style={{
                      position: "absolute",
                      top: 3,
                      left: settings.notifications ? 21 : 3,
                      width: 16,
                      height: 16,
                      borderRadius: "50%",
                      background: "#fff",
                      transition: "0.2s",
                    }}
                  />
                </label>
              </div>
            </section>

            {/* Account Information */}
            <section style={cardStyle}>
              <div style={headingStyle}>
                <div style={iconStyle}>
                  <UserRound size={19} />
                </div>

                <div>
                  <h3 style={titleStyle}>
                    Account Information
                  </h3>

                  <p style={subtitleStyle}>
                    Overview of your current administrator account.
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: "50%",
                    overflow: "hidden",
                    background: "#eaf2fb",
                    color: "#3670b0",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 19,
                    fontWeight: 700,
                    flexShrink: 0,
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

                <div style={{ flex: 1, minWidth: 130 }}>
                  <strong
                    style={{
                      fontSize: 13,
                      color: "#1f2e40",
                      display: "block",
                    }}
                  >
                    {settings.adminName}
                  </strong>

                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      color: "#6e7d91",
                      fontSize: 12,
                      marginTop: 5,
                      overflowWrap: "anywhere",
                    }}
                  >
                    <Mail size={13} />
                    {settings.adminEmail}
                  </span>

                  <p style={subtitleStyle}>
                    Role: Administrator · Account active
                  </p>
                </div>

                <span
                  style={{
                    background: "#edf4fc",
                    color: "#315f9d",
                    border: "1px solid #d6e5f7",
                    borderRadius: 20,
                    padding: "5px 10px",
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                >
                  Administrator
                </span>
              </div>

              <div
                style={{
                  marginTop: 18,
                  paddingTop: 15,
                  borderTop: "1px solid #e8edf2",
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarUpload}
                  style={{ display: "none" }}
                />

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 9,
                  }}
                >
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={avatarLoading}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 7,
                      fontSize: 12,
                    }}
                  >
                    {avatarLoading ? (
                      <LoaderCircle
                        size={15}
                        className="animate-spin"
                      />
                    ) : (
                      <Camera size={15} />
                    )}

                    {avatarUrl ? "Change Photo" : "Upload Photo"}
                  </button>

                  {avatarUrl && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={handleRemoveAvatar}
                      disabled={avatarLoading}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 7,
                        color: "#c04444",
                        fontSize: 12,
                      }}
                    >
                      <Trash2 size={14} />
                      Remove
                    </button>
                  )}
                </div>

                <p style={{ ...subtitleStyle, marginTop: 9 }}>
                  JPG, PNG or WebP. Maximum file size: 50 MB.
                </p>

                {avatarError && (
                  <p
                    style={{
                      color: "#c04444",
                      fontSize: 12,
                      marginTop: 8,
                    }}
                  >
                    {avatarError}
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Database Status */}
          <section style={cardStyle}>
            <div style={headingStyle}>
              <div style={iconStyle}>
                <Database size={19} />
              </div>

              <div>
                <h3 style={titleStyle}>
                  Database & Service Status
                </h3>

                <p style={subtitleStyle}>
                  Database and cloud services status.
                </p>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: "50%",
                    background: "#24a477",
                    flexShrink: 0,
                  }}
                />

                <div>
                  <strong
                    style={{ fontSize: 13, color: "#1f2e40" }}
                  >
                    Supabase Integration
                  </strong>

                  <p style={subtitleStyle}>
                    Managed cloud database service
                  </p>
                </div>
              </div>

              <span
                style={{
                  background: "#e5f8ef",
                  color: "#18764f",
                  border: "1px solid #c6ecd9",
                  borderRadius: 20,
                  padding: "5px 10px",
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                Connected
              </span>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                borderTop: "1px solid #e8edf2",
                marginTop: 18,
                paddingTop: 14,
                color: "#6e7d91",
                fontSize: 11,
              }}
            >
              <ShieldCheck size={15} color="#27845f" />
              Connected application service · Sync status: Operational
            </div>
          </section>

          {/* Save Button */}
          <div
            style={{
              gridColumn: "1 / -1",
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: 14,
              flexWrap: "wrap",
              paddingTop: 4,
            }}
          >
            {saved && (
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  color: "#21845d",
                  fontSize: 12,
                  marginRight: "auto",
                }}
              >
                <CheckCircle2 size={16} />
                Settings saved successfully
              </span>
            )}

            <button
              className="primary-button"
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Save size={16} />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
