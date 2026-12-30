import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Chip } from "./Chip";
import { ProgressBar } from "./ProgressBar";
import { Segmented } from "./Segmented";
import { Tabs } from "./Tabs";

describe("Chip", () => {
  it("la elegida suma un tilde: no se dice solo con color", () => {
    const on = html(h(Chip, { selected: true, children: "Fuerza" }));
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain("<svg");
    expect(html(h(Chip, { children: "Fuerza" }))).not.toContain("<svg");
  });

  it("mide 44 px también en chico", () => {
    expect(html(h(Chip, { size: "sm", children: "x" }))).toContain("min-h-11");
  });
});

describe("Segmented", () => {
  const options = [
    { id: "a", label: "Todos" },
    { id: "b", label: "Nadie" },
  ];
  it("es un grupo con nombre y una sola elegida", () => {
    const out = html(h(Segmented, { label: "Puntos", options, value: "b", onChange: () => {} }));
    expect(out).toMatch(/^<div role="group" aria-label="Puntos"/);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
  it("sin valor no marca ninguna", () => {
    expect(html(h(Segmented, { label: "Puntos", options, value: null, onChange: () => {} }))).not.toContain('aria-pressed="true"');
  });
});

describe("Tabs", () => {
  it("conserva los roles que usan los e2e", () => {
    const out = html(h(Tabs, { tabs: [{ id: "a", label: "Básico" }], value: "a", onChange: () => {} }));
    expect(out).toContain('role="tablist"');
    expect(out).toMatch(/role="tab" aria-selected="true"/);
  });
});

describe("ProgressBar", () => {
  it("recorta el valor y escribe el número", () => {
    const out = html(h(ProgressBar, { value: 1.7, label: "Objetivo", tone: "orange" }));
    expect(out).toContain('aria-valuenow="100"');
    expect(out).toContain("100%");
    expect(out).toContain("bg-orange");
  });
  it("un valor que no es número cuenta como 0", () => {
    expect(html(h(ProgressBar, { value: NaN }))).toContain('aria-valuenow="0"');
  });
});
