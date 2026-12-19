import { NextRequest, NextResponse } from "next/server";
import { withAuth } from "@/lib/api-utils";
import { getDb } from "@/lib/db";

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const orderedIds = Array.isArray(body.orderedIds) ? (body.orderedIds as string[]) : [];
    const db = getDb();
    const stmt = db.prepare("UPDATE routines SET sort_order = ? WHERE id = ? AND user_id = ?");
    orderedIds.forEach((id, idx) => {
      stmt.run(idx, id, user.id);
    });
    return NextResponse.json({ ok: true });
  });
}
