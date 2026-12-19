import Dexie, { type Table } from "dexie";

export type SyncStatus = "SYNCED" | "PENDING_SYNC" | "SYNC_ERROR";

export interface SyncMeta {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export interface LocalHabit extends SyncMeta {
  title: string;
  category: string;
  schedule_type: string;
  schedule_days: number[];
  target_per_week: number;
  color: string;
  reminder_time: string;
}

export interface LocalHabitCompletion extends SyncMeta {
  habit_id: string;
  date: string;
  completed: number;
}

export interface LocalRoutine extends SyncMeta {
  period: "morning" | "afternoon" | "evening" | "night";
  title: string;
  time_label: string;
  sort_order: number;
  is_recurring: boolean;
}

export interface LocalRoutineCompletion extends SyncMeta {
  routine_id: string;
  date: string;
  completed: number;
}

export interface LocalTask extends SyncMeta {
  title: string;
  notes: string;
  priority: "low" | "medium" | "high";
  category: string;
  due_date: string;
  due_time: string;
  recurring: "none" | "daily" | "weekly" | "monthly";
  completed: number;
  completed_at: string;
}

export interface LocalMoodEntry extends SyncMeta {
  date: string;
  mood: string;
  intensity: number;
  notes: string;
  reflection: string;
}

export interface LocalWellnessLog extends SyncMeta {
  date: string;
  water_ml: number;
  sleep_hours: number;
  sleep_quality: number;
  exercise_minutes: number;
  exercise_type: string;
  movement_steps: number;
  meals_note: string;
  skincare_am: boolean;
  skincare_pm: boolean;
  self_care_items: string[];
  is_rest_day: boolean;
}

export interface LocalGoal extends SyncMeta {
  title: string;
  description: string;
  timeframe: "short" | "long" | "monthly" | "yearly";
  deadline: string;
  progress: number;
  milestones: { id: string; title: string; done: boolean }[];
  completed: boolean;
  completed_at: string;
}

export interface LocalTransaction extends SyncMeta {
  type: "income" | "expense";
  amount: number;
  category: string;
  note: string;
  date: string;
}

export interface LocalSavingsGoal extends SyncMeta {
  title: string;
  target_amount: number;
  current_amount: number;
  deadline: string;
}

export interface LocalBudget extends SyncMeta {
  category: string;
  monthly_limit: number;
}

export interface LocalJournalEntry extends SyncMeta {
  date: string;
  title: string;
  content: string;
  gratitude: string;
  proud_of: string;
  highlights: string;
  to_improve: string;
  little_things: string;
  photos: string[];
}

export interface LocalCalendarEvent extends SyncMeta {
  title: string;
  date: string;
  time: string;
  type: "event" | "birthday" | "deadline" | "reminder";
  recurring: string;
  notes: string;
}

export interface LocalLetter extends SyncMeta {
  title: string;
  content: string;
  unlock_date: string;
}

export interface LocalReflection extends SyncMeta {
  period_type: "weekly" | "monthly";
  period_key: string;
  content: string;
  gratitude: string;
  wins: string;
  next_focus: string;
}

export interface LocalOpenWhenNote extends SyncMeta {
  prompt: string;
  message: string;
  author: string;
  opened_at: string | null;
}

export interface LocalUserSettings extends SyncMeta {
  email: string;
  name: string;
  avatar_url: string;
  theme: "rose" | "lavender" | "sage" | "peach";
  dark_mode: number;
  water_goal_ml: number;
  sleep_goal_hours: number;
  daily_affirmation: string;
  little_reminder: string;
}

export type SyncCollection =
  | "habits"
  | "habit_completions"
  | "routines"
  | "routine_completions"
  | "tasks"
  | "mood_entries"
  | "wellness_logs"
  | "goals"
  | "transactions"
  | "savings_goals"
  | "budgets"
  | "journal_entries"
  | "calendar_events"
  | "letters"
  | "reflections"
  | "open_when_notes"
  | "user_settings";

export interface SyncQueueItem {
  id: string;
  userId: string;
  collection: SyncCollection;
  recordId: string;
  operation: "upsert" | "delete";
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  retries: number;
  lastError?: string;
}

export interface SyncLogItem {
  id: string;
  userId: string;
  status: "SUCCESS" | "ERROR";
  message: string;
  pushedCount: number;
  pulledCount: number;
  timestamp: string;
}

class BloomLocalDB extends Dexie {
  habits!: Table<LocalHabit, string>;
  habit_completions!: Table<LocalHabitCompletion, string>;
  routines!: Table<LocalRoutine, string>;
  routine_completions!: Table<LocalRoutineCompletion, string>;
  tasks!: Table<LocalTask, string>;
  mood_entries!: Table<LocalMoodEntry, string>;
  wellness_logs!: Table<LocalWellnessLog, string>;
  goals!: Table<LocalGoal, string>;
  transactions!: Table<LocalTransaction, string>;
  savings_goals!: Table<LocalSavingsGoal, string>;
  budgets!: Table<LocalBudget, string>;
  journal_entries!: Table<LocalJournalEntry, string>;
  calendar_events!: Table<LocalCalendarEvent, string>;
  letters!: Table<LocalLetter, string>;
  reflections!: Table<LocalReflection, string>;
  open_when_notes!: Table<LocalOpenWhenNote, string>;
  user_settings!: Table<LocalUserSettings, string>;
  sync_queue!: Table<SyncQueueItem, string>;
  sync_logs!: Table<SyncLogItem, string>;

  constructor() {
    super("BloomOfflineDB");
    this.version(1).stores({
      habits: "id, userId, updatedAt, syncStatus, deletedAt",
      habit_completions: "id, userId, habit_id, date, [habit_id+date], updatedAt, syncStatus, deletedAt",
      routines: "id, userId, period, sort_order, updatedAt, syncStatus, deletedAt",
      routine_completions: "id, userId, routine_id, date, [routine_id+date], updatedAt, syncStatus, deletedAt",
      tasks: "id, userId, due_date, completed, updatedAt, syncStatus, deletedAt",
      mood_entries: "id, userId, date, [userId+date], updatedAt, syncStatus, deletedAt",
      wellness_logs: "id, userId, date, [userId+date], updatedAt, syncStatus, deletedAt",
      goals: "id, userId, timeframe, completed, updatedAt, syncStatus, deletedAt",
      transactions: "id, userId, date, type, updatedAt, syncStatus, deletedAt",
      savings_goals: "id, userId, updatedAt, syncStatus, deletedAt",
      budgets: "id, userId, category, updatedAt, syncStatus, deletedAt",
      journal_entries: "id, userId, date, updatedAt, syncStatus, deletedAt",
      calendar_events: "id, userId, date, updatedAt, syncStatus, deletedAt",
      letters: "id, userId, updatedAt, syncStatus, deletedAt",
      reflections: "id, userId, [userId+period_type+period_key], updatedAt, syncStatus, deletedAt",
      user_settings: "id, userId, updatedAt, syncStatus",
      sync_queue: "id, userId, collection, recordId, syncStatus, updatedAt",
      sync_logs: "id, userId, timestamp",
    });
    this.version(2).stores({
      open_when_notes: "id, userId, updatedAt, syncStatus, deletedAt",
    });
  }
}

export const localDb = new BloomLocalDB();

export function getTable(collection: SyncCollection): Table<SyncMeta & Record<string, unknown>, string> {
  return localDb[collection] as unknown as Table<SyncMeta & Record<string, unknown>, string>;
}

/**
 * Save a record locally in IndexedDB immediately and enqueue it for cloud sync.
 */
export async function saveLocalRecord<T extends SyncMeta>(
  collection: SyncCollection,
  record: T
): Promise<T> {
  const now = new Date().toISOString();
  const toSave: T = {
    ...record,
    updatedAt: now,
    syncStatus: "PENDING_SYNC",
  };
  await getTable(collection).put(toSave as unknown as SyncMeta & Record<string, unknown>);

  await localDb.sync_queue.put({
    id: `${collection}:${record.id}`,
    userId: record.userId,
    collection,
    recordId: record.id,
    operation: record.deletedAt ? "delete" : "upsert",
    payload: toSave as unknown as Record<string, unknown>,
    createdAt: record.createdAt || now,
    updatedAt: now,
    syncStatus: "PENDING_SYNC",
    retries: 0,
  });

  return toSave;
}

/**
 * Soft-delete a local record and enqueue deletion for cloud sync.
 */
export async function softDeleteLocalRecord(
  collection: SyncCollection,
  userId: string,
  id: string
): Promise<void> {
  const table = getTable(collection);
  const existing = await table.get(id);
  const now = new Date().toISOString();
  if (existing && existing.userId === userId) {
    const updated = {
      ...existing,
      deletedAt: now,
      updatedAt: now,
      version: (existing.version || 1) + 1,
      syncStatus: "PENDING_SYNC" as SyncStatus,
    };
    await table.put(updated);
    await localDb.sync_queue.put({
      id: `${collection}:${id}`,
      userId,
      collection,
      recordId: id,
      operation: "delete",
      payload: updated,
      createdAt: existing.createdAt || now,
      updatedAt: now,
      syncStatus: "PENDING_SYNC",
      retries: 0,
    });
  }
}
