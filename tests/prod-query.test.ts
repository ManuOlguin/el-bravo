import { describe, expect, it } from "vitest";
import { readOnlyStatements } from "@/scripts/prod/query";

describe("readOnlyStatements", () => {
  it("separa las consultas y saca los comentarios", () => {
    expect(readOnlyStatements("-- uno\nSELECT 1;\n\n-- dos\nWITH a AS (SELECT 2 AS n)\nSELECT n FROM a;\n")).toEqual(["SELECT 1", "WITH a AS (SELECT 2 AS n)\nSELECT n FROM a"]);
  });
  it.each(["DELETE FROM `User`", "WITH a AS (SELECT 1) DELETE FROM `User`", "SELECT 1; DROP TABLE x", "SELECT * FROM `User` FOR UPDATE", "SET GLOBAL x = 1"])("se niega: %s", (sql) => {
    expect(() => readOnlyStatements(sql)).toThrow("solo lee");
  });
  it("no confunde columnas con órdenes", () => {
    expect(readOnlyStatements("SELECT createdAt, deletedAt, updatedAt FROM `User`")).toHaveLength(1);
  });
});
