# Series, notas, historial, 3D y notificación viva — planes

**Spec:** [`2026-12-26-series-notas-3d-live-design.md`](../../specs/2026-12-26-series-notas-3d-live-design.md)

| Fase | Plan | Depende de | Migra producción | Necesita del dueño |
|---|---|---|---|---|
| 1 | [Dropset y aproximación](fase-1-series.md) | — | Sí | OK para publicar |
| 2 | [Notas e historial por serie](fase-2-notas-historial.md) | 1 | Sí | OK para publicar |
| 3 | [Ejercicios en 3D](fase-3-3d.md) | — | No | OK para subir archivos a R2 y publicar |
| 4 | [App Android con notificación viva](fase-4-android.md) | 1 | No | Android Studio, un celular Android, clave de firma |

## Convenciones del repo (valen para todas las fases)

- Next.js 16.5 App Router, React 19, Tailwind 4 (solo tokens; `npm run lint:colors` prohíbe hex en componentes), Prisma 7 + MySQL 8.4 local / TiDB en producción, Zod 4, Vitest 4, Playwright.
- UI en español rioplatense. Componentes de `src/components/ui`.
- Server Actions: `ActionResult` + `runAction` + `requireUser()` (lo verifica `src/server/actions/auth-coverage.test.ts`).
- Migraciones: generar con `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, guardar en `prisma/migrations/<timestamp>_<nombre>/migration.sql`, escribir los nombres de tabla en PascalCase (`` `ActivitySet` ``) y aplicar con `npx prisma migrate deploy`.
- Gates de cierre de fase, en paralelo donde se pueda: `npm run typecheck`, `npm run lint`, `npm run lint:colors`, `npm test`; después `npm run test:int` y, con el dev server parado, `npm run test:e2e`.
- Commits con `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Push a `main` = deploy a producción. Nunca sin OK del dueño. La migración de producción va **antes** del push.

## Tipos compartidos entre fases

```ts
// src/lib/sets.ts (fase 1)
export type DropStep = { reps: number | null; durationSeconds: number | null; weightKg: number | null };
export const MAX_DROPS = 8;
export function parseDrops(v: unknown): DropStep[];
export function setVolumeKg(s: { reps: number | null; weightKg: number | null; drops?: DropStep[] | null }): number;

// src/features/workout/state.ts
export type SetKind = "warmup" | "approach" | "normal" | "drop" | "failure"; // fase 1
// SetDraft: + drops: DropStep[] (fase 1), + routineSetId: string | null (fase 2)
// ExerciseDraft: + routineExerciseId: string | null, + baseNotes: string | null (fase 2)

// src/features/workout/types.ts (fase 2)
export type SetHistoryEntry = { activityId: string; localDate: string; kind: SetKind; reps: number | null; durationSeconds: number | null; weightKg: number | null; drops: DropStep[] };
export type NoteEntry = { activityId: string; localDate: string; note: string };
export type NotesLog = Record<string, NoteEntry[]>; // por routineExerciseId, la más nueva primero
```
