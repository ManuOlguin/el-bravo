import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LiveExercise } from "./live/LiveExercise";
import { LogExercise } from "./log/LogExercise";
import { SetChip } from "./SetChip";
import type { ExerciseDraft, SetDraft, SetKind } from "./state";

vi.mock("@/src/features/exercises", () => ({ ExerciseNameButton: ({ name }: { name: string }) => name }));
vi.mock("./SetHistoryList", () => ({ SetHistoryList: () => null }));

const set = (key: string, kind: SetKind): SetDraft =>
  ({ key, routineSetId: `r-${key}`, kind, weightKg: 40, reps: 10, durationSeconds: null, drops: [], completed: false, completedAt: null }) as unknown as SetDraft;
const exercise = {
  key: "e",
  notes: "",
  restSeconds: 90,
  exercise: { id: "x", name: "Press", measureType: "reps", tracksWeight: true },
  sets: [set("a", "warmup"), set("b", "normal"), set("c", "normal"), set("d", "normal")],
} as unknown as ExerciseDraft;
const noop = () => {};

/** Lo que muestra cada número y con qué nombre lo lee el lector de pantalla. */
const shown = (out: string) => [...out.matchAll(/aria-label="Tipo de la serie (\w+) de Press"[^>]*><span class="([^"]*)">(\w+)</g)].map((m) => [m[1], m[3]]);
const same = [["W", "W"], ["1", "1"], ["2", "2"], ["3", "3"]];

describe("la ficha del número", () => {
  it("es un botón de 44 px o más, con fondo y sin borde: no parece un campo", () => {
    const out = html(h(SetChip, { label: "W", name: "Tipo de la serie W", onClick: noop }));
    expect(out).toMatch(/<button[^>]*min-h-\[48px\] w-\[44px\]/);
    expect(out).toMatch(/<span class="[^"]*bg-fg\//);
    expect(out).not.toMatch(/border|ring|outline/);
  });
});

describe("con un calentamiento adelante, cada serie se llama como se ve", () => {
  it("en vivo", () => {
    const out = html(
      h(LiveExercise, { exercise, routineName: "R", today: "2026-01-01", notesLog: [], nextSetKey: "a", collapsed: false, onExpand: noop, dispatch: noop, onSetDone: () => ({ ok: true as const, patch: {} }), onReplace: noop, undoable: noop })
    );
    expect(shown(out)).toEqual(same);
    expect(out).toContain('aria-label="Kilos, serie 3 de Press"');
    expect(out).toContain('aria-label="Serie 3 de Press hecha"');
    expect(out).not.toContain("serie 4");
  });
  it("al registrar", () => {
    const out = html(h(LogExercise, { exercise, errorIndex: 0, errors: {}, dispatch: noop, undoable: noop }));
    expect(shown(out)).toEqual(same);
    expect(out).not.toContain("serie 4");
  });
});
