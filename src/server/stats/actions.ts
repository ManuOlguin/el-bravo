"use server";

import { z } from "zod";
import { requireUser } from "@/src/server/auth/dal";
import { ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { getWorkoutsOfMonth, type HistoryItem } from "./history";

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** Los entrenamientos propios de un mes ("AAAA-MM", en la zona de quien mira). */
export async function loadWorkoutMonthAction(month: string): Promise<ActionResult<HistoryItem[]>> {
  return runAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(monthSchema, month);
    if (!parsed.ok) return parsed.result;
    return ok(await getWorkoutsOfMonth(me.id, parsed.data, me.timezone));
  });
}
