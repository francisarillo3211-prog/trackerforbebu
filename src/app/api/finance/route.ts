import { NextRequest, NextResponse } from "next/server";
import { withAuth, uid } from "@/lib/api-utils";
import { getDb } from "@/lib/db";
import { todayISO } from "@/lib/dates";

export async function GET() {
  return withAuth(async (user) => {
    const db = getDb();
    const transactions = db
      .prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, created_at DESC")
      .all(user.id);
    const savingsGoals = db
      .prepare("SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC")
      .all(user.id);
    const budgets = db
      .prepare("SELECT * FROM budgets WHERE user_id = ? ORDER BY category ASC")
      .all(user.id);

    return NextResponse.json({ transactions, savingsGoals, budgets });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(async (user) => {
    const body = await req.json();
    const kind = String(body.kind || "transaction");
    const db = getDb();

    if (kind === "transaction") {
      const type = body.type === "income" ? "income" : "expense";
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "Amount must be greater than 0." }, { status: 400 });
      }
      const category = String(body.category || "Other");
      const note = String(body.note || "");
      const date = String(body.date || todayISO());
      const id = uid();
      db.prepare(
        `INSERT INTO transactions (id, user_id, type, amount, category, note, date, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, user.id, type, amount, category, note, date, new Date().toISOString());
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (kind === "savings_goal") {
      const title = String(body.title || "").trim();
      const target_amount = Number(body.target_amount);
      const current_amount = Math.max(0, Number(body.current_amount) || 0);
      const deadline = String(body.deadline || "");
      if (!title || !Number.isFinite(target_amount) || target_amount <= 0) {
        return NextResponse.json({ error: "Valid title and target amount are required." }, { status: 400 });
      }
      const id = uid();
      db.prepare(
        `INSERT INTO savings_goals (id, user_id, title, target_amount, current_amount, deadline, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, user.id, title, target_amount, current_amount, deadline, new Date().toISOString());
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (kind === "savings_add") {
      const id = String(body.id || "");
      const delta = Number(body.amount) || 0;
      const existing = db
        .prepare("SELECT current_amount FROM savings_goals WHERE id = ? AND user_id = ?")
        .get(id, user.id) as { current_amount: number } | undefined;
      if (!existing) return NextResponse.json({ error: "Savings goal not found." }, { status: 404 });
      const next = Math.max(0, existing.current_amount + delta);
      db.prepare("UPDATE savings_goals SET current_amount = ? WHERE id = ? AND user_id = ?").run(
        next,
        id,
        user.id
      );
      return NextResponse.json({ ok: true });
    }

    if (kind === "budget") {
      const category = String(body.category || "").trim();
      const monthly_limit = Number(body.monthly_limit);
      if (!category || !Number.isFinite(monthly_limit) || monthly_limit <= 0) {
        return NextResponse.json({ error: "Valid category and limit required." }, { status: 400 });
      }
      const existing = db
        .prepare("SELECT id FROM budgets WHERE user_id = ? AND category = ?")
        .get(user.id, category) as { id: string } | undefined;
      if (existing) {
        db.prepare("UPDATE budgets SET monthly_limit = ? WHERE id = ?").run(monthly_limit, existing.id);
      } else {
        db.prepare(
          "INSERT INTO budgets (id, user_id, category, monthly_limit) VALUES (?, ?, ?, ?)"
        ).run(uid(), user.id, category, monthly_limit);
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Invalid kind." }, { status: 400 });
  });
}

export async function DELETE(req: NextRequest) {
  return withAuth(async (user) => {
    const kind = req.nextUrl.searchParams.get("kind") || "transaction";
    const id = req.nextUrl.searchParams.get("id") || "";
    const db = getDb();
    if (kind === "savings_goal") {
      db.prepare("DELETE FROM savings_goals WHERE id = ? AND user_id = ?").run(id, user.id);
    } else if (kind === "budget") {
      db.prepare("DELETE FROM budgets WHERE id = ? AND user_id = ?").run(id, user.id);
    } else {
      db.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?").run(id, user.id);
    }
    return NextResponse.json({ ok: true });
  });
}
