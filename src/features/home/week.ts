/** Lógica pura de "Tu semana" en Inicio: qué se dice con el número que ya viene contado. */
import { weekDaysView, type DayView } from "@/src/components/game/week";
import type { LocalDate } from "@/src/lib/time";

export type WeekDayCount = { date: LocalDate; count: number };
export type WeekView = {
  state: "on-track" | "met" | "empty" | "broken";
  title: string;
  detail: string;
  days: DayView[];
  /** El número que se muestra. Es el que llegó, sin volver a contarlo. */
  done: number;
  /** Semanas seguidas; `null` si no hay racha para mostrar. */
  streak: number | null;
};

const TIMES: Record<number, string> = { 2: "dos veces", 3: "tres veces" };
const dayWord = (n: number) => (n === 1 ? "1 día" : `${n} días`);

export function weekView(input: {
  /** Lunes a domingo de la semana actual (`getUserStats().thisWeek.days`). Solo para dibujar los días y nombrar el doble turno. */
  days: WeekDayCount[];
  /** Cuántos llevás: `getUserStats().thisWeek.done`. */
  done: number;
  today: LocalDate;
  goal: number;
  streak: number;
  /** Semanas seguidas con al menos un entrenamiento. */
  activeWeeks: number;
  totalWorkouts: number;
  /** Lo que subió hoy tu total en la temporada principal, con la semana y los bonos; 0 si no hay. */
  pointsToday: number;
}): WeekView {
  const { days, done, today, goal, streak, activeWeeks, totalWorkouts, pointsToday } = input;
  const missing = goal - done;
  // Días en los que todavía se puede sumar uno nuevo: hoy cuenta solo si no entrenaste.
  const available = days.filter((d) => d.date >= today && d.count === 0).length;
  const met = missing <= 0;
  // A una cuenta nueva no se le dice que no llega: todavía no tuvo una semana entera.
  const unreachable = !met && missing > available && totalWorkouts > 0;
  const nonStop = streak === 0 && activeWeeks >= 2;
  const views = weekDaysView(days, today);

  const title = met
    ? "Semana cumplida"
    : unreachable
      ? "Esta semana no llegás"
      : done === 0
        ? totalWorkouts === 0
          ? `Con ${dayWord(goal)} cumplís la semana`
          : "Arrancá la semana con todo"
        : missing === 1
          ? available === 1 && days.some((d) => d.date === today && d.count === 0)
            ? "Falta un día, y es hoy"
            : "Te falta un día"
          : `Te faltan ${missing} días`;

  const base = `${done} de ${dayWord(goal)}`;
  const double = days.findIndex((d) => d.count >= 2);
  let detail = base;
  if (unreachable) detail = `${base}. Igual suman.`;
  else if (met && pointsToday > 0) detail = `${base}, +${pointsToday} puntos hoy`;
  else if (nonStop) detail = `${base}. Venís entrenando hace ${activeWeeks} semanas sin parar.`;
  else if (double >= 0) {
    const n = days[double].count;
    const when = days[double].date === today ? "Hoy" : `El ${views[double].name.toLowerCase()}`;
    detail = `${base}. ${when}, ${TIMES[n] ?? `${n} veces`}.`;
  }

  return { state: met ? "met" : nonStop ? "broken" : done === 0 ? "empty" : "on-track", title, detail, days: views, done, streak: streak > 0 ? streak : null };
}
