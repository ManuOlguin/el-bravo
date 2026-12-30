import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { COLORS } from "../scripts/pwa/brand.mjs";

const css = readFileSync("app/globals.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))?.[1];

async function pixels(file: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  return { size: info.width, at };
}

describe("marca", () => {
  it("los colores de los íconos, el arranque y la barra del navegador son los tokens", () => {
    expect(COLORS).toMatchObject({
      bg: token("bg"),
      high: token("primary-high"),
      strong: token("primary-strong"),
      edge: token("primary-edge"),
      ink: token("on-primary"),
    });
    expect(manifest()).toMatchObject({ background_color: token("bg"), theme_color: token("bg") });
    expect(readFileSync("app/layout.tsx", "utf8")).toContain(`themeColor: "${token("bg")}"`);
  });

  it("todo ícono del manifest existe y mide lo que dice", async () => {
    for (const icon of manifest().icons ?? []) {
      const { width, height } = await sharp(`public${icon.src}`).metadata();
      expect(`${width}x${height}`, icon.src).toBe(icon.sizes);
    }
    expect((manifest().icons ?? []).map((i) => i.purpose ?? "any")).toEqual(["any", "any", "maskable", "monochrome"]);
  });

  it("el maskable es opaco y el símbolo entra en el círculo de 340 px que deja el arranque", async () => {
    const { size, at } = await pixels("public/icons/icon-maskable-512.png");
    let farthest = 0;
    // Una sola aserción al final: 262.144 `expect` se pasaban de los 5 s con la máquina cargada.
    let transparent = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [r, , , a] = at(x, y);
        if (a !== 255) transparent++;
        // La tinta del símbolo es casi negra; el fondo lima nunca baja de 150 en rojo.
        if (r < 100) farthest = Math.max(farthest, Math.hypot(x - 255.5, y - 255.5));
      }
    }
    expect(transparent).toBe(0);
    expect(farthest).toBeGreaterThan(130);
    expect(farthest).toBeLessThanOrEqual(170);
  });

  it("el de uso general no es el maskable: tiene forma propia sobre transparente", async () => {
    const { at } = await pixels("public/icons/icon-512.png");
    expect(at(0, 0)[3]).toBe(0);
    expect(at(256, 40)[3]).toBe(255);
  });

  it("el de iOS es opaco hasta la esquina", async () => {
    const { at } = await pixels("public/icons/apple-touch-icon.png");
    expect(at(0, 0)[3]).toBe(255);
  });

  it("el de notificaciones es una silueta blanca sobre transparente", async () => {
    const { size, at } = await pixels("public/icons/badge-96.png");
    let solid = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [r, g, b, a] = at(x, y);
        if (a < 255) continue;
        solid++;
        expect([r, g, b]).toEqual([255, 255, 255]);
      }
    }
    expect(at(0, 0)[3]).toBe(0);
    expect(solid / size ** 2).toBeGreaterThan(0.15);
    expect(solid / size ** 2).toBeLessThan(0.6);
  });

  it("el favicon trae 16, 32 y 48", () => {
    const ico = readFileSync("app/favicon.ico");
    expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, 3]);
    expect([0, 1, 2].map((i) => ico.readUInt8(6 + 16 * i))).toEqual([16, 32, 48]);
  });

  it.each(["public/sw.js", "src/server/notifications/push.ts", "src/features/workout/rest-alerts.ts"])(
    "%s manda la silueta como badge: con el ícono a color, Android muestra un cuadrado blanco",
    (file) => {
      const badge = readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => /^\s*badge: .*\/icons\//.test(line));
      expect(badge).toHaveLength(1);
      expect(badge[0]).toContain('"/icons/badge-96.png"');
    }
  );
});
