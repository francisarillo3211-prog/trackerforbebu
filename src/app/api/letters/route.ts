import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const letters = db
      .prepare("SELECT * FROM letters WHERE user_id = ? ORDER BY created_at DESC")
      .all(user.id);
    const reflections = db
      .prepare("SELECT * FROM reflections WHERE user_id = ? ORDER BY created_at DESC")
      .all(user.id);
    return NextResponse.json({ letters, reflections });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const db = getDb();

    if (body.kind === "reflection") {
      const period_type = body.period_type === "monthly" ? "monthly" : "weekly";
      const period_key = String(body.period_key || "");
      const content = String(body.content || "");
      const gratitude = String(body.gratitude || "");
      const wins = String(body.wins || "");
      const next_focus = String(body.next_focus || "");
      const existing = db
        .prepare("SELECT id FROM reflections WHERE user_id = ? AND period_type = ? AND period_key = ?")
        .get(user.id, period_type, period_key) as { id: string } | undefined;

      if (existing) {
        db.prepare(
          "UPDATE reflections SET content = ?, gratitude = ?, wins = ?, next_focus = ? WHERE id = ?"
        ).run(content, gratitude, wins, next_focus, existing.id);
      } else {
        db.prepare(
          `INSERT INTO reflections (id, user_id, period_type, period_key, content, gratitude, wins, next_focus, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(uid(), user.id, period_type, period_key, content, gratitude, wins, next_focus, new Date().toISOString());
      }
      return NextResponse.json({ ok: true });
    }

    const title = String(body.title || "").trim() || "To my future self";
    const content = String(body.content || "").trim();
    const unlock_date = String(body.unlock_date || "");
    if (!content) return NextResponse.json({ error: "Letter content is required." }, { status: 400 });

    const id = uid();
    db.prepare(
      `INSERT INTO letters (id, user_id, title, content, unlock_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, user.id, title, content, unlock_date, new Date().toISOString());

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}

export async function DELETE(req: NextRequest) {
  return withAuth(async (user) => {
    const id = req.nextUrl.searchParams.get("id") || "";
    const db = getDb();
    db.prepare("DELETE FROM letters WHERE id = ? AND user_id = ?").run(id, user.id);
    return NextResponse.json({ ok: true });
  });
}
