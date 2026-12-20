import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createSession, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

function sha256(val: string): string {
  return crypto.createHash("sha256").update(val).digest("hex");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const code = String(body.code || "").trim();
    const newPassword = String(body.newPassword || "");

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: "Please enter the 6-digit reset code." }, { status: 400 });
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const codeHash = sha256(code);
    const nowIso = new Date().toISOString();
    let userId: string | null = null;

    if (isMongoConfigured()) {
      await connectMongo();
      const resetDoc = (await MongoModels.password_resets
        .findOne({ email, code_hash: codeHash, used: false })
        .sort({ createdAt: -1 })
        .lean()) as { id: string; userId: string; expires_at: string } | null;

      if (!resetDoc || new Date(resetDoc.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: "Invalid or expired reset code." }, { status: 400 });
      }

      userId = resetDoc.userId;
      await MongoModels.password_resets.updateOne({ id: resetDoc.id }, { $set: { used: true } });
      await MongoModels.users.updateOne(
        { id: userId },
        { $set: { password_hash: hashPassword(newPassword), updatedAt: nowIso } }
      );
      await MongoModels.sessions.deleteMany({ userId });
    } else {
      const db = getDb();
      const resetRow = db
        .prepare(
          `SELECT id, user_id, expires_at FROM password_resets
           WHERE email = ? AND code_hash = ? AND used = 0
           ORDER BY expires_at DESC LIMIT 1`
        )
        .get(email, codeHash) as { id: string; user_id: string; expires_at: string } | undefined;

      if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
        return NextResponse.json({ error: "Invalid or expired reset code." }, { status: 400 });
      }

      userId = resetRow.user_id;
      db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").run(resetRow.id);
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        hashPassword(newPassword),
        userId
      );
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    }

    const { token, expiresAt } = await createSession(userId);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(expiresAt),
    });
    return res;
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json({ error: "Could not reset password." }, { status: 500 });
  }
}
