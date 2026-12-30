import type { Celebration } from "../types";

type Week = Pick<NonNullable<Celebration["week"]>, "done" | "goal" | "justMet" | "countsDays" | "counted">;

/** Los textos del paso de la semana. Antes del corte (`countsDays` en falso) se habla de entrenamientos. */
export function weekText({ done, goal, justMet, countsDays, counted }: Week): { title: string; detail: string } {
  const units = (n: number) => (countsDays ? `${n} ${n === 1 ? "día" : "días"}` : `${n} ${n === 1 ? "entrenamiento" : "entrenamientos"}`);
  if (justMet) return { title: "¡Semana cumplida!", detail: `Llegaste a tu objetivo de ${units(goal)}` };
  const title = done > goal ? `¡${units(done)} esta semana!` : `${done} de ${goal} esta semana`;
  if (!counted) return { title, detail: "Este día ya estaba contado" };
  if (done > goal) return { title, detail: `Pasaste tu objetivo de ${goal}` };
  const missing = goal - done;
  return { title, detail: `Sumaste ${countsDays ? "un día" : "uno"}. Para cumplirla ${missing === 1 ? "falta 1" : `faltan ${missing}`}.` };
}

/** Un entrenamiento cargado en una semana anterior: no hay "esta semana", pero algo consiguió. */
export function rewardText(rewards: { met: boolean }[]): { title: string; detail: string } {
  return rewards.some((r) => r.met) ? { title: "¡Semana cumplida!", detail: "La de ese entrenamiento" } : { title: "Sumaste un bono", detail: "Por la semana de ese entrenamiento" };
}
