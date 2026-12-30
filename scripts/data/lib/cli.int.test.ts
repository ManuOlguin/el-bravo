import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertCanWrite, parseArgs, readRevertFile, runScript, targetDb, writeRevertFile, type DataScript } from "./cli";

describe("parseArgs", () => {
  it("sin opciones, simula", () => expect(parseArgs([])).toEqual({ mode: { kind: "preview" }, confirmDb: null }));
  it("lee cada opción", () => {
    expect(parseArgs(["--apply", "--confirm-db", "elbravo@h/u"])).toEqual({ mode: { kind: "apply" }, confirmDb: "elbravo@h/u" });
    expect(parseArgs(["--apply", "--expect", "abc"])).toEqual({ mode: { kind: "apply" }, confirmDb: null, expect: "abc" });
    expect(parseArgs(["--revert", "a.json"]).mode).toEqual({ kind: "revert", file: "a.json" });
    expect(parseArgs(["--snapshot", "--confirm-db", "elbravo@h/u"])).toEqual({ mode: { kind: "snapshot" }, confirmDb: "elbravo@h/u" });
    expect(parseArgs(["--revert", "--from-snapshot", "f.json"]).mode).toEqual({ kind: "restore", file: "f.json" });
  });
  it("--before lee una fecha ISO, con hora y zona o un día en UTC", () => {
    expect(parseArgs(["--before", "2026-12-29T03:00:00Z"]).before).toEqual(new Date("2026-12-29T03:00:00Z"));
    expect(parseArgs(["--before", "2026-12-29T00:00:00-03:00"]).before).toEqual(new Date("2026-12-29T03:00:00Z"));
    expect(parseArgs(["--before", "2026-12-29"]).before).toEqual(new Date("2026-12-29T00:00:00Z"));
    // Sin zona dependería de la máquina donde corre.
    for (const bad of ["ayer", "29/12/2026", "2026-13-01", "2026-02-30", "2026-12-29T03:00:00"]) expect(() => parseArgs(["--before", bad]), bad).toThrow("--before va con una fecha ISO");
    expect(() => parseArgs(["--before"])).toThrow("--before necesita un valor");
  });
  it("rechaza lo que no entiende antes de tocar nada", () => {
    expect(() => parseArgs(["--aply"])).toThrow("Opción desconocida: --aply");
    expect(() => parseArgs(["--revert"])).toThrow("necesita un valor");
    expect(() => parseArgs(["--revert", "--apply"])).toThrow("necesita un valor");
    expect(() => parseArgs(["--apply", "--revert", "a.json"])).toThrow("una sola");
    expect(() => parseArgs(["--snapshot", "--apply"])).toThrow("una sola");
    expect(() => parseArgs(["--expect", "abc"])).toThrow("--expect va con --apply");
    expect(() => parseArgs(["--apply", "--expect"])).toThrow("--expect necesita un valor");
    expect(() => parseArgs(["--revert", "--from-snapshot"])).toThrow("--from-snapshot necesita un valor");
    expect(() => parseArgs(["--from-snapshot", "f.json"])).toThrow("Opción desconocida: --from-snapshot");
  });
});

describe("base de destino", () => {
  it("una base local se escribe sin confirmar", () => {
    const db = targetDb("mysql://root@127.0.0.1:3306/elbravo_w1");
    expect(db).toEqual({ host: "127.0.0.1", name: "elbravo_w1", id: "elbravo_w1@127.0.0.1/root", local: true });
    expect(() => assertCanWrite(db, null)).not.toThrow();
  });
  it.each(["localhost:3306/elbravo_w1", "localhost/elbravo_w1_test", "127.0.0.1:3306/elbravo_w1_e2e", "[::1]:3306/elbravo_w1"])("%s es local", (rest) => {
    const db = targetDb(`mysql://root:x@${rest}`);
    expect(db.local).toBe(true);
    expect(() => assertCanWrite(db, null)).not.toThrow();
  });
  // Otro puerto puede ser un túnel a producción; otro nombre no es una base de un worktree.
  it.each([
    "localhost:3307/elbravo_w1",
    "127.0.0.1:4000/test",
    "localhost/elbravo",
    "localhost:3306/elbravo",
    "[::1]:3306/otra",
    "LOCALHOST:3306/elbravo_w1",
    "127.1:3306/elbravo_w1",
    "db.example.com:3306/elbravo_w1",
  ])("%s pide confirmación", (rest) => {
    const db = targetDb(`mysql://root:x@${rest}`);
    expect(db.local).toBe(false);
    expect(() => assertCanWrite(db, null)).toThrow(`--confirm-db ${db.id}`);
    expect(() => assertCanWrite(db, db.id)).not.toThrow();
  });
  it("una remota pide repetir base, host y usuario, sin puerto ni clave", () => {
    const db = targetDb("mysql://prod.root:secreta@db.example.com:4000/elbravo?sslaccept=strict");
    const message = '"elbravo" en db.example.com no es una base local. Para escribir agregá --confirm-db elbravo@db.example.com/prod.root';
    // La copia de ensayo comparte nombre y host con producción: solo cambia el usuario.
    for (const value of [null, "elbravo", "elbravo@db.example.com", "elbravo@db.example.com/copia.root", "otra@db.example.com/prod.root"]) {
      expect(() => assertCanWrite(db, value)).toThrow(new Error(message));
    }
    expect(() => assertCanWrite(db, "elbravo@db.example.com/prod.root")).not.toThrow();
  });
});

describe("una DATABASE_URL mal formada", () => {
  const SECRET = "CLAVESECRETA";
  // Claves con caracteres sin escapar. Algunas no se pueden leer; otras se leen mal y parte de la clave cae en el host o en la base.
  const urls = [
    `mysql://alguien:${SECRET}#1@db.invalid/elbravo`,
    `mysql://alguien:${SECRET}/1@db.invalid/elbravo`,
    `mysql://alguien:${SECRET}?1@db.invalid/elbravo`,
    `mysql://alguien:12/${SECRET}@db.invalid/elbravo`,
    `mysql://alguien:12#${SECRET}@db.invalid/elbravo`,
    `mysql://alguien:1@${SECRET}/x?y@db.invalid/elbravo`,
    `mysql://alguien:${SECRET}%zz@db.invalid/elbravo`,
    SECRET,
  ];

  it.each(urls)("se rechaza sin repetir nada de ella: %s", (url) => {
    let error: unknown;
    try {
      targetDb(url);
    } catch (e) {
      error = e;
    }
    expect(error).toEqual(new Error("DATABASE_URL no se puede leer. Si la clave tiene caracteres como # / ? @ %, van escapados."));
    expect((error as Error).cause).toBeUndefined();
  });

  it.each([urls[0], urls[3]])("correr el script no la muestra y sale con error: %s", (url) => {
    const r = spawnSync("npx", ["tsx", "scripts/data/seed-weekly-goals.ts"], { env: { ...process.env, DATABASE_URL: url }, encoding: "utf8" });
    expect(r.stderr).toContain("DATABASE_URL no se puede leer");
    expect(r.stdout + r.stderr).not.toContain(SECRET);
    expect(r.stdout + r.stderr).not.toContain("db.invalid");
    expect(r.status).toBe(1);
  });
});

describe("archivo para deshacer", () => {
  it("se lee solo con el mismo script y la misma base, host y usuario incluidos", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "revert-"));
    const copy = "elbravo@db.example.com/copia.root";
    const prod = "elbravo@db.example.com/prod.root";
    const file = writeRevertFile(dir, "seed-weekly-goals", copy, { ids: ["a"] });
    expect(readRevertFile(file, "seed-weekly-goals", copy)).toEqual({ ids: ["a"] });
    expect(() => readRevertFile(file, "assign-group-owners", copy)).toThrow("no de assign-group-owners");
    expect(() => readRevertFile(file, "seed-weekly-goals", prod)).toThrow(`es de la base ${copy}, no de ${prod}`);
    fs.rmSync(dir, { recursive: true });
  });
});

describe("runScript", () => {
  let dir: string;
  let calls: string[];
  const script: DataScript<string, string> = {
    name: "fake",
    plan: async () => (calls.push("plan"), "p"),
    print: () => void calls.push("print"),
    apply: async (_plan, save) => {
      save("dato");
      calls.push("apply");
    },
    revert: async (data) => void calls.push(`revert ${data}`),
  };
  const run = (url: string, ...argv: string[]) => {
    vi.stubEnv("DATABASE_URL", url);
    return runScript(script, argv, () => {});
  };
  const out = () => path.join(dir, "scripts/data/out");
  const LOCAL = "mysql://root:x@localhost:3306/elbravo_w1";
  const TUNNEL = "mysql://root:x@localhost:4000/elbravo_w1";

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "run-"));
    calls = [];
    vi.spyOn(process, "cwd").mockReturnValue(dir);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true });
  });

  it("simular no pide confirmación, no escribe en la base ni deja archivos", async () => {
    await run(TUNNEL);
    expect(calls).toEqual(["plan", "print"]);
    expect(fs.existsSync(out())).toBe(false);
  });

  it("con `needsBefore`, sin --before no corre ni en simulación; deshacer no lo pide", async () => {
    const seen: (Date | undefined)[] = [];
    vi.stubEnv("DATABASE_URL", LOCAL);
    const dated = { ...script, needsBefore: true, plan: async (o: { before?: Date }) => (seen.push(o.before), "p") };
    const go = (...argv: string[]) => runScript(dated, argv, () => {});
    await expect(go()).rejects.toThrow("fake necesita --before <fecha ISO>");
    await expect(go("--apply")).rejects.toThrow("fake necesita --before <fecha ISO>");
    expect(seen).toEqual([]);
    await go("--before", "2026-12-29T03:00:00Z");
    expect(seen).toEqual([new Date("2026-12-29T03:00:00Z")]);
    await go("--apply", "--before", "2026-12-29T03:00:00Z");
    await go("--revert", path.join(out(), fs.readdirSync(out())[0]));
    await expect(run(LOCAL, "--before", "2026-12-29T03:00:00Z")).rejects.toThrow("fake no usa --before");
  });

  it("sin confirmar, --apply se frena antes de planificar", async () => {
    await expect(run(TUNNEL, "--apply")).rejects.toThrow("--confirm-db elbravo_w1@localhost/root");
    expect(calls).toEqual([]);
    expect(fs.existsSync(out())).toBe(false);
  });

  it("sin confirmar, --revert se frena antes de leer el archivo", async () => {
    // El archivo no existe: si lo leyera primero, el error sería otro.
    await expect(run(TUNNEL, "--revert", path.join(dir, "no-existe.json"))).rejects.toThrow("--confirm-db elbravo_w1@localhost/root");
    expect(calls).toEqual([]);
  });

  it("en una local, o confirmada, guarda el archivo y después se deshace con él", async () => {
    for (const [url, ...confirm] of [[LOCAL], [TUNNEL, "--confirm-db", "elbravo_w1@localhost/root"]]) {
      calls = [];
      fs.rmSync(out(), { recursive: true, force: true });
      await run(url, "--apply", ...confirm);
      const [file] = fs.readdirSync(out());
      await run(url, "--revert", path.join(out(), file), ...confirm);
      expect(calls).toEqual(["plan", "print", "apply", "revert dato"]);
    }
  });

  describe("con huella", () => {
    let plan: string;
    const lines: string[] = [];
    const go = (url: string, ...argv: string[]) => {
      vi.stubEnv("DATABASE_URL", url);
      return runScript({ ...script, plan: async () => plan, fingerprint: (p) => `h-${p}` }, argv, (l) => lines.push(l));
    };
    const CONFIRM = ["--confirm-db", "elbravo_w1@localhost/root"];
    beforeEach(() => {
      plan = "a";
      lines.length = 0;
    });

    it("la simulación la muestra, y --apply con ella escribe", async () => {
      await go(TUNNEL);
      expect(lines).toContain("Huella del plan: h-a");
      expect(lines.at(-1)).toBe("Simulación: no se escribió nada. Para escribir exactamente esto, agregá --apply --expect h-a.");
      await go(TUNNEL, "--apply", "--expect", "h-a", ...CONFIRM);
      expect(calls).toContain("apply");
    });
    it("si el plan cambió no escribe ni deja archivo", async () => {
      plan = "b";
      for (const [url, ...confirm] of [[LOCAL], [TUNNEL, ...CONFIRM]]) {
        await expect(go(url, "--apply", "--expect", "h-a", ...confirm)).rejects.toThrow("El plan cambió desde la simulación: se esperaba h-a y ahora es h-b.");
      }
      expect(calls).not.toContain("apply");
      expect(fs.existsSync(out())).toBe(false);
    });
    it("sin ella, en una que no es local no escribe; en una local, sí", async () => {
      await expect(go(TUNNEL, "--apply", ...CONFIRM)).rejects.toThrow("agregá --expect");
      expect(calls).not.toContain("apply");
      await go(LOCAL, "--apply");
      expect(calls).toContain("apply");
    });
    it("un script sin huella no la acepta", async () => {
      await expect(run(LOCAL, "--apply", "--expect", "h-a")).rejects.toThrow("fake no usa --expect");
      expect(calls).not.toContain("apply");
    });
  });
});
