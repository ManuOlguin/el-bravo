"use server";
import { requireUser } from "@/src/server/auth/dal";
import { ok, runAction, type ActionResult } from "@/src/server/http/result";
import type { TrainRoutine } from "./order";
import { getTrainRoutines } from "./queries";

/** Lo que muestra la hoja "Entrenar". Se pide al abrirla: así no se carga en cada pantalla. */
export async function loadTrainSheetAction(): Promise<ActionResult<{ routines: TrainRoutine[]; today: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    return ok(await getTrainRoutines(user.id));
  });
}
