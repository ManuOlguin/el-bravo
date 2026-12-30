import { describe, expect, it } from "vitest";
import { canAutoPublish, pendingStep, type PendingSeason } from "./results-schedule";

const D = 86_400_000;
const CLOSED = new Date("2026-11-30T03:15:00Z");
const at = (days: number) => new Date(CLOSED.getTime() + days * D);
const s = (o: Partial<PendingSeason> = {}): PendingSeason => ({ finalizedAt: CLOSED, resultsPublishedAt: null, resultsOpenedAt: null, resultsDelivery: null, ...o });

describe("pendingStep", () => {
  it("sin tocar: avisa desde el día 5", () => {
    expect(pendingStep(s(), at(4.9))).toEqual({ kind: "none" });
    expect(pendingStep(s(), at(5))).toEqual({ kind: "warn" });
  });
  it("abierta: un recordatorio por semana desde que se abrió", () => {
    const o = s({ resultsOpenedAt: at(1) });
    expect(pendingStep(o, at(7.9))).toEqual({ kind: "none" });
    expect(pendingStep(o, at(8))).toEqual({ kind: "remind", week: 1 });
    expect(pendingStep(o, at(16))).toEqual({ kind: "remind", week: 2 });
  });
  it("sin cerrar o publicada: nada", () => {
    expect(pendingStep(s({ finalizedAt: null }), at(20))).toEqual({ kind: "none" });
    expect(pendingStep(s({ resultsPublishedAt: at(1) }), at(20))).toEqual({ kind: "none" });
  });
});

describe("canAutoPublish", () => {
  const warned = { warnedAt: at(5.4), reachable: true };
  it("a los 7 días, con la notificación mandada antes", () => {
    expect(canAutoPublish(s(), at(6.9), warned)).toBe(false);
    expect(canAutoPublish(s(), at(7), warned)).toBe(true);
  });
  it("sin notificación previa espera: una temporada vieja no se publica de golpe", () => {
    expect(canAutoPublish(s(), at(90), { warnedAt: null, reachable: true })).toBe(false);
    expect(canAutoPublish(s(), at(90), { warnedAt: at(89.5), reachable: true })).toBe(false);
  });
  it("si ningún admin la recibe, espera los 7 días igual, y ahí sale", () => {
    expect(canAutoPublish(s(), at(6.9), { warnedAt: null, reachable: false })).toBe(false);
    expect(canAutoPublish(s(), at(7), { warnedAt: null, reachable: false })).toBe(true);
  });
  it("si alguien la abrió o empezó a entregar, nunca", () => {
    expect(canAutoPublish(s({ resultsOpenedAt: at(1) }), at(400), warned)).toBe(false);
    expect(canAutoPublish(s({ resultsDelivery: "in_person" }), at(400), warned)).toBe(false);
  });
});
