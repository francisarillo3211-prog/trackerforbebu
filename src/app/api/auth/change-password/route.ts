import { NextRequest, NextResponse } from "next/server";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: "Current password and new password are required." },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    if (isMongoConfigured()) {
      await connectMongo();
      const doc = (await MongoModels.users.findOne({ id: user.id }).lean()) as
        | { password_hash?: string }
        | null;
      if (!doc?.password_hash || !verifyPassword(currentPassword, doc.password_hash)) {
        return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
      }
      await MongoModels.users.updateOne(
        { id: user.id },
        { $set: { password_hash: hashPassword(newPassword), updatedAt: now } }
      );
      return NextResponse.json({ ok: true });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT password_hash FROM users WHERE id = ?")
      .get(user.id) as { password_hash: string } | undefined;
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      hashPassword(newPassword),
      user.id
    );
    return NextResponse.json({ ok: true });
  });
}
