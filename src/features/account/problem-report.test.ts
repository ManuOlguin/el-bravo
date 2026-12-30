import { expect, it } from "vitest";
import { problemReportSchema, reportPhotoKey, reportRoute, screenName } from "./problem-report";

const valid = { text: "Se colgó", route: "/home" };

it("exige texto y una ruta sin parámetros", () => {
  expect(problemReportSchema.safeParse(valid).success).toBe(true);
  const empty = problemReportSchema.safeParse({ ...valid, text: "   " });
  expect(empty.success ? null : empty.error.issues[0].message).toBe("Escribí qué pasó antes de enviarlo.");
  expect(problemReportSchema.safeParse({ ...valid, route: "/groups/join?token=abc" }).success).toBe(false);
});

it("reportRoute limpia lo que llega de la URL", () => {
  expect(reportRoute("/groups/join?token=abc")).toBe("/groups/join");
  expect(reportRoute("https://otro.com")).toBeNull();
  expect(reportRoute("//otro.com")).toBeNull();
  expect(reportRoute(undefined)).toBeNull();
});

it("screenName", () => {
  expect(screenName("/group/g1")).toBe("Grupos");
  expect(screenName("/group/g1/season/s1")).toBe("Temporada");
  expect(screenName("/routines/r1/live")).toBe("Entrenamiento en vivo");
  expect(screenName("/u/abc")).toBe("Perfil");
  expect(screenName("/help/report")).toBe("Ayuda");
  expect(screenName("/licenses")).toBe("/licenses");
});

it("reportPhotoKey saca la key de la dirección de la foto", () => {
  expect(reportPhotoKey("https://fotos.test/bucket/reports/u1/abc.webp")).toBe("reports/u1/abc.webp");
});
