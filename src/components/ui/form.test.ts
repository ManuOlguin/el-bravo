import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Field, Input, NumberInput, Switch, stepNumber } from "./form";

const noop = () => {};

describe("stepNumber", () => {
  it("suma y resta el paso, sin errores de punto flotante", () => {
    expect(stepNumber(45, 1, { step: 5 })).toBe(50);
    expect(stepNumber(0.2, 1, { step: 0.1 })).toBe(0.3);
    expect(stepNumber(47, -1, { step: 5 })).toBe(42);
  });
  it("vacío cuenta como 0 y respeta los límites", () => {
    expect(stepNumber(null, 1, { step: 5 })).toBe(5);
    expect(stepNumber(null, -1, { step: 5, min: 1 })).toBe(1);
    expect(stepNumber(598, 1, { step: 5, max: 600 })).toBe(600);
  });
});

describe("campos", () => {
  it("el campo toma del Field el id, el error y su descripción", () => {
    const out = html(h(Field, { label: "Nombre", htmlFor: "name", error: "Falta el nombre", children: h(Input, { defaultValue: "" }) }));
    expect(out).toMatch(/<input[^>]*id="name"/);
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="name-error"');
    expect(out).toContain('role="alert"');
  });

  it("se escribe en hueco, con la letra que no hace zoom en iOS", () => {
    const out = html(h(Input, {}));
    expect(out).toContain("bg-well");
    expect(out).toContain("text-field");
    expect(out).toContain("min-h-14");
  });

  it("NumberInput muestra coma y, con stepper, dos botones con nombre", () => {
    const plain = html(h(NumberInput, { value: 82.5, onChange: noop, suffix: "kg" }));
    expect(plain).toContain('value="82,5"');
    expect(plain).not.toContain("<button");
    const out = html(h(NumberInput, { value: 45, onChange: noop, stepper: "Duración" }));
    expect(out).toContain('aria-label="Duración: menos"');
    expect(out).toContain('aria-label="Duración: más"');
  });

  it("NumberInput con stepper tiene un nombre, y uno solo", () => {
    const inputOf = (out: string) => out.match(/<input[^>]*>/)![0];
    const props = { value: 45, onChange: noop, stepper: "Duración" };
    expect(inputOf(html(h(NumberInput, props)))).toContain('aria-label="Duración"');
    expect(inputOf(html(h(NumberInput, { ...props, "aria-label": "Minutos" })))).toContain('aria-label="Minutos"');
    // Con Field (o con un `id` para una etiqueta propia) el nombre lo da la etiqueta.
    expect(inputOf(html(h(Field, { label: "¿Cuánto duró?", htmlFor: "d", children: h(NumberInput, props) })))).not.toContain("aria-label");
    expect(inputOf(html(h(NumberInput, { ...props, id: "d" })))).not.toContain("aria-label");
  });

  it("Switch dice su estado con un tilde además del color", () => {
    const on = html(h(Switch, { checked: true, onChange: noop, label: "Correo" }));
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain("<svg");
    expect(html(h(Switch, { checked: false, onChange: noop, label: "Correo" }))).not.toContain("<svg");
  });

  it("si la etiqueta y el interruptor no entran, el interruptor baja de renglón en vez de taparla", () => {
    const out = html(h(Switch, { checked: true, onChange: noop, label: "Correo" }));
    expect(out).toMatch(/^<div class="[^"]*flex-wrap/);
    expect(out).toMatch(/^<div[^>]*><div class="[^"]*min-w-min/);
  });
});
