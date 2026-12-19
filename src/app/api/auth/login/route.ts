import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createSession, SESSION_COOKIE, verifyPassword } from "@/lib/auth";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }

    let user: { id: string; password_hash: string } | undefined;

    if (isMongoConfigured()) {
      await connectMongo();
      const doc = (await MongoModels.users.findOne({ email }).lean()) as
        | { id: string; password_hash: string }
        | null;
      if (doc) user = { id: doc.id, password_hash: doc.password_hash };
    } else {
      const db = getDb();
      user = db
        .prepare("SELECT id, password_hash FROM users WHERE email = ?")
        .get(email) as { id: string; password_hash: string } | undefined;
    }

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const { token, expiresAt } = await createSession(user.id);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(expiresAt),
    });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    const detail = err instanceof Error ? err.message : "Could not sign in.";
    return NextResponse.json({ error: detail }, { status: 500 });
  }
}
