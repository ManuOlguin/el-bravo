import { afterAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const send = vi.hoisted(() => vi.fn());
vi.mock("@aws-sdk/client-s3", async (orig) => ({
  ...(await orig<typeof import("@aws-sdk/client-s3")>()),
  S3Client: class {
    send = send;
  },
}));

import { listKeys } from "./storage";

for (const k of ["R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_ENDPOINT"]) vi.stubEnv(k, "x");
vi.stubEnv("R2_PUBLIC_BASE_URL", "https://media.test");
beforeEach(() => void send.mockReset());
afterAll(() => vi.unstubAllEnvs());

it("junta todas las páginas", async () => {
  send
    .mockResolvedValueOnce({ Contents: [{ Key: "avatars/u1/a.webp" }], IsTruncated: true, NextContinuationToken: "2" })
    .mockResolvedValueOnce({ Contents: [{ Key: "avatars/u1/b.webp" }], IsTruncated: false });
  expect(await listKeys("avatars/u1/")).toEqual(["avatars/u1/a.webp", "avatars/u1/b.webp"]);
  expect(send.mock.calls.map(([c]) => [c.input.Prefix, c.input.ContinuationToken])).toEqual([["avatars/u1/", undefined], ["avatars/u1/", "2"]]);
});

it("una carpeta vacía no da nada, y sin barra final no pregunta", async () => {
  send.mockResolvedValueOnce({ IsTruncated: false });
  expect(await listKeys("reports/u1/")).toEqual([]);
  await expect(listKeys("avatars/u1")).rejects.toThrow("folder prefix");
  expect(send).toHaveBeenCalledTimes(1);
});
