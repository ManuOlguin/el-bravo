"use server";
import { z } from "zod";
import { requireUser } from "@/src/server/auth/dal";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { listPersonRoutines, searchRoutinePeople, type PersonRoutine, type RoutinePerson } from "./people";

export async function searchRoutinePeopleAction(query: string): Promise<ActionResult<{ mine: RoutinePerson[]; others: RoutinePerson[] }>> {
  return runAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(z.string().max(80), query);
    if (!parsed.ok) return parsed.result;
    return ok(await searchRoutinePeople(me.id, parsed.data));
  });
}

export async function loadPersonRoutinesAction(userId: string): Promise<ActionResult<{ person: RoutinePerson; routines: PersonRoutine[] }>> {
  return runAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(z.string().min(1).max(64), userId);
    if (!parsed.ok) return parsed.result;
    const found = await listPersonRoutines(me.id, parsed.data);
    return found ? ok(found) : fail("No encontramos a esa persona.");
  });
}
