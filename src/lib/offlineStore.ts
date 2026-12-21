import {
  localDb,
  LocalCalendarEvent,
  LocalGoal,
  LocalHabit,
  LocalHabitCompletion,
  LocalJournalEntry,
  LocalMoodEntry,
  LocalOpenWhenNote,
  LocalReflection,
  LocalRoutine,
  LocalRoutineCompletion,
  LocalSavingsGoal,
  LocalTask,
  LocalTransaction,
  LocalWellnessLog,
  saveLocalRecord,
  softDeleteLocalRecord,
  SyncMeta,
} from "./localDb";
import { formatDateISO, getLastNDays, isHabitScheduledForDate, todayISO } from "./dates";
import { generateId } from "./ids";
import { computeHabitStreaks } from "./streaks";

function baseMeta(userId: string, existing?: Partial<SyncMeta>): SyncMeta {
  const now = new Date().toISOString();
  return {
    id: existing?.id || generateId(),
    userId,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    version: (existing?.version || 0) + 1,
    deletedAt: null,
    syncStatus: "PENDING_SYNC",
  };
}

function notDeleted<T extends SyncMeta>(rows: T[]): T[] {
  return rows.filter((r) => !r.deletedAt);
}

// ---------------- HABITS ----------------
export async function getLocalHabits(userId: string, date = todayISO()) {
  const habits = notDeleted(await localDb.habits.where("userId").equals(userId).toArray()).sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt)
  );
  const logs = notDeleted(
    await localDb.habit_completions.where("userId").equals(userId).toArray()
  ).filter((l) => l.completed === 1);

  const byHabit = new Map<string, Set<string>>();
  for (const l of logs) {
    if (!byHabit.has(l.habit_id)) byHabit.set(l.habit_id, new Set());
    byHabit.get(l.habit_id)!.add(l.date);
  }

  return habits.map((h) => {
    const set = byHabit.get(h.id) || new Set<string>();
    const { currentStreak, longestStreak } = computeHabitStreaks(set, todayISO());
    return {
      ...h,
      completedToday: set.has(date),
      completedDates: Array.from(set).sort(),
      currentStreak,
      longestStreak,
      totalCompletions: set.size,
    };
  });
}

export async function saveLocalHabit(
  userId: string,
  data: Partial<LocalHabit> & { title: string }
) {
  const existing = data.id ? await localDb.habits.get(data.id) : undefined;
  const record: LocalHabit = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    title: data.title,
    category: data.category || existing?.category || "Wellness",
    schedule_type: data.schedule_type || existing?.schedule_type || "daily",
    schedule_days: data.schedule_days || existing?.schedule_days || [0, 1, 2, 3, 4, 5, 6],
    target_per_week: data.target_per_week ?? existing?.target_per_week ?? 7,
    color: data.color || existing?.color || "rose",
    reminder_time: data.reminder_time ?? existing?.reminder_time ?? "",
  };
  return saveLocalRecord("habits", record);
}

export async function toggleLocalHabit(userId: string, habitId: string, date = todayISO()) {
  const existing = await localDb.habit_completions
    .where("[habit_id+date]")
    .equals([habitId, date])
    .first();

  const nextCompleted = existing && !existing.deletedAt && existing.completed === 1 ? 0 : 1;
  const record: LocalHabitCompletion = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    habit_id: habitId,
    date,
    completed: nextCompleted,
  };
  await saveLocalRecord("habit_completions", record);
  return nextCompleted === 1;
}

export async function deleteLocalHabit(userId: string, habitId: string) {
  await softDeleteLocalRecord("habits", userId, habitId);
}

// ---------------- ROUTINES ----------------
export async function getLocalRoutines(userId: string, date = todayISO()) {
  const routines = notDeleted(
    await localDb.routines.where("userId").equals(userId).toArray()
  ).sort((a, b) => a.sort_order - b.sort_order || a.time_label.localeCompare(b.time_label));
  const logs = notDeleted(
    await localDb.routine_completions.where("userId").equals(userId).toArray()
  ).filter((l) => l.completed === 1);

  const todaySet = new Set(logs.filter((l) => l.date === date).map((l) => l.routine_id));
  const last7 = new Set(getLastNDays(7, todayISO()));

  return routines.map((r) => {
    const rLogs = logs.filter((l) => l.routine_id === r.id && last7.has(l.date));
    return {
      ...r,
      completedToday: todaySet.has(r.id),
      weeklyConsistency: Math.round((rLogs.length / 7) * 100),
    };
  });
}

export async function saveLocalRoutine(
  userId: string,
  data: Partial<LocalRoutine> & { title: string }
) {
  const existing = data.id ? await localDb.routines.get(data.id) : undefined;
  const period = data.period || existing?.period || "morning";
  let sortOrder = data.sort_order ?? existing?.sort_order;
  if (sortOrder === undefined) {
    const all = notDeleted(await localDb.routines.where("userId").equals(userId).toArray()).filter(
      (r) => r.period === period
    );
    sortOrder = all.length;
  }
  const record: LocalRoutine = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    title: data.title,
    period,
    time_label: data.time_label || existing?.time_label || "08:00",
    sort_order: sortOrder,
    is_recurring: data.is_recurring ?? existing?.is_recurring ?? true,
  };
  return saveLocalRecord("routines", record);
}

export async function toggleLocalRoutine(userId: string, routineId: string, date = todayISO()) {
  const existing = await localDb.routine_completions
    .where("[routine_id+date]")
    .equals([routineId, date])
    .first();
  const nextCompleted = existing && !existing.deletedAt && existing.completed === 1 ? 0 : 1;
  const record: LocalRoutineCompletion = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    routine_id: routineId,
    date,
    completed: nextCompleted,
  };
  await saveLocalRecord("routine_completions", record);
  return nextCompleted === 1;
}

export async function reorderLocalRoutines(userId: string, orderedIds: string[]) {
  for (let i = 0; i < orderedIds.length; i++) {
    const r = await localDb.routines.get(orderedIds[i]);
    if (r && r.userId === userId) {
      await saveLocalRecord("routines", {
        ...r,
        ...baseMeta(userId, r),
        sort_order: i,
      });
    }
  }
}

export async function deleteLocalRoutine(userId: string, id: string) {
  await softDeleteLocalRecord("routines", userId, id);
}

// ---------------- TASKS ----------------
export async function getLocalTasks(userId: string) {
  const tasks = notDeleted(await localDb.tasks.where("userId").equals(userId).toArray());
  const prioRank = { high: 0, medium: 1, low: 2 };
  return tasks.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed - b.completed;
    const pa = prioRank[a.priority] ?? 1;
    const pb = prioRank[b.priority] ?? 1;
    if (pa !== pb) return pa - pb;
    return (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31");
  });
}

export async function saveLocalTask(userId: string, data: Partial<LocalTask> & { title?: string }) {
  const existing = data.id ? await localDb.tasks.get(data.id) : undefined;
  const wasCompleted = existing?.completed === 1;
  const completed = data.completed !== undefined ? Number(data.completed) : existing?.completed ?? 0;
  const completed_at =
    completed === 1 && !wasCompleted
      ? new Date().toISOString()
      : completed === 0
      ? ""
      : existing?.completed_at || "";

  const record: LocalTask = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    title: data.title ?? existing?.title ?? "",
    notes: data.notes ?? existing?.notes ?? "",
    priority: data.priority ?? existing?.priority ?? "medium",
    category: data.category ?? existing?.category ?? "Personal",
    due_date: data.due_date ?? existing?.due_date ?? "",
    due_time: data.due_time ?? existing?.due_time ?? "",
    recurring: data.recurring ?? existing?.recurring ?? "none",
    completed,
    completed_at,
  };
  await saveLocalRecord("tasks", record);

  if (completed === 1 && !wasCompleted && record.recurring !== "none") {
    const base = record.due_date || todayISO();
    const dt = new Date(`${base}T12:00:00`);
    if (record.recurring === "daily") dt.setDate(dt.getDate() + 1);
    else if (record.recurring === "weekly") dt.setDate(dt.getDate() + 7);
    else if (record.recurring === "monthly") dt.setMonth(dt.getMonth() + 1);
    const nextDate = formatDateISO(dt);

    await saveLocalRecord("tasks", {
      ...baseMeta(userId),
      title: record.title,
      notes: record.notes,
      priority: record.priority,
      category: record.category,
      due_date: nextDate,
      due_time: record.due_time,
      recurring: record.recurring,
      completed: 0,
      completed_at: "",
    });
  }
  return record;
}

export async function deleteLocalTask(userId: string, id: string) {
  await softDeleteLocalRecord("tasks", userId, id);
}

// ---------------- MOODS ----------------
export async function getLocalMoods(userId: string) {
  return notDeleted(await localDb.mood_entries.where("userId").equals(userId).toArray()).sort(
    (a, b) => b.date.localeCompare(a.date)
  );
}

export async function saveLocalMood(
  userId: string,
  data: { date: string; mood: string; intensity: number; notes?: string; reflection?: string }
) {
  const existing = await localDb.mood_entries
    .where("[userId+date]")
    .equals([userId, data.date])
    .first();
  const record: LocalMoodEntry = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    date: data.date,
    mood: data.mood,
    intensity: data.intensity,
    notes: data.notes ?? existing?.notes ?? "",
    reflection: data.reflection ?? existing?.reflection ?? "",
  };
  return saveLocalRecord("mood_entries", record);
}

// ---------------- WELLNESS ----------------
export async function getLocalWellness(userId: string, date = todayISO()) {
  const all = notDeleted(await localDb.wellness_logs.where("userId").equals(userId).toArray()).sort(
    (a, b) => b.date.localeCompare(a.date)
  );
  const log = all.find((w) => w.date === date) || {
    ...baseMeta(userId),
    date,
    water_ml: 0,
    sleep_hours: 0,
    sleep_quality: 3,
    exercise_minutes: 0,
    exercise_type: "",
    movement_steps: 0,
    meals_note: "",
    skincare_am: false,
    skincare_pm: false,
    self_care_items: [],
    is_rest_day: false,
  };
  return { log, history: all };
}

export async function saveLocalWellness(userId: string, data: Partial<LocalWellnessLog> & { date: string }) {
  const existing = await localDb.wellness_logs
    .where("[userId+date]")
    .equals([userId, data.date])
    .first();

  const record: LocalWellnessLog = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    date: data.date,
    water_ml: data.water_ml ?? existing?.water_ml ?? 0,
    sleep_hours: data.sleep_hours ?? existing?.sleep_hours ?? 0,
    sleep_quality: data.sleep_quality ?? existing?.sleep_quality ?? 3,
    exercise_minutes: data.exercise_minutes ?? existing?.exercise_minutes ?? 0,
    exercise_type: data.exercise_type ?? existing?.exercise_type ?? "",
    movement_steps: data.movement_steps ?? existing?.movement_steps ?? 0,
    meals_note: data.meals_note ?? existing?.meals_note ?? "",
    skincare_am: data.skincare_am ?? existing?.skincare_am ?? false,
    skincare_pm: data.skincare_pm ?? existing?.skincare_pm ?? false,
    self_care_items: data.self_care_items ?? existing?.self_care_items ?? [],
    is_rest_day: data.is_rest_day ?? existing?.is_rest_day ?? false,
  };
  return saveLocalRecord("wellness_logs", record);
}

// ---------------- GOALS ----------------
export async function getLocalGoals(userId: string) {
  return notDeleted(await localDb.goals.where("userId").equals(userId).toArray()).sort((a, b) =>
    Number(a.completed) - Number(b.completed) || b.createdAt.localeCompare(a.createdAt)
  );
}

export async function saveLocalGoal(userId: string, data: Partial<LocalGoal>) {
  const existing = data.id ? await localDb.goals.get(data.id) : undefined;
  const milestones = data.milestones ?? existing?.milestones ?? [];
  let progress = data.progress ?? existing?.progress ?? 0;
  if (milestones.length > 0 && data.progress === undefined) {
    progress = Math.round((milestones.filter((m) => m.done).length / milestones.length) * 100);
  }
  const completed = data.completed ?? progress >= 100;
  const record: LocalGoal = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    title: data.title ?? existing?.title ?? "",
    description: data.description ?? existing?.description ?? "",
    timeframe: data.timeframe ?? existing?.timeframe ?? "monthly",
    deadline: data.deadline ?? existing?.deadline ?? "",
    progress: completed ? 100 : progress,
    milestones,
    completed,
    completed_at: completed ? existing?.completed_at || new Date().toISOString() : "",
  };
  return saveLocalRecord("goals", record);
}

export async function deleteLocalGoal(userId: string, id: string) {
  await softDeleteLocalRecord("goals", userId, id);
}

// ---------------- JOURNAL ----------------
export async function getLocalJournal(userId: string, q = "", date = "") {
  let entries = notDeleted(await localDb.journal_entries.where("userId").equals(userId).toArray()).sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
  );
  if (date) entries = entries.filter((e) => e.date === date);
  if (q.trim()) {
    const lq = q.trim().toLowerCase();
    entries = entries.filter((e) =>
      [e.title, e.content, e.gratitude, e.proud_of, e.highlights, e.to_improve, e.little_things]
        .join(" ")
        .toLowerCase()
        .includes(lq)
    );
  }
  return entries;
}

export async function saveLocalJournal(userId: string, data: Partial<LocalJournalEntry>) {
  const existing = data.id ? await localDb.journal_entries.get(data.id) : undefined;
  const record: LocalJournalEntry = {
    ...(existing || {}),
    ...baseMeta(userId, existing || (data.id ? { id: data.id } : undefined)),
    date: data.date ?? existing?.date ?? todayISO(),
    title: data.title ?? existing?.title ?? "",
    content: data.content ?? existing?.content ?? "",
    gratitude: data.gratitude ?? existing?.gratitude ?? "",
    proud_of: data.proud_of ?? existing?.proud_of ?? "",
    highlights: data.highlights ?? existing?.highlights ?? "",
    to_improve: data.to_improve ?? existing?.to_improve ?? "",
    little_things: data.little_things ?? existing?.little_things ?? "",
    photos: data.photos ?? existing?.photos ?? [],
  };
  return saveLocalRecord("journal_entries", record);
}

export async function deleteLocalJournal(userId: string, id: string) {
  await softDeleteLocalRecord("journal_entries", userId, id);
}

// ---------------- FINANCE ----------------
export async function getLocalFinance(userId: string) {
  const transactions = notDeleted(
    await localDb.transactions.where("userId").equals(userId).toArray()
  ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const savingsGoals = notDeleted(
    await localDb.savings_goals.where("userId").equals(userId).toArray()
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const budgets = notDeleted(
    await localDb.budgets.where("userId").equals(userId).toArray()
  ).sort((a, b) => a.category.localeCompare(b.category));
  return { transactions, savingsGoals, budgets };
}

export async function saveLocalTransaction(
  userId: string,
  data: Omit<LocalTransaction, keyof SyncMeta>
) {
  return saveLocalRecord("transactions", { ...baseMeta(userId), ...data });
}

export async function deleteLocalTransaction(userId: string, id: string) {
  await softDeleteLocalRecord("transactions", userId, id);
}

export async function saveLocalSavingsGoal(
  userId: string,
  data: Partial<LocalSavingsGoal> & { title: string; target_amount: number }
) {
  const existing = data.id ? await localDb.savings_goals.get(data.id) : undefined;
  return saveLocalRecord("savings_goals", {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    title: data.title,
    target_amount: data.target_amount,
    current_amount: data.current_amount ?? existing?.current_amount ?? 0,
    deadline: data.deadline ?? existing?.deadline ?? "",
  });
}

export async function addLocalSavings(userId: string, id: string, delta: number) {
  const existing = await localDb.savings_goals.get(id);
  if (!existing || existing.userId !== userId) return;
  await saveLocalRecord("savings_goals", {
    ...existing,
    ...baseMeta(userId, existing),
    current_amount: Math.max(0, existing.current_amount + delta),
  });
}

export async function saveLocalBudget(userId: string, category: string, monthly_limit: number) {
  const all = notDeleted(await localDb.budgets.where("userId").equals(userId).toArray());
  const existing = all.find((b) => b.category === category);
  return saveLocalRecord("budgets", {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    category,
    monthly_limit,
  });
}

// ---------------- CALENDAR ----------------
export async function getLocalEvents(userId: string) {
  return notDeleted(await localDb.calendar_events.where("userId").equals(userId).toArray()).sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
  );
}

export async function saveLocalEvent(
  userId: string,
  data: Omit<LocalCalendarEvent, keyof SyncMeta>
) {
  return saveLocalRecord("calendar_events", { ...baseMeta(userId), ...data });
}

export async function deleteLocalEvent(userId: string, id: string) {
  await softDeleteLocalRecord("calendar_events", userId, id);
}

// ---------------- LETTERS & REFLECTIONS ----------------
export async function getLocalLettersAndReflections(userId: string) {
  const letters = notDeleted(await localDb.letters.where("userId").equals(userId).toArray()).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
  const reflections = notDeleted(
    await localDb.reflections.where("userId").equals(userId).toArray()
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { letters, reflections };
}

export async function saveLocalLetter(
  userId: string,
  data: { title: string; content: string; unlock_date: string }
) {
  return saveLocalRecord("letters", { ...baseMeta(userId), ...data });
}

export async function deleteLocalLetter(userId: string, id: string) {
  await softDeleteLocalRecord("letters", userId, id);
}

export async function saveLocalReflection(
  userId: string,
  data: { period_type: "weekly" | "monthly"; period_key: string; wins: string; gratitude: string; next_focus: string }
) {
  const existing = await localDb.reflections
    .where("[userId+period_type+period_key]")
    .equals([userId, data.period_type, data.period_key])
    .first();
  const record: LocalReflection = {
    ...(existing || {}),
    ...baseMeta(userId, existing),
    period_type: data.period_type,
    period_key: data.period_key,
    content: existing?.content || "",
    wins: data.wins,
    gratitude: data.gratitude,
    next_focus: data.next_focus,
  };
  return saveLocalRecord("reflections", record);
}

// ---------------- OPEN WHEN NOTE JAR ----------------
export async function getLocalOpenWhenNotes(userId: string) {
  return notDeleted(await localDb.open_when_notes.where("userId").equals(userId).toArray()).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export async function saveLocalOpenWhenNote(
  userId: string,
  data: { prompt: string; message: string; author: string }
) {
  const record: LocalOpenWhenNote = {
    ...baseMeta(userId),
    prompt: data.prompt,
    message: data.message,
    author: data.author,
    opened_at: null,
  };
  return saveLocalRecord("open_when_notes", record);
}

export async function markOpenWhenOpened(userId: string, id: string) {
  const existing = await localDb.open_when_notes.get(id);
  if (!existing || existing.userId !== userId || existing.opened_at) return;
  await saveLocalRecord("open_when_notes", {
    ...existing,
    ...baseMeta(userId, existing),
    opened_at: new Date().toISOString(),
  });
}

export async function deleteLocalOpenWhenNote(userId: string, id: string) {
  await softDeleteLocalRecord("open_when_notes", userId, id);
}

// ---------------- DASHBOARD & INSIGHTS (100% LOCAL) ----------------
export async function getLocalDashboardData(userId: string) {
  const today = todayISO();
  const last7 = getLastNDays(7, today);
  const [habits, tasks, routines, wellnessRes, moods, goals, events, journal] = await Promise.all([
    getLocalHabits(userId, today),
    getLocalTasks(userId),
    getLocalRoutines(userId, today),
    getLocalWellness(userId, today),
    getLocalMoods(userId),
    getLocalGoals(userId),
    getLocalEvents(userId),
    getLocalJournal(userId),
  ]);

  const habitLogs = notDeleted(
    await localDb.habit_completions.where("userId").equals(userId).toArray()
  ).filter((l) => l.completed === 1);

  const activeTasks = tasks.filter((t) => t.completed === 0);
  const completedTasksToday = tasks.filter(
    (t) => t.completed === 1 && (t.completed_at || "").startsWith(today)
  );
  const dueTodayTasks = tasks.filter((t) => t.due_date === today);
  const doneTodayTasks = dueTodayTasks.filter((t) => t.completed === 1);

  const todayHabits = habits.filter((h) => isHabitScheduledForDate(h, today));
  const doneHabitCount = todayHabits.filter((h) => h.completedToday).length;
  const doneRoutineCount = routines.filter((r) => r.completedToday).length;

  const denom = todayHabits.length + routines.length + dueTodayTasks.length;
  const num = doneHabitCount + doneRoutineCount + doneTodayTasks.length;
  const dailyProgressPct = denom > 0 ? Math.round((num / denom) * 100) : 0;

  const weeklyOverview = last7.map((d) => {
    const scheduledForDay = habits.filter((h) => isHabitScheduledForDate(h, d));
    const scheduledIds = new Set(scheduledForDay.map((h) => h.id));
    const doneCount = habitLogs.filter((l) => l.date === d && scheduledIds.has(l.habit_id)).length;
    const pct =
      scheduledForDay.length > 0 ? Math.round((doneCount / scheduledForDay.length) * 100) : 0;
    const dt = new Date(`${d}T12:00:00`);
    return {
      date: d,
      label: dt.toLocaleDateString("en-US", { weekday: "short" }),
      completed: doneCount,
      total: scheduledForDay.length,
      pct,
    };
  });

  return {
    today,
    dailyProgressPct,
    habits: todayHabits,
    activeTasks: activeTasks.slice(0, 6),
    totalActiveTasks: activeTasks.length,
    completedTasksTodayCount: completedTasksToday.length,
    routinesSummary: { total: routines.length, completed: doneRoutineCount },
    upcomingRoutines: routines.filter((r) => !r.completedToday).slice(0, 3),
    wellness: wellnessRes.log,
    moodToday: moods.find((m) => m.date === today) || null,
    moodHistory: moods.slice(0, 5),
    goals: goals.slice(0, 4),
    upcomingEvents: events.filter((e) => e.date >= today).slice(0, 5),
    recentJournal: journal.slice(0, 2),
    weeklyOverview,
  };
}

export async function getLocalInsightsData(userId: string) {
  const today = todayISO();
  const last7 = getLastNDays(7, today);
  const last30 = getLastNDays(30, today);
  const [habits, tasks, moods, wellnessRes, goals, journal] = await Promise.all([
    getLocalHabits(userId, today),
    getLocalTasks(userId),
    getLocalMoods(userId),
    getLocalWellness(userId, today),
    getLocalGoals(userId),
    getLocalJournal(userId),
  ]);

  const habitLogs = notDeleted(
    await localDb.habit_completions.where("userId").equals(userId).toArray()
  ).filter((l) => l.completed === 1);

  let currentStreak = 0;
  let longestStreak = 0;
  for (const h of habits) {
    if (h.currentStreak > currentStreak) currentStreak = h.currentStreak;
    if (h.longestStreak > longestStreak) longestStreak = h.longestStreak;
  }

  let logsLast30 = 0;
  let possibleLast30 = 0;
  const monthlyConsistency = last30.map((d) => {
    const scheduled = habits.filter((h) => isHabitScheduledForDate(h, d));
    const scheduledIds = new Set(scheduled.map((h) => h.id));
    const count = habitLogs.filter((l) => l.date === d && scheduledIds.has(l.habit_id)).length;
    logsLast30 += count;
    possibleLast30 += scheduled.length;
    const pct = scheduled.length > 0 ? Math.round((count / scheduled.length) * 100) : 0;
    return { date: d, pct, count };
  });
  const habitCompletionRate =
    possibleLast30 > 0 ? Math.round((logsLast30 / possibleLast30) * 100) : 0;

  const weeklyProductivity = last7.map((d) => {
    const tasksDone = tasks.filter(
      (t) => t.completed === 1 && (t.completed_at || "").startsWith(d)
    ).length;
    const habitsDone = habitLogs.filter((l) => l.date === d).length;
    const dt = new Date(`${d}T12:00:00`);
    return {
      date: d,
      label: dt.toLocaleDateString("en-US", { weekday: "short" }),
      habitsDone,
      tasksDone,
    };
  });

  const moodCounts: Record<string, number> = {};
  for (const m of moods) moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;

  const completedGoals = goals.filter((g) => g.completed).length;
  const goalCompletionRate =
    goals.length > 0 ? Math.round((completedGoals / goals.length) * 100) : 0;

  const achievements = [
    {
      id: "first-habit",
      title: "First Gentle Step",
      description: "Complete your first habit check-in",
      unlocked: habitLogs.length >= 1,
      progress: Math.min(1, habitLogs.length),
      target: 1,
    },
    {
      id: "streak-7",
      title: "7-Day Rhythm",
      description: "Reach a 7-day streak on any habit",
      unlocked: longestStreak >= 7,
      progress: Math.min(7, longestStreak),
      target: 7,
    },
    {
      id: "journal-5",
      title: "Mindful Writer",
      description: "Write 5 journal entries",
      unlocked: journal.length >= 5,
      progress: Math.min(5, journal.length),
      target: 5,
    },
    {
      id: "goal-done",
      title: "Dream Achiever",
      description: "Complete your first personal goal",
      unlocked: completedGoals >= 1,
      progress: Math.min(1, completedGoals),
      target: 1,
    },
  ];

  return {
    habitCompletionRate,
    currentStreak,
    longestStreak,
    goalCompletionRate,
    totalHabits: habits.length,
    totalCompletedTasks: tasks.filter((t) => t.completed === 1).length,
    weeklyProductivity,
    monthlyConsistency,
    moodTrends: moods.slice(0, 14).reverse(),
    moodCounts,
    wellnessTrends: [...wellnessRes.history].slice(0, 14).reverse(),
    achievements,
  };
}
