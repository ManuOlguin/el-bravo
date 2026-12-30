import { readFileSync } from "node:fs";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createConnection } from "mysql2/promise";
import { CREDENTIALS_PATH, E2E_DATABASE_URL, TZ } from "../env";
import type { E2ECredentials, E2EUserKey } from "./seed-e2e";

export { TZ };

let cached: E2ECredentials | null = null;
/** Credenciales y ids que escribió `seed-e2e.ts` en esta corrida. */
export function creds(): E2ECredentials {
  cached ??= JSON.parse(readFileSync(CREDENTIALS_PATH, "utf8")) as E2ECredentials;
  return cached;
}
export const user = (key: E2EUserKey) => creds().users[key];

let loginCount = 0;

/** Completa /login y espera la redirección (a `/home` o al `next`). */
export async function login(page: Page, key: E2EUserKey | { email: string; password: string }, opts: { next?: string } = {}) {
  const u = typeof key === "string" ? user(key) : key;
  await page.goto(opts.next ? `/login?next=${encodeURIComponent(opts.next)}` : "/login");
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Contraseña").fill(u.password);
  // La suite entera hace más de 50 ingresos en 15 minutos, que es el límite por IP: cada ingreso sale de una propia.
  loginCount += 1;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.77.${Math.floor(loginCount / 250)}.${(loginCount % 250) + 1}` });
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.context().setExtraHTTPHeaders({});
}

/** Página nueva (context propio) con la sesión iniciada. */
export async function loggedInPage(browser: Browser, key: E2EUserKey): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, key);
  return page;
}

type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;
const sessions = new Map<E2EUserKey, Cookies>();
/**
 * Una sola entrada por persona para todos los archivos que la usan: el servidor acepta pocas cada 15 minutos y
 * las cuenta de todos los specs. Si la sesión guardada ya no vale (otro spec cambió la contraseña), entra de nuevo.
 */
export function signInOnce(key: E2EUserKey) {
  let cookies: Cookies = [];
  test.beforeAll(async ({ browser }) => {
    const saved = sessions.get(key);
    if (saved) {
      const context = await browser.newContext();
      await context.addCookies(saved);
      const page = await context.newPage();
      await page.goto("/home");
      const valid = !new URL(page.url()).pathname.startsWith("/login");
      await context.close();
      if (valid) {
        cookies = saved;
        return;
      }
    }
    const page = await loggedInPage(browser, key);
    cookies = await page.context().cookies();
    sessions.set(key, cookies);
    await page.context().close();
  });
  test.beforeEach(({ context }) => context.addCookies(cookies));
}

/** Acepta el `<ConfirmDialog>` abierto tocando el botón de confirmación. */
export async function confirmDialog(page: Page, confirmLabel: string | RegExp) {
  const dialog = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: confirmLabel }) });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: confirmLabel }).click();
}

// --- Fechas en la zona de los usuarios del seed ---

const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const DAY_MS = 86_400_000;

export function todayLocal(): string {
  return fmt.format(new Date());
}
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  return new Date(d.getTime() + n * DAY_MS).toISOString().slice(0, 10);
}
/** Lunes de la semana de `date` (semanas lunes a domingo). */
export function mondayOf(date: string): string {
  const dow = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lunes
  return addDays(date, -dow);
}

/** Puntos de un día con las reglas estándar (D1): 10 + round(10 × log2(1 + min/30)). */
export function dayPoints(minutes: number): number {
  return 10 + Math.round(10 * Math.log2(1 + Math.min(minutes, 240) / 30));
}

/** Imagen JPEG chica para las fotos (fixture). */
export const PHOTO_PATH = `${__dirname}/photo.jpg`;

/**
 * Recorre el festejo post-entrenamiento ("Continuar" hasta "Ver resumen") y devuelve los títulos de cada
 * pantalla, en orden. Después queda la pantalla del entrenamiento (`expectSummary`).
 */
export async function passCelebration(page: Page): Promise<string[]> {
  const dialog = page.getByRole("dialog", { name: "Festejo del entrenamiento" });
  await expect(dialog.getByRole("heading", { name: "¡Entrenamiento completo!" })).toBeVisible({ timeout: 30_000 });
  const titles: string[] = [];
  for (let i = 0; i < 15; i++) {
    titles.push((await dialog.getByRole("heading", { level: 2 }).innerText()).trim());
    const next = dialog.getByRole("button", { name: /^(Continuar|Ver resumen)$/ });
    const label = (await next.innerText()).trim();
    await next.click();
    if (label === "Ver resumen") return titles;
  }
  throw new Error(`El festejo no terminó: ${titles.join(" → ")}`);
}

/** Espera la pantalla del entrenamiento recién guardado. */
export async function expectSummary(page: Page) {
  await page.waitForURL((u) => /^\/workout\/(?!new$|live$)[a-z0-9]+$/.test(u.pathname));
  await expect(page.getByRole("region", { name: "Recién guardado" })).toBeVisible();
}

/** Registra un entrenamiento sin ejercicios desde /workout/new, pasa el festejo y espera el resumen. */
export async function logQuickWorkout(page: Page, opts: { category: string; minutes: number; date?: string }) {
  await page.goto("/workout/new");
  await page.getByRole("radio", { name: opts.category, exact: true }).click();
  if (opts.date) {
    await page.getByRole("button", { name: "Otro día" }).click();
    await page.getByLabel("Qué día").fill(opts.date);
  }
  await page.getByLabel("Duración en minutos").fill(String(opts.minutes));
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  await expectSummary(page);
}

/** Bloque de un ejercicio en el editor o en el entrenamiento en vivo. El último: la región "Ejercicios" también contiene el título. */
export const liveBlock = (page: Page, name: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) }).last();

/** Agrega un ejercicio desde el buscador del editor. */
export async function addExercise(page: Page, query: string, name: RegExp) {
  await page.getByRole("button", { name: "Agregar ejercicios", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill(query);
  await picker.getByRole("button", { name }).first().click();
  await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
  await expect(picker).toBeHidden();
}

/** En registrar: abre "Cargar ejercicios" y elige a mano. Deja abierto el buscador. */
export async function openLogPicker(page: Page) {
  await page.getByRole("button", { name: /^Cargar (más )?ejercicios/ }).click();
  await page.getByRole("dialog", { name: "Cargar ejercicios" }).getByRole("button", { name: /^Elegir a mano/ }).click();
  return page.getByRole("dialog", { name: "Agregar ejercicios" });
}

/** Lo que pasa "en otro lado" (otro teléfono, otra pestaña) mientras la pantalla está abierta. Solo la base de los e2e. */
export async function elsewhere(sql: string, params: string[]): Promise<unknown> {
  const db = await createConnection(E2E_DATABASE_URL);
  try {
    return (await db.execute(sql, params))[0];
  } finally {
    await db.end();
  }
}

/**
 * Como si hubiera pasado el tiempo: corre el inicio del entrenamiento en vivo guardado en el teléfono y le pone pausas.
 * Los números son "hace cuántos minutos". Después hay que recargar: la pantalla abierta tiene su copia.
 */
export async function rewindLive(page: Page, id: string, startAgo: number, pauses: [from: number, to: number | null][] = []) {
  await page.evaluate(
    ([key, start, list]) => {
      const raw = localStorage.getItem(key);
      if (!raw) throw new Error(`No hay entrenamiento en vivo en ${key}`);
      const stored = JSON.parse(raw);
      const now = Date.now();
      stored.draft.startedAtMs = now - start * 60_000;
      stored.draft.pauses = list.map(([from, to]) => ({ atMs: now - from * 60_000, resumedAtMs: to === null ? null : now - to * 60_000 }));
      localStorage.setItem(key, JSON.stringify(stored));
    },
    [`workout-draft:live:${id}`, startAgo, pauses] as const
  );
}

/** El entrenamiento en vivo guardado en el teléfono, o `null`. */
export const storedLive = (page: Page, id: string) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as { draft: { pauses?: { atMs: number; resumedAtMs: number | null }[]; exercises: { sets: { completed: boolean }[] }[] } } | null, `workout-draft:live:${id}`);
