/** La respuesta que abre Stats. Puro. */
import type { MarksTrend } from "./marks";

export type HeadlineInput = {
  /** El de esta semana. */
  goal: number;
  /** En las últimas semanas valió otro objetivo: el número de ahora no sirve para hablar de ellas. */
  goalChanged?: boolean;
  weeks: number;
  streak: number;
  /** La mejor racha de siempre. En cero, nunca cumplió una semana. */
  best: number;
  /** En cero y sin racha: lo único que terminó desde la última cumplida es la semana del registro, que no cuenta. */
  sinceMet: number;
  activeStreak: number;
  trend: MarksTrend;
};

const NUMBER_WORDS: Record<number, string> = { 2: "dos", 3: "tres", 4: "cuatro", 5: "cinco", 6: "seis", 7: "siete", 8: "ocho", 9: "nueve" };
export const goalDays = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;
const yourGoal = (n: number) => (n === 1 ? "tu día" : `tus ${n} días`);

export function statsHeadline(i: HeadlineInput): { title: string; detail: string } {
  const target = i.goalChanged ? "tu objetivo" : yourGoal(i.goal);
  if (i.weeks <= 1) return { title: "Arrancaste bien", detail: "Es tu primera semana." };
  if (i.streak > 0) {
    if (i.trend === "lifting") return { title: "Venís mejorando", detail: "No aflojás, y cada vez levantás más." };
    if (i.trend === "reps") return { title: "Venís mejorando", detail: "No aflojás, y cada vez hacés más repeticiones." };
    if (i.trend === "running") return { title: "Venís mejorando", detail: "Cumplís seguido, y cada vez corrés más." };
    return { title: "Seguís firme", detail: "Cumplís como siempre." };
  }
  if (i.activeStreak >= 2) return { title: "Seguís viniendo", detail: i.goalChanged ? "Todavía no llegás a tu objetivo de la semana." : `Todavía no llegás a ${target} por semana.` };
  if (i.best === 0 || i.sinceMet === 0) return { title: "Todo por delante", detail: `Tu objetivo es de ${goalDays(i.goal)} por semana. Con la primera que cumplas arranca tu racha.` };
  if (i.sinceMet <= 1) return { title: "Aflojaste", detail: `La semana pasada no llegaste a ${target}.` };
  return { title: "Aflojaste", detail: `Hace ${NUMBER_WORDS[i.sinceMet] ?? i.sinceMet} semanas que no llegás a ${target}.` };
}

/** La racha de ahora es la mejor de siempre. */
export const isBestStreak = (streak: number, best: number) => streak > 0 && streak >= best;
