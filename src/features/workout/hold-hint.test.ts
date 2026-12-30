import { describe, expect, it } from "vitest";
import { canShowHint, HOLD_HINT_KEY, hintPending, markHintShown, QUIET_MS, type HintMoment } from "./hold-hint";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}
const blocked = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

describe("el aviso de mantener apretado, una sola vez", () => {
  it("está pendiente hasta que se muestra, y después no vuelve", () => {
    const kv = memory();
    expect(hintPending(kv)).toBe(true);
    expect(markHintShown(kv)).toBe(true);
    expect(kv.data.has(HOLD_HINT_KEY)).toBe(true);
    expect(hintPending(kv)).toBe(false);
  });
  it("sin dónde anotarlo no se muestra: volvería siempre", () => {
    expect(hintPending(blocked)).toBe(false);
    expect(hintPending(null)).toBe(false);
    expect(markHintShown(blocked)).toBe(false);
    expect(markHintShown({ ...memory(), setItem: blocked.setItem })).toBe(false);
  });
});

describe("cuándo", () => {
  const calm: HintMoment = { quietMs: QUIET_MS, touching: false, typing: false, dialogOpen: false, toastUp: false, setInView: true, pageVisible: true };
  it("con una serie a la vista y nadie haciendo nada", () => {
    expect(canShowHint(calm)).toBe(true);
  });
  it.each<Partial<HintMoment>>([{ quietMs: QUIET_MS - 1 }, { touching: true }, { typing: true }, { dialogOpen: true }, { toastUp: true }, { setInView: false }, { pageVisible: false }])("no con %o", (o) => {
    expect(canShowHint({ ...calm, ...o })).toBe(false);
  });
});
