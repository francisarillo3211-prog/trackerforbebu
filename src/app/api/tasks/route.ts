import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const tasks = db
      .prepare(
        `SELECT * FROM tasks WHERE user_id = ?
         ORDER BY completed ASC,
           CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
           CASE WHEN due_date = '' THEN '9999-12-31' ELSE due_date END ASC,
           created_at DESC`
      )
      .all(user.id);
    return NextResponse.json({ tasks });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json({ error: "Task title is required." }, { status: 400 });
    }

    const id = uid();
    const notes = String(body.notes || "");
    const priority = ["low", "medium", "high"].includes(body.priority) ? body.priority : "medium";
    const category = ["Personal", "School", "Work", "Family", "Self-care", "Other"].includes(
      body.category
    )
      ? body.category
      : "Personal";
    const due_date = String(body.due_date || "");
    const due_time = String(body.due_time || "");
    const recurring = ["none", "daily", "weekly", "monthly"].includes(body.recurring)
      ? body.recurring
      : "none";

    const db = getDb();
    db.prepare(
      `INSERT INTO tasks (id, user_id, title, notes, priority, category, due_date, due_time, recurring, completed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, user.id, title, notes, priority, category, due_date, due_time, recurring, new Date().toISOString());

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}
