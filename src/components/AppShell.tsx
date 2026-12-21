"use client";

import React, { useState } from "react";
import {
  BarChart3,
  BookHeart,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Cloud,
  CloudOff,
  Flower2,
  Heart,
  Home,
  LayoutGrid,
  Moon,
  RefreshCw,
  Settings,
  Smile,
  Sun,
  Target,
  User,
  Wallet,
} from "lucide-react";
import { NavSection, useApp } from "./AppContext";
import { BottomSheet } from "./ui/BottomSheet";

const DESKTOP_NAV: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "habits", label: "My Habits", icon: CheckCircle2 },
  { id: "routine", label: "My Routine", icon: Clock },
  { id: "tasks", label: "My Tasks", icon: CheckSquare },
  { id: "wellness", label: "My Wellness", icon: Heart },
  { id: "mood", label: "My Mood", icon: Smile },
  { id: "goals", label: "My Goals", icon: Target },
  { id: "journal", label: "My Journal", icon: BookHeart },
  { id: "finance", label: "My Finance", icon: Wallet },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "insights", label: "Insights", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

const MORE_ITEMS: { id: NavSection; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "routine", label: "Daily Routine", desc: "Morning to night flow", icon: Clock },
  { id: "tasks", label: "Tasks & To-Do", desc: "Priorities & reminders", icon: CheckSquare },
  { id: "wellness", label: "Health & Wellness", desc: "Water, sleep, skincare", icon: Heart },
  { id: "mood", label: "Mood Journal", desc: "Emotions & trends", icon: Smile },
  { id: "goals", label: "Personal Goals", desc: "Milestones & growth", icon: Target },
  { id: "finance", label: "Finance & Savings", desc: "Budget & savings goals", icon: Wallet },
  { id: "calendar", label: "Calendar", desc: "Events & birthdays", icon: CalendarDays },
  { id: "insights", label: "Insights", desc: "Streaks & analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", desc: "Themes, backup & account", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    activeSection,
    setActiveSection,
    updateUserPrefs,
    bannerStatus,
    syncSummary,
    triggerSyncNow,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);

  const showBanner = bannerStatus !== "ONLINE";
  const statusText =
    bannerStatus === "OFFLINE"
      ? "Offline mode — your changes are safely saved on this device"
      : bannerStatus === "SYNCING"
      ? "Saving your latest changes..."
      : bannerStatus === "SYNC_COMPLETE"
      ? "Everything is up to date"
      : `Couldn't sync ${syncSummary.errorCount} item(s) — tap to retry`;

  const isPlannerActive = activeSection === "routine" || activeSection === "tasks";

  const go = (id: NavSection) => {
    setActiveSection(id);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-dvh flex bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-6">
        <div className="flex items-center gap-2.5 px-3 mb-7">
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <Flower2 className="w-5 h-5" />
          </div>
          <div>
            <p className="font-editorial text-xl font-semibold leading-none">Bloom</p>
            <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">Personal Sanctuary</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`w-full min-h-[42px] flex items-center gap-3 px-3.5 rounded-2xl text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--fg-muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--fg)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-[var(--border)] flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-semibold text-sm shrink-0 overflow-hidden">
              {user?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                user?.name?.charAt(0).toUpperCase() || "B"
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{user?.name}</p>
              <p className="text-[11px] text-[var(--fg-muted)] truncate">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateUserPrefs({ dark_mode: user?.dark_mode ? 0 : 1 })}
            aria-label="Toggle dark mode"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)] transition"
          >
            {user?.dark_mode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Subtle Connection & Sync Status Indicator (only shown when offline, syncing, or just synced) */}
        {showBanner && (
          <div
            className={`text-[11px] px-4 py-1.5 flex items-center justify-between gap-2 border-b border-[var(--border)]/70 transition-colors ${
              bannerStatus === "OFFLINE"
                ? "bg-[var(--peach-soft)] text-[var(--fg)]"
                : bannerStatus === "SYNC_ERROR"
                ? "bg-rose-500/10 text-rose-500"
                : bannerStatus === "SYNC_COMPLETE"
                ? "bg-[var(--sage-soft)] text-[var(--fg)]"
                : "bg-[var(--bg-elevated)]/80 text-[var(--fg-muted)]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {bannerStatus === "OFFLINE" ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : bannerStatus === "SYNCING" ? (
                <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--accent)]" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0 text-[var(--sage)]" />
              )}
              <span className="truncate">{statusText}</span>
            </div>
            {bannerStatus === "SYNC_ERROR" && (
              <button
                type="button"
                onClick={() => void triggerSyncNow()}
                className="shrink-0 text-[11px] font-semibold text-rose-500 px-2 py-0.5 rounded-full hover:bg-rose-500/10 transition"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Mobile Top Utility Bar (when not on Home, or for More menu) */}
        <header className="lg:hidden sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--border)]/60 px-4 py-2.5 pt-safe flex items-center justify-between">
          <button
            type="button"
            onClick={() => go("home")}
            className="flex items-center gap-2 min-h-[40px]"
          >
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Flower2 className="w-4 h-4" />
            </div>
            <span className="font-editorial text-xl font-semibold">Bloom</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateUserPrefs({ dark_mode: user?.dark_mode ? 0 : 1 })}
              aria-label="Toggle dark mode"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--bg-soft)] transition"
            >
              {user?.dark_mode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Open More menu"
              className="min-h-[44px] px-3 rounded-full bg-[var(--bg-elevated)] border border-[var(--border)] text-xs font-medium flex items-center gap-1.5 text-[var(--fg)]"
            >
              <LayoutGrid className="w-4 h-4 text-[var(--accent)]" />
              <span>More</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-28 lg:pb-12 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Floating Glass Bottom Navigation (5 primary sections) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-3 pb-safe pointer-events-none"
      >
        <div className="pointer-events-auto grid grid-cols-5 max-w-md mx-auto px-1.5 py-1.5 rounded-[26px] bg-[var(--bg-elevated)]/92 backdrop-blur-xl border border-[var(--border)] shadow-[0_8px_30px_-6px_rgba(45,36,38,0.14)]">
          {[
            { id: "home" as NavSection, label: "Home", icon: Home, active: activeSection === "home" },
            { id: "habits" as NavSection, label: "Habits", icon: CheckCircle2, active: activeSection === "habits" },
            { id: "tasks" as NavSection, label: "Planner", icon: Clock, active: isPlannerActive },
            { id: "journal" as NavSection, label: "Journal", icon: BookHeart, active: activeSection === "journal" },
            { id: "settings" as NavSection, label: "Profile", icon: User, active: activeSection === "settings" },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => go(tab.id)}
                className={`tap-scale min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-2xl transition-all duration-200 ${
                  tab.active ? "text-[var(--accent)]" : "text-[var(--fg-muted)]"
                }`}
              >
                <div
                  className={`px-3.5 py-1 rounded-full transition-all duration-200 ${
                    tab.active ? "bg-[var(--accent-soft)] scale-105" : "scale-100"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </div>
                <span
                  className={`text-[10px] leading-none transition-all ${
                    tab.active ? "font-semibold" : "font-medium"
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* More Menu Bottom Sheet */}
      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Explore Your Space"
        subtitle="All wellness, planning, and reflection tools"
      >
        <div className="grid grid-cols-2 gap-2.5">
          {MORE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`p-3.5 rounded-2xl border text-left transition flex flex-col gap-2 min-h-[84px] ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--bg-soft)]"
                }`}
              >
                <Icon className="w-5 h-5 text-[var(--accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--fg)] leading-tight">{item.label}</p>
                  <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
