"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PiggyBank, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useApp } from "../AppContext";
import { BottomSheet } from "../ui/BottomSheet";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { EmptyState } from "../ui/EmptyState";
import { todayISO } from "@/lib/dates";
import {
  addLocalSavings,
  deleteLocalTransaction,
  getLocalFinance,
  saveLocalBudget,
  saveLocalSavingsGoal,
  saveLocalTransaction,
} from "@/lib/offlineStore";

interface Transaction {
  id: string;
  type: "income" | "expense";
  amount: number;
  category: string;
  note: string;
  date: string;
}

interface SavingsGoal {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline: string;
}

interface Budget {
  id: string;
  category: string;
  monthly_limit: number;
}

const EXPENSE_CATS = ["Food", "Shopping", "Transportation", "School", "Personal care", "Entertainment", "Other"];
const PIE_COLORS = ["#D48C98", "#9B8EC4", "#7DA48E", "#E2957E", "#E8B4BC", "#B5C9BD", "#C8BFE7"];

export function FinanceView() {
  const { user, requestSync, dataRevision, notify } = useApp();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loading, setLoading] = useState(true);

  const [txOpen, setTxOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [deleteTx, setDeleteTx] = useState<Transaction | null>(null);

  // Tx form
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [txAmount, setTxAmount] = useState("");
  const [txCategory, setTxCategory] = useState("Food");
  const [txNote, setTxNote] = useState("");
  const [txDate, setTxDate] = useState(todayISO());

  // Savings goal form
  const [sgTitle, setSgTitle] = useState("");
  const [sgTarget, setSgTarget] = useState("");
  const [sgCurrent, setSgCurrent] = useState("");

  // Budget form
  const [bCategory, setBCategory] = useState("Food");
  const [bLimit, setBLimit] = useState("");

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const d = await getLocalFinance(user.id);
      setTransactions(d.transactions as unknown as Transaction[]);
      setSavingsGoals(d.savingsGoals as unknown as SavingsGoal[]);
      setBudgets(d.budgets as unknown as Budget[]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const id = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(id);
  }, [load, dataRevision]);

  const monthKey = todayISO().slice(0, 7);
  const monthTx = transactions.filter((t) => t.date.startsWith(monthKey));
  const totalIncome = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  const expenseByCat = EXPENSE_CATS.map((cat) => ({
    name: cat,
    value: monthTx
      .filter((t) => t.type === "expense" && t.category === cat)
      .reduce((s, t) => s + t.amount, 0),
  })).filter((x) => x.value > 0);

  const saveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const amt = Number(txAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Please enter an amount greater than 0", "error");
      return;
    }
    await saveLocalTransaction(user.id, {
      type: txType,
      amount: amt,
      category: txType === "income" ? "Income" : txCategory,
      note: txNote.trim(),
      date: txDate,
    });
    if (txType === "expense") {
      const budget = budgets.find((b) => b.category === txCategory);
      const alreadySpent = monthTx
        .filter((t) => t.type === "expense" && t.category === txCategory)
        .reduce((s, t) => s + t.amount, 0);
      if (budget && alreadySpent + amt > budget.monthly_limit) {
        notify(`Saved · Note: ${txCategory} is now over its $${budget.monthly_limit} budget`);
      } else {
        notify("Transaction recorded");
      }
    } else {
      notify("Income recorded");
    }
    setTxAmount("");
    setTxNote("");
    setTxOpen(false);
    requestSync();
    void load();
  };

  const saveSavingsGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const target = Number(sgTarget);
    if (!sgTitle.trim() || !Number.isFinite(target) || target <= 0) {
      notify("Enter a goal name and target greater than 0", "error");
      return;
    }
    await saveLocalSavingsGoal(user.id, {
      title: sgTitle.trim(),
      target_amount: target,
      current_amount: Math.max(0, Number(sgCurrent) || 0),
    });
    notify("Savings goal added");
    setSgTitle("");
    setSgTarget("");
    setSgCurrent("");
    setGoalOpen(false);
    requestSync();
    void load();
  };

  const addToSavings = async (id: string, amount: number) => {
    if (!user?.id) return;
    await addLocalSavings(user.id, id, amount);
    notify(`Added $${amount} to savings`);
    requestSync();
    void load();
  };

  const saveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    const limit = Number(bLimit);
    if (!Number.isFinite(limit) || limit <= 0) {
      notify("Monthly limit must be greater than 0", "error");
      return;
    }
    await saveLocalBudget(user.id, bCategory, limit);
    notify("Budget limit saved");
    setBLimit("");
    setBudgetOpen(false);
    requestSync();
    void load();
  };

  const confirmDeleteTx = async () => {
    if (!deleteTx || !user?.id) return;
    await deleteLocalTransaction(user.id, deleteTx.id);
    notify("Transaction deleted");
    setDeleteTx(null);
    requestSync();
    void load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">My Finance</h1>
          <p className="text-xs text-[var(--fg-muted)]">Mindful spending &amp; savings ({monthKey})</p>
        </div>
        <button
          type="button"
          onClick={() => setTxOpen(true)}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Record</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="card-surface p-3.5">
          <p className="text-[11px] text-[var(--fg-muted)] flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-[var(--sage)]" /> Income
          </p>
          <p className="text-base sm:text-lg font-bold mt-1">${totalIncome.toFixed(0)}</p>
        </div>
        <div className="card-surface p-3.5">
          <p className="text-[11px] text-[var(--fg-muted)] flex items-center gap-1">
            <TrendingDown className="w-3.5 h-3.5 text-[var(--accent)]" /> Spent
          </p>
          <p className="text-base sm:text-lg font-bold mt-1">${totalExpense.toFixed(0)}</p>
        </div>
        <div className="card-surface p-3.5">
          <p className="text-[11px] text-[var(--fg-muted)]">Balance</p>
          <p className="text-base sm:text-lg font-bold mt-1">${(totalIncome - totalExpense).toFixed(0)}</p>
        </div>
      </div>

      {/* Charts + Budgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="card-surface p-4">
          <h2 className="text-sm font-semibold mb-2">Monthly Spending Breakdown</h2>
          {expenseByCat.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-8 text-center">No expenses recorded this month yet.</p>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={expenseByCat} dataKey="value" nameKey="name" innerRadius={40} outerRadius={68} paddingAngle={3}>
                    {expenseByCat.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => [`$${Number(v).toFixed(2)}`, "Spent"]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Monthly Budgets</h2>
            <button
              type="button"
              onClick={() => setBudgetOpen(true)}
              className="text-xs font-medium text-[var(--accent)]"
            >
              + Set Limit
            </button>
          </div>
          {budgets.length === 0 ? (
            <p className="text-xs text-[var(--fg-muted)] py-6 text-center">Set category limits to stay on track.</p>
          ) : (
            <div className="space-y-2.5">
              {budgets.map((b) => {
                const spent = monthTx
                  .filter((t) => t.type === "expense" && t.category === b.category)
                  .reduce((s, t) => s + t.amount, 0);
                const pct = Math.min(100, Math.round((spent / b.monthly_limit) * 100));
                return (
                  <div key={b.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{b.category}</span>
                      <span className={spent > b.monthly_limit ? "text-rose-500 font-semibold" : "text-[var(--fg-muted)]"}>
                        ${spent.toFixed(0)} / ${b.monthly_limit.toFixed(0)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${spent > b.monthly_limit ? "bg-rose-500" : "bg-[var(--accent)]"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Savings Goals */}
      <section className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-[var(--accent)]" />
            Savings Goals
          </h2>
          <button
            type="button"
            onClick={() => setGoalOpen(true)}
            className="text-xs font-medium text-[var(--accent)]"
          >
            + New Goal
          </button>
        </div>
        {savingsGoals.length === 0 ? (
          <p className="text-xs text-[var(--fg-muted)] py-3 text-center">
            Create a savings jar for a trip, treat, or rainy day.
          </p>
        ) : (
          <div className="space-y-3">
            {savingsGoals.map((sg) => {
              const pct = Math.min(100, Math.round((sg.current_amount / sg.target_amount) * 100));
              return (
                <div key={sg.id} className="p-3 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{sg.title}</span>
                    <span>
                      ${sg.current_amount.toFixed(0)} / ${sg.target_amount.toFixed(0)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
                    <div className="h-full bg-[var(--sage)]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => addToSavings(sg.id, 10)}
                      className="min-h-[34px] px-3 rounded-xl bg-[var(--sage-soft)] text-xs font-medium"
                    >
                      +$10
                    </button>
                    <button
                      type="button"
                      onClick={() => addToSavings(sg.id, 50)}
                      className="min-h-[34px] px-3 rounded-xl bg-[var(--sage-soft)] text-xs font-medium"
                    >
                      +$50
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Transactions */}
      {loading ? null : transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No transactions yet"
          description="Log your income and daily expenses to see your monthly summary."
          actionLabel="Record First Entry"
          onAction={() => setTxOpen(true)}
        />
      ) : (
        <section className="card-surface p-4 space-y-2">
          <h2 className="text-sm font-semibold mb-2">Recent Transactions</h2>
          {transactions.slice(0, 15).map((t) => (
            <div key={t.id} className="flex items-center justify-between py-2 border-b last:border-0 border-[var(--border)]/60">
              <div className="min-w-0 pr-2">
                <p className="text-sm font-medium truncate">{t.note || t.category}</p>
                <p className="text-[11px] text-[var(--fg-muted)]">
                  {t.category} · {t.date}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-sm font-semibold ${t.type === "income" ? "text-[var(--sage)]" : "text-[var(--fg)]"}`}>
                  {t.type === "income" ? "+" : "-"}${t.amount.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => setDeleteTx(t)}
                  aria-label="Delete transaction"
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--fg-muted)] hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Sheets */}
      <BottomSheet open={txOpen} onClose={() => setTxOpen(false)} title="Record Transaction">
        <form onSubmit={saveTx} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            {(["expense", "income"] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTxType(tp)}
                className={`min-h-[44px] rounded-xl text-sm font-medium capitalize border ${
                  txType === tp ? "bg-[var(--accent)] text-white border-[var(--accent)]" : "border-[var(--border)]"
                }`}
              >
                {tp}
              </button>
            ))}
          </div>
          <input
            type="number"
            step="0.01"
            required
            value={txAmount}
            onChange={(e) => setTxAmount(e.target.value)}
            placeholder="Amount ($)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          {txType === "expense" && (
            <select
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
            >
              {EXPENSE_CATS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={txNote}
            onChange={(e) => setTxNote(e.target.value)}
            placeholder="Note (e.g. Matcha latte)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="date"
            value={txDate}
            onChange={(e) => setTxDate(e.target.value)}
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button type="submit" className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm">
            Save
          </button>
        </form>
      </BottomSheet>

      <BottomSheet open={goalOpen} onClose={() => setGoalOpen(false)} title="New Savings Goal">
        <form onSubmit={saveSavingsGoal} className="space-y-3.5">
          <input
            type="text"
            required
            value={sgTitle}
            onChange={(e) => setSgTitle(e.target.value)}
            placeholder="Goal name (e.g. Weekend Getaway)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="number"
            required
            value={sgTarget}
            onChange={(e) => setSgTarget(e.target.value)}
            placeholder="Target amount ($)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <input
            type="number"
            value={sgCurrent}
            onChange={(e) => setSgCurrent(e.target.value)}
            placeholder="Starting amount ($)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button type="submit" className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm">
            Create Savings Goal
          </button>
        </form>
      </BottomSheet>

      <BottomSheet open={budgetOpen} onClose={() => setBudgetOpen(false)} title="Set Monthly Budget Limit">
        <form onSubmit={saveBudget} className="space-y-3.5">
          <select
            value={bCategory}
            onChange={(e) => setBCategory(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            {EXPENSE_CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            value={bLimit}
            onChange={(e) => setBLimit(e.target.value)}
            placeholder="Monthly limit ($)"
            className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
          <button type="submit" className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] text-white font-semibold text-sm">
            Save Limit
          </button>
        </form>
      </BottomSheet>

      <ConfirmSheet
        open={Boolean(deleteTx)}
        onClose={() => setDeleteTx(null)}
        onConfirm={confirmDeleteTx}
        title="Delete transaction?"
        description="Remove this transaction from your history?"
      />
    </div>
  );
}
