# Fase 3 — Ejercicios en 3D: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un botón "Ver en 3D" en la hoja "¿Cómo se hace?" que muestra el ejercicio animado, girable, con los músculos resaltados.

**Architecture:** Un script baja del repo de TalktoFit, fijado a un commit, solo los archivos de nuestros 75 ejercicios y los sube a R2. El reproductor web (4 archivos, MIT) se copia al repo y se carga con `import()` recién al tocar el botón, junto con `three`.

**Tech Stack:** three.js, Cloudflare R2, Next.js 16, React 19, Vitest 4.

**Spec:** `docs/superpowers/specs/2026-12-26-series-notas-3d-live-design.md` (Fase 3).

## Global Constraints

- Commit fijado: `f28f0b3bc43bdb826dd366a48aceba1b00261d20` de `cihataykas/talktofit-3d-exercises`. Prefijo en R2: `exercises-3d/f28f0b3/`.
- `three` y el reproductor **nunca** entran en el bundle inicial de una página.
- No se ejecuta nada del repo de terceros: solo se bajan `data/**` y los 4 archivos de `web/src/player`, que se leen antes de commitearlos.
- La licencia MIT de TalktoFit y la de gym3d (`data/equipment/gym3d-LICENSE.txt`) se publican en `/licenses`.
- Sin WebGL o si falla la descarga, la hoja sigue mostrando los pasos y los músculos como hoy.
- Respetar `prefers-reduced-motion` (el reproductor ya no gira solo; además arranca en pausa).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/features/exercises/three/clip-map.ts` (+ `.test.ts`) | slug → clip |
| `src/features/exercises/three/clips.json` | generado: slug → clip e intensidad por músculo |
| `scripts/exercises/sync-3d.ts` | bajar, verificar y subir a R2 |
| `src/vendor/exercise-player/{index,asset,paint,skin}.ts`, `LICENSE` | reproductor copiado |
| `src/features/exercises/three/Exercise3D.tsx`, `Exercise3DButton.tsx` | UI |
| `src/features/exercises/types.ts`, `src/server/exercises/catalog.ts`, `ExerciseInfoButton.tsx` | `model3d` en el detalle |
| `app/licenses/page.tsx`, `app/settings/page.tsx` | licencias |

---

### Task 1: Mapa de ejercicios

**Interfaces:** Produces: `CLIP_BY_SLUG: Record<string, string>`, `WITHOUT_CLIP: string[]`.

- [ ] **Step 1: Test que falla** — `clip-map.test.ts`:

```ts
import { expect, it } from "vitest";
import catalog from "@/prisma/seed/data/exercises.json";
import { CLIP_BY_SLUG, WITHOUT_CLIP } from "./clip-map";

it("cada ejercicio oficial tiene clip o está anotado como sin 3D", () => {
  const slugs = catalog.map((e) => e.slug).sort();
  expect([...Object.keys(CLIP_BY_SLUG), ...WITHOUT_CLIP].sort()).toEqual(slugs);
});
```

- [ ] **Step 2:** correr → FAIL. **Step 3:** crear `clip-map.ts` (ids verificados contra el `catalog.json` del commit fijado):

```ts
/** Ejercicio oficial (slug) → clip de TalktoFit 3D. Se elige el mismo implemento que nuestro catálogo cuando existe. */
export const CLIP_BY_SLUG: Record<string, string> = {
  "press-de-banca": "barbell-bench-press",
  "press-inclinado": "barbell-incline-bench-press",
  "press-declinado": "decline-barbell-bench-press",
  "aperturas-con-mancuernas": "dumbbell-chest-fly",
  "fondos-pecho": "parallel-bar-dips",
  "lagartijas": "push-up",
  "lagartijas-inclinadas": "incline-push-up",
  "dominadas": "pull-ups",
  "jalon-al-pecho": "lat-pulldown",
  "remo-con-barra": "barbell-bent-over-row",
  "remo-con-mancuerna": "dumbbell-single-arm-row",
  "remo-sentado": "machine-seated-cable-row",
  "pull-over": "dumbbell-pullover",
  "peso-muerto": "barbell-deadlift",
  "press-militar": "barbell-overhead-press",
  "elevaciones-laterales": "dumbbell-lateral-raise",
  "elevaciones-frontales": "dumbbell-front-raise",
  "pajaros": "dumbbell-rear-delt-fly",
  "arnold-press": "arnold-press",
  "face-pull": "cable-rope-face-pulls",
  "curl-de-biceps": "dumbbell-curl",
  "curl-martillo": "dumbbell-hammer-curl",
  "curl-inverso": "reverse-grip-barbell-curl",
  "curl-concentrado": "dumbbell-concentration-curl",
  "curl-inclinado": "dumbbell-incline-curl",
  "curl-predicador": "ez-bar-preacher-curl",
  "farmer-carry": "dumbbell-farmer-carry",
  "press-frances": "ez-bar-skullcrusher",
  "extension-de-triceps-en-polea": "cable-rope-pushdown",
  "rompecraneos": "barbell-skullcrusher",
  "fondos-triceps": "bench-dips",
  "extension-por-encima-de-la-cabeza": "dumbbell-seated-overhead-tricep-extension",
  "sentadillas": "barbell-squat",
  "sentadilla-frontal": "front-squat",
  "prensa": "machine-leg-press",
  "zancadas": "dumbbell-alternating-forward-lunge",
  "bulgarian-split-squat": "bulgarian-split-squat",
  "peso-muerto-rumano": "barbell-romanian-deadlift",
  "hip-thrust": "barbell-hip-thrust",
  "curl-femoral": "lying-leg-curl",
  "extension-de-cuadriceps": "machine-leg-extension",
  "elevacion-de-gemelos": "standing-calf-raise-machine",
  "step-ups": "dumbbell-step-up-low",
  "buenos-dias": "good-mornings",
  "abdominales": "sit-up",
  "crunch": "crunches",
  "elevacion-de-piernas": "lying-straight-leg-raise",
  "russian-twists": "bodyweight-russian-twist",
  "dead-bug": "dead-bug",
  "mountain-climbers": "mountain-climber",
  "plancha": "front-plank-on-elbows",
  "plancha-lateral": "elbow-side-plank",
  "hollow-hold": "hollow-body-hold",
  "wall-sit": "wall-sit",
  "superman-hold": "supermans",
  "correr": "long-run",
  "trote-en-cinta": "treadmill-run",
  "bicicleta-fija": "steady-state-ride",
  "eliptico": "elliptical",
  "soga": "jump-rope",
  "remo-ergometrico": "steady-state-rowing-machine",
  "air-bike": "assault-bike",
  "caminata-inclinada": "incline-treadmill-walk",
  "burpees": "burpee",
  "jumping-jacks": "jumping-jack",
  "box-jumps": "box-jump",
  "battle-ropes": "battle-ropes",
  "kettlebell-swings": "kettlebell-swing",
  "movilidad-de-cadera": "90-90-hip-switches",
  "movilidad-de-hombros": "band-shoulder-dislocates",
  "movilidad-de-tobillos": "knee-to-wall-ankle-dorsiflexion-test",
  "movilidad-toracica": "quadruped-thoracic-rotation",
  "thrusters": "barbell-thruster",
  "clean-and-press": "barbell-clean-and-press",
  "snatch-con-mancuerna": "single-arm-dumbbell-snatch",
};
/** Sin equivalente en el catálogo 3D. */
export const WITHOUT_CLIP = ["ab-wheel", "estiramiento-de-isquios", "estiramiento-de-cuadriceps"];
```

- [ ] **Step 4:** correr → PASS. Commit: `feat(exercises): map official exercises to 3D clips`.

---

### Task 2: Copiar los archivos a R2

**Files:** Create `scripts/exercises/sync-3d.ts`, `src/features/exercises/three/clips.json`

**Interfaces:** Consumes: `CLIP_BY_SLUG`. Produces: `clips.json` con forma `Record<slug, { clip: string; shares: number[] }>`; archivos en R2 bajo `exercises-3d/f28f0b3/{clips,rigs,skins,equipment}/`.

- [ ] **Step 1: Script.** Uso: `npx tsx --conditions=react-server scripts/exercises/sync-3d.ts [--dry-run]`, con las variables `R2_*` como en `scripts/migrate-images-to-r2.ts`.

```ts
/** Copia a R2 los archivos 3D de nuestros ejercicios (TalktoFit 3D, MIT), fijados a un commit. Idempotente. */
import { config } from "dotenv";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { CLIP_BY_SLUG } from "@/src/features/exercises/three/clip-map";

const COMMIT = "f28f0b3bc43bdb826dd366a48aceba1b00261d20";
const RAW = `https://raw.githubusercontent.com/cihataykas/talktofit-3d-exercises/${COMMIT}/data`;
const PREFIX = "exercises-3d/f28f0b3";
const MAX_BYTES = 3 * 1024 * 1024;
const NAME = /^[a-z0-9-]+$/i;
const TYPE: Record<string, string> = { bin: "application/octet-stream", json: "application/json", jpg: "image/jpeg", txt: "text/plain; charset=utf-8" };

type ClipHeader = { rig: string; rigHash: string; prop?: string; stationary?: string; pieces?: [string, ...number[]][]; rigid?: string[] };
type CatalogRow = { id: string; muscles: { share: number }[] };

async function download(path: string): Promise<Buffer> {
  const r = await fetch(`${RAW}/${path}`, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length === 0 || b.length > MAX_BYTES) throw new Error(`Tamaño inesperado: ${path} (${b.length})`);
  return b;
}

function clipHeader(b: Buffer): ClipHeader {
  if (b.toString("latin1", 0, 4) !== "TTF1") throw new Error("No es un clip TTF1");
  return JSON.parse(b.toString("utf8", 8, b.readUInt32LE(4))) as ClipHeader;
}

async function inBatches<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function main() {
  config({ path: ".env.local", quiet: true });
  const dryRun = process.argv.includes("--dry-run");
  const { headObject, putObject } = await import("@/src/server/media/storage");
  const files = new Map<string, Buffer>();
  const rigHash = new Map<string, string>();
  const equipment = new Set<string>();
  const safe = (n: string) => {
    if (!NAME.test(n)) throw new Error(`Nombre inesperado: ${n}`);
    return n;
  };

  const clips = [...new Set(Object.values(CLIP_BY_SLUG))].flatMap((c) => [`clips/${c}-male.bin`, `clips/${c}-female.bin`]);
  await inBatches(clips, 8, async (path) => {
    const b = await download(path);
    const h = clipHeader(b);
    files.set(path, b);
    rigHash.set(safe(h.rig), h.rigHash);
    for (const n of [h.prop, h.stationary, ...(h.pieces ?? []).map((p) => p[0]), ...(h.rigid ?? [])]) if (n) equipment.add(safe(n));
  });
  const rest = [
    ...[...rigHash.keys()].flatMap((r) => [`rigs/${r}.bin`, `rigs/${r}.json`]),
    ...[...equipment].flatMap((e) => [`equipment/${e}.bin`, `equipment/${e}.json`]),
    "skins/male.jpg", "skins/female.jpg", "equipment/gym3d-LICENSE.txt",
  ];
  await inBatches(rest, 8, async (path) => void files.set(path, await download(path)));
  for (const [rig, hash] of rigHash) {
    const got = createHash("sha256").update(files.get(`rigs/${rig}.bin`)!).digest("hex");
    if (got !== hash) throw new Error(`El cuerpo ${rig} no coincide con el que esperan los clips`);
  }

  const catalog = JSON.parse((await download("catalog.json")).toString("utf8")) as CatalogRow[];
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const out = Object.fromEntries(Object.entries(CLIP_BY_SLUG).map(([slug, clip]) => [slug, { clip, shares: byId.get(clip)!.muscles.map((m) => m.share) }]));
  writeFileSync("src/features/exercises/three/clips.json", `${JSON.stringify(out, null, 2)}\n`);

  const mb = [...files.values()].reduce((n, b) => n + b.length, 0) / 1e6;
  console.log(`${files.size} archivos, ${mb.toFixed(1)} MB${dryRun ? " (dry-run: no se sube nada)" : ""}`);
  if (dryRun) return;
  let uploaded = 0;
  await inBatches([...files], 8, async ([path, body]) => {
    const key = `${PREFIX}/${path}`;
    if ((await headObject(key))?.size === body.length) return;
    await putObject(key, body, TYPE[path.split(".").at(-1)!]);
    uploaded++;
  });
  console.log(`Subidos: ${uploaded}; ya estaban: ${files.size - uploaded}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
```

- [ ] **Step 2:** `--dry-run`: anotar cantidad y MB. Si pasa de 100 MB, parar y avisar al dueño (R2 gratis: 10 GB en total).
- [ ] **Step 3:** correrlo contra MinIO local (levantarlo según `docs/r2-setup.md`). Correrlo de nuevo: "Subidos: 0".
- [ ] **Step 4:** commit: `feat(exercises): sync pinned 3D files to storage`.

---

### Task 3: Reproductor y detalle del ejercicio

**Files:** Create `src/vendor/exercise-player/*` · Modify `package.json`, `eslint.config.mjs`, `src/features/exercises/types.ts`, `src/server/exercises/catalog.ts` (`getExerciseDetail`)

**Interfaces:** Produces: `ExerciseDetail.model3d: { clip: string; shares: number[]; dataUrl: string } | null`.

- [ ] **Step 1:** `npm i -E three@0.187.0 && npm i -D -E @types/three@0.187.0`. El repo usa `^0.188.0`, pero esa versión salió el 21-dic-2026: pasar a 0.188 solo si el reproductor falla con 0.187 y ya tiene dos semanas publicada (desde el 4-ene-2027). `npm audit` → 0.
- [ ] **Step 2:** copiar `index.ts`, `asset.ts`, `paint.ts` y `skin.ts` de `web/src/player` en el commit fijado, más su `LICENSE`. Primera línea de cada uno: `// Copiado de cihataykas/talktofit-3d-exercises@f28f0b3 (MIT). No editar: ver LICENSE.` Leerlos completos: solo tienen que usar `three`, `fetch` a la base indicada y el DOM del canvas. Excluir `src/vendor/**` en `eslint.config.mjs`. Si `tsc` marca algo por nuestras opciones estrictas, `// @ts-nocheck` arriba de ese archivo.
- [ ] **Step 3: Test de integración** en `src/server/exercises/catalog.int.test.ts`, dentro de `describe("getExerciseDetail")`: un oficial con slug `press-de-banca` devuelve `model3d.clip === "barbell-bench-press"` y un `dataUrl` que termina en `/exercises-3d/f28f0b3`; uno de usuario con ese mismo nombre devuelve `null`; sin variables `R2_*`, `null`.
- [ ] **Step 4: Implementar** en `src/server/exercises/catalog.ts`:

```ts
import clips from "@/src/features/exercises/three/clips.json";
import { isStorageConfigured, publicBaseUrl } from "@/src/server/media/storage";

const DATA_3D = "exercises-3d/f28f0b3";
function model3dFor(e: { slug: string; createdByUserId: string | null }): ExerciseDetail["model3d"] {
  const c = e.createdByUserId === null ? (clips as Record<string, { clip: string; shares: number[] }>)[e.slug] : undefined;
  return c && isStorageConfigured() ? { ...c, dataUrl: `${publicBaseUrl()}/${DATA_3D}` } : null;
}
```
- [ ] **Step 5:** tests en verde. Commit: `feat(exercises): vendor the 3D player and expose the model in exercise details`.

---

### Task 4: "Ver en 3D"

**Files:** Create `Exercise3DButton.tsx`, `Exercise3D.tsx` · Modify `ExerciseInfoButton.tsx`

- [ ] **Step 1: `Exercise3D.tsx`:**

```tsx
"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Chip, Spinner } from "@/src/components/ui";
import type { ExercisePlayer } from "@/src/vendor/exercise-player";
import type { ExerciseDetail } from "../types";

type Sex = "male" | "female";
const SEX_KEY = "elbravo:3d-body";
const readSex = (): Sex => {
  try {
    return window.localStorage.getItem(SEX_KEY) === "female" ? "female" : "male";
  } catch {
    return "male";
  }
};

/** Modelo animado. Este archivo se importa recién al tocar "Ver en 3D": arrastra three.js. */
export default function Exercise3D({ model, name }: { model: NonNullable<ExerciseDetail["model3d"]>; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  const [sex, setSex] = useState<Sex>(readSex);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const controls = useRef({ playing, slow });

  useEffect(() => {
    controls.current = { playing, slow };
    const p = player.current;
    if (!p) return;
    p.speed = slow ? 0.35 : 1;
    if (playing) p.play();
    else p.pause();
  }, [playing, slow]);

  useEffect(() => {
    let cancelled = false;
    let created: ExercisePlayer | null = null;
    (async () => {
      const { ExercisePlayer } = await import("@/src/vendor/exercise-player");
      if (cancelled || !canvas.current) return;
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim();
      created = new ExercisePlayer(canvas.current, { data: model.dataUrl, accent: accent || undefined });
      await created.load(model.clip, sex, model.shares);
      if (cancelled) return;
      player.current = created;
      created.speed = controls.current.slow ? 0.35 : 1;
      if (!controls.current.playing) created.pause();
      setStatus("ready");
    })().catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      player.current = null;
      created?.dispose();
    };
  }, [model, sex, attempt]);

  const pickSex = (s: Sex) => {
    if (s === sex) return;
    setStatus("loading");
    setSex(s);
    try {
      window.localStorage.setItem(SEX_KEY, s);
    } catch {
      // sin storage: no se recuerda
    }
  };

  return (
    <div className="space-y-2">
      <div className="relative h-80 overflow-hidden rounded-card bg-surface-2">
        {/* key: un contexto WebGL descartado no se puede reusar en el mismo canvas */}
        <canvas key={`${sex}-${attempt}`} ref={canvas} className="h-full w-full touch-none" role="img" aria-label={`Animación 3D de ${name}`} />
        {status === "loading" && <div className="absolute inset-0 grid place-items-center"><Spinner /></div>}
        {status === "error" && (
          <div className="absolute inset-0 grid place-content-center gap-3 p-4 text-center">
            <p className="text-sm text-fg-muted">No pudimos mostrar el modelo 3D en este dispositivo.</p>
            <Button size="sm" variant="secondary" onClick={() => { setStatus("loading"); setAttempt((a) => a + 1); }}>Reintentar</Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip selected={!playing} onClick={() => setPlaying((v) => !v)}>{playing ? "Pausar" : "Reproducir"}</Chip>
        <Chip selected={slow} onClick={() => setSlow((v) => !v)}>Cámara lenta</Chip>
        <Chip selected={sex === "male"} onClick={() => pickSex("male")}>Hombre</Chip>
        <Chip selected={sex === "female"} onClick={() => pickSex("female")}>Mujer</Chip>
      </div>
      <p className="text-xs text-fg-subtle">Arrastrá para girar. En verde, los músculos que trabajan.</p>
    </div>
  );
}
```

- [ ] **Step 2: `Exercise3DButton.tsx`:** `const Exercise3D = dynamic(() => import("./Exercise3D"), { ssr: false, loading: () => <Skeleton className="h-80 w-full rounded-card" /> })`; estado `open`; cerrado muestra `<Button variant="secondary" className="w-full">Ver en 3D</Button>` y abierto, el modelo. En `DetailBody`, justo debajo de `ExerciseThumb`: `{detail.model3d && <Exercise3DButton model={detail.model3d} name={detail.name} />}`.

- [ ] **Step 3: Verificar en el navegador** a 375 px, con MinIO: abrir, girar sin que se cierre ni se desplace la hoja, pausar, cámara lenta, cambiar de cuerpo, cerrar y reabrir 10 veces (sin avisos de contextos WebGL en la consola). Con la red cortada: mensaje y "Reintentar". En la pestaña de red: nada de `three` ni de `exercises-3d` antes de tocar el botón. Anotar los KB de la primera y la segunda apertura.
- [ ] **Step 4:** revisar los 75 modelos: una página temporal que los recorra, comparando cada animación con el nombre. Corregir el mapa si alguno no es el ejercicio y volver a correr la Task 2.
- [ ] **Step 5:** commit: `feat(exercises): 3D view in the how-to sheet`.

---

### Task 5: Licencias y publicación

- [ ] **Step 1:** `app/licenses/page.tsx`: texto completo de la MIT de TalktoFit 3D (Copyright (c) 2026 Mustafa Cihat Aykaş) y de `gym3d-LICENSE.txt`, con links a los dos repos. Link "Licencias" al pie de Ajustes.
- [ ] **Step 2: E2E** en `visual-smoke.spec.ts`: `/licenses` carga; la hoja de Press de Banca muestra "Ver en 3D". No se prueba WebGL en CI.
- [ ] **Step 3:** gates completos. Commit: `feat(exercises): third-party licenses page`.
- [ ] **Step 4: Pedir OK al dueño** para subir los archivos a R2 de producción y publicar, diciendo cuántos MB son.
- [ ] **Step 5: Producción:** verificar que el CORS del bucket permita `GET` desde `https://elbravo.vercel.app`; correr el script con las `R2_*` de producción; pedir un clip con el header `Origin` y ver `access-control-allow-origin`; push; probar en un celular real.
