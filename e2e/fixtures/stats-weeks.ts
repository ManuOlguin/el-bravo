import { addDays, elsewhere, mondayOf, todayLocal, user } from "./helpers";

/** Los días entrenados de una semana, 0 = lunes. Un día repetido son dos entrenamientos. */
export type WeekPlan = number[];
const DAYS: Record<number, WeekPlan> = { 0: [], 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
/** "2 2 3 1" → esas cantidades de días por semana. La última es la semana en curso. */
export const weeksOf = (counts: string): WeekPlan[] => counts.split(" ").map((n) => DAYS[Number(n)]);

const SLUGS = ["strength", "swimming", "running", "yoga_pilates"];

/** Dieciséis semanas, siete seguidas cumpliendo: los datos de la hoja que eligió el dueño. */
export const FLOR = weeksOf("2 2 2 2 2 2 2 2 3 3 3 3 4 4 4 1");

/** Lunes de hace `n` semanas. */
export const monday = (n: number) => addDays(mondayOf(todayLocal()), -7 * n);

/** Reemplaza los entrenamientos y los objetivos de Flor. `goals`: desde hace cuántas semanas vale cada uno. */
export async function setFlorWeeks(weeks: WeekPlan[], goals: { weeksAgo: number; goal: number }[] = [{ weeksAgo: 500, goal: 3 }]) {
  const { id } = user("flor");
  await elsewhere("DELETE FROM Activity WHERE userId = ?", [id]);
  await elsewhere("DELETE FROM UserWeeklyGoal WHERE userId = ?", [id]);
  for (const g of goals) await elsewhere("INSERT INTO UserWeeklyGoal (userId, effectiveFrom, goal) VALUES (?, ?, ?)", [id, monday(g.weeksAgo), String(g.goal)]);
  await elsewhere("UPDATE User SET weeklyGoal = ? WHERE id = ?", [String(goals[goals.length - 1].goal), id]);
  for (const [i, days] of weeks.entries()) {
    const start = monday(weeks.length - 1 - i);
    for (const [k, day] of days.entries()) {
      // 07:15 en Buenos Aires; el segundo del mismo día, a las 19:15.
      const hour = days.indexOf(day) === k ? "10:15:00" : "22:15:00";
      await elsewhere(
        "INSERT INTO Activity (id, userId, activityCategoryId, startedAt, durationMinutes, createdAt) SELECT UUID(), ?, id, ?, ?, NOW(3) FROM ActivityCategory WHERE slug = ?",
        [id, `${addDays(start, day)} ${hour}`, String(50 + 5 * k), SLUGS[k % SLUGS.length]]
      );
    }
  }
}
