import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  return NextResponse.json({ user });
}

export async function PATCH(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();

    const name = body.name !== undefined ? String(body.name).trim() : user.name;
    const avatar_url = body.avatar_url !== undefined ? String(body.avatar_url) : user.avatar_url;
    const theme = ["rose", "lavender", "sage", "peach"].includes(body.theme)
      ? body.theme
      : user.theme;
    const dark_mode = body.dark_mode !== undefined ? (body.dark_mode ? 1 : 0) : user.dark_mode;
    const water_goal_ml =
      body.water_goal_ml !== undefined ? Math.max(500, Number(body.water_goal_ml) || 2000) : user.water_goal_ml;
    const sleep_goal_hours =
      body.sleep_goal_hours !== undefined ? Math.max(4, Math.min(14, Number(body.sleep_goal_hours) || 8)) : user.sleep_goal_hours;
    const daily_affirmation =
      body.daily_affirmation !== undefined ? String(body.daily_affirmation) : user.daily_affirmation;
    const little_reminder =
      body.little_reminder !== undefined ? String(body.little_reminder) : user.little_reminder;
    const email_reminders_enabled =
      body.email_reminders_enabled !== undefined
        ? body.email_reminders_enabled
          ? 1
          : 0
        : user.email_reminders_enabled;
    const reminder_time =
      body.reminder_time !== undefined ? String(body.reminder_time) : user.reminder_time;

    if (isMongoConfigured()) {
      await connectMongo();
      await MongoModels.users.updateOne(
        { id: user.id },
        {
          $set: {
            name: name || user.name,
            avatar_url,
            theme,
            dark_mode,
            water_goal_ml,
            sleep_goal_hours,
            daily_affirmation,
            little_reminder,
            email_reminders_enabled,
            reminder_time,
            updatedAt: new Date().toISOString(),
          },
        }
      );
      return NextResponse.json({
        user: {
          ...user,
          name: name || user.name,
          avatar_url,
          theme,
          dark_mode,
          water_goal_ml,
          sleep_goal_hours,
          daily_affirmation,
          little_reminder,
          email_reminders_enabled,
          reminder_time,
        },
      });
    }

    const db = getDb();
    db.prepare(
      `UPDATE users SET
        name = ?, avatar_url = ?, theme = ?, dark_mode = ?,
        water_goal_ml = ?, sleep_goal_hours = ?,
        daily_affirmation = ?, little_reminder = ?
       WHERE id = ?`
    ).run(
      name || user.name,
      avatar_url,
      theme,
      dark_mode,
      water_goal_ml,
      sleep_goal_hours,
      daily_affirmation,
      little_reminder,
      user.id
    );

    const updated = db
      .prepare(
        `SELECT id, email, name, avatar_url, theme, dark_mode,
                water_goal_ml, sleep_goal_hours, daily_affirmation,
                little_reminder, created_at
         FROM users WHERE id = ?`
      )
      .get(user.id);

    return NextResponse.json({ user: updated });
  });
}
