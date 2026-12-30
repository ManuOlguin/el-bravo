/**
 * Lo común de los scripts de datos: simulan por defecto, `--apply` escribe y deja un archivo,
 * `--revert <archivo>` lo deshace. Contra una base que no es local hay que repetir base, host y usuario.
 * `--snapshot` solo lee y guarda una foto, y `--revert --from-snapshot <archivo>` vuelve a ella.
 */
import { config } from "dotenv";
import fs from "node:fs";
import path from "node:path";

export type Mode = { kind: "preview" } | { kind: "apply" } | { kind: "revert"; file: string } | { kind: "snapshot" } | { kind: "restore"; file: string };
export type Args = { mode: Mode; confirmDb: string | null; /** La huella de la simulación aprobada. */ expect?: string; /** Un corte en el tiempo, para los scripts que lo piden (`needsBefore`). */ before?: Date };
export type Log = (line: string) => void;
/** Guarda lo necesario para deshacer. Se llama SIEMPRE antes de escribir en la base. */
export type SaveRevert<T> = (data: T) => void;

/** Un día (en UTC) o un instante con su zona: sin zona dependería de la máquina donde corre. */
function isoDate(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/.test(text)) return null;
  const day = new Date(`${text.slice(0, 10)}T00:00:00Z`);
  const at = new Date(text);
  if (Number.isNaN(day.getTime()) || Number.isNaN(at.getTime())) return null;
  return day.toISOString().startsWith(text.slice(0, 10)) ? at : null; // 30 de febrero
}

export function parseArgs(argv: string[]): Args {
  const args: Args = { mode: { kind: "preview" }, confirmDb: null };
  const setMode = (mode: Mode) => {
    if (args.mode.kind !== "preview") throw new Error("Usá una sola: --apply, --revert o --snapshot.");
    args.mode = mode;
  };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error(`${a} necesita un valor.`);
      return v;
    };
    if (a === "--apply") setMode({ kind: "apply" });
    else if (a === "--snapshot") setMode({ kind: "snapshot" });
    else if (a === "--revert" && argv[i + 1] === "--from-snapshot") {
      a = argv[++i];
      setMode({ kind: "restore", file: value() });
    } else if (a === "--revert") setMode({ kind: "revert", file: value() });
    else if (a === "--expect") args.expect = value();
    else if (a === "--before") {
      const at = isoDate(value());
      if (!at) throw new Error("--before va con una fecha ISO: 2026-12-29T03:00:00Z.");
      args.before = at;
    } else if (a === "--confirm-db") args.confirmDb = value();
    else throw new Error(`Opción desconocida: ${a}`);
  }
  if (args.expect && args.mode.kind !== "apply") throw new Error("--expect va con --apply.");
  return args;
}

export type TargetDb = {
  host: string;
  name: string;
  /** `<base>@<host>/<usuario>`, sin la clave: la copia de ensayo puede compartir nombre y host con producción. */
  id: string;
  local: boolean;
};

/**
 * Lee la URL sin repetirla nunca en un error: el de `new URL` trae la clave adentro.
 * Una arroba después del host es una clave mal escapada: parte de ella quedó como host o como base.
 */
function parseDbUrl(url: string): URL {
  try {
    const u = new URL(url);
    decodeURIComponent(u.username + u.password);
    if (u.hostname && !`${u.pathname}${u.search}${u.hash}`.includes("@")) return u;
  } catch {
    // Sin `cause`: mostraría la URL.
  }
  throw new Error("DATABASE_URL no se puede leer. Si la clave tiene caracteres como # / ? @ %, van escapados.");
}

export function targetDb(url: string): TargetDb {
  const u = parseDbUrl(url);
  const host = u.hostname;
  const name = u.pathname.slice(1);
  // Local es solo la base de un worktree en el MySQL de esta máquina: otro puerto puede ser un túnel a producción.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(host) && ["", "3306"].includes(u.port) && name.startsWith("elbravo_");
  return { host, name, id: `${name}@${host}/${decodeURIComponent(u.username)}`, local };
}

/** Escribir en una base que no es local exige `--confirm-db <base>@<host>/<usuario>`. */
export function assertCanWrite(db: TargetDb, confirmDb: string | null) {
  if (db.local || confirmDb === db.id) return;
  throw new Error(`"${db.name}" en ${db.host} no es una base local. Para escribir agregá --confirm-db ${db.id}`);
}

type RevertFile<T> = { script: string; db: string; createdAt: string; data: T };

export function writeRevertFile<T>(dir: string, script: string, db: string, data: T): string {
  fs.mkdirSync(dir, { recursive: true });
  const createdAt = new Date().toISOString();
  const file = path.join(dir, `${script}-${createdAt.replace(/[:.]/g, "-")}.json`);
  const content: RevertFile<T> = { script, db, createdAt, data };
  fs.writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`, { mode: 0o600, flag: "wx" });
  return file;
}

export function readRevertFile<T>(file: string, script: string, db: string): T {
  const content = JSON.parse(fs.readFileSync(file, "utf8")) as RevertFile<T>;
  if (content.script !== script) throw new Error(`${file} es de ${content.script}, no de ${script}.`);
  if (content.db !== db) throw new Error(`${file} es de la base ${content.db}, no de ${db}.`);
  return content.data;
}

export type DataScript<P, R, S = never> = {
  name: string;
  /** Sin `--before` no corre, ni en simulación. */
  needsBefore?: boolean;
  plan(opts: { before?: Date }): Promise<P>;
  print(plan: P, log: Log): void;
  /** Resume lo que `apply` escribiría. Con ella, en una base que no es local `--apply` exige `--expect`. */
  fingerprint?(plan: P): string;
  apply(plan: P, save: SaveRevert<R>, log: Log): Promise<void>;
  revert(data: R, log: Log): Promise<void>;
  /** Foto de lo que cambia solo desde el deploy, sin pasar por `apply`. `take` no escribe en la base. */
  snapshot?: { take(): Promise<S>; restore(data: S, log: Log): Promise<void> };
};

export async function runScript<P, R, S = never>(script: DataScript<P, R, S>, argv: string[], log: Log = console.log) {
  // .env.local (por worktree) tiene prioridad sobre .env; ninguno pisa variables ya definidas.
  config({ path: ".env.local", quiet: true });
  config({ quiet: true });
  const args = parseArgs(argv);
  if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL.");
  const db = targetDb(process.env.DATABASE_URL);
  log(`${script.name} · base ${db.id}`);
  const { mode } = args;
  if (mode.kind !== "preview" && mode.kind !== "snapshot") assertCanWrite(db, args.confirmDb);

  if (mode.kind === "snapshot" || mode.kind === "restore") {
    if (!script.snapshot) throw new Error(`${script.name} no saca fotos.`);
    const name = `${script.name}.snapshot`; // otro nombre: `--revert` no acepta una foto, ni al revés
    if (mode.kind === "restore") {
      await script.snapshot.restore(readRevertFile<S>(mode.file, name, db.id), log);
      log("Deshecho.");
      return;
    }
    const file = writeRevertFile(path.join(process.cwd(), "scripts/data/out"), name, db.id, await script.snapshot.take());
    log(`Foto guardada en ${file}. No se escribió nada en la base.`);
    log(`Para volver a ella: npx tsx scripts/data/${script.name}.ts --revert --from-snapshot ${file}${db.local ? "" : ` --confirm-db ${db.id}`}`);
    return;
  }

  if (mode.kind === "revert") {
    await script.revert(readRevertFile<R>(mode.file, script.name, db.id), log);
    log("Deshecho.");
    return;
  }
  if (args.before && !script.needsBefore) throw new Error(`${script.name} no usa --before.`);
  if (!args.before && script.needsBefore) throw new Error(`${script.name} necesita --before <fecha ISO>.`);
  if (args.expect && !script.fingerprint) throw new Error(`${script.name} no usa --expect.`);
  const plan = await script.plan({ before: args.before });
  script.print(plan, log);
  const print = script.fingerprint?.(plan);
  if (print) log(`Huella del plan: ${print}`);
  if (mode.kind === "preview") {
    log(`Simulación: no se escribió nada. Para escribir${print ? " exactamente esto" : ""}, agregá --apply${print ? ` --expect ${print}` : ""}.`);
    return;
  }
  if (print && args.expect && args.expect !== print) {
    throw new Error(`El plan cambió desde la simulación: se esperaba ${args.expect} y ahora es ${print}. No se escribió nada: hay que mirarlo y aprobarlo de nuevo.`);
  }
  if (print && !args.expect && !db.local) throw new Error("No se escribió nada. En una base que no es local, agregá --expect con la huella de la simulación aprobada.");
  await script.apply(plan, (data) => {
    const file = writeRevertFile(path.join(process.cwd(), "scripts/data/out"), script.name, db.id, data);
    log(`Para deshacer: npx tsx scripts/data/${script.name}.ts --revert ${file}${db.local ? "" : ` --confirm-db ${db.id}`}`);
  }, log);
  log("Listo.");
}

/** Corre el script solo si es el archivo que se ejecutó (los tests lo importan). */
export function runIfMain<P, R, S = never>(script: DataScript<P, R, S>) {
  if (!process.argv[1]?.endsWith(`${script.name}.ts`)) return;
  runScript(script, process.argv.slice(2))
    .catch((e) => {
      console.error(e instanceof Error ? e.message : "Error desconocido."); // solo el mensaje: el objeto puede traer la URL
      process.exitCode = 1;
    })
    .finally(async () => {
      // El cliente que ya se haya creado (`src/lib/db` lo guarda acá). No se crea uno solo para cerrarlo.
      const { prisma } = globalThis as unknown as { prisma?: { $disconnect(): Promise<void> } };
      try {
        await prisma?.$disconnect();
      } catch {
        console.error("No se pudo cerrar la conexión con la base.");
      }
    });
}
