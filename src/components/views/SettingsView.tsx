"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  Heart,
  Lock,
  LogOut,
  Mail,
  Moon,
  Palette,
  RefreshCw,
  Smartphone,
  Smile,
  Sun,
  Target,
  Upload,
  Wallet,
} from "lucide-react";
import { NavSection, useApp } from "../AppContext";
import { generateId } from "@/lib/ids";
import { localDb, SyncCollection, SyncLogItem, saveLocalRecord } from "@/lib/localDb";
import { clearSyncHistory, getSyncHistory } from "@/lib/syncEngine";
import { generateScriptableWidgetCode } from "@/lib/widgetScript";
import { ConfirmSheet } from "../ui/ConfirmSheet";

const THEMES = [
  { id: "rose" as const, label: "Rose Cream", swatch: "bg-[#D48C98]" },
  { id: "lavender" as const, label: "Lavender Mist", swatch: "bg-[#9B8EC4]" },
  { id: "sage" as const, label: "Sage Garden", swatch: "bg-[#7DA48E]" },
  { id: "peach" as const, label: "Peach Glow", swatch: "bg-[#E2957E]" },
];

const QUICK_SPACES: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "wellness", label: "Wellness", icon: Heart },
  { id: "mood", label: "Mood", icon: Smile },
  { id: "goals", label: "Goals", icon: Target },
  { id: "finance", label: "Finance", icon: Wallet },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "insights", label: "Insights", icon: BarChart3 },
];

const EXPORT_COLLECTIONS: SyncCollection[] = [
  "habits",
  "habit_completions",
  "routines",
  "routine_completions",
  "tasks",
  "mood_entries",
  "wellness_logs",
  "goals",
  "transactions",
  "savings_goals",
  "budgets",
  "journal_entries",
  "calendar_events",
  "letters",
  "reflections",
];

export function SettingsView() {
  const {
    user,
    updateUserPrefs,
    refreshUser,
    setActiveSection,
    notify,
    canInstallPwa,
    promptInstallPwa,
    syncSummary,
    triggerSyncNow,
    retrySync,
    requestSync,
    isOnline,
  } = useApp();

  const [name, setName] = useState(user?.name || "");
  const [affirmation, setAffirmation] = useState(user?.daily_affirmation || "");
  const [reminder, setReminder] = useState(user?.little_reminder || "");
  const [waterGoal, setWaterGoal] = useState(String(user?.water_goal_ml || 2000));
  const [sleepGoal, setSleepGoal] = useState(String(user?.sleep_goal_hours || 8));
  const [emailReminders, setEmailReminders] = useState(Boolean(user?.email_reminders_enabled));
  const [reminderTime, setReminderTime] = useState(user?.reminder_time || "08:30");
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [showAdvancedBackup, setShowAdvancedBackup] = useState(false);
  const [partnerCode, setPartnerCode] = useState("");
  const [hasPartnerPin, setHasPartnerPin] = useState(false);
  const [partnerPinInput, setPartnerPinInput] = useState("");
  const [savingPartner, setSavingPartner] = useState(false);
  const [widgetToken, setWidgetToken] = useState("");
  const [savingWidget, setSavingWidget] = useState(false);
  const [showWidgetSteps, setShowWidgetSteps] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const loadHistory = useCallback(async () => {
    if (!user?.id) return;
    setSyncLogs(await getSyncHistory(user.id));
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadHistory();
      fetch("/api/partner-note", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) {
            setPartnerCode(d.partnerCode || "");
            setHasPartnerPin(Boolean(d.hasPin));
          }
        })
        .catch(() => {});
      fetch("/api/widget/token", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.token === "string") {
            setWidgetToken(d.token);
          }
        })
        .catch(() => {});
    }, 0);
    return () => clearTimeout(id);
  }, [loadHistory, syncSummary.lastSyncedAt]);

  const savePartnerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (partnerPinInput.trim().length < 4) {
      notify("Partner PIN must be 4 to 8 characters", "error");
      return;
    }
    setSavingPartner(true);
    try {
      const res = await fetch("/api/partner-note", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: partnerPinInput.trim() }),
      });
      const d = await res.json();
      if (res.ok) {
        setPartnerCode(d.partnerCode);
        setHasPartnerPin(true);
        setPartnerPinInput("");
        notify("Partner Surprise Link is ready!");
      } else {
        notify(d.error || "Could not save partner setup", "error");
      }
    } finally {
      setSavingPartner(false);
    }
  };

  const copyPartnerLink = async () => {
    if (!partnerCode) return;
    const url = `${window.location.origin}/partner?code=${partnerCode}`;
    await navigator.clipboard.writeText(url);
    notify("Partner Surprise Link copied");
  };

  const generateWidgetToken = async () => {
    setSavingWidget(true);
    try {
      const res = await fetch("/api/widget/token", { method: "POST" });
      const d = await res.json();
      if (res.ok && d.token) {
        setWidgetToken(d.token);
        setShowWidgetSteps(true);
        notify("iPhone Widget script is ready!");
      } else {
        notify(d.error || "Could not generate widget token", "error");
      }
    } catch {
      notify("Unable to reach server", "error");
    } finally {
      setSavingWidget(false);
    }
  };

  const revokeWidgetToken = async () => {
    setSavingWidget(true);
    try {
      const res = await fetch("/api/widget/token", { method: "DELETE" });
      if (res.ok) {
        setWidgetToken("");
        notify("Widget link revoked");
      } else {
        notify("Could not revoke widget link", "error");
      }
    } catch {
      notify("Unable to reach server", "error");
    } finally {
      setSavingWidget(false);
    }
  };

  const copyScriptableCode = async () => {
    if (!widgetToken || typeof window === "undefined") return;
    const code = generateScriptableWidgetCode(window.location.origin, widgetToken);
    await navigator.clipboard.writeText(code);
    notify("Scriptable widget code copied!");
  };

  const copyWidgetApiUrl = async () => {
    if (!widgetToken || typeof window === "undefined") return;
    const url = `${window.location.origin}/api/widget/tasks?token=${widgetToken}`;
    await navigator.clipboard.writeText(url);
    notify("Widget API URL copied");
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify("Please enter your name", "error");
      return;
    }
    const parsedWater = Number(waterGoal);
    const parsedSleep = Number(sleepGoal);
    if (!Number.isFinite(parsedWater) || parsedWater < 500 || parsedWater > 6000) {
      notify("Water goal should be between 500 and 6000 ml", "error");
      return;
    }
    if (!Number.isFinite(parsedSleep) || parsedSleep < 4 || parsedSleep > 14) {
      notify("Sleep goal should be between 4 and 14 hours", "error");
      return;
    }
    setSaving(true);
    try {
      await updateUserPrefs({
        name: name.trim(),
        daily_affirmation: affirmation,
        little_reminder: reminder,
        water_goal_ml: parsedWater,
        sleep_goal_hours: parsedSleep,
        email_reminders_enabled: emailReminders ? 1 : 0,
        reminder_time: reminderTime,
      });
      notify("Profile & preferences saved");
    } finally {
      setSaving(false);
    }
  };

  const sendTestEmail = async () => {
    setSendingTestEmail(true);
    try {
      const res = await fetch("/api/reminders/email", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        notify(`Test reminder sent to ${user?.email}`);
      } else {
        notify(data.error || "Could not send email", "error");
      }
    } catch {
      notify("Unable to reach email service", "error");
    } finally {
      setSendingTestEmail(false);
    }
  };

  const enableBrowserNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      notify("Notifications require adding Bloom to your Home Screen on iPhone", "error");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      notify("Notification permission was not granted", "error");
      return;
    }

    const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (vapidPublic && "serviceWorker" in navigator && "PushManager" in window) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const padding = "=".repeat((4 - (vapidPublic.length % 4)) % 4);
        const base64 = (vapidPublic + padding).replace(/-/g, "+").replace(/_/g, "/");
        const raw = window.atob(base64);
        const keyBytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) keyBytes[i] = raw.charCodeAt(i);

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes,
          });
        }
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
        notify("Phone push notifications enabled!");
        return;
      } catch {
        // Fallback to local notification below
      }
    }

    new Notification("Bloom Notifications Active", {
      body: "You'll receive gentle alerts right here.",
      icon: "/icons/icon-192.png",
    });
    notify("Browser notifications enabled");
  };

  // Offline-capable JSON export directly from IndexedDB
  const handleLocalExport = async () => {
    if (!user?.id) return;
    const data: Record<string, unknown[]> = {};
    for (const col of EXPORT_COLLECTIONS) {
      const rows = await (localDb[col] as unknown as { where: (k: string) => { equals: (v: string) => { toArray: () => Promise<unknown[]> } } })
        .where("userId")
        .equals(user.id)
        .toArray();
      data[col] = rows;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 2,
      profile: {
        name: user.name,
        theme: user.theme,
        dark_mode: user.dark_mode,
        water_goal_ml: user.water_goal_ml,
        sleep_goal_hours: user.sleep_goal_hours,
        daily_affirmation: user.daily_affirmation,
        little_reminder: user.little_reminder,
      },
      data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bloom-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Backup exported");
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!json?.data || typeof json.data !== "object") {
        notify("Invalid backup file", "error");
        return;
      }
      for (const col of EXPORT_COLLECTIONS) {
        const rows = json.data[col];
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          await saveLocalRecord(col, {
            ...row,
            id: row.id || generateId(),
            userId: user.id,
            createdAt: row.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            version: (row.version || 0) + 1,
            deletedAt: row.deletedAt || null,
            syncStatus: "PENDING_SYNC",
          });
        }
      }
      requestSync();
      notify("Backup restored locally & queued for sync");
    } catch {
      notify("Could not read backup file", "error");
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem("bloom_cached_user_v1");
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await refreshUser();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordError(data.error || "Could not update password.");
      } else {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        notify("Password updated");
      }
    } catch {
      setPasswordError("Unable to connect. Please try again when online.");
    } finally {
      setChangingPassword(false);
    }
  };

  const syncLabelMap: Record<string, string> = {
    SAVED_LOCALLY: "Saved on device",
    WAITING_FOR_INTERNET: "Offline · waiting to sync",
    SYNCING_TO_CLOUD: "Syncing...",
    SYNCED_WITH_MONGODB: "Backed up",
    SYNC_ERROR: "Needs retry",
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">Profile &amp; Settings</h1>
        <p className="text-xs text-[var(--fg-muted)]">Personalize your sanctuary, cloud sync, and backups</p>
      </div>

      {/* Mobile Quick Access to Additional Spaces */}
      <section className="lg:hidden card-surface p-4 space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--fg-muted)]">
          All Spaces
        </p>
        <div className="grid grid-cols-3 gap-2">
          {QUICK_SPACES.map((sp) => {
            const Icon = sp.icon;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setActiveSection(sp.id)}
                className="min-h-[64px] p-2.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex flex-col items-center justify-center gap-1.5 text-xs font-medium"
              >
                <Icon className="w-4 h-4 text-[var(--accent)]" />
                <span>{sp.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* iPhone Home Screen Widget Setup */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--accent)]" />
              iPhone Daily Tasks Widget
            </h2>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Show today&apos;s tasks &amp; daily progress right on your iPhone Home or Lock Screen
            </p>
          </div>
          {widgetToken && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--sage-soft)] text-[var(--sage)] shrink-0">
              Connected
            </span>
          )}
        </div>

        {!widgetToken ? (
          <button
            type="button"
            disabled={savingWidget}
            onClick={() => void generateWidgetToken()}
            className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold disabled:opacity-50"
          >
            {savingWidget ? "Generating..." : "Enable iPhone Widget"}
          </button>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copyScriptableCode()}
                className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Scriptable Code</span>
              </button>
              <button
                type="button"
                onClick={() => void copyWidgetApiUrl()}
                className="min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--bg-soft)]"
              >
                <Copy className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Copy Widget API URL</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowWidgetSteps((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-medium"
            >
              <span>How to add to your iPhone</span>
              <ChevronDown
                className={`w-4 h-4 text-[var(--fg-muted)] transition-transform ${
                  showWidgetSteps ? "rotate-180" : ""
                }`}
              />
            </button>

            {showWidgetSteps && (
              <ol className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--fg-muted)] space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Install the free <strong>Scriptable</strong> app from the iPhone App Store.
                </li>
                <li>
                  Tap <strong>Copy Scriptable Code</strong> above, open Scriptable, tap <strong>+</strong>, paste the code, and name it <strong>Bloom Tasks</strong>.
                </li>
                <li>
                  Long-press your iPhone Home Screen → tap <strong>+</strong> → search <strong>Scriptable</strong> → add a Small, Medium, or Large widget.
                </li>
                <li>
                  Long-press the widget → <strong>Edit Widget</strong> → set <strong>Script</strong> to <strong>Bloom Tasks</strong> and <strong>When Interacting</strong> to <strong>Run Script</strong>. Tapping the widget now lets you check off or add tasks and updates the widget immediately!
                </li>
              </ol>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={savingWidget}
                onClick={() => void generateWidgetToken()}
                className="min-h-[36px] px-3 rounded-xl bg-[var(--bg-soft)] text-[11px] font-medium disabled:opacity-50"
              >
                Regenerate Token
              </button>
              <button
                type="button"
                disabled={savingWidget}
                onClick={() => void revokeWidgetToken()}
                className="min-h-[36px] px-3 rounded-xl bg-rose-500/10 text-rose-500 text-[11px] font-medium disabled:opacity-50"
              >
                Disconnect Widget
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Partner Surprise Notes Setup */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Heart className="w-4 h-4 text-[var(--accent)]" />
              Partner Surprise Notes
            </h2>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Let your partner secretly drop &ldquo;Open When...&rdquo; notes into your jar
            </p>
          </div>
          {hasPartnerPin && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--sage-soft)] text-[var(--sage)]">
              Active
            </span>
          )}
        </div>

        <form onSubmit={savePartnerSetup} className="flex gap-2">
          <input
            type="password"
            value={partnerPinInput}
            onChange={(e) => setPartnerPinInput(e.target.value)}
            placeholder={hasPartnerPin ? "Enter new PIN to update" : "Set 4-8 digit Partner PIN"}
            className="flex-1 min-h-[42px] px-3.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs"
          />
          <button
            type="submit"
            disabled={savingPartner}
            className="min-h-[42px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
          >
            {savingPartner ? "Saving..." : hasPartnerPin ? "Update PIN" : "Enable"}
          </button>
        </form>

        {partnerCode && (
          <div className="p-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-[var(--fg-muted)]">Bookmark this on your partner&apos;s phone:</p>
              <p className="text-xs font-medium truncate">
                {typeof window !== "undefined" ? `${window.location.origin}/partner?code=${partnerCode}` : `/partner?code=${partnerCode}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyPartnerLink()}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
          </div>
        )}
      </section>

      {/* Backup & Advanced (Collapsed by default for a clean experience) */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <button
          type="button"
          onClick={() => setShowAdvancedBackup((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <Cloud className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-semibold">Backup &amp; Sync</h2>
              <p className="text-[11px] text-[var(--fg-muted)]">
                {syncLabelMap[syncSummary.state] || "Backed up"}
                {syncSummary.lastSyncedAt
                  ? ` · ${new Date(syncSummary.lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--fg-muted)] transition-transform ${
              showAdvancedBackup ? "rotate-180" : ""
            }`}
          />
        </button>

        {showAdvancedBackup && (
          <div className="pt-3 border-t border-[var(--border)] space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isOnline || syncSummary.state === "SYNCING_TO_CLOUD"}
                onClick={() => void triggerSyncNow()}
                className="min-h-[40px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Now</span>
              </button>
              {syncSummary.errorCount > 0 && (
                <button
                  type="button"
                  onClick={() => void retrySync()}
                  className="min-h-[40px] px-4 rounded-2xl bg-[var(--peach-soft)] text-xs font-semibold"
                >
                  Retry Failed
                </button>
              )}
              {syncLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearLogs(true)}
                  className="min-h-[40px] px-3 rounded-2xl bg-[var(--bg-soft)] text-xs text-[var(--fg-muted)]"
                >
                  Clear History
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleLocalExport()}
                className="min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-xs font-semibold hover:bg-[var(--bg-soft)]"
              >
                <Download className="w-4 h-4 text-[var(--accent)]" />
                <span>Export Data (JSON)</span>
              </button>
              <label className="min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-soft)]">
                <Upload className="w-4 h-4 text-[var(--sage)]" />
                <span>Restore Backup</span>
                <input type="file" accept="application/json" onChange={handleRestore} className="hidden" />
              </label>
            </div>
          </div>
        )}
      </section>

      {/* PWA Install Card */}
      {canInstallPwa && (
        <section className="card-surface p-4 bg-[var(--accent-soft)]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div>
              <p className="text-sm font-semibold">Add Bloom to Home Screen</p>
              <p className="text-xs text-[var(--fg-muted)]">Open like a native app anytime</p>
            </div>
          </div>
          <button
            type="button"
            onClick={promptInstallPwa}
            className="min-h-[40px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold shrink-0"
          >
            Install
          </button>
        </section>
      )}

      {/* Themes & Dark Mode */}
      <section className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--accent)]" />
            Theme &amp; Appearance
          </h2>
          <button
            type="button"
            onClick={() => updateUserPrefs({ dark_mode: user?.dark_mode ? 0 : 1 })}
            className="min-h-[40px] px-3.5 rounded-xl bg-[var(--bg-soft)] text-xs font-medium flex items-center gap-1.5"
          >
            {user?.dark_mode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{user?.dark_mode ? "Light Mode" : "Dark Mode"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {THEMES.map((t) => {
            const active = user?.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => updateUserPrefs({ theme: t.id })}
                className={`min-h-[48px] px-3 rounded-2xl border flex items-center gap-2 text-xs font-medium transition ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--border)] bg-[var(--bg)]"
                }`}
              >
                <span className={`w-4 h-4 rounded-full shrink-0 ${t.swatch}`} />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Personal Details & Daily Messages */}
      <form onSubmit={saveProfile} className="card-surface p-4 sm:p-5 space-y-3.5">
        <h2 className="text-sm font-semibold">Personal Details &amp; Daily Notes</h2>
        <div>
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Your Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Water Goal (ml)</label>
            <input
              type="number"
              inputMode="numeric"
              placeholder="2000"
              value={waterGoal}
              onChange={(e) => setWaterGoal(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Sleep Goal (hrs)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.5"
              placeholder="8"
              value={sleepGoal}
              onChange={(e) => setSleepGoal(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Daily Affirmation</label>
          <textarea
            rows={2}
            value={affirmation}
            onChange={(e) => setAffirmation(e.target.value)}
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">
            &ldquo;A Little Reminder For You&rdquo;
          </label>
          <textarea
            rows={2}
            value={reminder}
            onChange={(e) => setReminder(e.target.value)}
            className="w-full p-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold"
        >
          {saving ? "Saving..." : "Save Preferences"}
        </button>
      </form>

      {/* Email & Device Reminders */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Mail className="w-4 h-4 text-[var(--accent)]" />
          Gentle Reminders
        </h2>
        <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] cursor-pointer">
          <div>
            <p className="text-sm font-medium">Daily Email Summary</p>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Receive your habits, tasks &amp; affirmation at {user?.email}
            </p>
          </div>
          <input
            type="checkbox"
            checked={emailReminders}
            onChange={(e) => {
              const checked = e.target.checked;
              setEmailReminders(checked);
              void updateUserPrefs({ email_reminders_enabled: checked ? 1 : 0 });
            }}
            className="w-5 h-5 accent-[var(--accent)]"
          />
        </label>

        {emailReminders && (
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => {
                setReminderTime(e.target.value);
                void updateUserPrefs({ reminder_time: e.target.value });
              }}
              className="min-h-[42px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs"
            />
            <button
              type="button"
              disabled={sendingTestEmail}
              onClick={() => void sendTestEmail()}
              className="min-h-[42px] px-4 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold disabled:opacity-50"
            >
              {sendingTestEmail ? "Sending..." : "Send Test Email"}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => void enableBrowserNotifications()}
          className="w-full min-h-[42px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold hover:bg-[var(--bg-soft)] transition"
        >
          Enable Device Notifications
        </button>
        <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">
          On iPhone: add Bloom to your Home Screen first, open it from the icon, then tap{" "}
          <strong>Enable Device Notifications</strong> to receive lock-screen alerts.
        </p>
      </section>

      {/* Change Password */}
      <form onSubmit={handleChangePassword} className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[var(--accent)]" />
          Change Password
        </h2>
        <input
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Current password"
          className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (6+ chars)"
            className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="w-full min-h-[44px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>
        {passwordError && (
          <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-xl">
            {passwordError}
          </p>
        )}
        <button
          type="submit"
          disabled={changingPassword}
          className="w-full min-h-[44px] rounded-2xl bg-[var(--bg-soft)] text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition"
        >
          {changingPassword ? "Updating..." : "Update Password"}
        </button>
      </form>

      <button
        type="button"
        onClick={handleLogout}
        className="w-full min-h-[48px] rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] text-sm font-medium text-rose-500 flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>Sign Out</span>
      </button>

      <ConfirmSheet
        open={confirmClearLogs}
        onClose={() => setConfirmClearLogs(false)}
        onConfirm={async () => {
          if (user?.id) {
            await clearSyncHistory(user.id);
            await loadHistory();
            notify("Sync history cleared");
          }
          setConfirmClearLogs(false);
        }}
        title="Clear sync history?"
        description="This removes only the sync log entries, never your habits, journal, or personal data."
        confirmLabel="Clear History"
      />
    </div>
  );
}
