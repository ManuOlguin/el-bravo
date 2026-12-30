import { expect, test, type Page } from "@playwright/test";
import { creds, signInOnce } from "./fixtures/helpers";

type Log = { shown: { title: string; options: NotificationOptions }[]; vibrated: number; beeps: { start: number; stop: number }[] };
declare global {
  interface Window {
    restLog: Log;
    hidePage(hidden: boolean): void;
  }
}

/** Anota lo que haría el teléfono: notificaciones, vibraciones y pitidos (cuándo empieza y termina cada uno). */
async function spy(page: Page, permission: NotificationPermission) {
  await page.addInitScript((perm) => {
    const log: Log = (window.restLog = { shown: [], vibrated: 0, beeps: [] });
    Object.defineProperty(Notification, "permission", { get: () => perm });
    ServiceWorkerRegistration.prototype.showNotification = async (title, options) => void log.shown.push({ title, options: options ?? {} });
    navigator.vibrate = () => (log.vibrated++, true);
    const { start, stop } = OscillatorNode.prototype;
    const of = new WeakMap<OscillatorNode, { start: number; stop: number }>();
    OscillatorNode.prototype.start = function (t = 0) {
      const beep = { start: t, stop: Infinity };
      of.set(this, beep);
      log.beeps.push(beep);
      start.call(this, t);
    };
    OscillatorNode.prototype.stop = function (t) {
      const beep = of.get(this);
      if (beep) beep.stop = Math.min(beep.stop, t ?? this.context.currentTime);
      stop.call(this, t);
    };
    let hidden = false;
    Object.defineProperty(document, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });
    window.hidePage = (h) => {
      hidden = h;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  }, permission);
}

/** Tilda la primera serie y acorta el descanso de 90 s hasta que falten menos de 15. */
async function shortRest(page: Page) {
  await page.goto(`/routines/${creds().routines.wandaPush}/live`);
  await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(page.getByRole("timer", { name: "Descanso" })).toBeVisible();
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Quince segundos menos" }).click();
}
const log = (page: Page) => page.evaluate(() => window.restLog);
const wholeBeeps = (l: Log) => l.beeps.filter((b) => b.stop - b.start > 0.15).length;

test.describe("fin del descanso", () => {
  signInOnce("wanda");

  test("con la app a la vista: suena entero y vibra una vez, sin notificación", async ({ page }) => {
    await spy(page, "granted");
    await shortRest(page);
    await expect(page.getByText("Descanso terminado")).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(1000);
    const l = await log(page);
    expect(l.vibrated).toBe(1);
    expect(wholeBeeps(l)).toBe(3);
    expect(l.shown).toEqual([]);
  });

  test("en otra pantalla de la app también suena y vibra", async ({ page }) => {
    await spy(page, "granted");
    await shortRest(page);
    await page.getByRole("button", { name: /^(Salir|Volver)/ }).first().click();
    await expect(page).not.toHaveURL(/\/live$/);
    await expect.poll(async () => (await log(page)).vibrated, { timeout: 25_000 }).toBe(1);
    expect(wholeBeeps(await log(page))).toBe(3);
  });

  test("con la app en segundo plano: una notificación que lleva al entrenamiento", async ({ page }) => {
    await spy(page, "granted");
    await shortRest(page);
    await page.evaluate(() => window.hidePage(true));
    await expect.poll(async () => (await log(page)).shown.length, { timeout: 25_000 }).toBe(1);
    await page.waitForTimeout(1000);
    const l = await log(page);
    expect(l.shown).toHaveLength(1);
    expect(l.shown[0]).toMatchObject({
      title: "¡A la próxima serie!",
      options: { tag: "rest-timer", renotify: true, vibrate: [200, 100, 200], data: { href: `/routines/${creds().routines.wandaPush}/live` } },
    });
    expect(l.vibrated).toBe(0);
  });

  test("sin permiso, en segundo plano no hay notificación y al volver sigue todo", async ({ page }) => {
    await spy(page, "denied");
    await shortRest(page);
    await expect(page.getByRole("region", { name: "Notificaciones del descanso" })).toHaveCount(0);
    await page.evaluate(() => window.hidePage(true));
    await expect(page.getByText("Descanso terminado")).toBeVisible({ timeout: 25_000 });
    await page.evaluate(() => window.hidePage(false));
    expect((await log(page)).shown).toEqual([]);
    await expect(page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" })).toHaveAttribute("aria-pressed", "true");
  });
});
