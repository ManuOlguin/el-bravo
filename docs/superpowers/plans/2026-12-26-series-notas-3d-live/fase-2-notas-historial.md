# Fase 2 — Notas por entrenamiento e historial por serie: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cada serie de una rutina muestre su propio historial y cada ejercicio su registro de notas por entrenamiento, sin mezclarse entre rutinas ni con las notas base.

**Architecture:** Las series y ejercicios de una rutina conservan su id al editarla. Los entrenamientos guardan a qué serie y ejercicio de la rutina corresponden (columnas con índice, sin clave foránea). El historial se pide al tocar el botón; las notas llegan con la página.

**Tech Stack:** Next.js 16, React 19, Prisma 7, MySQL 8.4 / TiDB, Vitest 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-series-notas-3d-live-design.md` (Fase 2). **Depende de:** fase 1.

## Global Constraints

- "Anterior" sigue mostrando lo mismo que hoy: la última vez que se hizo ese **ejercicio**, en cualquier rutina.
- El historial es **por serie de la rutina**; nunca mezcla rutinas ni copias.
- Notas e historial: solo para el dueño. Toda consulta filtra por `userId`.
- El servidor no confía en ids del cliente: un enlace que no es de la rutina del entrenamiento se guarda como NULL, sin error.
- Cambiar el ejercicio de un bloque = historial de cero.
- Sin claves foráneas en las columnas nuevas (el borrar-y-recrear de `updateRoutine` las cortaría).

## Archivos

| Archivo | Cambio |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/20261227120000_routine_links/migration.sql` | columnas, índices y enlace de lo viejo |
| `src/schemas/routine.ts`, `src/schemas/workout.ts` | ids opcionales |
| `src/server/routines/service.ts` | ids estables; actualizar desde un entrenamiento |
| `src/server/activities/service.ts` | validar y guardar enlaces |
| `src/server/activities/routine-links.int.test.ts` | tests de enlaces y migración |
| `src/features/workout/state.ts`, `useDraftPersistence.ts` | ids y notas base en el borrador |
| `src/features/workout/server/history.ts` (+ `.int.test.ts`) | `getRoutineSetHistory`, `getRoutineNotesLog` |
| `src/server/actions/activities.ts` | `getRoutineSetHistoryAction` |
| `src/features/workout/SetHistorySheet.tsx`, `NotesLogSheet.tsx` | hojas de historial y notas |
| `SetRow.tsx`, `SetTable.tsx`, `ExerciseBlock.tsx`, `WorkoutEditor.tsx`, `LiveWorkoutScreen.tsx`, `RoutineDetailView.tsx`, `app/routines/[id]/page.tsx`, `app/routines/[id]/live/page.tsx` | UI |
| `e2e/set-history.spec.ts` | E2E |

---

### Task 1: Ids estables al editar una rutina

**Files:** Modify `src/schemas/routine.ts`, `src/server/routines/service.ts` · Test `src/server/routines/service.int.test.ts`

**Interfaces:** Produces: `RoutineExerciseInput.id?: string | null`, `RoutineSetInput.id?: string | null`; `RoutineForEditor.exercises[].id?: string` y `.sets[].id?: string` (los llena el servidor).

- [ ] **Step 1: Tests que fallan:**

```ts
describe("ids estables", () => {
  const toInput = (r: RoutineForEditor): RoutineInput => ({
    name: r.name, notes: r.notes,
    exercises: r.exercises.map((e) => ({ id: e.id, exerciseId: e.exercise.id, restSeconds: e.restSeconds, notes: e.notes, sets: e.sets })),
  });

  it("editar, mover y agregar conserva los ids; la serie nueva recibe uno nuevo", async () => {
    const { user, bench, plank } = await fixtures();
    const { routineId } = await createRoutine(user.id, routineInput(bench.id, plank.id));
    const before = await getRoutineForEditor(user.id, routineId);
    const next = toInput(before);
    next.exercises.reverse();
    next.exercises[0].sets = [...next.exercises[0].sets.map((s) => ({ ...s, targetReps: 12 })), { ...next.exercises[0].sets[0], id: null }];
    await updateRoutine(user.id, routineId, next);
    const after = await getRoutineForEditor(user.id, routineId);
    expect(after.exercises.map((e) => e.id)).toEqual(before.exercises.map((e) => e.id).reverse());
    const oldIds = before.exercises[1].sets.map((s) => s.id);
    expect(after.exercises[0].sets.map((s) => s.id).slice(0, -1)).toEqual(oldIds);
    expect(oldIds).not.toContain(after.exercises[0].sets.at(-1)!.id);
  });

  it("cambiar el ejercicio da ids nuevos, aunque el cliente mande los viejos", async () => {
    const { user, bench, plank } = await fixtures();
    const { routineId } = await createRoutine(user.id, routineInput(bench.id, plank.id));
    const before = await getRoutineForEditor(user.id, routineId);
    const next = toInput(before);
    next.exercises[0].exerciseId = next.exercises[1].exerciseId;
    await updateRoutine(user.id, routineId, next);
    const after = await getRoutineForEditor(user.id, routineId);
    expect(after.exercises[0].id).not.toBe(before.exercises[0].id);
    expect(after.exercises[0].sets[0].id).not.toBe(before.exercises[0].sets[0].id);
  });

  it("ids de otra rutina o repetidos se ignoran", async () => {
    const { user, other, bench, plank } = await fixtures();
    const mine = await createRoutine(user.id, routineInput(bench.id, plank.id));
    const theirs = await createRoutine(other.id, routineInput(bench.id, plank.id));
    const foreign = await getRoutineForEditor(other.id, theirs.routineId);
    await updateRoutine(user.id, mine.routineId, toInput(foreign));
    expect(await getRoutineForEditor(other.id, theirs.routineId)).toEqual(foreign);
    const own = toInput(await getRoutineForEditor(user.id, mine.routineId));
    own.exercises.push(structuredClone(own.exercises[0]));
    await updateRoutine(user.id, mine.routineId, own);
    const ids = (await getRoutineForEditor(user.id, mine.routineId)).exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
```

- [ ] **Step 2:** `npx vitest run --project integration src/server/routines/service.int.test.ts` → FAIL.

- [ ] **Step 3: Esquema.** En `src/schemas/routine.ts`:

```ts
/** Id que ya tenía en esta rutina: así conserva su historial. El servidor ignora los que no son de la rutina. */
const keptId = z.string().max(64).nullable().optional();
```
Agregar `id: keptId,` a `routineSetInputSchema` y a `routineExerciseInputSchema`. En `RoutineForEditor`: `id?: string;` en cada ejercicio y en cada serie.

- [ ] **Step 4: Servicio.** En `toRoutineForEditor`: `id: re.id,` y `id: s.id,`. En `writeExercises`:

```ts
/** Ids actuales de la rutina: ejercicio de la rutina → qué ejercicio es y sus series. */
type KeptIds = Map<string, { exerciseId: string; setIds: Set<string> }>;

async function writeExercises(tx: Tx, routineId: string, input: RoutineInput, kept: KeptIds = new Map()) {
  for (const [position, e] of input.exercises.entries()) {
    const prior = e.id ? kept.get(e.id) : undefined;
    const same = prior?.exerciseId === e.exerciseId ? prior : undefined;
    if (same) kept.delete(e.id!); // cada id se usa una sola vez
    await tx.routineExercise.create({
      data: {
        id: same ? e.id! : undefined,
        // … routineId, exerciseId, position, restSeconds y notes, como hoy
        sets: {
          create: e.sets.map((s, i) => ({
            id: s.id && same?.setIds.delete(s.id) ? s.id : undefined,
            // … position, kind, objetivos, targetDrops y restSeconds, como hoy
          })),
        },
      },
    });
  }
}
```
En `updateRoutine`, antes del `deleteMany`:

```ts
    const current = await tx.routineExercise.findMany({ where: { routineId }, select: { id: true, exerciseId: true, sets: { select: { id: true } } } });
    const kept: KeptIds = new Map(current.map((e) => [e.id, { exerciseId: e.exerciseId, setIds: new Set(e.sets.map((s) => s.id)) }]));
```
y pasar `kept` a `writeExercises`. `createInTx` y `copyRoutine` no lo pasan: siempre ids nuevos.

- [ ] **Step 5:** correr el archivo → PASS. Commit: `git commit -am "feat(routines): keep exercise and set ids across edits"`.

---

### Task 2: Enlazar entrenamientos con la rutina

**Files:** Modify `prisma/schema.prisma`, `src/schemas/workout.ts`, `src/server/activities/service.ts` · Create la migración, `src/server/activities/routine-links.int.test.ts`

**Interfaces:** Consumes: Task 1. Produces: `ExerciseEntryInput.routineExerciseId?: string | null`, `SetInput.routineSetId?: string | null` (los devuelve también `getActivityForEdit`).

- [ ] **Step 1: Schema.** En `ActivityExercise`: `routineExerciseId String? // RoutineExercise.id, sin FK: updateRoutine borra y recrea con el mismo id` y `@@index([routineExerciseId])`. En `ActivitySet`: `routineSetId String? // RoutineSet.id, sin FK (ídem)` y `@@index([routineSetId])`.

- [ ] **Step 2: Migración** `20261227120000_routine_links/migration.sql`. El enlace de lo viejo va después del marcador `-- Backfill`, que usa el test:

```sql
-- AlterTable
ALTER TABLE `ActivityExercise` ADD COLUMN `routineExerciseId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ActivitySet` ADD COLUMN `routineSetId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `ActivityExercise_routineExerciseId_idx` ON `ActivityExercise`(`routineExerciseId`);

-- CreateIndex
CREATE INDEX `ActivitySet_routineSetId_idx` ON `ActivitySet`(`routineSetId`);

-- Backfill
-- La k-ésima vez que aparece un ejercicio en el entrenamiento ↔ la k-ésima en su rutina.
UPDATE `ActivityExercise` t
JOIN (
  SELECT x.id AS activityExerciseId, y.id AS routineExerciseId
  FROM (
    SELECT ae.id, a.routineId, ae.exerciseId, ROW_NUMBER() OVER (PARTITION BY ae.activityId, ae.exerciseId ORDER BY ae.position) AS k
    FROM `ActivityExercise` ae JOIN `Activity` a ON a.id = ae.activityId
    WHERE a.routineId IS NOT NULL
  ) x
  JOIN (
    SELECT re.id, re.routineId, re.exerciseId, ROW_NUMBER() OVER (PARTITION BY re.routineId, re.exerciseId ORDER BY re.position) AS k
    FROM `RoutineExercise` re
  ) y ON y.routineId = x.routineId AND y.exerciseId = x.exerciseId AND y.k = x.k
) m ON m.activityExerciseId = t.id
SET t.routineExerciseId = m.routineExerciseId;

-- Misma posición dentro del ejercicio.
UPDATE `ActivitySet` s
JOIN `ActivityExercise` ae ON ae.id = s.activityExerciseId
JOIN `RoutineSet` rs ON rs.routineExerciseId = ae.routineExerciseId AND rs.position = s.position
SET s.routineSetId = rs.id;
```

- [ ] **Step 3: Tests que fallan** — `src/server/activities/routine-links.int.test.ts`. Encabezado igual al de `service.int.test.ts` (mock de `./effects`, `resetDb`, fixtures con usuario, otro usuario, categoría y dos ejercicios `bench` y `row`), más:

```ts
import { readFileSync } from "node:fs";

const MIGRATION = "prisma/migrations/20261227120000_routine_links/migration.sql";
const backfill = () => readFileSync(MIGRATION, "utf8").split("-- Backfill")[1].replace(/^\s*--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);

const target = { kind: "normal" as const, targetReps: 10, targetDurationSeconds: null, targetWeightKg: 40, restSeconds: null };
const done = (over = {}) => ({ kind: "normal" as const, reps: 10, durationSeconds: null, weightKg: 40, restSeconds: null, completed: true, ...over });
const workout = (catId: string, routineId: string | null, exercises: ActivityInput["exercises"], id = "r1"): ActivityInput => ({
  clientRequestId: id, activityCategoryId: catId, localDate: "2026-12-26", localTime: "18:00", durationMinutes: 40, routineId, notes: null, exercises,
});
const links = (activityId: string) =>
  prisma.activityExercise.findMany({ where: { activityId }, orderBy: { position: "asc" }, select: { routineExerciseId: true, sets: { orderBy: { position: "asc" }, select: { routineSetId: true } } } });

it("guarda los enlaces válidos y vuelven al editar", async () => {
  const { user, cat, bench } = await fixtures();
  const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] }] });
  const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
  const { activityId } = await createActivity(user.id, workout(cat.id, routineId, [
    { exerciseId: bench.id, notes: null, routineExerciseId: re.id, sets: [done({ routineSetId: re.sets[1].id }), done({ routineSetId: "inventado" })] },
  ]));
  expect(await links(activityId)).toEqual([{ routineExerciseId: re.id, sets: [{ routineSetId: re.sets[1].id }, { routineSetId: null }] }]);
  const edit = await getActivityForEdit(user.id, activityId);
  await updateActivity(user.id, activityId, edit);
  expect((await links(activityId))[0].sets[0].routineSetId).toBe(re.sets[1].id);
});

it("no enlaza con otro ejercicio, con otra rutina ni sin rutina", async () => {
  const { user, cat, bench, row } = await fixtures();
  const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] }] });
  const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
  const other = await createRoutine(user.id, { name: "B", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] }] });
  const entry = (exerciseId: string) => [{ exerciseId, notes: null, routineExerciseId: re.id, sets: [done({ routineSetId: re.sets[0].id })] }];
  const cases = [workout(cat.id, routineId, entry(row.id), "1"), workout(cat.id, other.routineId, entry(bench.id), "2"), workout(cat.id, null, entry(bench.id), "3")];
  for (const c of cases) {
    const { activityId } = await createActivity(user.id, c);
    expect(await links(activityId)).toEqual([{ routineExerciseId: null, sets: [{ routineSetId: null }] }]);
  }
});

it("la migración enlaza lo viejo por ejercicio y posición, y no cruza rutinas", async () => {
  const { user, cat, bench, row } = await fixtures();
  const { routineId } = await createRoutine(user.id, { name: "A", exercises: [
    { exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] },
    { exerciseId: row.id, restSeconds: null, notes: null, sets: [target] },
    { exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] },
  ] });
  const r = (await getRoutineForEditor(user.id, routineId)).exercises;
  // Saltó el remo e hizo una serie de más en el segundo press.
  const { activityId } = await createActivity(user.id, workout(cat.id, routineId, [
    { exerciseId: bench.id, notes: null, sets: [done()] },
    { exerciseId: bench.id, notes: null, sets: [done(), done()] },
  ]));
  const free = await createActivity(user.id, workout(cat.id, null, [{ exerciseId: bench.id, notes: null, sets: [done()] }], "libre"));
  for (const sql of backfill()) await prisma.$executeRawUnsafe(sql);
  expect(await links(activityId)).toEqual([
    { routineExerciseId: r[0].id, sets: [{ routineSetId: r[0].sets[0].id }] },
    { routineExerciseId: r[2].id, sets: [{ routineSetId: r[2].sets[0].id }, { routineSetId: null }] },
  ]);
  expect((await links(free.activityId))[0].routineExerciseId).toBeNull();
});
```

- [ ] **Step 4: Implementar.** En `src/schemas/workout.ts`: `routineSetId: z.string().max(64).nullable().optional(),` en la serie y `routineExerciseId: z.string().max(64).nullable().optional(),` en el ejercicio. En `activities/service.ts`:

```ts
/** Series y ejercicios de la rutina a los que se puede enlazar este entrenamiento. */
async function routineLinks(tx: Tx, routineId: string | null | undefined) {
  if (!routineId) return new Map<string, { exerciseId: string; setIds: Set<string> }>();
  const rows = await tx.routineExercise.findMany({ where: { routineId }, select: { id: true, exerciseId: true, sets: { select: { id: true } } } });
  return new Map(rows.map((r) => [r.id, { exerciseId: r.exerciseId, setIds: new Set(r.sets.map((s) => s.id)) }]));
}
```
`writeExercises(tx, activityId, exercises, routineId)` la llama una vez y por ejercicio:

```ts
    const linked = ex.routineExerciseId ? links.get(ex.routineExerciseId) : undefined;
    const link = linked?.exerciseId === ex.exerciseId ? linked : undefined;
    // data: routineExerciseId: link ? ex.routineExerciseId : null,
    // cada serie: routineSetId: s.routineSetId && link?.setIds.has(s.routineSetId) ? s.routineSetId : null,
```
Pasar `input.routineId` en `createActivity` y `updateActivity`. En `getActivityForEdit`: `routineExerciseId: e.routineExerciseId,` y `routineSetId: s.routineSetId,`.

- [ ] **Step 5:** `npx prisma migrate deploy && npx prisma generate`; correr los tests → PASS. Commit: `feat(workouts): link workout sets to their routine set, with backfill`.

---

### Task 3: El borrador lleva los ids y separa las notas

**Files:** Modify `src/features/workout/state.ts`, `useDraftPersistence.ts`, `src/server/routines/service.ts` · Test `state.test.ts`, `src/server/routines/service.int.test.ts`

**Interfaces:** Produces: `ExerciseDraft.routineExerciseId: string | null`, `ExerciseDraft.baseNotes: string | null`, `SetDraft.routineSetId: string | null`.

- [ ] **Step 1: Tests que fallan.** En `state.test.ts`, con una rutina de ejemplo cuyo ejercicio tiene `id: "re1"`, `notes: "Agarre ancho"` y series `id: "rs1"`, `"rs2"`:

```ts
describe("enlaces con la rutina y notas", () => {
  const now = { localDate: "2026-12-26", localTime: "18:00", nowMs: 0 };

  it("al entrenar, la nota base se muestra aparte y la del día arranca vacía", () => {
    const [e] = draftFromRoutine(linked, "live", now).exercises;
    expect(e).toMatchObject({ routineExerciseId: "re1", baseNotes: "Agarre ancho", notes: "" });
    expect(e.sets.map((s) => s.routineSetId)).toEqual(["rs1", "rs2"]);
  });

  it("al editar la rutina, la nota es la base y los ids vuelven al servidor", () => {
    const d = draftFromRoutine(linked, "plan", now);
    expect(d.exercises[0]).toMatchObject({ notes: "Agarre ancho", baseNotes: null });
    const out = toRoutineInput(d).exercises[0];
    expect([out.id, ...out.sets.map((s) => s.id)]).toEqual(["re1", "rs1", "rs2"]);
  });

  it("una serie agregada no hereda el id; reemplazar el ejercicio corta todos", () => {
    let d = draftFromRoutine(linked, "live", now);
    const key = d.exercises[0].key;
    d = workoutReducer(d, { type: "addSet", exerciseKey: key });
    expect(d.exercises[0].sets.map((s) => s.routineSetId)).toEqual(["rs1", "rs2", null]);
    d = workoutReducer(d, { type: "replaceExercise", key, exercise: plank });
    expect(d.exercises[0]).toMatchObject({ routineExerciseId: null, baseNotes: null });
    expect(d.exercises[0].sets.every((s) => s.routineSetId === null)).toBe(true);
  });
});
```
En `routines/service.int.test.ts`:

```ts
it("actualizar desde un entrenamiento conserva las notas base y los ids, y no copia la nota del día", async () => {
  const { user, bench, plank, cat } = await fixtures();
  const base = routineInput(bench.id, plank.id);
  base.exercises = [{ ...base.exercises[1], notes: "Agarre ancho" }];
  const { routineId } = await createRoutine(user.id, base);
  const [before] = (await getRoutineForEditor(user.id, routineId)).exercises;
  await updateRoutineFromWorkout(user.id, routineId, {
    clientRequestId: "x", activityCategoryId: cat.id, localDate: "2026-12-26", localTime: "18:00", durationMinutes: 40, routineId,
    exercises: [{ exerciseId: bench.id, notes: "cuidar las muñecas", routineExerciseId: before.id, sets: [
      { kind: "normal", reps: 12, durationSeconds: null, weightKg: 50, restSeconds: 90, completed: true, routineSetId: before.sets[0].id },
    ] }],
  });
  const [after] = (await getRoutineForEditor(user.id, routineId)).exercises;
  expect(after).toMatchObject({ id: before.id, notes: "Agarre ancho" });
  expect(after.sets.map((s) => [s.id, s.targetReps])).toEqual([[before.sets[0].id, 12]]);
});
```

- [ ] **Step 2:** correr → FAIL.

- [ ] **Step 3: Implementar `state.ts`.**
  - `addExercises`: `routineExerciseId: null, baseNotes: null`. `emptySet`: `routineSetId: null`.
  - `addSet`, en la copia de `last`: `routineSetId: null`.
  - `replaceExercise`: `routineExerciseId: null, baseNotes: null` y en cada serie `routineSetId: null`.
  - `exerciseFromRoutine`: `routineExerciseId: r.id ?? null, notes: mode === "plan" ? (r.notes ?? "") : "", baseNotes: mode === "plan" ? null : r.notes,` y en la serie `routineSetId: t.id ?? null`.
  - `draftFromActivity`: `routineExerciseId: e.routineExerciseId ?? null, baseNotes: null` y `routineSetId: s.routineSetId ?? null`.
  - `toActivityInput`: `routineExerciseId: e.routineExerciseId,` y `routineSetId: s.routineSetId,`.
  - `toRoutineInput`: `id: e.routineExerciseId,` y `id: s.routineSetId,`.
  - `normalizeDraft`: `routineExerciseId: e.routineExerciseId ?? null, baseNotes: e.baseNotes ?? null` y `routineSetId: s.routineSetId ?? null`.

- [ ] **Step 4: `updateRoutineFromWorkout`.** Ampliar el `select` con `exercises: { orderBy: { position: "asc" }, select: { id: true, exerciseId: true, notes: true } }` y en el mapeo:

```ts
      // Las notas del entrenamiento son de ese día: la rutina conserva las suyas.
      const own = current.exercises.find((r) => r.id === e.routineExerciseId) ?? current.exercises.find((r) => r.exerciseId === e.exerciseId);
      // en el objeto: id: own?.id, notes: own?.notes ?? null, y en cada serie id: s.routineSetId
```
Un `own.id` repetido lo ignora `writeExercises` (Task 1).

- [ ] **Step 5:** correr unitarios de `workout` e integración de `routines` → PASS. Commit: `feat(workouts): keep session notes apart from routine notes`.

---

### Task 4: Consultas de historial y notas

**Files:** Create `src/features/workout/server/history.ts`, `history.int.test.ts` · Modify `src/features/workout/types.ts`, `src/server/actions/activities.ts`

**Interfaces:** Consumes: enlaces de la Task 2. Produces: `SetHistoryEntry`, `NoteEntry`, `NotesLog` (README) y

```ts
export async function getRoutineSetHistory(userId: string, routineSetId: string, limit?: number): Promise<SetHistoryEntry[]>; // 20 por defecto
export async function getRoutineNotesLog(userId: string, routineId: string): Promise<NotesLog>;
export async function getRoutineSetHistoryAction(routineSetId: string): Promise<ActionResult<SetHistoryEntry[]>>;
```

- [ ] **Step 1: Tests que fallan** (`history.int.test.ts`, con el mismo encabezado y ayudantes `target`, `done`, `workout` de `routine-links.int.test.ts`; moverlos a `src/server/activities/testing.ts` e importarlos en los dos):

```ts
it("historial de una serie: la más nueva primero, sin otras rutinas, series ni usuarios", async () => {
  const { user, other, cat, bench } = await fixtures();
  const make = async (owner: string, name: string) => {
    const { routineId } = await createRoutine(owner, { name, exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] }] });
    return { routineId, re: (await getRoutineForEditor(owner, routineId)).exercises[0] };
  };
  const a = await make(user.id, "A");
  const b = await make(user.id, "B");
  const train = (r: typeof a, day: string, kg: number) =>
    createActivity(user.id, { ...workout(cat.id, r.routineId, [{ exerciseId: bench.id, notes: null, routineExerciseId: r.re.id, sets: [
      done({ routineSetId: r.re.sets[0].id, weightKg: kg }), done({ routineSetId: r.re.sets[1].id, weightKg: kg + 5 }),
    ] }], `${r.routineId}-${day}`), localDate: day });
  await train(a, "2026-12-01", 40);
  await train(a, "2026-12-08", 42.5);
  await train(b, "2026-12-09", 100);
  const h = await getRoutineSetHistory(user.id, a.re.sets[0].id!);
  expect(h.map((x) => [x.localDate, x.weightKg])).toEqual([["2026-12-08", 42.5], ["2026-12-01", 40]]);
  expect(await getRoutineSetHistory(other.id, a.re.sets[0].id!)).toEqual([]);
  expect(await getRoutineSetHistory(user.id, a.re.sets[0].id!, 1)).toHaveLength(1);
});

it("registro de notas: por ejercicio, sin vacías ni copias de la nota base", async () => {
  const { user, other, cat, bench } = await fixtures();
  const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: "Agarre ancho", sets: [target] }] });
  const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
  for (const [day, notes] of [["2026-12-01", "Agarre ancho"], ["2026-12-05", null], ["2026-12-08", "cuidar las muñecas"], ["2026-12-15", "subir a 45"]] as const) {
    await createActivity(user.id, { ...workout(cat.id, routineId, [{ exerciseId: bench.id, notes, routineExerciseId: re.id, sets: [done()] }], day), localDate: day });
  }
  const log = await getRoutineNotesLog(user.id, routineId);
  expect(log[re.id!].map((n) => [n.localDate, n.note])).toEqual([["2026-12-15", "subir a 45"], ["2026-12-08", "cuidar las muñecas"]]);
  expect(await getRoutineNotesLog(other.id, routineId)).toEqual({});
});
```

- [ ] **Step 2:** correr → FAIL.

- [ ] **Step 3: Implementar** `history.ts`:

```ts
import "server-only";
import { prisma } from "@/src/lib/db";
import { parseDrops } from "@/src/lib/sets";
import { localDateOf } from "@/src/lib/time";
import type { NotesLog, SetHistoryEntry } from "../types";

const HISTORY_LIMIT = 20;
/** Tope de notas por rutina: unos dos años entrenándola dos veces por semana. */
const NOTES_LIMIT = 300;

/** Las últimas veces que el usuario hizo ESA serie de ESA rutina, la más nueva primero. */
export async function getRoutineSetHistory(userId: string, routineSetId: string, limit = HISTORY_LIMIT): Promise<SetHistoryEntry[]> {
  const rows = await prisma.activitySet.findMany({
    where: { routineSetId, completed: true, activityExercise: { activity: { userId } } },
    orderBy: { activityExercise: { activity: { startedAt: "desc" } } },
    take: limit,
    select: {
      kind: true, reps: true, durationSeconds: true, weightKg: true, drops: true,
      activityExercise: { select: { activity: { select: { id: true, startedAt: true, user: { select: { timezone: true } } } } } },
    },
  });
  return rows.map(({ activityExercise: { activity }, drops, ...s }) => ({
    ...s,
    drops: parseDrops(drops),
    activityId: activity.id,
    localDate: localDateOf(activity.startedAt, activity.user.timezone),
  }));
}

/** Notas de cada entrenamiento, por ejercicio de la rutina. Omite las iguales a la nota base: antes se copiaba en cada entrenamiento. */
export async function getRoutineNotesLog(userId: string, routineId: string): Promise<NotesLog> {
  const [rows, base] = await Promise.all([
    prisma.activityExercise.findMany({
      where: { routineExerciseId: { not: null }, notes: { not: null }, activity: { userId, routineId } },
      orderBy: { activity: { startedAt: "desc" } },
      take: NOTES_LIMIT,
      select: { routineExerciseId: true, notes: true, activity: { select: { id: true, startedAt: true, user: { select: { timezone: true } } } } },
    }),
    prisma.routineExercise.findMany({ where: { routineId, routine: { userId } }, select: { id: true, notes: true } }),
  ]);
  const baseNotes = new Map(base.map((b) => [b.id, b.notes?.trim() ?? null]));
  const log: NotesLog = {};
  for (const r of rows) {
    const id = r.routineExerciseId!;
    const note = r.notes!.trim();
    if (!note || !baseNotes.has(id) || note === baseNotes.get(id)) continue;
    (log[id] ??= []).push({ activityId: r.activity.id, localDate: localDateOf(r.activity.startedAt, r.activity.user.timezone), note });
  }
  return log;
}
```
Acción en `src/server/actions/activities.ts`:

```ts
/** Botón de historial de una serie de la rutina. */
export async function getRoutineSetHistoryAction(routineSetId: string): Promise<ActionResult<SetHistoryEntry[]>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idSchema.safeParse(routineSetId);
    if (!id.success) return fail("Datos inválidos");
    return ok(await getRoutineSetHistory(user.id, id.data));
  });
}
```

- [ ] **Step 4:** correr → PASS. Commit: `feat(workouts): per-set history and per-exercise notes log queries`.

---

### Task 5: Historial y notas en pantalla

**Files:** Create `src/features/workout/SetHistorySheet.tsx`, `NotesLogSheet.tsx` · Modify `icons.tsx` (`HistoryIcon`), `format.ts` (`shortDate`), `SetRow.tsx`, `SetTable.tsx`, `ExerciseBlock.tsx`, `WorkoutEditor.tsx`, `LiveWorkoutScreen.tsx`, `src/features/routines-share/RoutineDetailView.tsx`, `app/routines/[id]/page.tsx`, `app/routines/[id]/live/page.tsx`

**Interfaces:** Consumes: Task 4. Produces: `<SetHistoryButton routineSetId label exerciseName className>{children}</SetHistoryButton>`, `<NotesLogButton entries exerciseName />`; `notesLog?: NotesLog` en `WorkoutEditor`, `LiveWorkoutScreen` y `RoutineDetailView`.

- [ ] **Step 1: `shortDate`** en `format.ts`, con test (`shortDate("2026-12-08", "2026-12-26")` → `"8 dic"`; otro año: `shortDate("2025-12-08", "2026-12-26")` → `"8 dic 2025"`):

```ts
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "8 dic", y con el año si no es el de `today`. Recibe fechas locales "YYYY-MM-DD": sin zonas horarias de por medio. */
export function shortDate(localDate: string, today: string): string {
  const [y, m, d] = localDate.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${y === today.slice(0, 4) ? "" : ` ${y}`}`;
}
```

- [ ] **Step 2: `SetHistorySheet.tsx`:**

```tsx
"use client";
import { useState } from "react";
import Link from "next/link";
import { Button, Pill, Sheet, Skeleton } from "@/src/components/ui";
import { getRoutineSetHistoryAction } from "@/src/server/actions/activities";
import { KIND_LABEL, setText, shortDate } from "./format";
import type { SetHistoryEntry } from "./types";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; entries: SetHistoryEntry[] };

/** Botón que abre las últimas veces que se hizo esta serie de esta rutina. Se pide al abrir. */
export function SetHistoryButton({ routineSetId, label, exerciseName, className, children }: {
  routineSetId: string; label: string; exerciseName: string; className?: string; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: "loading" });
  const load = async () => {
    setState({ status: "loading" });
    try {
      const r = await getRoutineSetHistoryAction(routineSetId);
      setState(r.ok ? { status: "ready", entries: r.data } : { status: "error", message: r.error });
    } catch {
      setState({ status: "error", message: "No pudimos cargar el historial. Revisá tu conexión." });
    }
  };
  return (
    <>
      <button type="button" className={className} aria-label={`Historial de la serie ${label} de ${exerciseName}`} title="Historial de esta serie"
        onClick={() => { setOpen(true); void load(); }}>
        {children}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${exerciseName} · Serie ${label}`}>
        {state.status === "loading" ? (
          <div className="space-y-2" aria-busy="true"><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><span className="sr-only">Cargando…</span></div>
        ) : state.status === "error" ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-fg-muted">{state.message}</p>
            <Button variant="secondary" size="sm" onClick={() => void load()}>Reintentar</Button>
          </div>
        ) : state.entries.length === 0 ? (
          <p className="text-sm text-fg-muted">Todavía no hiciste esta serie. Cuando entrenes esta rutina, la vas a ver acá.</p>
        ) : (
          <ol className="divide-y divide-border">
            {state.entries.map((e) => (
              <li key={e.activityId}>
                <Link href={`/workout/${e.activityId}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
                  <span className="w-20 shrink-0 text-fg-subtle">{shortDate(e.localDate, state.entries[0].localDate)}</span>
                  <span className="flex-1 font-semibold tabular-nums">{setText(e)}</span>
                  {e.kind !== "normal" && <Pill>{KIND_LABEL[e.kind]}</Pill>}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Sheet>
    </>
  );
}
```
Durante un entrenamiento, el `Link` saca de la pantalla en vivo (el borrador queda guardado, pero molesta): agregar `linkWorkouts?: boolean` (por defecto `true`) y pasar `false` desde `SetRow`; sin link, la fila es un `<div>` con las mismas clases.

- [ ] **Step 3: `NotesLogSheet.tsx`** con `NotesLogButton`: un `IconButton` con `NoteIcon`, `label={\`Notas de ${exerciseName} (${entries.length})\`}`, que abre un `Sheet` titulado `Notas · ${exerciseName}` con `<ol>` de `shortDate` y el texto (`whitespace-pre-wrap`). Sin notas: "Todavía no dejaste notas. Podés escribir una al entrenar."

- [ ] **Step 4: "Anterior" abre el historial.** En `SetRow` agregar la prop `exerciseName: string` (la pasa `SetTable` con `exercise.exercise.name`). Donde hoy está el `<span>` de "Anterior", si `set.routineSetId`:

```tsx
<SetHistoryButton routineSetId={set.routineSetId} label={label} exerciseName={exerciseName} linkWorkouts={false}
  className="flex h-10 min-w-0 items-center justify-center gap-1 rounded-lg text-xs tabular-nums text-fg-subtle hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
  <span className={cn("truncate", done && "line-through")}>{previous ? setText(previous) : "—"}</span>
  <HistoryIcon size={14} className="shrink-0 text-primary" />
</SetHistoryButton>
```
Sin `routineSetId` queda el `<span>` de hoy. En un dropset, el texto de "Anterior" es solo el primer escalón (`setText({ ...previous, drops: [] })`): las bajadas ya se ven en sus filas.

- [ ] **Step 5: Notas al entrenar** (`ExerciseBlock`, modos `live` y `log`). Prop `notes?: NoteEntry[]`. En el encabezado, antes del menú, `IconButton` con `NoteIcon` y `label={\`Nota de hoy para ${nombre}\`}` que alterna `showNotes`. Debajo del encabezado:

```tsx
{mode !== "plan" && ex.baseNotes && <p className="mb-2 whitespace-pre-line text-sm text-fg-muted">{ex.baseNotes}</p>}
{mode !== "plan" && notes?.[0] && (
  <div className="mb-2 flex items-start gap-2 rounded-lg bg-primary/10 px-3 py-2 text-sm">
    <p className="min-w-0 flex-1"><span className="font-semibold text-primary">{shortDate(notes[0].localDate, today)}:</span> {notes[0].note}</p>
    {notes.length > 1 && <NotesLogButton entries={notes} exerciseName={ex.exercise.name} />}
  </div>
)}
```
`today` = `draft.localDate`, que pasa `WorkoutEditor`. Placeholder del `Textarea` fuera de `plan`: `"Nota de hoy (ej.: cuidar las muñecas la próxima)"`; en `plan`, el actual. `WorkoutEditor` pasa `notes={ex.routineExerciseId ? notesLog?.[ex.routineExerciseId] : undefined}`.

- [ ] **Step 6: Vista de la rutina.** `RoutineDetailView` recibe `notesLog?: NotesLog`. Solo si `isOwner`: cada `Pill` de serie va dentro de `SetHistoryButton` con un `HistoryIcon size={12}` (alto táctil mínimo 40 px: `className="inline-flex min-h-10 items-center"`), y el encabezado del ejercicio suma `NotesLogButton`, siempre visible. Para otros usuarios la vista no cambia.
  - `app/routines/[id]/page.tsx`: `const notesLog = routine.isOwner ? await getRoutineNotesLog(user.id, routine.id) : undefined;`
  - `app/routines/[id]/live/page.tsx`: `const [categories, notesLog] = await Promise.all([listActivityCategoriesForUser(user.id), getRoutineNotesLog(user.id, routine.id)]);`

- [ ] **Step 7:** `npm run typecheck && npm run lint && npm run lint:colors && npm test`. En el navegador a 375 px: la fila en vivo con "102,5×12" y el reloj no desborda; deslizar para eliminar sigue andando sobre "Anterior". Commit: `feat(workouts): set history button and per-session exercise notes`.

---

### Task 6: E2E, revisión y publicación

**Files:** Create `e2e/set-history.spec.ts`

- [ ] **Step 1: E2E:** crear la rutina "Historial E2E" con Press de Banca (50 kg × 10 en la serie 1); en vivo, abrir "Nota de hoy para Press de Banca", escribir "cuidar las muñecas", cambiar la serie 1 a 55 kg, tildarla y terminar (mismos pasos que `live-routine.spec.ts`, con `passCelebration`). Después:

```ts
await page.goto(`/routines/${routineId}`);
await page.getByRole("button", { name: "Historial de la serie 1 de Press de Banca" }).click();
await expect(page.getByRole("dialog", { name: /Serie 1/ })).toContainText("55×10");
await page.keyboard.press("Escape");
await page.getByRole("button", { name: "Notas de Press de Banca (1)" }).click();
await expect(page.getByRole("dialog", { name: /^Notas/ })).toContainText("cuidar las muñecas");

// Editar la rutina no pierde el historial.
await page.goto(`/routines/${routineId}/edit`);
await liveBlock(page, "Press de Banca").getByLabel("Repeticiones de la serie 1", { exact: true }).fill("12");
await page.getByRole("button", { name: "Guardar cambios" }).click();
await page.goto(`/routines/${routineId}`);
await page.getByRole("button", { name: "Historial de la serie 1 de Press de Banca" }).click();
await expect(page.getByRole("dialog", { name: /Serie 1/ })).toContainText("55×10");

// Al volver a entrenar, la última nota aparece como recordatorio.
await page.goto(`/routines/${routineId}/live`);
await expect(liveBlock(page, "Press de Banca")).toContainText("cuidar las muñecas");
```
- [ ] **Step 2:** gates completos en verde. Commit `test(e2e): set history survives routine edits`.
- [ ] **Step 3: Ensayo de la migración.** Medir el `Backfill` en local con los datos de `scripts/perf/seed-perf.ts`: tiene que tardar segundos.
- [ ] **Step 4: Pedir OK al dueño.** Sin OK no se sigue.
- [ ] **Step 5: Producción:** contar entrenamientos con rutina, `prisma migrate deploy`, contar enlazados (solo conteos, sin leer notas), `migrate diff --exit-code`, push, `Vercel=success`, `/api/health` 200. Informar al dueño cuántas series viejas quedaron con historial.
- [ ] **Step 6: Si el `Backfill` falla en TiDB** (el SQL está probado en MySQL 8.4, no en TiDB): las columnas y los índices ya quedaron creados y la app vieja funciona igual. No publicar; correr las dos sentencias a mano hasta corregirlas y cerrar con `npx prisma migrate resolve --applied 20261227120000_routine_links`. Las dos se pueden repetir sin riesgo.
