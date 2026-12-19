import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { connectMongo, isMongoConfigured, MongoModels } from "./mongo";

export const SESSION_COOKIE = "bloom_session";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url: string;
  theme: "rose" | "lavender" | "sage" | "peach";
  dark_mode: number;
  water_goal_ml: number;
  sleep_goal_hours: number;
  daily_affirmation: string;
  little_reminder: string;
  email_reminders_enabled: number;
  reminder_time: string;
  created_at: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const hashBuf = Buffer.from(hash, "hex");
  if (derived.length !== hashBuf.length) return false;
  return crypto.timingSafeEqual(derived, hashBuf);
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: string }> {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  if (isMongoConfigured()) {
    await connectMongo();
    const now = new Date().toISOString();
    await MongoModels.sessions.create({
      id: token,
      userId,
      token,
      expires_at: expiresAt,
      createdAt: now,
      updatedAt: now,
      version: 1,
      deletedAt: null,
      syncStatus: "SYNCED",
    });
    return { token, expiresAt };
  }

  const db = getDb();
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").run(
    token,
    userId,
    expiresAt
  );
  return { token, expiresAt };
}

export async function deleteSession(token: string): Promise<void> {
  if (isMongoConfigured()) {
    await connectMongo();
    await MongoModels.sessions.deleteOne({ token });
    return;
  }
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  if (isMongoConfigured()) {
    await connectMongo();
    const sess = (await MongoModels.sessions.findOne({ token }).lean()) as
      | { userId: string; expires_at: string }
      | null;
    if (!sess) return null;
    if (new Date(sess.expires_at).getTime() < Date.now()) {
      await deleteSession(token);
      return null;
    }
    const u = (await MongoModels.users.findOne({ id: sess.userId }).lean()) as
      | (UserProfile & { _id?: unknown; __v?: unknown; password_hash?: unknown })
      | null;
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      avatar_url: u.avatar_url || "",
      theme: (u.theme as UserProfile["theme"]) || "rose",
      dark_mode: Number(u.dark_mode || 0),
      water_goal_ml: Number(u.water_goal_ml || 2000),
      sleep_goal_hours: Number(u.sleep_goal_hours || 8),
      daily_affirmation:
        u.daily_affirmation ||
        "I am growing at my own gentle pace, and today is full of quiet possibilities.",
      little_reminder:
        u.little_reminder || "Drink a glass of water, unclench your jaw, and take one soft breath.",
      email_reminders_enabled: Number(u.email_reminders_enabled || 0),
      reminder_time: u.reminder_time || "08:30",
      created_at: u.created_at || "",
    };
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.avatar_url, u.theme, u.dark_mode,
              u.water_goal_ml, u.sleep_goal_hours, u.daily_affirmation,
              u.little_reminder, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (UserProfile & { expires_at: string }) | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await deleteSession(token);
    return null;
  }

  const { expires_at: _expires, ...user } = row;
  void _expires;
  return user;
}

export async function requireUser(): Promise<UserProfile> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}
