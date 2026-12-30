#!/usr/bin/env node
// Genera todos los íconos a partir del símbolo (scripts/pwa/brand.mjs).
// Uso: node scripts/pwa/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { androidIcons, bleedIcon, keyIcon, monoIcon, toIco } from "./brand.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const png = (svg, size) => {
  const box = Number(svg.match(/viewBox="0 0 (\d+)/)[1]);
  return sharp(Buffer.from(svg), { density: Math.min(2400, Math.ceil((72 * size * 2) / box)) })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();
};
/** iOS y `maskable` no aceptan transparencia. */
const opaque = async (svg, size) =>
  sharp(await png(svg, size))
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();

const files = {
  "public/icons/icon.svg": keyIcon(),
  "public/icons/logo-mono.svg": monoIcon(),
  "public/icons/icon-192.png": await png(keyIcon(), 192),
  "public/icons/icon-512.png": await png(keyIcon(), 512),
  "public/icons/icon-maskable-512.png": await opaque(bleedIcon(), 512),
  "public/icons/apple-touch-icon.png": await opaque(bleedIcon(), 180),
  "public/icons/badge-96.png": await png(monoIcon(), 96),
  "app/favicon.ico": toIco(await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await png(keyIcon(), size) })))),
};
for (const [name, body] of Object.entries(androidIcons())) files[`scripts/pwa/android/${name}`] = body;

for (const [file, body] of Object.entries(files)) {
  const to = path.join(root, file);
  await mkdir(path.dirname(to), { recursive: true });
  await writeFile(to, body);
  console.log(`✓ ${file}`);
}
