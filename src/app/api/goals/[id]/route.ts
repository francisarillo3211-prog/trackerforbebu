import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(async (user) => {
    const { id } = await context.params;
    const body = await req.json();
    const db = getDb();

    const existing = db
      .prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?")
      .get(id, user.id) as Record<string, unknown> | undefined;
    if (!existing) return NextResponse.json({ error: "Goal not found." }, { status: 404 });

    const title = body.title !== undefined ? String(body.title).trim() : String(existing.title);
    if (!title) return NextResponse.json({ error: "Title cannot be empty." }, { status: 400 });

    const description =
      body.description !== undefined ? String(body.description) : String(existing.description || "");
    const timeframe =
      body.timeframe !== undefined ? String(body.timeframe) : String(existing.timeframe);
    const deadline = body.deadline !== undefined ? String(body.deadline) : String(existing.deadline || "");
    const milestones = Array.isArray(body.milestones)
      ? body.milestones
      : JSON.parse(String(existing.milestones || "[]"));

    let progress =
      body.progress !== undefined
        ? Math.max(0, Math.min(100, Number(body.progress) || 0))
        : Number(existing.progress || 0);
    if (Array.isArray(body.milestones) && body.milestones.length > 0 && body.progress === undefined) {
      progress = Math.round(
        (body.milestones.filter((m: { done?: boolean }) => m.done).length / body.milestones.length) * 100
      );
    }

    const completed =
      body.completed !== undefined ? (body.completed ? 1 : 0) : progress >= 100 ? 1 : 0;
    const completed_at =
      completed === 1 && !existing.completed
        ? new Date().toISOString()
        : completed === 0
        ? ""
        : String(existing.completed_at || "");

    db.prepare(
      `UPDATE goals SET title = ?, description = ?, timeframe = ?, deadline = ?, progress = ?, milestones = ?, completed = ?, completed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      title,
      description,
      timeframe,
      deadline,
      completed === 1 ? 100 : progress,
      JSON.stringify(milestones),
      completed,
      completed_at,
      id,
      user.id
    );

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
    const res = db.prepare("DELETE FROM goals WHERE id = ? AND user_id = ?").run(id, user.id);
    if (res.changes === 0) return NextResponse.json({ error: "Goal not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}
