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
