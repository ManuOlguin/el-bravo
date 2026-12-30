/**
 * Base descartable para probar una migración sobre datos que ya existían:
 * se migra hasta la anterior, se cargan filas con SQL y recién ahí se aplica la que se prueba.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import mariadb from "mariadb";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS = path.join(ROOT, "prisma/migrations");

export type MigrationDb = {
  /** Aplica todas las migraciones hasta `name` inclusive (nombre de carpeta completo). */
  migrateTo(name: string): void;
  query<T = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<T[]>;
  drop(): Promise<void>;
};

export async function createMigrationDb(suffix: string): Promise<MigrationDb> {
  const base = new URL(process.env.DATABASE_URL_TEST!);
  const db = `${base.pathname.slice(1).replace(/_test$/, "")}_${suffix}_test`;
  if (!/^[A-Za-z0-9_]+_test$/.test(db)) throw new Error(`DB de migración inválida: ${db}`);
  const url = new URL(base.toString());
  url.pathname = `/${db}`;
  const credentials = {
    host: base.hostname,
    port: Number(base.port || 3306),
    user: decodeURIComponent(base.username),
    password: decodeURIComponent(base.password),
  };

  const admin = await mariadb.createConnection(credentials);
  await admin.query(`DROP DATABASE IF EXISTS \`${db}\``);
  await admin.query(`CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();
  const conn = await mariadb.createConnection({ ...credentials, database: db });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "elbravo-mig-"));

  return {
    migrateTo(name) {
      if (!fs.existsSync(path.join(MIGRATIONS, name))) throw new Error(`No existe la migración ${name}`);
      const dir = path.join(tmp, "migrations");
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir);
      fs.copyFileSync(path.join(MIGRATIONS, "migration_lock.toml"), path.join(dir, "migration_lock.toml"));
      for (const m of fs.readdirSync(MIGRATIONS)) {
        if (/^\d{14}_/.test(m) && m <= name) fs.cpSync(path.join(MIGRATIONS, m), path.join(dir, m), { recursive: true });
      }
      const config = path.join(tmp, "prisma.config.mjs");
      fs.writeFileSync(
        config,
        `export default ${JSON.stringify({ schema: path.join(ROOT, "prisma/schema.prisma"), migrations: { path: dir }, datasource: { url: url.toString() } })};\n`
      );
      execSync(`npx prisma migrate deploy --config ${JSON.stringify(config)}`, {
        cwd: ROOT,
        env: { ...process.env, DATABASE_URL: url.toString() },
        stdio: ["ignore", "pipe", "pipe"],
      });
    },
    async query<T>(sql: string, values?: unknown[]) {
      return (await conn.query(sql, values)) as T[];
    },
    async drop() {
      await conn.query(`DROP DATABASE IF EXISTS \`${db}\``);
      await conn.end();
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

/** Un grupo con dos personas y una temporada en curso, escrito como lo escribe el código anterior a este cambio. */
export async function insertLegacyGroup(db: MigrationDb): Promise<void> {
  await db.query("INSERT INTO `User` (id, email, passwordHash, name) VALUES ('u1', 'u1@x.com', 'x', 'Uno'), ('u2', 'u2@x.com', 'x', 'Dos')");
  await db.query("INSERT INTO `Group` (id, name, createdBy) VALUES ('g1', 'Los Bravos', 'u1')");
  await db.query("INSERT INTO `GroupMember` (id, groupId, userId, role) VALUES ('gm1', 'g1', 'u1', 'admin'), ('gm2', 'g1', 'u2', 'member')");
  await db.query("INSERT INTO `Season` (id, groupId, name, startDate, endDate) VALUES ('s1', 'g1', 'Verano', '2026-12-01', '2027-02-28')");
  await db.query("INSERT INTO `SeasonMember` (id, seasonId, userId) VALUES ('sm1', 's1', 'u1')");
  await db.query(
    "INSERT INTO `SeasonStanding` (id, seasonId, userId, `rank`, points, daysTrained, activities, minutes, weeksGoalMet, currentStreak, bestStreak) VALUES ('st1', 's1', 'u1', 1, 89, 3, 3, 135, 1, 1, 1)"
  );
}
