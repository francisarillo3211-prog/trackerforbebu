import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function GET(req: NextRequest) {
  return withAuth(async (user) => {
    const db = getDb();
    const q = String(req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const date = String(req.nextUrl.searchParams.get("date") || "").trim();

    let rows = db
      .prepare("SELECT * FROM journal_entries WHERE user_id = ? ORDER BY date DESC, updated_at DESC")
      .all(user.id) as Record<string, unknown>[];

    if (date) {
      rows = rows.filter((r) => r.date === date);
    }
    if (q) {
      rows = rows.filter((r) =>
        [r.title, r.content, r.gratitude, r.proud_of, r.highlights, r.to_improve, r.little_things]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }

    const entries = rows.map((r) => ({
      ...r,
      photos: JSON.parse(String(r.photos || "[]")),
    }));

    return NextResponse.json({ entries });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const id = body.id ? String(body.id) : "";
    const date = String(body.date || todayISO());
    const title = String(body.title || "");
    const content = String(body.content || "");
    const gratitude = String(body.gratitude || "");
    const proud_of = String(body.proud_of || "");
    const highlights = String(body.highlights || "");
    const to_improve = String(body.to_improve || "");
    const little_things = String(body.little_things || "");
    const photos = Array.isArray(body.photos) ? JSON.stringify(body.photos.slice(0, 6)) : "[]";
    const now = new Date().toISOString();

    const db = getDb();
    if (id) {
      const existing = db
        .prepare("SELECT id FROM journal_entries WHERE id = ? AND user_id = ?")
        .get(id, user.id);
      if (existing) {
        db.prepare(
          `UPDATE journal_entries SET
            date = ?, title = ?, content = ?, gratitude = ?, proud_of = ?,
            highlights = ?, to_improve = ?, little_things = ?, photos = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).run(
          date,
          title,
          content,
          gratitude,
          proud_of,
          highlights,
          to_improve,
          little_things,
          photos,
          now,
          id,
          user.id
        );
        return NextResponse.json({ id, ok: true });
      }
    }

    const newId = uid();
    db.prepare(
      `INSERT INTO journal_entries (
        id, user_id, date, title, content, gratitude, proud_of, highlights, to_improve, little_things, photos, updated_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId,
      user.id,
      date,
      title,
      content,
      gratitude,
      proud_of,
      highlights,
      to_improve,
      little_things,
      photos,
      now,
      now
    );

    return NextResponse.json({ id: newId, ok: true }, { status: 201 });
  });
}

export async function DELETE(req: NextRequest) {
  return withAuth(async (user) => {
    const id = req.nextUrl.searchParams.get("id") || "";
    const db = getDb();
    const res = db
      .prepare("DELETE FROM journal_entries WHERE id = ? AND user_id = ?")
      .run(id, user.id);
    if (res.changes === 0) return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}
