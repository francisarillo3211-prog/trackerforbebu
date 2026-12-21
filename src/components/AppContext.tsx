"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { localDb, saveLocalRecord } from "@/lib/localDb";
import {
  CloudSyncState,
  getSyncStatus,
  registerBackgroundSync,
  retryFailedSync,
  syncPendingChanges,
  SyncStatusSummary,
} from "@/lib/syncEngine";

export type NavSection =
  | "home"
  | "habits"
  | "routine"
  | "tasks"
  | "wellness"
  | "mood"
  | "goals"
  | "journal"
  | "finance"
  | "calendar"
  | "insights"
  | "settings";

export interface UserData {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  theme: "rose" | "lavender" | "sage" | "peach";
  dark_mode: number;
  water_goal_ml: number;
  sleep_goal_hours: number;
  daily_affirmation: string;
  little_reminder: string;
  email_reminders_enabled?: number;
  reminder_time?: string;
}

export type BannerStatus = "ONLINE" | "OFFLINE" | "SYNCING" | "SYNC_COMPLETE" | "SYNC_ERROR";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AppContextValue {
  user: UserData | null;
  loadingUser: boolean;
  refreshUser: () => Promise<void>;
  updateUserPrefs: (patch: Partial<UserData>) => Promise<void>;
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  notify: (msg: string, type?: "success" | "error") => void;
  isOnline: boolean;
  bannerStatus: BannerStatus;
  syncSummary: SyncStatusSummary;
  dataRevision: number;
  requestSync: () => void;
  triggerSyncNow: () => Promise<void>;
  retrySync: () => Promise<void>;
  canInstallPwa: boolean;
  promptInstallPwa: () => Promise<void>;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AppContext = createContext<AppContextValue | null>(null);
const CACHED_USER_KEY = "bloom_cached_user_v1";
const VALID_SECTIONS: NavSection[] = [
  "home",
  "habits",
  "routine",
  "tasks",
  "wellness",
  "mood",
  "goals",
  "journal",
  "finance",
  "calendar",
  "insights",
  "settings",
];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>("home");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [bannerStatus, setBannerStatus] = useState<BannerStatus>("ONLINE");
  const [syncSummary, setSyncSummary] = useState<SyncStatusSummary>({
    state: "SYNCED_WITH_MONGODB",
    pendingCount: 0,
    errorCount: 0,
    lastSyncedAt: null,
    lastError: null,
  });
  const [dataRevision, setDataRevision] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const refreshSyncSummary = useCallback(async (userId: string) => {
    const summary = await getSyncStatus(userId);
    setSyncSummary(summary);
    return summary;
  }, []);

  const runSync = useCallback(
    async (userId: string, showComplete = false) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setBannerStatus("OFFLINE");
        await refreshSyncSummary(userId);
        return;
      }

      setBannerStatus("SYNCING");
      setSyncSummary((prev) => ({ ...prev, state: "SYNCING_TO_CLOUD" }));
      try {
        const res = await syncPendingChanges(userId);
        const summary = await refreshSyncSummary(userId);
        if (res.pushed > 0 || res.pulled > 0) {
          setDataRevision((r) => r + 1);
        }
        if (showComplete || res.pushed > 0 || res.pulled > 0) {
          setBannerStatus("SYNC_COMPLETE");
          setTimeout(() => {
            setBannerStatus((curr) => (curr === "SYNC_COMPLETE" ? "ONLINE" : curr));
          }, 3000);
        } else {
          setBannerStatus(summary.errorCount > 0 ? "SYNC_ERROR" : "ONLINE");
        }
      } catch {
        await refreshSyncSummary(userId);
        setBannerStatus("SYNC_ERROR");
      }
    },
    [refreshSyncSummary]
  );

  const refreshUser = useCallback(async () => {
    // 1. Load cached user immediately for instant offline startup
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem(CACHED_USER_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as UserData;
          setUser(parsed);
          setLoadingUser(false);
        }
      } catch {}
    }

    // 2. If online, verify session & refresh user profile (with 4s timeout so mobile never hangs)
    if (typeof navigator === "undefined" || navigator.onLine) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch("/api/auth/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setUser(data.user);
            localStorage.setItem(CACHED_USER_KEY, JSON.stringify(data.user));
          } else {
            setUser(null);
            localStorage.removeItem(CACHED_USER_KEY);
          }
        }
      } catch {
        // Keep cached offline user if network request fails or times out
      } finally {
        clearTimeout(timeout);
      }
    }
    setLoadingUser(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      if (typeof window !== "undefined") {
        const tab = new URLSearchParams(window.location.search).get("tab") as NavSection | null;
        if (tab && VALID_SECTIONS.includes(tab)) {
          setActiveSection(tab);
        }
      }
      void refreshUser();
    }, 0);
    return () => clearTimeout(id);
  }, [refreshUser]);

  // Apply theme & dark mode to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", user?.theme || "rose");
    root.setAttribute("data-dark", user?.dark_mode ? "true" : "false");
  }, [user?.theme, user?.dark_mode]);

  // Service Worker + online/offline + visibility + periodic sync triggers
  useEffect(() => {
    if (typeof window === "undefined") return;

    const initTimer = setTimeout(() => {
      const online = navigator.onLine;
      setIsOnline(online);
      setBannerStatus(online ? "ONLINE" : "OFFLINE");
    }, 0);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    const onOnline = () => {
      setIsOnline(true);
      setBannerStatus("ONLINE");
      if (user?.id) {
        void runSync(user.id, true);
      }
    };

    const onOffline = () => {
      setIsOnline(false);
      setBannerStatus("OFFLINE");
      if (user?.id) {
        void refreshSyncSummary(user.id);
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine && user?.id) {
        void runSync(user.id, false);
      }
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);

    const interval = setInterval(() => {
      if (navigator.onLine && user?.id) {
        void runSync(user.id, false);
      }
    }, 45000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.id, runSync, refreshSyncSummary]);

  // Initial sync on user login / startup + 60s calendar & habit reminder checker
  useEffect(() => {
    if (!user?.id) return;
    const id = setTimeout(() => {
      void runSync(user.id, false);
    }, 50);

    const checkReminders = async () => {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
        now.getDate()
      ).padStart(2, "0")}`;
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      const firedKey = "bloom_fired_reminders_v1";
      const fired = new Set<string>(JSON.parse(localStorage.getItem(firedKey) || "[]"));

      const [events, habits, tasks] = await Promise.all([
        localDb.calendar_events.where("userId").equals(user.id).toArray(),
        localDb.habits.where("userId").equals(user.id).toArray(),
        localDb.tasks.where("userId").equals(user.id).toArray(),
      ]);

      const fire = (key: string, title: string, body: string) => {
        if (fired.has(key)) return;
        fired.add(key);
        localStorage.setItem(firedKey, JSON.stringify(Array.from(fired).slice(-150)));
        notify(`${title}: ${body}`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.ready
              .then((reg) =>
                reg.showNotification(title, {
                  body,
                  icon: "/icons/icon-192.png",
                  badge: "/icons/icon-192.png",
                  tag: key,
                })
              )
              .catch(() => {
                new Notification(title, { body, icon: "/icons/icon-192.png" });
              });
          } else {
            new Notification(title, { body, icon: "/icons/icon-192.png" });
          }
        }
      };

      for (const ev of events) {
        if (!ev.deletedAt && ev.date === today && (!ev.time || hhmm >= ev.time)) {
          fire(`ev:${ev.id}:${today}`, "Bloom Calendar Reminder", ev.title);
        }
      }
      for (const hb of habits) {
        if (!hb.deletedAt && hb.reminder_time && hhmm >= hb.reminder_time) {
          fire(`hb:${hb.id}:${today}`, "Bloom Habit Reminder", hb.title);
        }
      }
      for (const tk of tasks) {
        if (
          !tk.deletedAt &&
          tk.completed === 0 &&
          tk.due_date === today &&
          (!tk.due_time || hhmm >= tk.due_time)
        ) {
          fire(`tk:${tk.id}:${today}`, "Bloom Task Due Today", tk.title);
        }
      }
    };

    const startupRem = setTimeout(() => {
      void checkReminders();
    }, 1500);

    const remInterval = setInterval(() => {
      void checkReminders();
    }, 30000);

    return () => {
      clearTimeout(id);
      clearTimeout(startupRem);
      clearInterval(remInterval);
    };
  }, [user?.id, runSync, notify]);

  const requestSync = useCallback(() => {
    setDataRevision((r) => r + 1);
    if (!user?.id) return;
    void refreshSyncSummary(user.id);
    if (!navigator.onLine) {
      setBannerStatus("OFFLINE");
      void registerBackgroundSync();
      return;
    }
    if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
    syncDebounceRef.current = setTimeout(() => {
      void runSync(user.id, true);
    }, 400);
  }, [user, refreshSyncSummary, runSync]);

  const triggerSyncNow = useCallback(async () => {
    if (!user?.id) return;
    await runSync(user.id, true);
  }, [user, runSync]);

  const retrySync = useCallback(async () => {
    if (!user?.id) return;
    setBannerStatus("SYNCING");
    try {
      await retryFailedSync(user.id);
      await refreshSyncSummary(user.id);
      setDataRevision((r) => r + 1);
      setBannerStatus("SYNC_COMPLETE");
      notify("Failed items synchronized");
    } catch {
      await refreshSyncSummary(user.id);
      setBannerStatus("SYNC_ERROR");
      notify("Sync retry failed", "error");
    }
  }, [user, refreshSyncSummary, notify]);

  const updateUserPrefs = useCallback(
    async (patch: Partial<UserData>) => {
      if (!user) return;
      const updated: UserData = { ...user, ...patch };
      setUser(updated);
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(updated));

      const existing = await localDb.user_settings.get(user.id);
      await saveLocalRecord("user_settings", {
        ...(existing || {}),
        ...updated,
        userId: user.id,
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: (existing?.version || 0) + 1,
        deletedAt: null,
        syncStatus: "PENDING_SYNC",
      });

      if (navigator.onLine) {
        await fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }).catch(() => {});
      }
      requestSync();
    },
    [user, requestSync]
  );

  const apiFetch = useCallback(
    async (url: string, init?: RequestInit): Promise<Response> => {
      return fetch(url, init);
    },
    []
  );

  const promptInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }, [installPrompt]);

  // Suppress unused type warning
  const _stateCheck: CloudSyncState = syncSummary.state;
  void _stateCheck;

  return (
    <AppContext.Provider
      value={{
        user,
        loadingUser,
        refreshUser,
        updateUserPrefs,
        activeSection,
        setActiveSection,
        notify,
        isOnline,
        bannerStatus,
        syncSummary,
        dataRevision,
        requestSync,
        triggerSyncNow,
        retrySync,
        canInstallPwa: Boolean(installPrompt),
        promptInstallPwa,
        apiFetch,
      }}
    >
      {children}
      {toast && (
        <div className="fixed top-4 left-1/2 z-[70] px-4 py-2.5 rounded-full shadow-xl border border-white/10 text-xs font-medium bg-[var(--fg)]/95 backdrop-blur-md text-[var(--bg)] animate-toast-in max-w-[90vw] flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              toast.type === "error" ? "bg-rose-400" : "bg-emerald-400"
            }`}
          />
          <span className="truncate">{toast.msg}</span>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
