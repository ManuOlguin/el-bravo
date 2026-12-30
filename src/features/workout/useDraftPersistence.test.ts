import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CHANGELOG_SEEN_KEY } from "@/src/features/home/changelog";
import { restTimerKey } from "./rest-alerts";
import { newDraft, type WorkoutDraft } from "./state";
import { clearAllDrafts, draftKey, hasUnsavedDraft, liveDrafts, normalizeDraft, readDraft, saveDraft, writeDraft } from "./useDraftPersistence";

it("un borrador guardado por la versión anterior (sin bajadas) se puede retomar", () => {
  const old = { exercises: [{ key: "e", sets: [{ key: "s", kind: "drop", reps: 8 }] }] } as unknown as WorkoutDraft;
  expect(normalizeDraft(old).exercises[0].sets[0].drops).toEqual([]);
});

describe("en el teléfono", () => {
  // localStorage mínimo (los tests unitarios corren en Node).
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        get length() {
          return store.size;
        },
        key: (i: number) => [...store.keys()][i] ?? null,
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("borra todos los entrenamientos a medias y sus descansos, y deja las preferencias del teléfono", () => {
    const drafts = [draftKey("log", "new"), draftKey("log", "new-r1"), draftKey("live", "r1"), draftKey("live", "r2")];
    for (const k of drafts) store.set(k, "{}");
    store.set(restTimerKey(draftKey("live", "r1")), "{}");
    // Un descanso puede quedar sin su borrador.
    store.set(restTimerKey(draftKey("live", "r9")), "{}");
    const kept = ["elbravo:rest-sound", "elbravo:rest-notify-asked", CHANGELOG_SEEN_KEY];
    for (const k of kept) store.set(k, "1");

    clearAllDrafts();
    expect([...store.keys()]).toEqual(kept);
  });

  it("con el storage bloqueado no rompe el cierre de sesión", () => {
    (globalThis as { window?: unknown }).window = {
      get localStorage() {
        throw new Error("SecurityError");
      },
    };
    expect(() => clearAllDrafts()).not.toThrow();
    expect(hasUnsavedDraft("ana")).toBe(false);
  });

  it("avisa si hay un registro a medias o uno en vivo que todavía se puede seguir", () => {
    const start = { localDate: "2026-12-28", localTime: "17:00" };
    expect(hasUnsavedDraft("ana")).toBe(false);
    store.set("elbravo:rest-sound", "off");
    store.set(draftKey("log", "new"), "roto");
    expect(hasUnsavedDraft("ana")).toBe(false);

    writeDraft(draftKey("log", "new-r1"), { ...newDraft("log", start), durationMinutes: 47 }, "ana");
    expect(hasUnsavedDraft("ana")).toBe(true);
    clearAllDrafts();

    writeDraft(draftKey("live", "r1"), { ...newDraft("live", start), startedAtMs: Date.now() }, "ana");
    expect(hasUnsavedDraft("ana")).toBe(true);
    // Abierto hace días y sin ninguna serie: la app ya no lo ofrece, así que no se pierde nada.
    writeDraft(draftKey("live", "r1"), { ...newDraft("live", start), startedAtMs: Date.now() - 72 * 3_600_000 }, "ana");
    expect(hasUnsavedDraft("ana")).toBe(false);
  });

  it("una pestaña en blanco y vacía borra solo su propio borrador, no el que otra empezó", () => {
    const key = draftKey("live", "blank");
    const empty = newDraft("live", { localDate: "2026-12-28", localTime: "17:00", nowMs: Date.now() });
    const other = { ...newDraft("live", { localDate: "2026-12-28", localTime: "17:00", nowMs: Date.now() }), exercises: [{ key: "e", exercise: { id: "x" }, sets: [] }] } as unknown as WorkoutDraft;
    saveDraft(key, other, "ana");
    store.set(restTimerKey(key), "{}");
    saveDraft(key, empty, "ana");
    expect(readDraft(key, "ana")?.draft.clientRequestId).toBe(other.clientRequestId);
    expect(store.has(restTimerKey(key))).toBe(true);
    // Quitar el último ejercicio en la misma pestaña sí lo borra.
    saveDraft(key, { ...other, exercises: [] }, "ana");
    expect([...store.keys()]).toEqual([]);
  });

  describe("de quién es", () => {
    const start = { localDate: "2026-12-28", localTime: "17:00" };
    const draft = { ...newDraft("live", start), startedAtMs: Date.now() };
    const key = draftKey("live", "r1");

    it("el propio se lee", () => {
      writeDraft(key, draft, "ana");
      expect(readDraft(key, "ana")?.draft).toEqual({ ...draft, pauses: [] });
      expect(liveDrafts("ana").map((d) => d.routineId)).toEqual(["r1"]);
    });

    it("el de otra persona no se lee, y se borra con su descanso", () => {
      writeDraft(key, draft, "ana");
      store.set(restTimerKey(key), "{}");
      expect(readDraft(key, "beto")).toBeNull();
      expect([...store.keys()]).toEqual([]);

      for (const id of ["r1", "r2", "r3"]) writeDraft(draftKey("live", id), draft, "ana");
      expect(liveDrafts("beto")).toEqual([]);
      expect([...store.keys()]).toEqual([]);
      writeDraft(key, draft, "ana");
      expect(hasUnsavedDraft("beto")).toBe(false);
    });

    it("uno guardado antes de anotar el dueño se sigue leyendo", () => {
      store.set(key, JSON.stringify({ v: 1, savedAt: 5, draft }));
      expect(readDraft(key, "beto")).toEqual({ draft: { ...draft, pauses: [] }, savedAt: 5 });
    });

    it("uno viejo sin la nota para los amigos la recibe vacía", () => {
      const old: Partial<typeof draft> = { ...draft };
      delete old.publicNote;
      store.set(key, JSON.stringify({ v: 1, savedAt: 5, owner: "ana", draft: old }));
      expect(readDraft(key, "ana")?.draft.publicNote).toBe("");
    });

    it("sin saber quién mira, ni se lee ni se borra", () => {
      writeDraft(key, draft, "ana");
      expect(readDraft(key, null)).toBeNull();
      expect(store.has(key)).toBe(true);
    });
  });
});
