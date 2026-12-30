/**
 * Corre las consultas de uno o más .sql y muestra el resultado. Solo lee.
 *   bash scripts/prod/with-db.sh preview npx tsx scripts/prod/query.ts scripts/prod/release/before.sql
 */
import fs from "node:fs";

const WRITES = /\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|TRUNCATE|CREATE|GRANT|REVOKE|SET|CALL|LOAD|OUTFILE|DUMPFILE)\b/i;

export function readOnlyStatements(sql: string): string[] {
  const list = sql.replace(/^\s*--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
  for (const s of list) {
    if (!/^(SELECT|WITH)\b/i.test(s) || WRITES.test(s)) throw new Error(`Este corredor solo lee. No corro: ${s.slice(0, 60)}`);
  }
  return list;
}

async function main(files: string[]) {
  if (!process.env.DATABASE_URL) throw new Error("Correlo con with-db.sh");
  const all = files.map((file) => ({ file, statements: readOnlyStatements(fs.readFileSync(file, "utf8")) }));
  const { prisma } = await import("@/src/lib/db");
  for (const { file, statements } of all) {
    for (const [i, sql] of statements.entries()) {
      const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(sql);
      console.log(`\n${file} · consulta ${i + 1} · ${rows.length} filas`);
      if (rows.length) console.table(rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : typeof v === "bigint" ? Number(v) : v]))));
    }
  }
  await prisma.$disconnect();
}

if (process.argv[1]?.endsWith("query.ts")) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
