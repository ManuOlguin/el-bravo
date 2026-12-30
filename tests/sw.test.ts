import { readFileSync } from "node:fs";
import vm from "node:vm";
import { expect, it, vi } from "vitest";

type Handler = (event: unknown) => void;

/** Corre `public/sw.js` con un `self` de mentira y devuelve lo que respondió a un pedido. */
function request(init: { mode: string; method?: string }, network: () => Promise<Response>) {
  const handlers: Record<string, Handler> = {};
  const fetch = vi.fn(network);
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    self: { addEventListener: (type: string, h: Handler) => (handlers[type] = h), location: { origin: "https://bravo.test" } },
    fetch,
    Response,
    URL,
  });
  const respondWith = vi.fn<(r: Promise<Response>) => void>();
  handlers.fetch({ request: { method: "GET", ...init }, respondWith });
  return { response: respondWith.mock.calls[0]?.[0], fetch };
}

const down = () => Promise.reject(new TypeError("Failed to fetch"));

it("sin red, abrir una pantalla muestra la de sin conexión", async () => {
  const response = await request({ mode: "navigate" }, down).response!;
  expect(response.status).toBe(503);
  expect(response.headers.get("content-type")).toContain("text/html");
  const html = await response.text();
  expect(html).toContain("<h1>Sin conexión</h1>");
  expect(html).toContain("Cuando vuelva, tocá Reintentar.");
});

it("la página no pide nada a la red", async () => {
  const html = await (await request({ mode: "navigate" }, down).response!).text();
  expect(html).not.toMatch(/<script|<link|<img|url\(|https?:/);
});

it("con red devuelve lo que contestó el servidor, también sus errores", async () => {
  const page = new Response("hola", { status: 500 });
  expect(await request({ mode: "navigate" }, async () => page).response).toBe(page);
});

it("no se mete con acciones, datos ni imágenes", () => {
  for (const init of [{ mode: "cors" }, { mode: "no-cors" }, { mode: "navigate", method: "POST" }]) {
    const { response, fetch } = request(init, down);
    expect(response).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  }
});
