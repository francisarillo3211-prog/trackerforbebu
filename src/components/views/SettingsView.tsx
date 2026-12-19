"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  Cloud,
  Download,
  Heart,
  History,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Smartphone,
  Smile,
  Sun,
  Target,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import { NavSection, useApp } from "../AppContext";
import { generateId } from "@/lib/ids";
import { localDb, SyncCollection, SyncLogItem, saveLocalRecord } from "@/lib/localDb";
import { clearSyncHistory, getSyncHistory } from "@/lib/syncEngine";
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
  const [waterGoal, setWaterGoal] = useState(user?.water_goal_ml || 2000);
  const [sleepGoal, setSleepGoal] = useState(user?.sleep_goal_hours || 8);
  const [saving, setSaving] = useState(false);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!user?.id) return;
    setSyncLogs(await getSyncHistory(user.id));
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadHistory();
    }, 0);
    return () => clearTimeout(id);
  }, [loadHistory, syncSummary.lastSyncedAt]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserPrefs({
        name,
        daily_affirmation: affirmation,
        little_reminder: reminder,
        water_goal_ml: waterGoal,
        sleep_goal_hours: sleepGoal,
      });
      notify("Profile & preferences saved");
    } finally {
      setSaving(false);
    }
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

  const syncLabelMap: Record<string, string> = {
    SAVED_LOCALLY: "SAVED LOCALLY",
    WAITING_FOR_INTERNET: "WAITING FOR INTERNET",
    SYNCING_TO_CLOUD: "SYNCING TO CLOUD",
    SYNCED_WITH_MONGODB: "SYNCED WITH MONGODB",
    SYNC_ERROR: "SYNC ERROR",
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

      {/* Cloud Sync & Offline Status Card */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[var(--accent)]" />
            Cloud Sync &amp; Local Storage
          </h2>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            {syncLabelMap[syncSummary.state] || syncSummary.state}
          </span>
        </div>

        <div className="text-xs text-[var(--fg-muted)] space-y-1">
          <p>
            Pending local changes: <strong className="text-[var(--fg)]">{syncSummary.pendingCount}</strong>
            {syncSummary.errorCount > 0 && (
              <span className="text-rose-500 ml-2">({syncSummary.errorCount} failed)</span>
            )}
          </p>
          <p>
            Last synced:{" "}
            <strong className="text-[var(--fg)]">
              {syncSummary.lastSyncedAt
                ? new Date(syncSummary.lastSyncedAt).toLocaleString()
                : "Not synced yet"}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!isOnline || syncSummary.state === "SYNCING_TO_CLOUD"}
            onClick={() => void triggerSyncNow()}
            className="min-h-[42px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Now</span>
          </button>
          {syncSummary.errorCount > 0 && (
            <button
              type="button"
              onClick={() => void retrySync()}
              className="min-h-[42px] px-4 rounded-2xl bg-[var(--peach-soft)] text-xs font-semibold"
            >
              Retry Failed
            </button>
          )}
        </div>

        {syncLogs.length > 0 && (
          <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--fg-muted)] flex items-center gap-1">
                <History className="w-3.5 h-3.5" /> Recent Sync History
              </span>
              <button
                type="button"
                onClick={() => setConfirmClearLogs(true)}
                className="text-[11px] text-[var(--fg-muted)] hover:text-rose-500 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1">
              {syncLogs.slice(0, 5).map((l) => (
                <div key={l.id} className="text-[11px] flex justify-between gap-2 text-[var(--fg-muted)]">
                  <span className="truncate">{l.message}</span>
                  <span className="shrink-0">{new Date(l.timestamp).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* PWA Install Card & Instructions */}
      <section className="card-surface p-4 bg-[var(--accent-soft)]/40 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div>
              <p className="text-sm font-semibold">Install Bloom on Your Phone</p>
              <p className="text-xs text-[var(--fg-muted)]">Works offline directly from your home screen</p>
            </div>
          </div>
          {canInstallPwa && (
            <button
              type="button"
              onClick={promptInstallPwa}
              className="min-h-[42px] px-4 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold shrink-0"
            >
              Install
            </button>
          )}
        </div>
        <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">
          <strong>iPhone (Safari):</strong> Tap Share → &ldquo;Add to Home Screen&rdquo;.{" "}
          <strong>Android (Chrome):</strong> Tap Menu (⋮) → &ldquo;Install app&rdquo;.
        </p>
      </section>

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
              value={waterGoal}
              onChange={(e) => setWaterGoal(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--fg-muted)] mb-1">Sleep Goal (hrs)</label>
            <input
              type="number"
              step="0.5"
              value={sleepGoal}
              onChange={(e) => setSleepGoal(Number(e.target.value))}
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

      {/* Export & Restore */}
      <section className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold">Data &amp; Backup (Works Offline)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleLocalExport()}
            className="min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-xs font-semibold hover:bg-[var(--bg-soft)]"
          >
            <Download className="w-4 h-4 text-[var(--accent)]" />
            <span>Export Personal Data (JSON)</span>
          </button>
          <label className="min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-soft)]">
            <Upload className="w-4 h-4 text-[var(--sage)]" />
            <span>Restore from Backup</span>
            <input type="file" accept="application/json" onChange={handleRestore} className="hidden" />
          </label>
        </div>
      </section>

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
