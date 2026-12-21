export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return formatDateISO(dt);
}

export function getLastNDays(n: number, endDate = todayISO()): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    days.push(addDaysISO(endDate, -i));
  }
  return days;
}

export function isHabitScheduledForDate(
  habit: { schedule_type?: string; schedule_days?: number[] },
  isoDate: string
): boolean {
  if (!habit.schedule_type || habit.schedule_type === "daily") return true;
  if (!Array.isArray(habit.schedule_days) || habit.schedule_days.length === 0) return true;
  const dow = new Date(`${isoDate}T12:00:00`).getDay();
  return habit.schedule_days.includes(dow);
}

export function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  if (h < 21) return "Good evening";
  return "Soft night";
}

export function getDailyAffirmation(dateIso: string): string {
  const list = [
    "I am growing at my own gentle pace, and today is full of quiet possibilities.",
    "Small, consistent acts of care are shaping a life I truly love.",
    "I deserve rest, kindness, and space to breathe today.",
    "My progress does not need to be loud to be meaningful.",
    "I honor my energy, celebrate my small wins, and trust my path.",
    "Today I choose softness, clarity, and steady forward motion.",
    "I am becoming the calmest, most grounded version of myself.",
  ];
  const sum = dateIso.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return list[sum % list.length];
}
