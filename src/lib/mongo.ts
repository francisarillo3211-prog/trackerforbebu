import dns from "node:dns";
import dnsPromises from "node:dns/promises";
import mongoose, { Schema, type Model } from "mongoose";

const globalForMongo = globalThis as unknown as {
  __mongooseConn?: Promise<typeof mongoose>;
};

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

export async function connectMongo(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not set.");
  }
  if (!process.env.VERCEL && uri.startsWith("mongodb+srv://")) {
    try {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      dnsPromises.setServers(["8.8.8.8", "1.1.1.1"]);
    } catch {
      // ignore if restricted
    }
  }
  if (!globalForMongo.__mongooseConn) {
    globalForMongo.__mongooseConn = mongoose
      .connect(uri, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 8000,
      })
      .catch((err) => {
        globalForMongo.__mongooseConn = undefined;
        throw err;
      });
  }
  return globalForMongo.__mongooseConn;
}

const syncBaseFields = {
  id: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  createdAt: { type: String, required: true },
  updatedAt: { type: String, required: true, index: true },
  version: { type: Number, default: 1 },
  deletedAt: { type: String, default: null },
  syncStatus: { type: String, default: "SYNCED" },
};

function makeModel(name: string, collectionName: string, extraFields: Record<string, unknown>): Model<Record<string, unknown>> {
  if (mongoose.models[name]) {
    return mongoose.models[name] as Model<Record<string, unknown>>;
  }
  const schema = new Schema(
    {
      ...syncBaseFields,
      ...extraFields,
    },
    {
      collection: collectionName,
      strict: false,
    }
  );
  schema.index({ userId: 1, id: 1 }, { unique: true });
  return mongoose.model<Record<string, unknown>>(name, schema);
}

export const MongoModels = {
  users: makeModel("BloomUser", "users", {
    email: { type: String, unique: true, sparse: true },
    name: String,
    password_hash: String,
    avatar_url: String,
    theme: String,
    dark_mode: Number,
    water_goal_ml: Number,
    sleep_goal_hours: Number,
    daily_affirmation: String,
    little_reminder: String,
    email_reminders_enabled: Number,
    reminder_time: String,
    partner_code: String,
    partner_pin: String,
    widget_token: { type: String, index: true, sparse: true },
    created_at: String,
  }),
  sessions: makeModel("BloomSession", "sessions", {
    token: { type: String, unique: true, index: true },
    expires_at: String,
  }),
  habits: makeModel("BloomHabit", "habits", {
    title: String,
    category: String,
    schedule_type: String,
    schedule_days: [Number],
    target_per_week: Number,
    color: String,
    reminder_time: String,
  }),
  habit_completions: makeModel("BloomHabitCompletion", "habit_completions", {
    habit_id: String,
    date: String,
    completed: Number,
  }),
  routines: makeModel("BloomRoutine", "routines", {
    period: String,
    title: String,
    time_label: String,
    sort_order: Number,
    is_recurring: Boolean,
  }),
  routine_completions: makeModel("BloomRoutineCompletion", "routine_completions", {
    routine_id: String,
    date: String,
    completed: Number,
  }),
  tasks: makeModel("BloomTask", "tasks", {
    title: String,
    notes: String,
    priority: String,
    category: String,
    due_date: String,
    due_time: String,
    recurring: String,
    completed: Number,
    completed_at: String,
  }),
  mood_entries: makeModel("BloomMoodEntry", "mood_entries", {
    date: String,
    mood: String,
    intensity: Number,
    notes: String,
    reflection: String,
  }),
  journal_entries: makeModel("BloomJournalEntry", "journal_entries", {
    date: String,
    title: String,
    content: String,
    gratitude: String,
    proud_of: String,
    highlights: String,
    to_improve: String,
    little_things: String,
    photos: [String],
  }),
  water_intake: makeModel("BloomWaterIntake", "water_intake", {
    date: String,
    water_ml: Number,
  }),
  sleep_records: makeModel("BloomSleepRecord", "sleep_records", {
    date: String,
    sleep_hours: Number,
    sleep_quality: Number,
  }),
  wellness_logs: makeModel("BloomWellnessLog", "wellness_logs", {
    date: String,
    water_ml: Number,
    sleep_hours: Number,
    sleep_quality: Number,
    exercise_minutes: Number,
    exercise_type: String,
    movement_steps: Number,
    meals_note: String,
    skincare_am: Boolean,
    skincare_pm: Boolean,
    self_care_items: [String],
    is_rest_day: Boolean,
  }),
  goals: makeModel("BloomGoal", "goals", {
    title: String,
    description: String,
    timeframe: String,
    deadline: String,
    progress: Number,
    milestones: Schema.Types.Mixed,
    completed: Boolean,
    completed_at: String,
  }),
  goal_milestones: makeModel("BloomGoalMilestone", "goal_milestones", {
    goal_id: String,
    title: String,
    done: Boolean,
  }),
  reminders: makeModel("BloomReminder", "reminders", {
    title: String,
    date: String,
    time: String,
    recurring: String,
  }),
  expenses: makeModel("BloomExpense", "expenses", {
    type: String,
    amount: Number,
    category: String,
    note: String,
    date: String,
  }),
  transactions: makeModel("BloomTransaction", "transactions", {
    type: String,
    amount: Number,
    category: String,
    note: String,
    date: String,
  }),
  savings_goals: makeModel("BloomSavingsGoal", "savings_goals", {
    title: String,
    target_amount: Number,
    current_amount: Number,
    deadline: String,
  }),
  budgets: makeModel("BloomBudget", "budgets", {
    category: String,
    monthly_limit: Number,
  }),
  calendar_events: makeModel("BloomCalendarEvent", "calendar_events", {
    title: String,
    date: String,
    time: String,
    type: String,
    recurring: String,
    notes: String,
  }),
  letters: makeModel("BloomLetter", "letters", {
    title: String,
    content: String,
    unlock_date: String,
  }),
  reflections: makeModel("BloomReflection", "reflections", {
    period_type: String,
    period_key: String,
    content: String,
    gratitude: String,
    wins: String,
    next_focus: String,
  }),
  open_when_notes: makeModel("BloomOpenWhenNote", "open_when_notes", {
    prompt: String,
    message: String,
    author: String,
    opened_at: String,
  }),
  push_subscriptions: makeModel("BloomPushSubscription", "push_subscriptions", {
    endpoint: String,
    keys: Schema.Types.Mixed,
  }),
  password_resets: makeModel("BloomPasswordReset", "password_resets", {
    email: { type: String, index: true },
    token_hash: String,
    code_hash: String,
    expires_at: String,
    used: { type: Boolean, default: false },
  }),
  user_settings: makeModel("BloomUserSettings", "user_settings", {
    email: String,
    name: String,
    avatar_url: String,
    theme: String,
    dark_mode: Number,
    water_goal_ml: Number,
    sleep_goal_hours: Number,
    daily_affirmation: String,
    little_reminder: String,
  }),
  sync_logs: makeModel("BloomSyncLog", "sync_logs", {
    status: String,
    message: String,
    pushedCount: Number,
    pulledCount: Number,
    timestamp: String,
  }),
};
