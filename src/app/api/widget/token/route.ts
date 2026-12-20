import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

// Get current user's widget token (if generated)
export async function GET() {
  return withAuth(async (user) => {
    if (isMongoConfigured()) {
      await connectMongo();
      const doc = (await MongoModels.users.findOne({ id: user.id }).lean()) as
        | { widget_token?: string }
        | null;
      return NextResponse.json({ token: doc?.widget_token || "" });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT token FROM widget_tokens WHERE user_id = ?")
      .get(user.id) as { token: string } | undefined;
    return NextResponse.json({ token: row?.token || "" });
  });
}

// Generate or regenerate the user's personal iPhone widget token
export async function POST() {
  return withAuth(async (user) => {
    const token = crypto.randomBytes(24).toString("hex");
    const now = new Date().toISOString();

    if (isMongoConfigured()) {
      await connectMongo();
      await MongoModels.users.updateOne(
        { id: user.id },
        { $set: { widget_token: token, updatedAt: now } }
      );
      return NextResponse.json({ ok: true, token });
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO widget_tokens (token, user_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET token = excluded.token, created_at = excluded.created_at`
    ).run(token, user.id, now);

    return NextResponse.json({ ok: true, token });
  });
}

// Revoke the user's widget token
export async function DELETE() {
  return withAuth(async (user) => {
    const now = new Date().toISOString();

    if (isMongoConfigured()) {
      await connectMongo();
      await MongoModels.users.updateOne(
        { id: user.id },
        { $set: { widget_token: "", updatedAt: now } }
      );
      return NextResponse.json({ ok: true });
    }

    const db = getDb();
    db.prepare("DELETE FROM widget_tokens WHERE user_id = ?").run(user.id);
    return NextResponse.json({ ok: true });
  });
}
