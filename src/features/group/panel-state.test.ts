import { describe, expect, it } from "vitest";
import type { SeasonStatus, SeasonSummary } from "@/src/features/season/types";
import { editableSeasons, panelState } from "./panel-state";

const season = (id: string, status: SeasonStatus) => ({ id, status }) as SeasonSummary;
const active = season("a", "active");
const ended = season("e", "ended");
const finalized = season("f", "finalized"); // cerrada, sin publicar
const upcoming = season("u", "upcoming");
const published = season("p", "finalized");

describe("panelState: qué dibuja el módulo y qué va debajo", () => {
  it.each([
    ["en juego", active, null, null, "in-play", "a", null],
    ["en juego, con próxima", active, upcoming, null, "in-play", "a", "u"],
    ["en juego, con una publicada", active, null, published, "in-play", "a", null],
    ["en juego, con próxima y publicada", active, upcoming, published, "in-play", "a", "u"],
    ["terminada", ended, null, null, "unpublished", "e", null],
    ["terminada, con próxima", ended, upcoming, null, "unpublished", "e", "u"],
    ["terminada, con una publicada", ended, null, published, "unpublished", "e", null],
    ["terminada, con próxima y publicada", ended, upcoming, published, "unpublished", "e", "u"],
    ["cerrada sin publicar", finalized, null, null, "unpublished", "f", null],
    ["cerrada sin publicar, con próxima", finalized, upcoming, null, "unpublished", "f", "u"],
    ["solo la próxima", null, upcoming, null, "upcoming", "u", null],
    ["próxima y una publicada", null, upcoming, published, "upcoming", "u", null],
    ["solo la publicada", null, null, published, "published", "p", null],
  ])("%s", (_, c, u, p, kind, id, next) => {
    const s = panelState(c, u, p);
    expect([s.kind, s.kind === "none" ? null : s.season.id, s.next?.id ?? null]).toEqual([kind, id, next]);
  });
  it("ninguna", () => {
    expect(panelState(null, null, null)).toEqual({ kind: "none", next: null });
  });
});

describe("editableSeasons: qué ofrece el menú", () => {
  const rows = (c: SeasonSummary | null, u: SeasonSummary | null, isOwner = true) => editableSeasons(c, u, isOwner).map((r) => [r.label, r.season.id]);
  it("la actual y la próxima, cada una con lo suyo", () => {
    expect(rows(active, upcoming)).toEqual([["Editar la temporada", "a"], ["Editar la próxima temporada", "u"]]);
    expect(rows(ended, upcoming)).toEqual([["Editar la temporada", "e"], ["Editar la próxima temporada", "u"]]);
  });
  it("terminada y sin cerrar, solo al dueño", () => {
    expect(rows(ended, upcoming, false)).toEqual([["Editar la próxima temporada", "u"]]);
    expect(rows(active, upcoming, false)).toEqual([["Editar la temporada", "a"], ["Editar la próxima temporada", "u"]]);
  });
  it("una cerrada no se edita, pero la próxima sí", () => {
    expect(rows(finalized, upcoming)).toEqual([["Editar la próxima temporada", "u"]]);
    expect(rows(finalized, null)).toEqual([]);
  });
  it("una sola, o ninguna", () => {
    expect(rows(active, null)).toEqual([["Editar la temporada", "a"]]);
    expect(rows(null, upcoming)).toEqual([["Editar la temporada", "u"]]);
    expect(rows(null, null)).toEqual([]);
  });
});
