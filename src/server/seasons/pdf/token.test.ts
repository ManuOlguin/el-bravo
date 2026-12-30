import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { signPdfToken, verifyPdfToken } from "./token";

beforeAll(() => {
  vi.stubEnv("JWT_SECRET", "test-secret-test-secret-test-secret");
});

describe("token del PDF", () => {
  it("vale para esa persona, esa temporada y ese pedido, y vence a los 2 minutos", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-01T12:00:00Z") });
    const claims = { seasonId: "s1", userId: "u1", nonce: "n1" };
    const t = await signPdfToken(claims);
    expect(await verifyPdfToken(t)).toEqual(claims);
    vi.setSystemTime(new Date("2026-12-01T12:02:01Z"));
    expect(await verifyPdfToken(t)).toBeNull();
    vi.useRealTimers();
  });
  it("cualquier otra cosa no vale", async () => expect(await verifyPdfToken("hola")).toBeNull());
});
