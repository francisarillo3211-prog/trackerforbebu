import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { addDaysISO, todayISO } from "@/lib/dates";

function nextRecurringDate(baseDate: string, recurring: string): string {
  const ref = baseDate || todayISO();
  if (recurring === "daily") return addDaysISO(ref, 1);
  if (recurring === "weekly") return addDaysISO(ref, 7);
  if (recurring === "monthly") {
    const [y, m, d] = ref.split("-").map(Number);
    const next = new Date(y, m, d);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(
      next.getDate()
    ).padStart(2, "0")}`;
  }
  return ref;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(async (user) => {
    const { id } = await context.params;
    const body = await req.json();
    const db = getDb();

    const existing = db
      .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!existing) return NextResponse.json({ error: "Task not found." }, { status: 404 });

    const title = body.title !== undefined ? String(body.title).trim() : String(existing.title);
    if (!title) return NextResponse.json({ error: "Title cannot be empty." }, { status: 400 });

    const notes = body.notes !== undefined ? String(body.notes) : String(existing.notes || "");
    const priority = body.priority !== undefined ? String(body.priority) : String(existing.priority);
    const category = body.category !== undefined ? String(body.category) : String(existing.category);
    const due_date = body.due_date !== undefined ? String(body.due_date) : String(existing.due_date || "");
    const due_time = body.due_time !== undefined ? String(body.due_time) : String(existing.due_time || "");
    const recurring = body.recurring !== undefined ? String(body.recurring) : String(existing.recurring || "none");

    const wasCompleted = Number(existing.completed) === 1;
    const completed = body.completed !== undefined ? (body.completed ? 1 : 0) : Number(existing.completed);
    const completed_at =
      completed === 1 && !wasCompleted
        ? new Date().toISOString()
        : completed === 0
        ? ""
        : String(existing.completed_at || "");

    db.prepare(
      `UPDATE tasks SET title = ?, notes = ?, priority = ?, category = ?, due_date = ?, due_time = ?, recurring = ?, completed = ?, completed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(title, notes, priority, category, due_date, due_time, recurring, completed, completed_at, id, user.id);

    // Spawn next recurring task when completed for the first time
    if (completed === 1 && !wasCompleted && recurring !== "none") {
      const nextDate = nextRecurringDate(due_date, recurring);
      db.prepare(
        `INSERT INTO tasks (id, user_id, title, notes, priority, category, due_date, due_time, recurring, completed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(uid(), user.id, title, notes, priority, category, nextDate, due_time, recurring, new Date().toISOString());
    }

    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(async (user) => {
    const { id } = await context.params;
    const db = getDb();
    const res = db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(id, user.id);
    if (res.changes === 0) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}
