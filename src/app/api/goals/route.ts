import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY completed ASC, created_at DESC")
      .all(user.id) as Record<string, unknown>[];

    const goals = rows.map((g) => ({
      ...g,
      milestones: JSON.parse(String(g.milestones || "[]")),
      completed: Boolean(g.completed),
    }));
    return NextResponse.json({ goals });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ error: "Goal title is required." }, { status: 400 });

    const id = uid();
    const description = String(body.description || "");
    const timeframe = ["short", "long", "monthly", "yearly"].includes(body.timeframe)
      ? body.timeframe
      : "monthly";
    const deadline = String(body.deadline || "");
    const milestones = Array.isArray(body.milestones) ? body.milestones : [];
    const progress =
      milestones.length > 0
        ? Math.round((milestones.filter((m: { done?: boolean }) => m.done).length / milestones.length) * 100)
        : Math.max(0, Math.min(100, Number(body.progress) || 0));

    const db = getDb();
    db.prepare(
      `INSERT INTO goals (id, user_id, title, description, timeframe, deadline, progress, milestones, completed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      title,
      description,
      timeframe,
      deadline,
      progress,
      JSON.stringify(milestones),
      progress >= 100 ? 1 : 0,
      new Date().toISOString()
    );

    return NextResponse.json({ id, ok: true }, { status: 201 });
  });
}
