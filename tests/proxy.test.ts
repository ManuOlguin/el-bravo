import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const location = async (path: string) => (await proxy(new NextRequest(`http://localhost${path}`))).headers.get("location");

describe("proxy sin sesión", () => {
  it("/groups/join es pública solo con código", async () => {
    expect(await location("/groups/join?code=ABCD2345")).toBeNull();
    expect(await location("/groups/join")).toContain("/login?next=");
    expect(await location("/groups/join?code=")).toContain("/login?next=");
    expect(await location("/groups/join?token=x")).toContain("/login?next=");
  });
  it("el resto de los grupos sigue pidiendo sesión", async () => {
    for (const p of ["/groups", "/groups/new?code=ABCD2345", "/group/x?code=ABCD2345"]) expect(await location(p)).toContain("/login?next=");
  });
});
