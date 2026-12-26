# Fase 1 — Dropset con bajadas y serie de aproximación: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cargar un dropset como una sola serie con varias bajadas (peso y reps cada una) y marcar series de aproximación, al entrenar y en la rutina.

**Architecture:** Una columna JSON por serie (`ActivitySet.drops`, `RoutineSet.targetDrops`) con las bajadas; el primer escalón sigue en las columnas actuales. `src/lib/sets.ts` concentra lectura y volumen. El reducer, los servicios, el formato de texto y la IA suman el campo.

**Tech Stack:** Next.js 16, React 19, Prisma 7, Zod 4, Vitest 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-series-notas-3d-live-design.md` (Fase 1).

## Global Constraints

- Máximo **8** bajadas por serie. Un dropset cuenta como **1 serie**.
- Las bajadas se guardan solo si `kind === "drop"`.
- Tipo nuevo: `approach`, etiqueta "Aproximación", letra `A`. Orden: normal, warmup, approach, drop, failure.
- Texto: `D 8 @ 80 kg > 6 @ 60 kg`; se acepta `>` y `→`.
- En los tipos de entrada (`SetInput`, `RoutineSetInput`, `ParsedSet`) las bajadas son **opcionales**: hay datos y tests sin ese campo. En `SetDraft` son obligatorias (`[]`).
- Un borrador en vivo guardado por la versión anterior tiene que poder retomarse.

## Archivos

| Archivo | Cambio |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/20261226120000_set_drops_approach/migration.sql` | enum y columnas |
| `src/lib/sets.ts` (+ `.test.ts`) | `DropStep`, `parseDrops`, `setVolumeKg` |
| `src/schemas/workout.ts`, `src/schemas/routine.ts` | `drops`, `targetDrops`, `approach` |
| `src/features/workout/state.ts`, `format.ts`, `types.ts`, `useDraftPersistence.ts` | borrador, etiquetas, texto |
| `src/server/activities/service.ts`, `src/server/routines/service.ts`, `src/features/workout/server/queries.ts` | guardar y leer |
| `src/server/stats/getUserStats.ts`, `history.ts`, `src/server/scoring/recompute.ts` | volumen |
| `src/features/workout/SetRow.tsx`, `WorkoutEditor.tsx` | UI |
| `src/features/routines-share/format.ts`, `types.ts`, `match.ts`, `multi.ts`, `src/server/ai/routine-import.ts` | texto e IA |
| `e2e/dropset.spec.ts` | E2E |

---

### Task 1: Datos, esquemas y volumen

**Files:** Create `src/lib/sets.ts`, `src/lib/sets.test.ts`, la migración · Modify `prisma/schema.prisma`, `src/schemas/workout.ts`, `src/schemas/routine.ts`

**Interfaces:** Produces: `DropStep`, `MAX_DROPS`, `parseDrops`, `setVolumeKg` (ver README); `dropStepSchema` y `SetInput.drops?`; `RoutineSetInput.targetDrops?`; `RoutineForEditor.exercises[].sets[].targetDrops?: DropStep[]`.

- [ ] **Step 1: Test que falla** — `src/lib/sets.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseDrops, setVolumeKg } from "./sets";

const step = (reps: number | null, weightKg: number | null) => ({ reps, durationSeconds: null, weightKg });

describe("parseDrops", () => {
  it("null, basura o una lista mal formada → []", () => {
    for (const v of [null, undefined, "x", {}, [{ reps: "a" }]]) expect(parseDrops(v)).toEqual([]);
  });
  it("devuelve las bajadas válidas y corta en 8", () => {
    expect(parseDrops([step(6, 60)])).toEqual([step(6, 60)]);
    expect(parseDrops(Array.from({ length: 12 }, () => step(6, 60)))).toHaveLength(8);
  });
});

describe("setVolumeKg", () => {
  it("suma el primer escalón y todas las bajadas", () => {
    expect(setVolumeKg({ reps: 8, weightKg: 80, drops: [step(6, 60), step(10, 40)] })).toBe(8 * 80 + 6 * 60 + 10 * 40);
  });
  it("sin peso o sin reps no suma; sin bajadas es lo de siempre", () => {
    expect(setVolumeKg({ reps: 8, weightKg: null, drops: [step(null, 60)] })).toBe(0);
    expect(setVolumeKg({ reps: 8, weightKg: 80 })).toBe(640);
    expect(setVolumeKg({ reps: 8, weightKg: 80, drops: null })).toBe(640);
  });
});
```

- [ ] **Step 2:** `npx vitest run --project unit src/lib/sets.test.ts` → FAIL (no existe `./sets`).

- [ ] **Step 3: Implementar** `src/lib/sets.ts`:

```ts
/** Bajadas de un dropset y volumen de una serie. Puro: lo usan el cliente y el servidor. */
import { z } from "zod";

export type DropStep = { reps: number | null; durationSeconds: number | null; weightKg: number | null };
export const MAX_DROPS = 8;

const storedStep = z.object({
  reps: z.number().nullable(),
  durationSeconds: z.number().nullable(),
  weightKg: z.number().nullable(),
});

/** Columna JSON → bajadas. NULL o algo que no se entiende → sin bajadas (nunca rompe la pantalla). */
export function parseDrops(v: unknown): DropStep[] {
  const r = z.array(storedStep).safeParse(v);
  return r.success ? r.data.slice(0, MAX_DROPS) : [];
}

const stepVolume = (s: { reps: number | null; weightKg: number | null }) => (s.reps !== null && s.weightKg !== null ? s.reps * s.weightKg : 0);

/** Kilos movidos: peso × reps del primer escalón más el de cada bajada. */
export function setVolumeKg(s: { reps: number | null; weightKg: number | null; drops?: DropStep[] | null }): number {
  return stepVolume(s) + (s.drops ?? []).reduce((n, d) => n + stepVolume(d), 0);
}
```

- [ ] **Step 4:** correr el test → PASS.

- [ ] **Step 5: Schema de Prisma.** En `prisma/schema.prisma`:

```prisma
enum SetKind {
  warmup
  normal
  drop
  failure
  approach
}
```
En `RoutineSet`, después de `targetWeightKg`: `targetDrops Json? // bajadas de un dropset: DropStep[] (src/lib/sets.ts)`.
En `ActivitySet`, después de `weightKg`: `drops Json? // ídem`.

Migración `prisma/migrations/20261226120000_set_drops_approach/migration.sql` (comparar con la salida de `migrate diff`). `approach` va **al final** del ENUM, en Prisma y en SQL: agregar al final no reescribe la tabla. El orden al tocar la etiqueta lo define `KIND_ORDER`, no este enum.

```sql
-- AlterTable
ALTER TABLE `RoutineSet` ADD COLUMN `targetDrops` JSON NULL,
    MODIFY `kind` ENUM('warmup', 'normal', 'drop', 'failure', 'approach') NOT NULL DEFAULT 'normal';

-- AlterTable
ALTER TABLE `ActivitySet` ADD COLUMN `drops` JSON NULL,
    MODIFY `kind` ENUM('warmup', 'normal', 'drop', 'failure', 'approach') NOT NULL DEFAULT 'normal';
```
Si TiDB rechaza dos cambios en un mismo `ALTER`, ver el Step 7 de la Task 6.

Correr: `npx prisma migrate deploy && npx prisma generate`, y después `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` → sin diferencias.

- [ ] **Step 6: Zod.** En `src/schemas/workout.ts`:

```ts
import { MAX_DROPS } from "@/src/lib/sets";

export const setKindSchema = z.enum(["warmup", "approach", "normal", "drop", "failure"]);

const needsValue = { message: "Cada serie necesita repeticiones o tiempo", path: ["reps"] };
const hasValue = (s: { reps: number | null; durationSeconds: number | null }) => s.reps !== null || s.durationSeconds !== null;

/** Una bajada de un dropset ya hecho: con reps o tiempo, igual que la serie. */
export const dropStepSchema = z
  .object({
    reps: optInt(1, 1000).default(null),
    durationSeconds: optInt(1, 36000).default(null),
    weightKg: optNum(0, 1000).default(null),
  })
  .refine(hasValue, needsValue);
```
En `setInputSchema` agregar `drops: z.array(dropStepSchema).max(MAX_DROPS, \`Máximo ${MAX_DROPS} bajadas\`).optional(),` y usar `.refine(hasValue, needsValue)`.

En `src/schemas/routine.ts`, objetivo sin valores obligatorios:

```ts
const routineDropSchema = z.object({
  reps: optInt(1, 1000, "Mínimo 1 repetición").default(null),
  durationSeconds: optInt(1, 36000, "Mínimo 1 segundo").default(null),
  weightKg: optNum(0, 1000, "El peso no puede ser negativo").default(null),
});
```
En `routineSetInputSchema`: `targetDrops: z.array(routineDropSchema).max(MAX_DROPS).optional(),`. En `RoutineForEditor`, dentro de `sets`: `targetDrops?: DropStep[];`.

- [ ] **Step 7:** `npm run typecheck` va a marcar los `Record<SetKind, …>` de `format.ts` y el tipo de `state.ts`: se resuelven en la Task 2. Commit al terminar la Task 2.

---

### Task 2: Borrador, etiquetas y texto de una serie

**Files:** Modify `src/features/workout/state.ts`, `format.ts`, `types.ts`, `useDraftPersistence.ts` · Test `state.test.ts`, `format.test.ts`, Create `useDraftPersistence.test.ts`

**Interfaces:** Consumes: Task 1. Produces: `SetDraft.drops: DropStep[]`; `blankDrop(): DropStep`; `normalizeDraft(d: WorkoutDraft): WorkoutDraft`; `PreviousSetLike.drops?: DropStep[]`; `PreviousSet.drops: DropStep[]`.

- [ ] **Step 1: Tests que fallan.** En `state.test.ts` (usar los ejercicios de ejemplo del archivo; acá `bench` es uno por reps con peso):

```ts
describe("dropsets", () => {
  const start = () => workoutReducer(newDraft("live", { localDate: "2026-12-26", localTime: "18:00", nowMs: 0 }), { type: "addExercises", exercises: [bench] });
  const first = (d: WorkoutDraft) => d.exercises[0].sets[0];
  const patch = (d: WorkoutDraft, p: Partial<SetDraft>) => workoutReducer(d, { type: "updateSet", exerciseKey: d.exercises[0].key, setKey: first(d).key, patch: p });

  it("pasar a drop agrega una bajada vacía; pasar a otro tipo no pierde las cargadas", () => {
    let d = patch(start(), { kind: "drop" });
    expect(first(d).drops).toEqual([{ reps: null, durationSeconds: null, weightKg: null }]);
    d = patch(d, { drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] });
    d = patch(patch(d, { kind: "failure" }), { kind: "drop" });
    expect(first(d).drops).toEqual([{ reps: 6, durationSeconds: null, weightKg: 60 }]);
  });

  it("guarda las bajadas solo si es drop, sin las vacías, y suman al volumen", () => {
    let d = patch(start(), { kind: "drop", reps: 8, weightKg: 80, completed: true, drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }, blankDrop()] });
    d = { ...d, activityCategoryId: "c", durationMinutes: 30 };
    expect(toActivityInput(d).exercises[0].sets[0].drops).toEqual([{ reps: 6, durationSeconds: null, weightKg: 60 }]);
    expect(draftSummary(d).volumeKg).toBe(1000);
    expect(inputSummary(toActivityInput(d)).volumeKg).toBe(1000);
    const failure = patch(d, { kind: "failure" });
    expect(toActivityInput(failure).exercises[0].sets[0].drops).toBeUndefined();
    expect(draftSummary(failure).volumeKg).toBe(640);
  });

  it("una bajada con peso y sin reps es un error, no se descarta en silencio", () => {
    const d = { ...patch(start(), { kind: "drop", reps: 8, weightKg: 80, completed: true, drops: [{ reps: null, durationSeconds: null, weightKg: 60 }] }), activityCategoryId: "c", durationMinutes: 30 };
    expect(() => toActivityInput(d)).toThrow("Cada serie necesita repeticiones o tiempo");
  });

  it("la rutina guarda y carga las bajadas como objetivo", () => {
    const d = { ...patch({ ...start(), mode: "plan" }, { kind: "drop", reps: 8, weightKg: 80, drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] }), routineName: "Pecho" };
    expect(toRoutineInput(d).exercises[0].sets[0].targetDrops).toEqual([{ reps: 6, durationSeconds: null, weightKg: 60 }]);
  });
});
```

En `format.test.ts`:

```ts
it("aproximación y dropset: etiqueta y texto", () => {
  expect(setLabels([{ kind: "approach" }, { kind: "normal" }, { kind: "drop" }])).toEqual(["A", "1", "D"]);
  expect(["normal", "warmup", "approach", "drop", "failure"].map((k) => nextKind(k as SetKind))).toEqual(["warmup", "approach", "drop", "failure", "normal"]);
  expect(setText({ reps: 8, durationSeconds: null, weightKg: 80, drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] })).toBe("80×8 → 60×6");
});
```

`useDraftPersistence.test.ts`:

```ts
import { expect, it } from "vitest";
import { normalizeDraft } from "./useDraftPersistence";
import type { WorkoutDraft } from "./state";

it("un borrador guardado por la versión anterior (sin bajadas) se puede retomar", () => {
  const old = { exercises: [{ key: "e", sets: [{ key: "s", kind: "drop", reps: 8 }] }] } as unknown as WorkoutDraft;
  expect(normalizeDraft(old).exercises[0].sets[0].drops).toEqual([]);
});
```

- [ ] **Step 2:** `npx vitest run --project unit src/features/workout` → FAIL.

- [ ] **Step 3: `state.ts`.**

```ts
import { setVolumeKg, type DropStep } from "@/src/lib/sets";

export type SetKind = "warmup" | "approach" | "normal" | "drop" | "failure";
// SetDraft: después de weightKg
  /** Bajadas de un dropset (se guardan solo si `kind` es "drop"). */
  drops: DropStep[];

export const blankDrop = (): DropStep => ({ reps: null, durationSeconds: null, weightKg: null });
```
- `emptySet`: `drops: []`.
- `exerciseFromRoutine`: `drops: (t.targetDrops ?? []).map((d) => ({ ...d, weightKg: r.exercise.tracksWeight ? d.weightKg : null })),`
- `draftFromActivity`: `drops: s.drops ?? [],`
- `replaceExercise`, dentro del `map` de series: `drops: a.exercise.tracksWeight ? set.drops : set.drops.map((d) => ({ ...d, weightKg: null })),`
- `updateSet`:

```ts
    case "updateSet":
      return mapSet(s, a.exerciseKey, a.setKey, (set) => {
        const next = { ...set, ...a.patch };
        // Al pasar a drop aparece una bajada para completar.
        return a.patch.kind === "drop" && next.drops.length === 0 ? { ...next, drops: [blankDrop()] } : next;
      });
```
- `toggleSetDone`, en `values`: `{ reps: prev.reps, durationSeconds: prev.durationSeconds, weightKg: prev.weightKg, ...(set.kind === "drop" && prev.kind === "drop" ? { drops: prev.drops } : {}) }`.
- Conversión y volumen:

```ts
const weightOf = (e: ExerciseDraft, kg: number | null) => (e.exercise.tracksWeight && kg !== null && Number.isFinite(kg) ? kg : null);
/** Bajadas a guardar: solo de un dropset. Entrenando se descartan las vacías; en la rutina quedan (dicen cuántas bajadas son). */
function dropsOf(e: ExerciseDraft, s: SetDraft, keepBlank: boolean): DropStep[] | undefined {
  if (s.kind !== "drop") return undefined;
  const drops = s.drops.filter((d) => keepBlank || !isBlank(d)).map((d) => ({ ...d, weightKg: weightOf(e, d.weightKg) }));
  return drops.length ? drops : undefined;
}
```
  En `toActivityInput`: `weightKg: weightOf(e, s.weightKg), drops: dropsOf(e, s, false),`. En `toRoutineInput`: `targetDrops: dropsOf(e, s, true),`.
  En `draftSummary`: `volumeKg += setVolumeKg({ ...s, drops: s.kind === "drop" ? s.drops : [] });`. En `inputSummary`: `volumeKg += setVolumeKg(s);`.

- [ ] **Step 4: `format.ts` y `types.ts`.**

```ts
export type PreviousSetLike = { reps: number | null; durationSeconds: number | null; weightKg: number | null; drops?: DropStep[] };
export const KIND_ORDER: SetKind[] = ["normal", "warmup", "approach", "drop", "failure"];
export const KIND_LETTER: Record<Exclude<SetKind, "normal">, string> = { warmup: "W", approach: "A", drop: "D", failure: "F" };
export const KIND_LABEL: Record<SetKind, string> = { normal: "Normal", warmup: "Calentamiento", approach: "Aproximación", drop: "Drop set", failure: "Al fallo" };
```
Renombrar el `setText` actual a `stepText` (privado) y:

```ts
/** Texto compacto de una serie: "40×10", "×12", "45 s"; un dropset encadena sus bajadas: "80×8 → 60×6". */
export function setText(s: PreviousSetLike): string {
  return [s, ...(s.drops ?? [])].map(stepText).join(" → ");
}
```
En `types.ts`: `PreviousSet` suma `drops: DropStep[]`.

- [ ] **Step 5: `useDraftPersistence.ts`.**

```ts
/** Completa los campos que no existían cuando se guardó el borrador, para no perder un entrenamiento en curso al actualizar. */
export function normalizeDraft(d: WorkoutDraft): WorkoutDraft {
  return { ...d, exercises: d.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, drops: Array.isArray(s.drops) ? s.drops : [] })) })) };
}
```
En `readDraft`: `return { draft: normalizeDraft(parsed.draft), savedAt: parsed.savedAt };`. **No** subir `VERSION`: descartaría los borradores en curso.

- [ ] **Step 6:** `npx vitest run --project unit src/features/workout src/lib` → PASS. Commit:

```bash
git add prisma src/lib src/schemas src/features/workout
git commit -m "feat(sets): approach sets and dropset steps in the schema and workout state"
```

---

### Task 3: Guardar, leer y sumar en el servidor

**Files:** Modify `src/server/activities/service.ts`, `src/server/routines/service.ts`, `src/features/workout/server/queries.ts`, `src/server/stats/getUserStats.ts`, `src/server/stats/history.ts`, `src/server/scoring/recompute.ts` · Test `src/server/activities/service.int.test.ts`, `src/server/routines/service.int.test.ts`

**Interfaces:** Consumes: `parseDrops`, `setVolumeKg`. Produces: todas las lecturas de series devuelven `drops: DropStep[]` (entrenamientos) o `targetDrops: DropStep[]` (rutinas).

- [ ] **Step 1: Tests que fallan.** En `routines/service.int.test.ts`:

```ts
it("las bajadas de un dropset se guardan, se copian y se actualizan desde un entrenamiento", async () => {
  const { user, bench, cat } = await fixtures();
  const drops = [{ reps: 6, durationSeconds: null, weightKg: 60 }];
  const { routineId } = await createRoutine(user.id, {
    name: "Drop", exercises: [{ exerciseId: bench.id, restSeconds: 90, notes: null, sets: [
      { kind: "approach", targetReps: 5, targetDurationSeconds: null, targetWeightKg: 60, restSeconds: null },
      { kind: "drop", targetReps: 8, targetDurationSeconds: null, targetWeightKg: 80, restSeconds: null, targetDrops: drops },
    ] }],
  });
  const setsOf = async (id: string) => (await getRoutineForEditor(user.id, id)).exercises[0].sets;
  expect((await setsOf(routineId)).map((s) => [s.kind, s.targetDrops])).toEqual([["approach", []], ["drop", drops]]);
  const copy = await copyRoutine(user.id, routineId);
  expect((await setsOf(copy.routineId))[1].targetDrops).toEqual(drops);
  const done = [{ reps: 5, durationSeconds: null, weightKg: 65 }];
  await updateRoutineFromWorkout(user.id, routineId, {
    clientRequestId: "x", activityCategoryId: cat.id, localDate: "2026-12-26", localTime: "18:00", durationMinutes: 40, routineId,
    exercises: [{ exerciseId: bench.id, notes: null, sets: [{ kind: "drop", reps: 8, durationSeconds: null, weightKg: 82.5, restSeconds: 90, completed: true, drops: done }] }],
  });
  expect((await setsOf(routineId))[0].targetDrops).toEqual(done);
});
```

En `activities/service.int.test.ts` (importar `getUserStats` de `@/src/server/stats`):

```ts
it("un dropset guarda sus bajadas, vuelve al editar y suma volumen contando 1 serie", async () => {
  const { user, cat, ex } = await fixtures();
  const drops = [{ reps: 6, durationSeconds: null, weightKg: 60 }];
  const { activityId } = await createActivity(user.id, {
    clientRequestId: "drop-1", activityCategoryId: cat.id, localDate: "2026-12-26", localTime: "18:00", durationMinutes: 40, routineId: null, notes: null,
    exercises: [{ exerciseId: ex.id, notes: null, sets: [{ kind: "drop", reps: 8, durationSeconds: null, weightKg: 80, restSeconds: null, completed: true, drops }] }],
  });
  expect((await getActivityForEdit(user.id, activityId)).exercises[0].sets[0].drops).toEqual(drops);
  const stats = await getUserStats(user.id);
  expect(stats.totals).toMatchObject({ sets: 1, volumeKg: 1000 });
});
```
- [ ] **Step 2:** `npx vitest run --project integration src/server/activities/service.int.test.ts src/server/routines/service.int.test.ts` → FAIL.

- [ ] **Step 3: Escrituras.** Prisma no acepta `null` en una columna JSON al crear; omitir el campo la deja en NULL.
  - `activities/service.ts` `writeExercises`: `drops: s.kind === "drop" && s.drops?.length ? s.drops : undefined,`
  - `routines/service.ts` `writeExercises`: `targetDrops: s.kind === "drop" && s.targetDrops?.length ? s.targetDrops : undefined,`
  - `copyRoutine`, en el `sets: e.sets.map(…)` que arma la copia: `targetDrops: parseDrops(s.targetDrops),`
  - `updateRoutineFromWorkout`: `targetDrops: s.drops,`

- [ ] **Step 4: Lecturas.**
  - `toRoutineForEditor`: `targetDrops: parseDrops(s.targetDrops),`
  - `getActivityForEdit`: `drops: parseDrops(s.drops),`
  - `getLastPerformance`: `select` con `drops: true` y `out[r.exerciseId] = r.sets.map((s) => ({ ...s, drops: parseDrops(s.drops) }));`
  - `getWorkoutDetail`: `select` con `drops: true` y, en el retorno, `sets: e.sets.map((s) => ({ ...s, drops: parseDrops(s.drops) }))`.

- [ ] **Step 5: Volumen.** Agregar `drops: true` (y `reps`/`weightKg` donde falten) a los tres `select` y reemplazar la cuenta:
  - `getUserStats.ts`: `agg.volumeKg += setVolumeKg({ ...s, drops: parseDrops(s.drops) });`
  - `history.ts`: `sets.reduce((acc, s) => acc + setVolumeKg({ ...s, drops: parseDrops(s.drops) }), 0)`
  - `recompute.ts`: `e.volumeKg += setVolumeKg({ ...s, drops: parseDrops(s.drops) });`

- [ ] **Step 6:** correr los dos archivos y `src/server/stats src/server/scoring` de integración → PASS. Commit:

```bash
git add src/server src/features/workout/server
git commit -m "feat(sets): persist dropset steps and count them in volume"
```

---

### Task 4: Cargar las bajadas en pantalla

**Files:** Modify `src/features/workout/SetRow.tsx`, `src/features/workout/WorkoutEditor.tsx`

**Interfaces:** Consumes: `SetDraft.drops`, `blankDrop`, `MAX_DROPS`. Produces: etiquetas accesibles que usa el E2E: `Kilos de la bajada N de la serie L`, `Repeticiones de la bajada N de la serie L` (o `Segundos…`), botones `Agregar bajada a la serie L` y `Quitar última bajada de la serie L`.

- [ ] **Step 1: Color del tipo nuevo** en el botón de tipo: `set.kind === "approach" && "bg-surface-3 text-warning",` (entre el gris de una serie normal y el naranja del calentamiento; no hay token azul).

- [ ] **Step 2: Filas de bajada.** En `SetRow.tsx`, después del `<div>` de la grilla (dentro del contenedor `overflow-hidden`, fuera del que se desliza):

```tsx
{set.kind === "drop" && (
  <div className={cn("space-y-1 bg-surface-1 pb-1", done && "bg-primary/10")}>
    {set.drops.map((d, i) => {
      const prev = previous?.drops?.[i];
      const change = (patch: Partial<DropStep>) => onChange({ drops: set.drops.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
      return (
        <div key={i} className={cn("grid items-center gap-1.5 px-1", setGridClass(mode))}>
          <span className="text-center text-sm font-bold text-primary" aria-hidden="true">↳</span>
          {mode !== "plan" && <span className="truncate text-center text-xs tabular-nums text-fg-subtle">{prev ? setText(prev) : "—"}</span>}
          {tracksWeight ? (
            <NumberInput
              value={d.weightKg}
              onChange={(v) => change({ weightKg: v })}
              min={0}
              max={1000}
              aria-label={`Kilos de la bajada ${i + 1} de la serie ${label}`}
              placeholder={prev?.weightKg != null ? formatKg(prev.weightKg) : "kg"}
              className={compactInput}
            />
          ) : (
            <span className="grid h-10 place-items-center text-sm text-fg-subtle" aria-hidden="true">—</span>
          )}
          <NumberInput
            value={d[valueKey]}
            onChange={(v) => change({ [valueKey]: v === null ? null : Math.round(v) })}
            min={1}
            max={measure === "duration" ? 36000 : 1000}
            step={1}
            aria-label={`${measure === "duration" ? "Segundos" : "Repeticiones"} de la bajada ${i + 1} de la serie ${label}`}
            placeholder={prev?.[valueKey] != null ? String(prev[valueKey]) : measure === "duration" ? "s" : "reps"}
            className={compactInput}
          />
        </div>
      );
    })}
    <div className="flex gap-2 pl-12">
      <button
        type="button"
        disabled={set.drops.length >= MAX_DROPS}
        onClick={() => onChange({ drops: [...set.drops, blankDrop()] })}
        aria-label={`Agregar bajada a la serie ${label}`}
        className="h-9 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
      >
        + Bajada
      </button>
      {set.drops.length > 0 && (
        <button
          type="button"
          onClick={() => onChange({ drops: set.drops.slice(0, -1) })}
          aria-label={`Quitar última bajada de la serie ${label}`}
          className="h-9 rounded-lg px-3 text-xs font-semibold text-fg-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          − Quitar
        </button>
      )}
    </div>
  </div>
)}
```
Imports: `import { MAX_DROPS, type DropStep } from "@/src/lib/sets";` y `import { blankDrop, … } from "./state";`.

- [ ] **Step 3: Tildar una serie vacía** copia también las bajadas de la última vez. En `WorkoutEditor.tsx`, dentro de `patch`: `...(set.kind === "drop" && prev.drops?.length ? { drops: prev.drops } : {}),`.

- [ ] **Step 4:** `npm run typecheck && npm run lint && npm run lint:colors`. Mirar en el navegador a 375 px, en los modos rutina, registrar y en vivo: nada se corta, el deslizar para eliminar sigue andando y no hay scroll horizontal. Commit:

```bash
git add src/features/workout
git commit -m "feat(sets): enter weight and reps for each dropset step"
```

---

### Task 5: Texto de WhatsApp e importar con IA

**Files:** Modify `src/features/routines-share/types.ts`, `format.ts`, `match.ts`, `multi.ts`, `src/server/ai/routine-import.ts` · Test `format.test.ts`, `match.test.ts`, `src/server/ai/routine-import.test.ts`

**Interfaces:** Consumes: `DropStep`. Produces: `ParsedSet.drops?: DropStep[]`.

- [ ] **Step 1: Tests que fallan.** En `format.test.ts`:

```ts
it("dropset y aproximación: ida y vuelta", () => {
  const line = "Press de Banca — A 5 @ 60 kg, D 8 @ 80 kg > 6 @ 60 kg > 10 @ 40 kg";
  const [e] = parseRoutineText(line).exercises;
  expect(e.sets).toEqual([
    { kind: "approach", reps: 5, durationSeconds: null, weightKg: 60 },
    { kind: "drop", reps: 8, durationSeconds: null, weightKg: 80, drops: [
      { reps: 6, durationSeconds: null, weightKg: 60 }, { reps: 10, durationSeconds: null, weightKg: 40 },
    ] },
  ]);
});
it("acepta → y repeticiones de un dropset; sin prefijo también es drop", () => {
  const [e] = parseRoutineText("Curl — 2×10 @ 20 kg → 8 @ 15 kg").exercises;
  expect(e.sets).toHaveLength(2);
  expect(e.sets[1]).toMatchObject({ kind: "drop", drops: [{ reps: 8, weightKg: 15 }] });
});
it("oneSetText escribe las bajadas", () => {
  expect(oneSetText({ kind: "drop", targetReps: 8, targetDurationSeconds: null, targetWeightKg: 80, restSeconds: null, targetDrops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] }))
    .toBe("D 8 @ 80 kg > 6 @ 60 kg");
});
```
En `routine-import.test.ts`, con el armado de respuesta falsa que ya usa el archivo, un grupo `{ count: 1, kind: "drop", reps: 8, durationSeconds: null, weightKg: 80, drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] }` tiene que llegar a `parsed.exercises[0].sets[0].drops`; y un grupo `kind: "normal"` con `drops` no vacío, sin `drops`.

- [ ] **Step 2:** correrlos → FAIL.

- [ ] **Step 3: `format.ts`.** `KIND_PREFIX = { w: "warmup", a: "approach", d: "drop", f: "failure" }`; `PREFIX` suma `approach: "A "`; la regex del prefijo pasa a `/^([wadf])\s+/i`. Renombrar `parseOneSet` a `parseStep` y agregar:

```ts
/** Una serie; un dropset encadena sus bajadas con ">" (o "→"): "D 8 @ 80 kg > 6 @ 60 kg". */
function parseOneSet(raw: string): ParsedSet | null {
  const steps = raw.split(/\s*[>→]\s*/).slice(0, MAX_DROPS + 1).map(parseStep);
  const [first, ...rest] = steps;
  if (!first || rest.some((s) => s === null)) return null;
  if (rest.length === 0) return first;
  return { ...first, kind: "drop", drops: rest.map((s) => ({ reps: s!.reps, durationSeconds: s!.durationSeconds, weightKg: s!.weightKg })) };
}
```
En `oneSetText`, separar el cuerpo sin prefijo en `stepText({ reps, durationSeconds, weightKg }: DropStep)` y devolver:

```ts
const steps = [{ reps: s.targetReps, durationSeconds: s.targetDurationSeconds, weightKg: s.targetWeightKg }, ...(s.kind === "drop" ? (s.targetDrops ?? []) : [])];
return prefix + steps.map(stepText).join(" > ");
```

- [ ] **Step 4: `match.ts` y `multi.ts`:** en los dos mapas de `ParsedSet` a serie objetivo, agregar `...(s.drops?.length ? { targetDrops: s.drops } : {})`. En `newExerciseFromName`, `tracksWeight` ya mira el primer escalón: alcanza.

- [ ] **Step 5: IA.** `SET_KINDS = ["warmup", "approach", "normal", "drop", "failure"]`. En `setGroup`: `required` suma `"drops"` y `properties` suma:

```ts
drops: {
  type: "array",
  items: { type: "object", additionalProperties: false, required: ["reps", "durationSeconds", "weightKg"],
    properties: { reps: nullable("integer"), durationSeconds: nullable("integer"), weightKg: nullable("number") } },
},
```
En `aiSetGroupSchema`: `drops: z.array(z.object({ reps: nullableInt(1, 1000), durationSeconds: nullableInt(1, 36000), weightKg: z.number().min(0).max(1000).nullable().catch(null) })).catch([]).transform((d) => d.slice(0, MAX_DROPS)),`. En `toSets`: `...(g.kind === "drop" && g.drops.length ? { drops: g.drops } : {}),`.

En `SYSTEM`, reemplazar la línea de `kind` por:

```ts
  "  Máximo 30 series en total por ejercicio. kind: \"warmup\" (calentamiento), \"approach\" (series de aproximación, antes de las efectivas),",
  "  \"drop\" (drop set, serie descendente), \"failure\" solo si dice \"al fallo\" o \"fallo\"; si no, \"normal\".",
  "  drops: solo para kind \"drop\", las bajadas DESPUÉS del primer peso, en orden (\"80x8 + 60x6 + 40x10\" → reps 8, weightKg 80 y dos drops). Un dropset es UN grupo",
  "  con count 1, no una serie por bajada. En los demás casos, drops vacío.",
```

- [ ] **Step 6:** `npx vitest run --project unit src/features/routines-share src/server/ai` → PASS. Prueba real contra OpenAI con la key local, una sola llamada: "Press banca: aproximación 1x5 60kg, drop set 80x8 + 60x6 + 40x10" → 1 `approach` y 1 `drop` con 2 bajadas. Commit:

```bash
git add src/features/routines-share src/server/ai
git commit -m "feat(import): dropset steps and approach sets in text and AI import"
```

---

### Task 6: E2E, revisión y publicación

**Files:** Create `e2e/dropset.spec.ts`

- [ ] **Step 1: E2E** (usa el usuario `rita` y los ayudantes de `live-routine.spec.ts`; mover `addExercise` y `liveBlock` a `e2e/fixtures/helpers.ts` e importarlos en los dos):

```ts
import { expect, test } from "@playwright/test";
import { addExercise, liveBlock, login } from "./fixtures/helpers";

test("dropset: se arma en la rutina, se entrena y queda en el resumen", async ({ page }) => {
  await login(page, "rita");
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Drop E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = liveBlock(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("80");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("8");
  // Normal → Calentamiento → Aproximación → Drop set
  await bench.getByRole("button", { name: /^Serie 1, Normal/ }).click();
  await bench.getByRole("button", { name: /^Serie W, Calentamiento/ }).click();
  await bench.getByRole("button", { name: /^Serie A, Aproximación/ }).click();
  await bench.getByLabel("Kilos de la bajada 1 de la serie D").fill("60");
  await bench.getByLabel("Repeticiones de la bajada 1 de la serie D").fill("6");
  await page.getByRole("button", { name: "Crear rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);

  await page.getByRole("listitem").filter({ hasText: "Drop E2E" }).getByRole("link", { name: "Empezar" }).click();
  const live = liveBlock(page, "Press de Banca");
  await expect(live.getByLabel("Kilos de la bajada 1 de la serie D")).toHaveValue("60");
  await live.getByRole("button", { name: "Marcar serie D como hecha" }).click();
  // 80×8 + 60×6 = 1.000 kg y cuenta como una serie.
  await expect(page.getByText(/^1\/3 series · 1\.000 kg/)).toBeVisible();
});
```

- [ ] **Step 2:** gates completos (README). Todo en verde.
- [ ] **Step 3:** revisión visual a 375 px: rutina en lectura, entrenamiento guardado, "Compartir" de una rutina con dropset y volver a importarla.
- [ ] **Step 4:** commit `test(e2e): dropset from routine to live workout`.
- [ ] **Step 5: Pedir OK al dueño.** Sin OK no se sigue.
- [ ] **Step 6: Producción:** `prisma migrate deploy` con `DATABASE_URL` de `.env.production.local` (sin imprimirla), `migrate diff --exit-code` sin diferencias, push a `main`, esperar `Vercel=success`, `/api/health` 200.
- [ ] **Step 7:** si TiDB rechaza el `ALTER` combinado, no quedó nada a medias (falla la sentencia entera): separar en cuatro sentencias, `npx prisma migrate resolve --rolled-back 20261226120000_set_drops_approach` y repetir.
