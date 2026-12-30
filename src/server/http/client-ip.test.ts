import { describe, expect, it } from "vitest";
import { clientIpFrom } from "./client-ip";
const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });

describe("clientIpFrom", () => {
  it("primero la plataforma; si no, el último salto (el primero lo escribe el cliente)", () => {
    expect(clientIpFrom(h({ "x-vercel-forwarded-for": "1.1.1.1, 9.9.9.9", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(clientIpFrom(h({ "x-real-ip": " 3.3.3.3 " }))).toBe("3.3.3.3");
    expect(clientIpFrom(h({ "x-forwarded-for": "6.6.6.6, 4.4.4.4" }))).toBe("4.4.4.4");
    expect(clientIpFrom(h({}))).toBe("local");
  });
});
