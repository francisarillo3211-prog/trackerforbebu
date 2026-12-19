import { addDaysISO, todayISO } from "./dates";

export interface HabitRow {
  id: string;
  user_id: string;
  title: string;
  category: string;
  schedule_type: string;
  schedule_days: string;
  target_per_week: number;
  color: string;
  reminder_time: string;
  created_at: string;
}

export function computeHabitStreaks(
  completedDatesSet: Set<string>,
  refDate = todayISO()
): { currentStreak: number; longestStreak: number } {
  // Current streak: consecutive days ending today or yesterday
  let currentStreak = 0;
  let cursor = completedDatesSet.has(refDate) ? refDate : addDaysISO(refDate, -1);
  while (completedDatesSet.has(cursor)) {
    currentStreak++;
    cursor = addDaysISO(cursor, -1);
  }

  // Longest streak across all logged dates
  const sorted = Array.from(completedDatesSet).sort();
  let longestStreak = 0;
  let run = 0;
  let prev = "";
  for (const d of sorted) {
    if (!prev || addDaysISO(prev, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = d;
  }

  return { currentStreak, longestStreak };
}
