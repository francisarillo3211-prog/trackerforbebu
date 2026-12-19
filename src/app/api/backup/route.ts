import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

const TABLES = [
  "habits",
  "habit_logs",
  "routines",
  "routine_logs",
  "tasks",
  "moods",
  "wellness_logs",
  "goals",
  "transactions",
  "savings_goals",
  "budgets",
  "journal_entries",
  "events",
  "letters",
  "reflections",
] as const;

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const data: Record<string, unknown[]> = {};
    for (const table of TABLES) {
      data[table] = db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(user.id);
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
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

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="bloom-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    if (!body || typeof body !== "object" || !body.data) {
      return NextResponse.json({ error: "Invalid backup file format." }, { status: 400 });
    }

    const db = getDb();
    const data = body.data as Record<string, Record<string, unknown>[]>;

    // Map old IDs to new IDs so foreign keys (habit_logs -> habits, routine_logs -> routines) stay intact
    const habitIdMap = new Map<string, string>();
    const routineIdMap = new Map<string, string>();

    db.exec("BEGIN TRANSACTION");
    try {
      for (const table of TABLES) {
        db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(user.id);
      }

      if (Array.isArray(data.habits)) {
        const stmt = db.prepare(
          `INSERT INTO habits (id, user_id, title, category, schedule_type, schedule_days, target_per_week, color, reminder_time, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.habits) {
          const newId = uid();
          habitIdMap.set(String(r.id), newId);
          stmt.run(
            newId,
            user.id,
            String(r.title || ""),
            String(r.category || "Wellness"),
            String(r.schedule_type || "daily"),
            String(r.schedule_days || "[0,1,2,3,4,5,6]"),
            Number(r.target_per_week || 7),
            String(r.color || "rose"),
            String(r.reminder_time || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.habit_logs)) {
        const stmt = db.prepare(
          "INSERT OR IGNORE INTO habit_logs (id, user_id, habit_id, date, completed) VALUES (?, ?, ?, ?, ?)"
        );
        for (const r of data.habit_logs) {
          const mappedHabit = habitIdMap.get(String(r.habit_id));
          if (mappedHabit) {
            stmt.run(uid(), user.id, mappedHabit, String(r.date), Number(r.completed ?? 1));
          }
        }
      }

      if (Array.isArray(data.routines)) {
        const stmt = db.prepare(
          `INSERT INTO routines (id, user_id, period, title, time_label, sort_order, is_recurring, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.routines) {
          const newId = uid();
          routineIdMap.set(String(r.id), newId);
          stmt.run(
            newId,
            user.id,
            String(r.period || "morning"),
            String(r.title || ""),
            String(r.time_label || "08:00"),
            Number(r.sort_order || 0),
            Number(r.is_recurring ?? 1),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.routine_logs)) {
        const stmt = db.prepare(
          "INSERT OR IGNORE INTO routine_logs (id, user_id, routine_id, date, completed) VALUES (?, ?, ?, ?, ?)"
        );
        for (const r of data.routine_logs) {
          const mapped = routineIdMap.get(String(r.routine_id));
          if (mapped) {
            stmt.run(uid(), user.id, mapped, String(r.date), Number(r.completed ?? 1));
          }
        }
      }

      if (Array.isArray(data.tasks)) {
        const stmt = db.prepare(
          `INSERT INTO tasks (id, user_id, title, notes, priority, category, due_date, due_time, recurring, completed, completed_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.tasks) {
          stmt.run(
            uid(),
            user.id,
            String(r.title || ""),
            String(r.notes || ""),
            String(r.priority || "medium"),
            String(r.category || "Personal"),
            String(r.due_date || ""),
            String(r.due_time || ""),
            String(r.recurring || "none"),
            Number(r.completed || 0),
            String(r.completed_at || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.moods)) {
        const stmt = db.prepare(
          "INSERT OR IGNORE INTO moods (id, user_id, date, mood, intensity, notes, reflection, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.moods) {
          stmt.run(
            uid(),
            user.id,
            String(r.date),
            String(r.mood || "Calm"),
            Number(r.intensity || 3),
            String(r.notes || ""),
            String(r.reflection || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.wellness_logs)) {
        const stmt = db.prepare(
          `INSERT OR IGNORE INTO wellness_logs (id, user_id, date, water_ml, sleep_hours, sleep_quality, exercise_minutes, exercise_type, movement_steps, meals_note, skincare_am, skincare_pm, self_care_items, is_rest_day)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.wellness_logs) {
          stmt.run(
            uid(),
            user.id,
            String(r.date),
            Number(r.water_ml || 0),
            Number(r.sleep_hours || 0),
            Number(r.sleep_quality || 3),
            Number(r.exercise_minutes || 0),
            String(r.exercise_type || ""),
            Number(r.movement_steps || 0),
            String(r.meals_note || ""),
            Number(r.skincare_am || 0),
            Number(r.skincare_pm || 0),
            String(r.self_care_items || "[]"),
            Number(r.is_rest_day || 0)
          );
        }
      }

      if (Array.isArray(data.goals)) {
        const stmt = db.prepare(
          `INSERT INTO goals (id, user_id, title, description, timeframe, deadline, progress, milestones, completed, completed_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.goals) {
          stmt.run(
            uid(),
            user.id,
            String(r.title || ""),
            String(r.description || ""),
            String(r.timeframe || "monthly"),
            String(r.deadline || ""),
            Number(r.progress || 0),
            String(r.milestones || "[]"),
            Number(r.completed || 0),
            String(r.completed_at || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.transactions)) {
        const stmt = db.prepare(
          "INSERT INTO transactions (id, user_id, type, amount, category, note, date, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.transactions) {
          stmt.run(
            uid(),
            user.id,
            String(r.type || "expense"),
            Number(r.amount || 0),
            String(r.category || "Other"),
            String(r.note || ""),
            String(r.date),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.savings_goals)) {
        const stmt = db.prepare(
          "INSERT INTO savings_goals (id, user_id, title, target_amount, current_amount, deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.savings_goals) {
          stmt.run(
            uid(),
            user.id,
            String(r.title || ""),
            Number(r.target_amount || 0),
            Number(r.current_amount || 0),
            String(r.deadline || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.budgets)) {
        const stmt = db.prepare(
          "INSERT OR IGNORE INTO budgets (id, user_id, category, monthly_limit) VALUES (?, ?, ?, ?)"
        );
        for (const r of data.budgets) {
          stmt.run(uid(), user.id, String(r.category || "Other"), Number(r.monthly_limit || 0));
        }
      }

      if (Array.isArray(data.journal_entries)) {
        const stmt = db.prepare(
          `INSERT INTO journal_entries (id, user_id, date, title, content, gratitude, proud_of, highlights, to_improve, little_things, photos, updated_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of data.journal_entries) {
          stmt.run(
            uid(),
            user.id,
            String(r.date),
            String(r.title || ""),
            String(r.content || ""),
            String(r.gratitude || ""),
            String(r.proud_of || ""),
            String(r.highlights || ""),
            String(r.to_improve || ""),
            String(r.little_things || ""),
            String(r.photos || "[]"),
            String(r.updated_at || new Date().toISOString()),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.events)) {
        const stmt = db.prepare(
          "INSERT INTO events (id, user_id, title, date, time, type, recurring, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.events) {
          stmt.run(
            uid(),
            user.id,
            String(r.title || ""),
            String(r.date),
            String(r.time || ""),
            String(r.type || "event"),
            String(r.recurring || "none"),
            String(r.notes || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.letters)) {
        const stmt = db.prepare(
          "INSERT INTO letters (id, user_id, title, content, unlock_date, created_at) VALUES (?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.letters) {
          stmt.run(
            uid(),
            user.id,
            String(r.title || ""),
            String(r.content || ""),
            String(r.unlock_date || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      if (Array.isArray(data.reflections)) {
        const stmt = db.prepare(
          "INSERT OR IGNORE INTO reflections (id, user_id, period_type, period_key, content, gratitude, wins, next_focus, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        for (const r of data.reflections) {
          stmt.run(
            uid(),
            user.id,
            String(r.period_type || "weekly"),
            String(r.period_key || ""),
            String(r.content || ""),
            String(r.gratitude || ""),
            String(r.wins || ""),
            String(r.next_focus || ""),
            String(r.created_at || new Date().toISOString())
          );
        }
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return NextResponse.json({ ok: true });
  });
}
