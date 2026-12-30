import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInstallOffer } from "./install-offer";

const DAY = 24 * 60 * 60 * 1000;

function storage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-28T15:00:00Z") }));
afterEach(() => void vi.useRealTimers());

describe("cuándo se ofrece instalar la app", () => {
  it("la primera vez, sí", () => {
    expect(createInstallOffer(storage(), storage()).allowed()).toBe(true);
  });

  it("una vez por sesión de navegación, también después de recargar", () => {
    const device = storage();
    const session = storage();
    const offer = createInstallOffer(device, session);
    offer.shown();
    expect(offer.allowed()).toBe(false);
    expect(createInstallOffer(device, session).allowed()).toBe(false);
    expect(createInstallOffer(device, storage()).allowed()).toBe(true);
  });

  it("si la cerraste, no vuelve por 30 días aunque abras otra sesión", () => {
    const device = storage();
    createInstallOffer(device, storage()).dismissed();
    vi.advanceTimersByTime(30 * DAY - 1);
    expect(createInstallOffer(device, storage()).allowed()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(createInstallOffer(device, storage()).allowed()).toBe(true);
  });

  it("respeta a quien ya la había cerrado con la versión anterior", () => {
    const device = storage();
    device.setItem("elbravo:install-dismissed-at", String(Date.now() - DAY));
    expect(createInstallOffer(device, storage()).allowed()).toBe(false);
  });

  it("sin dónde guardar, al menos no insiste mientras la app sigue abierta", () => {
    const blocked = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    for (const act of ["shown", "dismissed"] as const) {
      const offer = createInstallOffer(blocked, blocked);
      expect(offer.allowed()).toBe(true);
      offer[act]();
      expect(offer.allowed()).toBe(false);
    }
  });
});
