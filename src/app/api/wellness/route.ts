import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    const db = getDb();
    const date = req.nextUrl.searchParams.get("date") || todayISO();

    const log = db
      .prepare("SELECT * FROM wellness_logs WHERE user_id = ? AND date = ?")
      .get(user.id, date) as Record<string, unknown> | undefined;

    const history = db
      .prepare("SELECT * FROM wellness_logs WHERE user_id = ? ORDER BY date DESC LIMIT 30")
      .all(user.id) as Record<string, unknown>[];

    const normalizedLog = log
      ? {
          ...log,
          self_care_items: JSON.parse(String(log.self_care_items || "[]")),
          skincare_am: Boolean(log.skincare_am),
          skincare_pm: Boolean(log.skincare_pm),
          is_rest_day: Boolean(log.is_rest_day),
        }
      : {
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

    return NextResponse.json({
      log: normalizedLog,
      history: history.map((h) => ({
        ...h,
        self_care_items: JSON.parse(String(h.self_care_items || "[]")),
        skincare_am: Boolean(h.skincare_am),
        skincare_pm: Boolean(h.skincare_pm),
        is_rest_day: Boolean(h.is_rest_day),
      })),
    });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const date = String(body.date || todayISO());
    const db = getDb();

    const existing = db
      .prepare("SELECT * FROM wellness_logs WHERE user_id = ? AND date = ?")
      .get(user.id, date) as Record<string, unknown> | undefined;

    const water_ml =
      body.water_ml !== undefined
        ? Math.max(0, Number(body.water_ml) || 0)
        : Number(existing?.water_ml || 0);
    const sleep_hours =
      body.sleep_hours !== undefined
        ? Math.max(0, Math.min(24, Number(body.sleep_hours) || 0))
        : Number(existing?.sleep_hours || 0);
    const sleep_quality =
      body.sleep_quality !== undefined
        ? Math.max(1, Math.min(5, Number(body.sleep_quality) || 3))
        : Number(existing?.sleep_quality || 3);
    const exercise_minutes =
      body.exercise_minutes !== undefined
        ? Math.max(0, Number(body.exercise_minutes) || 0)
        : Number(existing?.exercise_minutes || 0);
    const exercise_type =
      body.exercise_type !== undefined
        ? String(body.exercise_type)
        : String(existing?.exercise_type || "");
    const movement_steps =
      body.movement_steps !== undefined
        ? Math.max(0, Number(body.movement_steps) || 0)
        : Number(existing?.movement_steps || 0);
    const meals_note =
      body.meals_note !== undefined ? String(body.meals_note) : String(existing?.meals_note || "");
    const skincare_am =
      body.skincare_am !== undefined ? (body.skincare_am ? 1 : 0) : Number(existing?.skincare_am || 0);
    const skincare_pm =
      body.skincare_pm !== undefined ? (body.skincare_pm ? 1 : 0) : Number(existing?.skincare_pm || 0);
    const self_care_items = Array.isArray(body.self_care_items)
      ? JSON.stringify(body.self_care_items)
      : String(existing?.self_care_items || "[]");
    const is_rest_day =
      body.is_rest_day !== undefined ? (body.is_rest_day ? 1 : 0) : Number(existing?.is_rest_day || 0);

    if (existing) {
      db.prepare(
        `UPDATE wellness_logs SET
          water_ml = ?, sleep_hours = ?, sleep_quality = ?, exercise_minutes = ?,
          exercise_type = ?, movement_steps = ?, meals_note = ?, skincare_am = ?,
          skincare_pm = ?, self_care_items = ?, is_rest_day = ?
         WHERE id = ?`
      ).run(
        water_ml,
        sleep_hours,
        sleep_quality,
        exercise_minutes,
        exercise_type,
        movement_steps,
        meals_note,
        skincare_am,
        skincare_pm,
        self_care_items,
        is_rest_day,
        String(existing.id)
      );
    } else {
      db.prepare(
        `INSERT INTO wellness_logs (
          id, user_id, date, water_ml, sleep_hours, sleep_quality, exercise_minutes,
          exercise_type, movement_steps, meals_note, skincare_am, skincare_pm, self_care_items, is_rest_day
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        uid(),
        user.id,
        date,
        water_ml,
        sleep_hours,
        sleep_quality,
        exercise_minutes,
        exercise_type,
        movement_steps,
        meals_note,
        skincare_am,
        skincare_pm,
        self_care_items,
        is_rest_day
      );
    }

    return NextResponse.json({ ok: true });
  });
}
