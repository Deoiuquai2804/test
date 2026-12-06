
"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

import {
  Settings,
  Bell,
  Database,
  Save,
  RotateCcw,
  CheckCircle2,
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
  const [settings, setSettings] =
    useState<SettingsData>(defaultSettings);

  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load settings and administrator profile
  useEffect(() => {
    async function loadSettings() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          throw new Error("Unable to identify administrator.");
        }

        const { data: profile, error } = await supabase
          .from("AdminProfile")
          .select("AdminName")
          .eq("UserID", user.id)
          .maybeSingle();

        if (error) {
          throw error;
        }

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

        setSettings({
          institutionName,
          adminName: profile?.AdminName || "Admin User",
          adminEmail: user.email || "",
          notifications,
        });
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

  // Update form fields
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

  // Save settings
  async function handleSave() {
    if (!settings.adminName.trim()) {
      alert("Administrator Name cannot be empty.");
      return;
    }

    setSaving(true);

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
          {
            onConflict: "UserID",
          }
        );

      if (profileError) {
        throw profileError;
      }

      localStorage.setItem(
        "unimanage-settings",
        JSON.stringify({
          institutionName: settings.institutionName,
          notifications: settings.notifications,
        })
      );

      window.dispatchEvent(
        new CustomEvent("unimanage-settings-updated", {
          detail: {
            adminName: settings.adminName.trim(),
            adminEmail: user.email || "",
          },
        })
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

  // Reset application preferences
  function handleReset() {
    setSettings((previous) => ({
      ...previous,
      institutionName: defaultSettings.institutionName,
      notifications: defaultSettings.notifications,
    }));

    localStorage.removeItem("unimanage-settings");
    setSaved(false);
  }

  if (loading) {
    return (
      <AppShell title="System Settings">
        <div className="page-content">
          <p>Loading settings...</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="System Settings">
      <div className="page-content">
        <div className="page-intro">
          <div>
            <h2>System Settings</h2>
            <p>
              Manage your institution information and
              application preferences.
            </p>
          </div>
        </div>

        <div className="settings-layout">
          {/* General Information */}
          <section className="content-card settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <Settings size={19} />
              </div>

              <div>
                <h3>General Information</h3>
                <p>Configure your institution details.</p>
              </div>
            </div>

            <div className="settings-form">
              <label>
                Institution Name
                <input
                  value={settings.institutionName}
                  onChange={(e) =>
                    updateSetting("institutionName", e.target.value)
                  }
                  placeholder="Enter institution name"
                />
              </label>

              <label>
                Administrator Name
                <input
                  value={settings.adminName}
                  onChange={(e) =>
                    updateSetting("adminName", e.target.value)
                  }
                  placeholder="Enter administrator name"
                />
              </label>

              <label>
                Administrator Email
                <input
                  type="email"
                  value={settings.adminEmail}
                  readOnly
                />
              </label>
            </div>
          </section>

          {/* Notifications */}
          <section className="content-card settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <Bell size={19} />
              </div>

              <div>
                <h3>Notifications</h3>
                <p>Manage application notification preferences.</p>
              </div>
            </div>

            <div className="setting-toggle-row">
              <div>
                <strong>Enable Notifications</strong>
                <p>
                  Show notification indicators in the application.
                </p>
              </div>

              <input
                type="checkbox"
                checked={settings.notifications}
                onChange={(e) =>
                  updateSetting("notifications", e.target.checked)
                }
              />
            </div>
          </section>

          {/* Database Connection */}
          <section className="content-card settings-card">
            <div className="settings-card-heading">
              <div className="settings-icon">
                <Database size={19} />
              </div>

              <div>
                <h3>Database Connection</h3>
                <p>Application database information.</p>
              </div>
            </div>

            <div className="database-status">
              <span className="status-indicator" />

              <div>
                <strong>Supabase Integration</strong>
                <p>
                  Database connection is configured for this
                  application.
                </p>
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="settings-actions">
            {saved && (
              <span className="save-success">
                <CheckCircle2 size={16} />
                Settings saved successfully
              </span>
            )}

            <button
              className="secondary-button"
              type="button"
              onClick={handleReset}
              disabled={saving}
            >
              <RotateCcw size={16} />
              Reset
            </button>

            <button
              className="primary-button"
              type="button"
              onClick={handleSave}
              disabled={saving}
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
