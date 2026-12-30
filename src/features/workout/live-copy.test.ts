import { describe, expect, it } from "vitest";
import { BLANK_LIVE_ID, liveHref } from "./live-draft";
import { discardTitle, discardedText, finishTitle, forgottenText, keptText, liveTitle, startBlockedText } from "./live-copy";

describe("a dónde lleva el que está en curso", () => {
  it("el de una rutina, a su pantalla en vivo", () => expect(liveHref("r1")).toBe("/routines/r1/live"));
  it("el que quedó de una rutina borrada, igual", () => expect(liveHref("borrada")).toBe("/routines/borrada/live"));
  it("el que empezó en blanco, a la suya", () => expect(liveHref(BLANK_LIVE_ID)).toBe("/workout/live"));
});

describe("textos con rutina y en blanco", () => {
  it.each([
    [liveTitle("Empuje"), "Empuje", liveTitle(null), "Entrenamiento"],
    [finishTitle("Empuje", 6), "¿Terminamos Empuje?", finishTitle(null, 6), "¿Terminamos el entrenamiento?"],
    [finishTitle("Empuje", 0), "Todavía no hiciste ninguna serie", finishTitle(null, 0), "Todavía no hiciste ninguna serie"],
    [keptText("Empuje", 6, 17), "Guardamos las 6 series hechas. Las otras 11 quedan sin hacer. Tu rutina no cambia.", keptText(null, 1, 3), "Guardamos la serie hecha. Las otras 2 quedan sin hacer."],
    [discardTitle("Empuje"), "¿Descartar Empuje?", discardTitle(null), "¿Descartar el entrenamiento?"],
    [discardedText("Empuje"), "Descartaste Empuje.", discardedText(null), "Descartaste el entrenamiento."],
    [forgottenText("Empuje"), "Empuje quedó abierto.", forgottenText(null), "El entrenamiento quedó abierto."],
    [startBlockedText("Empuje"), "Estás entrenando Empuje. Terminalo para empezar otra.", startBlockedText(null), "Estás entrenando. Terminá ese entrenamiento para empezar otra."],
  ])("%s", (named, namedWant, blank, blankWant) => {
    expect(named).toBe(namedWant);
    expect(blank).toBe(blankWant);
  });
});
