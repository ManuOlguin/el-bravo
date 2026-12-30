import { describe, it, expect } from "vitest";
import { activityInputSchema, cleanPublicNote, PUBLIC_NOTE_MAX, workoutNotesSchema } from "./workout";

const base = {
  clientRequestId: "req-1", activityCategoryId: "cat1", localDate: "2026-10-30", localTime: "18:00",
  durationMinutes: 70, exercises: [],
};

describe("activityInputSchema", () => {
  it("acepta una actividad sin ejercicios (running, yoga)", () => {
    expect(activityInputSchema.safeParse(base).success).toBe(true);
  });
  it("acepta series por repeticiones con peso y por tiempo", () => {
    const r = activityInputSchema.safeParse({ ...base, exercises: [
      { exerciseId: "e1", sets: [{ kind: "normal", reps: 10, weightKg: 40, completed: true }, { kind: "normal", reps: 8, weightKg: 45, completed: true }] },
      { exerciseId: "e2", sets: [{ kind: "normal", durationSeconds: 60, completed: true }] },
    ] });
    expect(r.success).toBe(true);
  });
  it("rechaza una serie sin reps ni tiempo, con mensaje en español", () => {
    const r = activityInputSchema.safeParse({ ...base, exercises: [{ exerciseId: "e1", sets: [{ kind: "normal", completed: true }] }] });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("Cada serie necesita repeticiones o tiempo");
  });
  it("rechaza duración fuera de rango y fecha mal formada", () => {
    expect(activityInputSchema.safeParse({ ...base, durationMinutes: 0 }).success).toBe(false);
    expect(activityInputSchema.safeParse({ ...base, durationMinutes: 1441 }).success).toBe(false);
    expect(activityInputSchema.safeParse({ ...base, localDate: "30/10/2026" }).success).toBe(false);
  });
  it("coacciona strings numéricos y trata '' como null", () => {
    const r = activityInputSchema.parse({ ...base, durationMinutes: "45", exercises: [{ exerciseId: "e1", sets: [{ kind: "normal", reps: "10", weightKg: "", completed: true }] }] });
    expect(r.durationMinutes).toBe(45);
    expect(r.exercises[0].sets[0]).toMatchObject({ reps: 10, weightKg: null });
  });
  it("cada límite tiene su mensaje en español", () => {
    const set = { kind: "normal", reps: 8 };
    const message = (over: object, n = 1) => {
      const sets = Array.from({ length: n }, () => ({ ...set, ...over }));
      return activityInputSchema.safeParse({ ...base, exercises: [{ exerciseId: "e1", sets }] }).error?.issues[0].message;
    };
    expect(message({ reps: 0 })).toBe("Mínimo 1 repetición");
    expect(message({ reps: 1001 })).toBe("Máximo 1000 repeticiones");
    expect(message({ durationSeconds: 0 })).toBe("Mínimo 1 segundo");
    expect(message({ durationSeconds: 36001 })).toBe("Máximo 10 horas");
    expect(message({ weightKg: -1 })).toBe("El peso no puede ser negativo");
    expect(message({ weightKg: 1001 })).toBe("Máximo 1000 kg");
    expect(message({ restSeconds: -1 })).toBe("El descanso no puede ser negativo");
    expect(message({ restSeconds: 3601 })).toBe("Descanso: máximo 1 hora");
    expect(message({ drops: [{ reps: 0 }] })).toBe("Mínimo 1 repetición");
    expect(message({}, 31)).toBe("Máximo 30 series por ejercicio");
    const exercises = Array.from({ length: 41 }, () => ({ exerciseId: "e1", sets: [set] }));
    expect(activityInputSchema.safeParse({ ...base, exercises }).error?.issues[0].message).toBe("Máximo 40 ejercicios");
  });
});

const withName = (customCategoryName?: string | null) =>
  activityInputSchema.safeParse({
    clientRequestId: "r", activityCategoryId: "c", localDate: "2026-11-04", localTime: "18:00", durationMinutes: 30, customCategoryName,
  });

describe("customCategoryName", () => {
  it("limpia espacios y caracteres de control", () => {
    expect(withName("  Pádel\n\u200b  mixto ").data?.customCategoryName).toBe("Pádel mixto");
  });
  it("un emoji compuesto queda entero", () => {
    const family = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    const judoka = "\u{1F93C}\u{1F3FD}\u200D\u2642\uFE0F";
    const heart = "\u2764\uFE0F\u200D\u{1F525}";
    const redHead = "\u{1F469}\u200D\u{1F9B0}";
    const name = `Judo ${family} ${judoka}${heart} ${redHead}`;
    expect(withName(name).data?.customCategoryName).toBe(name);
  });
  it("fuera de un emoji no pasan ni los invisibles ni los que dan vuelta el texto", () => {
    expect(withName("Yo\u202Ega\u2066 \u200Dx\u200Dy \u{1F468}\u200Dz \u{1F468}\u202E\u200D\u{1F469}").data?.customCategoryName).toBe(
      "Yo ga x y \u{1F468} z \u{1F468} \u{1F469}"
    );
  });
  it("acepta 40 caracteres y rechaza 41", () => {
    expect(withName("a".repeat(40)).success).toBe(true);
    expect(withName("a".repeat(41)).success).toBe(false);
  });
  it("puede faltar o ser null", () => {
    expect(withName().success).toBe(true);
    expect(withName(null).success).toBe(true);
  });
});

const noteBase = { clientRequestId: "r1", activityCategoryId: "c1", localDate: "2026-12-29", localTime: "18:00", durationMinutes: 40 };

describe("la nota para los amigos", () => {
  it("se limpia: sin espacios de más, sin más de un renglón vacío, sin caracteres de control ni de dirección", () => {
    expect(cleanPublicNote("  Hoy   salió\t todo \r\n\r\n\r\n\r\n bien \u202E\u0007 ")).toBe("Hoy salió todo\n\nbien");
  });
  it("un emoji compuesto queda entero", () => expect(cleanPublicNote("💪🏽 👨‍👩‍👧")).toBe("💪🏽 👨‍👩‍👧"));
  it(`entra hasta ${PUBLIC_NOTE_MAX} y no más`, () => {
    expect(activityInputSchema.safeParse({ ...noteBase, publicNote: "a".repeat(PUBLIC_NOTE_MAX) }).success).toBe(true);
    const long = activityInputSchema.safeParse({ ...noteBase, publicNote: "a".repeat(PUBLIC_NOTE_MAX + 1) });
    expect(long.success).toBe(false);
  });
  it("sin mandarla queda sin definir: el servidor no la toca", () => expect(activityInputSchema.parse(noteBase).publicNote).toBeUndefined());
  it("las dos notas juntas: vacías son null", () =>
    expect(workoutNotesSchema.parse({ publicNote: "  ", privateNote: " subir 2,5 kg " })).toEqual({ publicNote: null, privateNote: "subir 2,5 kg" }));
});
