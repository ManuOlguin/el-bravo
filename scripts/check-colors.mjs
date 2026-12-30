// Guarda de la paleta: los colores salen de los tokens de app/globals.css y de ningún otro lado.
// Busca, en .ts/.tsx/.js/.jsx/.mjs/.css de `app` y `src`:
//   - hex (#1f2221) y funciones de color con números (rgb(…), oklch(…));
//   - clases de la paleta de Tailwind (bg-red-500, text-white, border-black/40).
// En app/globals.css un color solo puede ser el valor de una variable (`--color-bg: #1f2221;`).
// Uso: `npm run lint:colors` (verifica) | `node scripts/check-colors.mjs --update` (reescribe la baseline).
// Falla si un archivo SUPERA su cantidad en scripts/color-baseline.json. La baseline solo baja.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOTS = ["app", "src"];
const TOKENS = "app/globals.css";
const BASELINE = "scripts/color-baseline.json";

// Metadata del navegador y de la PWA, correos y PDF: ahí no hay variables CSS. Un test compara esos valores con los tokens.
const ALLOW = new Set(["app/manifest.ts", "app/layout.tsx", "src/lib/fixed-colors.ts"]);
// Lo de terceros se copia tal cual.
const SKIP_DIRS = ["src/vendor/", "app/generated/"];

const HEX = /(?<!&)#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.]/g;
const HUES =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe";
const UTILITIES =
  "bg|text|border(?:-[xytrblse])?|ring(?:-offset)?|inset-ring|shadow|inset-shadow|drop-shadow|text-shadow|outline|divide|fill|stroke|accent|caret|decoration|placeholder|from|via|to";
const PALETTE = new RegExp(`(?<![\\w-])(?:${UTILITIES})-(?:(?:${HUES})-\\d{2,3}|white|black)(?![\\w-])`, "g");

/** Los colores sueltos de un archivo, en orden. */
export function findColors(source, { tokens = false } = {}) {
  // En la hoja de tokens, declarar una variable con un color es justamente lo que hay que hacer.
  const text = tokens ? source.replace(/^\s*--[\w-]+:[^;]*;/gm, "") : source;
  return [HEX, FUNCTION, PALETTE].flatMap((re) => text.match(re) ?? []);
}

const isTest = (f) => /\.(test|int\.test)\.[jt]sx?$/.test(f);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name).split("\\").join("/");
    if (statSync(p).isDirectory()) {
      if (name === "node_modules" || SKIP_DIRS.includes(`${p}/`)) continue;
      walk(p, out);
    } else if (/\.(tsx|ts|jsx|js|mjs|css)$/.test(p)) out.push(p);
  }
  return out;
}

function countAll() {
  const counts = {};
  for (const root of ROOTS.filter((r) => existsSync(r))) {
    for (const f of walk(root)) {
      if (ALLOW.has(f) || isTest(f)) continue;
      const n = findColors(readFileSync(f, "utf8"), { tokens: f === TOKENS }).length;
      if (n) counts[f] = n;
    }
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function main() {
  const counts = countAll();
  if (process.argv.includes("--update")) {
    writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + "\n");
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    console.log(`Baseline actualizada: ${Object.keys(counts).length} archivos, ${total} colores`);
    return 0;
  }
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : {};
  const offenders = Object.entries(counts).filter(([f, n]) => n > (baseline[f] ?? 0));
  if (offenders.length) {
    console.error("Colores sueltos nuevos (usá los tokens de app/globals.css):");
    for (const [f, n] of offenders) {
      const found = [...new Set(findColors(readFileSync(f, "utf8"), { tokens: f === TOKENS }))].slice(0, 5).join(", ");
      console.error(`  ${f}: ${n} (baseline ${baseline[f] ?? 0}): ${found}`);
    }
    return 1;
  }
  const improved = Object.entries(baseline).filter(([f, n]) => (counts[f] ?? 0) < n);
  if (improved.length) {
    console.log(`(${improved.length} archivo(s) bajaron de la baseline: corré \`node scripts/check-colors.mjs --update\`)`);
  }
  console.log("lint:colors OK");
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main());
