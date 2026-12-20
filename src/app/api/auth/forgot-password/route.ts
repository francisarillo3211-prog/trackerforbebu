import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { uid } from "@/lib/api-utils";
import { connectMongo, isMongoConfigured, MongoModels } from "@/lib/mongo";

function sha256(val: string): string {
  return crypto.createHash("sha256").update(val).digest("hex");
}

async function sendResetEmail(to: string, name: string, code: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const from = process.env.RESEND_FROM_EMAIL || "Bloom <onboarding@resend.dev>";
  const html = `
    <div style="background:#FAF6F3;padding:28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#2D2426;">
      <div style="max-width:440px;margin:0 auto;background:#FFFFFF;border:1px solid #EDE2DC;border-radius:20px;padding:24px;">
        <p style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#D48C98;margin:0;">Bloom Password Reset</p>
        <h1 style="font-size:22px;margin:8px 0 12px;font-weight:600;">Hi ${name},</h1>
        <p style="font-size:14px;line-height:1.5;margin:0 0 16px;">
          Use this 6-digit code to reset your Bloom password. It expires in 15 minutes.
        </p>
        <div style="background:#F8E8EB;border-radius:14px;padding:16px;text-align:center;margin-bottom:16px;">
          <span style="font-size:28px;font-weight:700;letter-spacing:6px;color:#2D2426;">${code}</span>
        </div>
        <p style="font-size:12px;color:#7C6E71;margin:0;">
          If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your Bloom password reset code",
      html,
    }),
  });

  return res.ok;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = sha256(code);
    const tokenHash = sha256(crypto.randomBytes(24).toString("hex"));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const now = new Date().toISOString();

    let foundUser: { id: string; name: string } | null = null;

    if (isMongoConfigured()) {
      await connectMongo();
      const doc = (await MongoModels.users.findOne({ email }).lean()) as
        | { id: string; name: string }
        | null;
      if (doc) {
        foundUser = { id: doc.id, name: doc.name || "there" };
        await MongoModels.password_resets.updateMany(
          { userId: doc.id, used: false },
          { $set: { used: true } }
        );
        await MongoModels.password_resets.create({
          id: uid(),
          userId: doc.id,
          email,
          token_hash: tokenHash,
          code_hash: codeHash,
          expires_at: expiresAt,
          used: false,
          createdAt: now,
          updatedAt: now,
          version: 1,
          deletedAt: null,
          syncStatus: "SYNCED",
        });
      }
    } else {
      const db = getDb();
      const row = db
        .prepare("SELECT id, name FROM users WHERE email = ?")
        .get(email) as { id: string; name: string } | undefined;
      if (row) {
        foundUser = row;
        db.prepare("UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0").run(
          row.id
        );
        db.prepare(
          `INSERT INTO password_resets (id, user_id, email, token_hash, code_hash, expires_at, used)
           VALUES (?, ?, ?, ?, ?, ?, 0)`
        ).run(uid(), row.id, email, tokenHash, codeHash, expiresAt);
      }
    }

    if (foundUser) {
      await sendResetEmail(email, foundUser.name, code);
    }

    // Always return generic success to avoid leaking account existence
    return NextResponse.json({
      ok: true,
      message: "If an account exists for that email, a 6-digit reset code has been sent.",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json({ error: "Could not process reset request." }, { status: 500 });
  }
}
