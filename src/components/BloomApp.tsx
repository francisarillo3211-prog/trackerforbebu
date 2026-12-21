"use client";

import React from "react";
import dynamic from "next/dynamic";
import { Flower2 } from "lucide-react";
import { AppProvider, useApp } from "./AppContext";
import { AuthScreen } from "./AuthScreen";
import { AppShell } from "./AppShell";
import { DashboardView } from "./views/DashboardView";

const HabitsView = dynamic(() => import("./views/HabitsView").then((m) => m.HabitsView));
const RoutineView = dynamic(() => import("./views/RoutineView").then((m) => m.RoutineView));
const TasksView = dynamic(() => import("./views/TasksView").then((m) => m.TasksView));
const WellnessView = dynamic(() => import("./views/WellnessView").then((m) => m.WellnessView));
const MoodView = dynamic(() => import("./views/MoodView").then((m) => m.MoodView));
const GoalsView = dynamic(() => import("./views/GoalsView").then((m) => m.GoalsView));
const JournalView = dynamic(() => import("./views/JournalView").then((m) => m.JournalView));
const FinanceView = dynamic(() => import("./views/FinanceView").then((m) => m.FinanceView));
const CalendarView = dynamic(() => import("./views/CalendarView").then((m) => m.CalendarView));
const InsightsView = dynamic(() => import("./views/InsightsView").then((m) => m.InsightsView));
const SettingsView = dynamic(() => import("./views/SettingsView").then((m) => m.SettingsView));

function MainRouter() {
  const { user, loadingUser, activeSection } = useApp();

  if (loadingUser) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center animate-bloom-float">
          <Flower2 className="w-6 h-6" />
        </div>
        <p className="text-xs text-[var(--fg-muted)]">Preparing your sanctuary...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <AppShell>
      <div key={activeSection} className="animate-view-enter">
        {activeSection === "home" && <DashboardView />}
        {activeSection === "habits" && <HabitsView />}
        {activeSection === "routine" && <RoutineView />}
        {activeSection === "tasks" && <TasksView />}
        {activeSection === "wellness" && <WellnessView />}
        {activeSection === "mood" && <MoodView />}
        {activeSection === "goals" && <GoalsView />}
        {activeSection === "journal" && <JournalView />}
        {activeSection === "finance" && <FinanceView />}
        {activeSection === "calendar" && <CalendarView />}
        {activeSection === "insights" && <InsightsView />}
        {activeSection === "settings" && <SettingsView />}
      </div>
    </AppShell>
  );
}

export function BloomApp() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
