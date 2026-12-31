/**
 * Las reglas de las superseries. Puro: lo usan el editor, el entrenamiento en vivo y el servidor.
 * Una superserie son ejercicios seguidos con el mismo `superset.group`. Se hace por rondas (una serie de cada uno) y se
 * descansa recién al cerrar la ronda. El descanso es uno solo; el de cada ejercicio queda guardado para cuando se separan.
 */
import { DEFAULT_REST, formatClock, restFor } from "./rest-timer";

export type Superset = { group: number; restSeconds: number };
type Joinable = { superset?: Superset | null };
type RestSource = { restSeconds: number | null; sets: { restSeconds: number | null }[] };

const groupOf = (e: Joinable | undefined) => e?.superset?.group ?? null;
const nextGroup = (list: Joinable[]) => Math.max(0, ...list.map((e) => groupOf(e) ?? 0)) + 1;

/** Tramos de la lista, en orden: cada superserie es uno y cada ejercicio suelto también. `end` no se incluye. */
export function blocksOf(list: Joinable[]): { start: number; end: number }[] {
  const blocks: { start: number; end: number }[] = [];
  list.forEach((e, i) => {
    const last = blocks.at(-1);
    if (last && groupOf(e) !== null && groupOf(e) === groupOf(list[i - 1])) last.end = i + 1;
    else blocks.push({ start: i, end: i + 1 });
  });
  return blocks;
}

/**
 * Deja solo superseries válidas: de dos o más y seguidas. Quien quedó solo sale; si algo partió una en dos, cada parte de
 * dos o más sigue siendo una. Devuelve la misma lista si no hay nada que corregir.
 */
export function normalizeSupersets<T extends Joinable>(list: T[]): T[] {
  const used = new Set<number>();
  let fresh = nextGroup(list);
  let changed = false;
  const out = [...list];
  for (const { start, end } of blocksOf(list)) {
    const first = list[start].superset;
    if (!first) continue;
    let superset: Superset | null = null;
    if (end - start > 1) {
      superset = { group: used.has(first.group) ? fresh++ : first.group, restSeconds: first.restSeconds };
      used.add(superset.group);
    }
    for (let i = start; i < end; i++) {
      const was = list[i].superset;
      if (superset && was?.group === superset.group && was.restSeconds === superset.restSeconds) continue;
      out[i] = { ...list[i], superset };
      changed = true;
    }
  }
  return changed ? out : list;
}

/** Los ejercicios de la superserie del que está en `index`, en orden. `null` si está suelto. */
export function membersAt<T extends Joinable>(list: T[], index: number): T[] | null {
  const block = blocksOf(list).find((b) => index >= b.start && index < b.end);
  return block && block.end - block.start > 1 ? list.slice(block.start, block.end) : null;
}

/** El de `index` va enganchado al que le sigue. */
export const joinedToNext = (list: Joinable[], index: number) => groupOf(list[index]) !== null && groupOf(list[index]) === groupOf(list[index + 1]);

/** El descanso que muestra su tarjeta: el de la superserie en el último, ninguno en los demás. `null` si está suelto. */
export function supersetRestAt(list: Joinable[], index: number): number | null {
  if (!membersAt(list, index)) return null;
  return joinedToNext(list, index) ? 0 : list[index].superset!.restSeconds;
}

/** Lo que la tarjeta de un ejercicio unido dice de su superserie. `shown`: el descanso de su encabezado. `null` si está suelto. */
export function cardSuperset(list: Joinable[], index: number): { shown: number; restSeconds: number; text: string } | null {
  const shown = supersetRestAt(list, index);
  if (shown === null) return null;
  const { restSeconds } = list[index].superset!;
  const when = membersAt(list, index)!.length === 2 ? "al terminar los dos" : "al terminar la ronda";
  return { shown, restSeconds, text: restSeconds === 0 ? "Sin descanso" : `${formatClock(restSeconds)}, ${when}` };
}

/** El descanso con el que arranca una superserie: el que ya se hacía después de su último ejercicio. */
export const ownRest = (e: RestSource) => e.sets.at(-1)?.restSeconds ?? e.restSeconds ?? DEFAULT_REST;

/** Engancha el de `index` con el que le sigue, y con ellos a sus superseries. Vale el descanso de la que ya estaba. */
export function joinNext<T extends Joinable & RestSource>(list: T[], index: number, restSeconds?: number): T[] {
  const a = list[index];
  const b = list[index + 1];
  if (!a || !b || joinedToNext(list, index)) return list;
  const superset: Superset = {
    group: groupOf(a) ?? groupOf(b) ?? nextGroup(list),
    restSeconds: restSeconds ?? a.superset?.restSeconds ?? b.superset?.restSeconds ?? ownRest(b),
  };
  const joined = new Set([...(membersAt(list, index) ?? [a]), ...(membersAt(list, index + 1) ?? [b])]);
  return normalizeSupersets(list.map((e) => (joined.has(e) ? { ...e, superset } : e)));
}

/** Suelta el enganche entre el de `index` y el que le sigue. `restSeconds`: el descanso de los de abajo, si siguen unidos. */
export function splitAfter<T extends Joinable>(list: T[], index: number, restSeconds?: number): T[] {
  if (!joinedToNext(list, index)) return list;
  const below = new Set(membersAt(list, index)!.filter((e) => list.indexOf(e) > index));
  const group = nextGroup(list);
  return normalizeSupersets(list.map((e) => (below.has(e) ? { ...e, superset: { group, restSeconds: restSeconds ?? e.superset!.restSeconds } } : e)));
}

export function setSupersetRest<T extends Joinable>(list: T[], index: number, restSeconds: number): T[] {
  const members = new Set(membersAt(list, index) ?? []);
  return list.map((e) => (members.has(e) ? { ...e, superset: { ...e.superset!, restSeconds } } : e));
}

/** Cómo se guarda: 1 para la primera superserie, 2 para la segunda, `null` los sueltos. */
export function supersetNumbers(list: Joinable[]): (number | null)[] {
  let n = 0;
  return blocksOf(list).flatMap(({ start, end }) => (end - start > 1 ? Array<number>(end - start).fill(++n) : [null]));
}

// --- entrenar por rondas ---

type RoundSet = { key: string; kind: string; completed: boolean; completedAt: number | null; restSeconds: number | null };
type RoundExercise = Joinable & { key: string; restSeconds: number | null; sets: RoundSet[] };

/** Las series que cuentan para las rondas: el calentamiento va antes, solo. */
const workSets = <S extends RoundSet>(e: { sets: S[] }) => e.sets.filter((s) => s.kind !== "warmup");

/** Todas las series en el orden en que se hacen: en una superserie, los calentamientos de cada uno y después las rondas. */
export function playOrder<E extends RoundExercise>(list: E[]): { exercise: E; set: E["sets"][number] }[] {
  return blocksOf(list).flatMap(({ start, end }) => {
    const members = list.slice(start, end);
    if (members.length === 1) return members[0].sets.map((set) => ({ exercise: members[0], set }));
    const warmups = members.flatMap((exercise) => exercise.sets.filter((s) => s.kind === "warmup").map((set) => ({ exercise, set })));
    const rounds = Math.max(0, ...members.map((e) => workSets(e).length));
    const work = Array.from({ length: rounds }, (_, k) => members.flatMap((exercise) => workSets(exercise).slice(k, k + 1).map((set) => ({ exercise, set }))));
    return [...warmups, ...work.flat()];
  });
}

/** La serie que toca: la primera sin hacer, en el orden en que se hacen. */
export const nextToDo = <E extends RoundExercise>(list: E[]) => playOrder(list).find((x) => !x.set.completed) ?? null;

/** Las series de la ronda de `setKey`, con ella incluida. `null` si no es de una ronda (ejercicio suelto o calentamiento). */
export function roundOf(list: RoundExercise[], setKey: string): RoundSet[] | null {
  const index = list.findIndex((e) => e.sets.some((s) => s.key === setKey));
  const members = index < 0 ? null : membersAt(list, index);
  const round = members ? workSets(list[index]).findIndex((s) => s.key === setKey) : -1;
  return members && round >= 0 ? members.flatMap((e) => workSets(e).slice(round, round + 1)) : null;
}

/** Cuánto se descansa después de tildar `setKey`: en una ronda, nada hasta que no falte ninguna de sus series. */
export function restAfter(list: RoundExercise[], setKey: string): number {
  const exercise = list.find((e) => e.sets.some((s) => s.key === setKey));
  if (!exercise) return 0;
  const round = roundOf(list, setKey);
  if (!round) return restFor(exercise.sets.find((s) => s.key === setKey)!, exercise);
  return round.every((s) => s.completed || s.key === setKey) ? exercise.superset!.restSeconds : 0;
}

/** El descanso lo empezó esta serie u otra de su ronda: destildarla la vuelve a abrir. `restId`: cuándo se tildó la que lo empezó. */
export function startedRest(list: RoundExercise[], setKey: string, restId: number): boolean {
  const sets = roundOf(list, setKey) ?? list.flatMap((e) => e.sets).filter((s) => s.key === setKey);
  return sets.some((s) => s.completedAt === restId);
}

/** El descanso en curso es el de una ronda. */
export function isRoundRest(list: RoundExercise[], restId: number): boolean {
  const set = list.flatMap((e) => e.sets).find((s) => s.completedAt === restId);
  return !!set && roundOf(list, set.key) !== null;
}
