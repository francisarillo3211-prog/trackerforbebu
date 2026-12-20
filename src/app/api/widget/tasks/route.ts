import { NextRequest, NextResponse } from "next/server";
import { todayISO } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

interface RawTask {
  id: string;
  title?: string;
  notes?: string;
  priority?: "low" | "medium" | "high";
  category?: string;
  due_date?: string;
  due_time?: string;
  recurring?: "none" | "daily" | "weekly" | "monthly";
  completed?: number;
  completed_at?: string;
  createdAt?: string;
  created_at?: string;
  deletedAt?: string | null;
}

interface RawHabit {
  id: string;
  deletedAt?: string | null;
}

interface RawHabitCompletion {
  habit_id?: string;
  date?: string;
  completed?: number;
  deletedAt?: string | null;
}

interface RawRoutine {
  id: string;
  deletedAt?: string | null;
}

interface RawRoutineCompletion {
  routine_id?: string;
  date?: string;
  completed?: number;
  deletedAt?: string | null;
}

interface WidgetUser {
  id: string;
  name: string;
  theme: "rose" | "lavender" | "sage" | "peach";
  dark_mode: number;
}

const PRIORITY_RANK: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function isValidIsoDate(val: string | null): val is string {
  return Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(val));
}

function getTokenFromRequest(req: NextRequest): string {
  const queryToken = req.nextUrl.searchParams.get("token")?.trim();
  if (queryToken) return queryToken;
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  return "";
}

export async function GET(req: NextRequest) {
  const token = getTokenFromRequest(req);
  if (!token) {
    return NextResponse.json(
      { error: "Missing widget token." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const dateParam = req.nextUrl.searchParams.get("date");
  const today = isValidIsoDate(dateParam) ? dateParam : todayISO();

  try {

    let user: WidgetUser | null = null;
    let tasks: RawTask[] = [];
    let habits: RawHabit[] = [];
    let habitCompletions: RawHabitCompletion[] = [];
    let routines: RawRoutine[] = [];
    let routineCompletions: RawRoutineCompletion[] = [];

    if (isMongoConfigured()) {
      await connectMongo();
      const u = (await MongoModels.users
        .findOne({ widget_token: token })
        .lean()) as
        | { id: string; name?: string; theme?: string; dark_mode?: number }
        | null;

      if (!u) {
        return NextResponse.json(
          { error: "Invalid widget token." },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }

      user = {
        id: u.id,
        name: u.name || "Bloom",
        theme: (u.theme as WidgetUser["theme"]) || "rose",
        dark_mode: Number(u.dark_mode || 0),
      };

      const [tDocs, hDocs, hcDocs, rDocs, rcDocs] = await Promise.all([
        MongoModels.tasks.find({ userId: u.id, deletedAt: null }).lean(),
        MongoModels.habits.find({ userId: u.id, deletedAt: null }).lean(),
        MongoModels.habit_completions
          .find({ userId: u.id, date: today, completed: 1, deletedAt: null })
          .lean(),
        MongoModels.routines.find({ userId: u.id, deletedAt: null }).lean(),
        MongoModels.routine_completions
          .find({ userId: u.id, date: today, completed: 1, deletedAt: null })
          .lean(),
      ]);

      tasks = tDocs as unknown as RawTask[];
      habits = hDocs as unknown as RawHabit[];
      habitCompletions = hcDocs as unknown as RawHabitCompletion[];
      routines = rDocs as unknown as RawRoutine[];
      routineCompletions = rcDocs as unknown as RawRoutineCompletion[];
    } else {
      const db = getDb();
      const row = db
        .prepare(
          `SELECT u.id, u.name, u.theme, u.dark_mode
           FROM widget_tokens wt
           JOIN users u ON u.id = wt.user_id
           WHERE wt.token = ?`
        )
        .get(token) as
        | { id: string; name?: string; theme?: string; dark_mode?: number }
        | undefined;

      if (!row) {
        return NextResponse.json(
          { error: "Invalid widget token." },
          { status: 401, headers: { "Cache-Control": "no-store" } }
        );
      }

      user = {
        id: row.id,
        name: row.name || "Bloom",
        theme: (row.theme as WidgetUser["theme"]) || "rose",
        dark_mode: Number(row.dark_mode || 0),
      };

      const readSyncCol = <T extends { deletedAt?: string | null }>(col: string): T[] => {
        const rows = db
          .prepare("SELECT payload FROM sync_store WHERE user_id = ? AND collection = ?")
          .all(row.id, col) as { payload: string }[];
        return rows
          .map((r) => JSON.parse(r.payload) as T)
          .filter((item) => !item.deletedAt);
      };

      tasks = readSyncCol<RawTask>("tasks");
      habits = readSyncCol<RawHabit>("habits");
      habitCompletions = readSyncCol<RawHabitCompletion>("habit_completions").filter(
        (c) => c.date === today && c.completed === 1
      );
      routines = readSyncCol<RawRoutine>("routines");
      routineCompletions = readSyncCol<RawRoutineCompletion>("routine_completions").filter(
        (c) => c.date === today && c.completed === 1
      );
    }

    // Normalize and filter tasks
    const activeTasks = tasks.filter((t) => Number(t.completed || 0) === 0);
    const dueTodayTasks = tasks.filter(
      (t) => t.due_date === today || t.recurring === "daily"
    );
    const doneTodayTasks = dueTodayTasks.filter((t) => Number(t.completed || 0) === 1);
    const overdueTasks = activeTasks.filter(
      (t) => Boolean(t.due_date) && (t.due_date as string) < today
    );
    const completedTodayCount = tasks.filter(
      (t) => Number(t.completed || 0) === 1 && String(t.completed_at || "").startsWith(today)
    ).length;

    const doneHabitIds = new Set(habitCompletions.map((c) => c.habit_id));
    const doneHabitCount = habits.filter((h) => doneHabitIds.has(h.id)).length;
    const doneRoutineIds = new Set(routineCompletions.map((c) => c.routine_id));
    const doneRoutineCount = routines.filter((r) => doneRoutineIds.has(r.id)).length;

    const denom = habits.length + routines.length + dueTodayTasks.length;
    const num = doneHabitCount + doneRoutineCount + doneTodayTasks.length;
    const dailyProgressPct = denom > 0 ? Math.round((num / denom) * 100) : 0;

    // Build widget task list: prioritize overdue + due today + daily recurring, then fill with upcoming active tasks
    const primaryTasks: RawTask[] = [];
    for (const t of tasks) {
      const isCompleted = Number(t.completed || 0) === 1;
      const isDueToday = t.due_date === today;
      const isDaily = t.recurring === "daily";
      const isOverdue = !isCompleted && Boolean(t.due_date) && (t.due_date as string) < today;
      const completedToday = isCompleted && String(t.completed_at || "").startsWith(today);

      if (isDueToday || isDaily || isOverdue || completedToday) {
        primaryTasks.push(t);
      }
    }

    // If the user has no tasks specifically dated today, surface their active tasks so the widget is still useful
    const displaySource =
      primaryTasks.length > 0
        ? primaryTasks
        : activeTasks.slice(0, 12);

    const sortedTasks = [...displaySource]
      .sort((a, b) => {
        const aDone = Number(a.completed || 0);
        const bDone = Number(b.completed || 0);
        if (aDone !== bDone) return aDone - bDone;

        const aOverdue = !aDone && Boolean(a.due_date) && (a.due_date as string) < today ? 0 : 1;
        const bOverdue = !bDone && Boolean(b.due_date) && (b.due_date as string) < today ? 0 : 1;
        if (aOverdue !== bOverdue) return aOverdue - bOverdue;

        const aPrio = PRIORITY_RANK[a.priority || "medium"] ?? 1;
        const bPrio = PRIORITY_RANK[b.priority || "medium"] ?? 1;
        if (aPrio !== bPrio) return aPrio - bPrio;

        const aTime = a.due_time || "99:99";
        const bTime = b.due_time || "99:99";
        if (aTime !== bTime) return aTime.localeCompare(bTime);

        return (b.createdAt || b.created_at || "").localeCompare(
          a.createdAt || a.created_at || ""
        );
      })
      .slice(0, 12)
      .map((t) => {
        const completed = Number(t.completed || 0) === 1;
        const dueDate = t.due_date || "";
        return {
          id: t.id,
          title: t.title || "Untitled task",
          priority: t.priority || "medium",
          category: t.category || "Personal",
          dueDate,
          dueTime: t.due_time || "",
          recurring: t.recurring || "none",
          completed,
          isOverdue: !completed && Boolean(dueDate) && dueDate < today,
          isToday: dueDate === today || t.recurring === "daily",
        };
      });

    return NextResponse.json(
      {
        today,
        updatedAt: new Date().toISOString(),
        userName: user.name,
        theme: user.theme,
        darkMode: Boolean(user.dark_mode),
        dailyProgressPct,
        summary: {
          todayTotal: dueTodayTasks.length,
          todayDone: doneTodayTasks.length,
          todayRemaining: Math.max(0, dueTodayTasks.length - doneTodayTasks.length),
          overdueCount: overdueTasks.length,
          activeTotal: activeTasks.length,
          completedTodayCount,
          habitsDone: doneHabitCount,
          habitsTotal: habits.length,
          routinesDone: doneRoutineCount,
          routinesTotal: routines.length,
        },
        tasks: sortedTasks,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Widget tasks API error:", err);
    return NextResponse.json(
      { error: "Could not load widget tasks." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
