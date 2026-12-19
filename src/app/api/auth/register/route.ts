import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { uid } from "@/lib/api-utils";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

const STARTER_HABITS = [
  { title: "Drink enough water", category: "Wellness", color: "sage" },
  { title: "Skincare routine", category: "Self-care", color: "rose" },
  { title: "Read a book", category: "Growth", color: "lavender" },
  { title: "Journal", category: "Mindfulness", color: "peach" },
];

const STARTER_ROUTINES = [
  { period: "morning", title: "Warm water & stretch", time_label: "07:30", sort_order: 0 },
  { period: "morning", title: "AM Skincare & SPF", time_label: "08:00", sort_order: 1 },
  { period: "afternoon", title: "Mindful lunch break", time_label: "12:30", sort_order: 0 },
  { period: "evening", title: "PM Skincare & herbal tea", time_label: "20:30", sort_order: 0 },
  { period: "night", title: "Gratitude & lights out", time_label: "22:30", sort_order: 0 },
];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const includeStarter = Boolean(body.includeStarter);

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (!name || name.length < 1) {
      return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });
    }

    if (process.env.VERCEL && !isMongoConfigured()) {
      return NextResponse.json(
        { error: "MONGODB_URI is not set in Vercel Environment Variables." },
        { status: 500 }
      );
    }

    const userId = uid();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    if (isMongoConfigured()) {
      await connectMongo();
      const existing = await MongoModels.users.findOne({ email }).lean();
      if (existing) {
        return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
      }

      await MongoModels.users.create({
        id: userId,
        userId,
        email,
        name,
        password_hash: passwordHash,
        avatar_url: "",
        theme: "rose",
        dark_mode: 0,
        water_goal_ml: 2000,
        sleep_goal_hours: 8,
        daily_affirmation:
          "I am growing at my own gentle pace, and today is full of quiet possibilities.",
        little_reminder:
          "Drink a glass of water, unclench your jaw, and take one soft breath.",
        created_at: now,
        createdAt: now,
        updatedAt: now,
        version: 1,
        deletedAt: null,
        syncStatus: "SYNCED",
      });

      if (includeStarter) {
        await MongoModels.habits.insertMany(
          STARTER_HABITS.map((h) => ({
            id: uid(),
            userId,
            createdAt: now,
            updatedAt: now,
            version: 1,
            deletedAt: null,
            syncStatus: "SYNCED",
            title: h.title,
            category: h.category,
            schedule_type: "daily",
            schedule_days: [0, 1, 2, 3, 4, 5, 6],
            target_per_week: 7,
            color: h.color,
            reminder_time: "",
          }))
        );
        await MongoModels.routines.insertMany(
          STARTER_ROUTINES.map((r) => ({
            id: uid(),
            userId,
            createdAt: now,
            updatedAt: now,
            version: 1,
            deletedAt: null,
            syncStatus: "SYNCED",
            period: r.period,
            title: r.title,
            time_label: r.time_label,
            sort_order: r.sort_order,
            is_recurring: true,
          }))
        );
      }
    } else {
      const db = getDb();
      const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
      if (existing) {
        return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
      }

      db.prepare(
        `INSERT INTO users (id, email, name, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(userId, email, name, passwordHash, now);

      if (includeStarter) {
        const insertHabit = db.prepare(
          `INSERT INTO habits (id, user_id, title, category, schedule_type, schedule_days, target_per_week, color, created_at)
           VALUES (?, ?, ?, ?, 'daily', '[0,1,2,3,4,5,6]', 7, ?, ?)`
        );
        const insertSync = db.prepare(
          `INSERT INTO sync_store (collection, id, user_id, updated_at, version, deleted_at, payload)
           VALUES (?, ?, ?, ?, 1, NULL, ?)`
        );
        for (const h of STARTER_HABITS) {
          const hid = uid();
          insertHabit.run(hid, userId, h.title, h.category, h.color, now);
          insertSync.run(
            "habits",
            hid,
            userId,
            now,
            JSON.stringify({
              id: hid,
              userId,
              createdAt: now,
              updatedAt: now,
              version: 1,
              deletedAt: null,
              syncStatus: "SYNCED",
              title: h.title,
              category: h.category,
              schedule_type: "daily",
              schedule_days: [0, 1, 2, 3, 4, 5, 6],
              target_per_week: 7,
              color: h.color,
              reminder_time: "",
            })
          );
        }

        const insertRoutine = db.prepare(
          `INSERT INTO routines (id, user_id, period, title, time_label, sort_order, is_recurring, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        );
        for (const r of STARTER_ROUTINES) {
          const rid = uid();
          insertRoutine.run(rid, userId, r.period, r.title, r.time_label, r.sort_order, now);
          insertSync.run(
            "routines",
            rid,
            userId,
            now,
            JSON.stringify({
              id: rid,
              userId,
              createdAt: now,
              updatedAt: now,
              version: 1,
              deletedAt: null,
              syncStatus: "SYNCED",
              period: r.period,
              title: r.title,
              time_label: r.time_label,
              sort_order: r.sort_order,
              is_recurring: true,
            })
          );
        }
      }
    }

    const { token, expiresAt } = await createSession(userId);
    const res = NextResponse.json({ ok: true, userId });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(expiresAt),
    });
    return res;
  } catch (err) {
    console.error("Register error:", err);
    const detail = err instanceof Error ? err.message : "Could not create account.";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}
