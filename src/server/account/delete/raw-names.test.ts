import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../../..");
/** `person.ts` es quien decide el texto; `Avatar` recibe un nombre ya resuelto y solo cubre el vacío. */
const ALLOWED = new Set(["src/lib/person.ts", "src/components/ui/Avatar.tsx"]);
const RAW = /(\?\?|\|\|)\s*["'`](Usuario|Sin nombre)["'`]/;

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) return rel === "app/dev" ? [] : sources(rel);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [rel] : [];
  });
}

describe("nombres de personas", () => {
  it("nadie arma el nombre por su cuenta: con una cuenta eliminada diría \"Usuario\"", () => {
    const wrong = [...sources("src"), ...sources("app")].filter((f) => !ALLOWED.has(f) && RAW.test(readFileSync(path.join(ROOT, f), "utf8")));
    expect(wrong).toEqual([]);
  });
});
