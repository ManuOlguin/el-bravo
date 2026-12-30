import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DateInput, dateChoice } from "./DateInput";
import { DurationInput } from "./DurationInput";
import { SearchInput } from "./SearchInput";
import { Field } from "./form";

const noop = () => {};

describe("DurationInput", () => {
  it("marca el atajo que coincide y toma el id del Field", () => {
    const out = html(h(Field, { label: "¿Cuánto duró?", htmlFor: "duration", children: h(DurationInput, { value: 45, onChange: noop }) }));
    expect(out).toMatch(/<input[^>]*id="duration"/);
    expect(out).toMatch(/aria-pressed="true"[^>]*><svg[\s\S]*?<\/svg>45</);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
  it("fuera de un Field el número también tiene nombre, y se puede cambiar", () => {
    expect(html(h(DurationInput, { value: 45, onChange: noop }))).toMatch(/<input[^>]*aria-label="Duración"/);
    expect(html(h(DurationInput, { value: 45, onChange: noop, "aria-label": "Minutos de bici" }))).toMatch(/<input[^>]*aria-label="Minutos de bici"/);
  });
  it("un número a mano no marca ningún atajo", () => {
    expect(html(h(DurationInput, { value: 47, onChange: noop }))).not.toContain('aria-pressed="true"');
  });
});

describe("dateChoice", () => {
  it("hoy, ayer u otro día según la fecha", () => {
    expect(dateChoice("2026-12-28", "2026-12-28", "2026-12-27", false)).toBe("today");
    expect(dateChoice("2026-12-27", "2026-12-28", "2026-12-27", false)).toBe("yesterday");
    expect(dateChoice("2026-12-20", "2026-12-28", "2026-12-27", false)).toBe("other");
  });
  it("tocar 'Otro día' abre el calendario aunque la fecha todavía sea hoy", () => {
    expect(dateChoice("2026-12-28", "2026-12-28", "2026-12-27", true)).toBe("other");
  });
});

describe("DateInput", () => {
  const base = { label: "¿Qué día?", today: "2026-12-28", yesterday: "2026-12-27", onChange: noop };
  it("con hoy no muestra el calendario", () => {
    expect(html(h(DateInput, { ...base, value: "2026-12-28" }))).not.toContain('type="date"');
  });
  it("con otra fecha lo muestra, sin dejar elegir una futura", () => {
    const out = html(h(DateInput, { ...base, value: "2026-12-20" }));
    expect(out).toContain('type="date"');
    expect(out).toContain('max="2026-12-28"');
  });
  it("el error se anuncia", () => {
    expect(html(h(DateInput, { ...base, value: "2026-12-20", error: "Esa fecha es muy vieja" }))).toContain('role="alert"');
  });
});

describe("SearchInput", () => {
  it("tiene nombre, y el botón de borrar aparece con texto", () => {
    const empty = html(h(SearchInput, { label: "Buscar ejercicio", value: "", onChange: noop }));
    expect(empty).toContain('aria-label="Buscar ejercicio"');
    expect(empty).not.toContain("Borrar la búsqueda");
    expect(html(h(SearchInput, { label: "Buscar ejercicio", value: "press", onChange: noop }))).toContain(
      'aria-label="Borrar la búsqueda"'
    );
  });
});
