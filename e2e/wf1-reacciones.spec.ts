import { expect, test, type Locator, type Page } from "@playwright/test";
import { elsewhere, signInOnce, user } from "./fixtures/helpers";

type Who = Parameters<typeof user>[0];

// Claves como las guarda `reactionKey` (src/server/social/reaction-catalog.ts):
// 🔥 💪 👏 😂 🫡 🐐 🏆 👑 🎉 🧉 🚀 💯
const KEYS = ["fire", "muscle", "clap", "joy", "salute", "1f410", "1f3c6", "1f451", "1f389", "1f9c9", "1f680", "1f4af"];
// 🔥 de tres personas, 💪 de dos y tres sueltas: el orden es 🔥 💪 👏 😂 🐐.
const FIVE: [string, Who][] = [
  ["fire", "caro"], ["fire", "lucas"], ["fire", "beto"],
  ["muscle", "caro"], ["muscle", "lucas"],
  ["clap", "caro"], ["joy", "caro"], ["1f410", "caro"],
];
const INSERT = "INSERT INTO Reaction (id, activityId, userId, emoji, createdAt) VALUES (?, ?, ?, ?, ?)";

/** El entrenamiento más nuevo de Beto: Ana lo ve en Inicio y puede abrirlo. */
async function betoActivity(): Promise<string> {
  const rows = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt DESC LIMIT 1", [user("beto").id])) as { id: string }[];
  return rows[0].id;
}
async function seed(activityId: string, rows: [string, Who][]) {
  for (const [i, [key, who]] of rows.entries()) {
    await elsewhere(INSERT, [`wf1-${i}`, activityId, user(who).id, key, `2026-01-01 00:00:${String(i).padStart(2, "0")}.000`]);
  }
}
async function clean() {
  await elsewhere("DELETE FROM Reaction WHERE id LIKE ?", ["wf1-%"]);
  await elsewhere("DELETE FROM Reaction WHERE userId = ? AND activityId = ?", [user("ana").id, await betoActivity()]);
}
const cardOf = (page: Page, id: string) => page.locator("#tus-amigos").getByRole("listitem").filter({ has: page.locator(`a[href="/workout/${id}"]`) });
const row = (within: Page | Locator) => within.getByRole("group", { name: "Reacciones", exact: true });
/** De los botones que se ven (el de "Ver quién reaccionó" mide 1 px hasta recibir el foco): dónde empiezan y su lado más corto. */
const boxes = (buttons: Locator) =>
  buttons.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1).map((r) => ({ top: Math.round(r.top), short: Math.min(r.width, r.height) })));
/** Contra el ancho pedido y no contra `innerWidth`: en un teléfono emulado, si algo se sale, `innerWidth` crece con eso. */
const fits = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) <= page.viewportSize()!.width;

test.describe("reacciones", () => {
  signInOnce("ana");
  test.beforeEach(clean);
  test.afterAll(clean);

  for (const width of [375, 320]) {
    test(`a ${width} px, en una lista: un renglón con las más usadas, "+N" y quién reaccionó`, async ({ page }) => {
      const id = await betoActivity();
      await seed(id, FIVE);
      await page.setViewportSize({ width, height: 812 });
      await page.goto("/home");
      const reactions = row(cardOf(page, id));
      const pills = reactions.getByRole("button", { name: /^Reaccionar con / });
      await expect(pills).toHaveCount(width >= 360 ? 4 : 3);
      await expect(pills.first()).toHaveAccessibleName("Reaccionar con 🔥, 3");
      await expect(pills.first()).toHaveAttribute("aria-pressed", "false");
      const more = reactions.getByRole("button", { name: "Ver las demás reacciones" });
      await expect(more).toHaveText(width >= 360 ? "+1" : "+2", { useInnerText: true });

      const seen = await boxes(reactions.getByRole("button"));
      expect(new Set(seen.map((b) => b.top)).size, "un solo renglón").toBe(1);
      expect(Math.min(...seen.map((b) => b.short)), "todo se puede tocar").toBeGreaterThanOrEqual(44);
      expect(await fits(page)).toBe(true);

      await more.click();
      const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
      await expect(who.getByRole("button", { name: "Todas, 3" })).toHaveAttribute("aria-pressed", "true");
      await expect(who.getByRole("link")).toHaveCount(3);
      const chips = await boxes(who.getByRole("group", { name: "Filtrar por reacción" }).getByRole("button"));
      expect(Math.min(...chips.map((b) => b.short))).toBeGreaterThanOrEqual(44);
      await who.getByRole("button", { name: "🐐, 1" }).click();
      await expect(who.getByRole("link")).toHaveCount(1);
      await expect(who.getByRole("link")).toHaveAttribute("href", `/u/${user("caro").id}`);
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, en el detalle con 12 distintas: dos renglones, y la hoja solo deja sumarse`, async ({ page }) => {
      const id = await betoActivity();
      await seed(id, KEYS.map((k) => [k, "caro"]));
      await page.setViewportSize({ width, height: 812 });
      await page.goto(`/workout/${id}`);
      const reactions = row(page);
      const pills = reactions.getByRole("button", { name: /^Reaccionar con / });
      await expect(pills).toHaveCount(width >= 360 ? 10 : 8);
      await expect(reactions.getByRole("button", { name: "Ver las demás reacciones" })).toHaveText(width >= 360 ? "+2" : "+4", { useInnerText: true });
      const tops = (await boxes(pills)).map((b) => b.top);
      expect(new Set(tops).size, "las fichas, en dos renglones").toBeLessThanOrEqual(2);
      await expect(reactions.getByRole("button", { name: "Ver quién reaccionó" })).toBeVisible();
      expect(await fits(page)).toBe(true);

      await reactions.getByRole("button", { name: "Elegir una reacción" }).click();
      const pick = page.getByRole("dialog", { name: "Reaccionar", exact: true });
      await expect(pick.getByText("Ya hay 12 reacciones distintas. Sumate a una de estas.")).toBeVisible();
      await expect(pick.getByRole("tab")).toHaveCount(0);
      const present = pick.getByRole("group", { name: "Las que ya están" }).getByRole("button");
      await expect(present).toHaveCount(12);
      expect(Math.min(...(await boxes(present)).map((b) => b.short))).toBeGreaterThanOrEqual(44);
      // 🧉 es la décima: estaba detrás de "+N" a 320 px. Al sumarte, la tuya queda a la vista.
      await pick.getByRole("button", { name: "Reaccionar con 🧉" }).click();
      await expect(reactions.getByRole("button", { name: "Reaccionar con 🧉, 2" })).toHaveAttribute("aria-pressed", "true");
      await expect(pills).toHaveCount(width >= 360 ? 10 : 8);
    });
  }

  test("si el entrenamiento llega al tope mientras elegís, el servidor lo rechaza y la ficha se va", async ({ page }) => {
    const id = await betoActivity();
    await seed(id, KEYS.slice(0, 11).map((k) => [k, "caro"]));
    await page.goto(`/workout/${id}`);
    const reactions = row(page);
    await reactions.getByRole("button", { name: "Elegir una reacción" }).click();
    const pick = page.getByRole("dialog", { name: "Reaccionar", exact: true });
    await expect(pick.getByRole("tab")).toHaveCount(6);
    // Alguien suma la número 12 desde otro teléfono.
    await elsewhere(INSERT, ["wf1-late", id, user("lucas").id, KEYS[11], "2026-01-01 00:01:00.000"]);
    await pick.getByRole("tab", { name: "Gestos" }).click();
    await pick.getByRole("group", { name: "Gestos" }).getByRole("button", { name: "Reaccionar con 🙌" }).click();
    await expect(page.getByText("Este entrenamiento ya tiene 12 reacciones distintas. Sumate a una de las que están.")).toBeVisible();
    await expect(reactions.getByRole("button", { name: /^Reaccionar con 🙌/ })).toHaveCount(0);
  });

  test("sin gesto: con el teclado y con el menú contextual se llega a quién reaccionó", async ({ page }) => {
    const id = await betoActivity();
    await seed(id, FIVE);
    await page.goto("/home");
    const reactions = row(cardOf(page, id));
    await reactions.getByRole("button", { name: "Elegir una reacción" }).focus();
    await page.keyboard.press("Tab");
    const see = reactions.getByRole("button", { name: "Ver quién reaccionó" });
    await expect(see).toBeFocused();
    expect((await boxes(see))[0].short).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Enter");
    const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
    await expect(who.getByRole("button", { name: "Todas, 3" })).toHaveAttribute("aria-pressed", "true");
    await who.getByRole("button", { name: "Cerrar" }).click();

    await reactions.getByRole("button", { name: "Reaccionar con 💪, 2" }).click({ button: "right" });
    await expect(who.getByRole("button", { name: "💪, 2" })).toHaveAttribute("aria-pressed", "true");
    await expect(who.getByRole("link")).toHaveCount(2);
    // Mirar quién reaccionó no reacciona.
    await who.getByRole("button", { name: "Cerrar" }).click();
    await expect(reactions.getByRole("button", { name: "Reaccionar con 💪, 2" })).toHaveAttribute("aria-pressed", "false");
  });

  // Con el dedo de verdad: el `click` de soltar lo decide el navegador, y cae en la hoja recién abierta.
  for (const place of ["arriba", "abajo"] as const) {
    for (const ms of [470, 700]) {
      test(`toque largo con el dedo sobre una ficha de ${place}, soltando a los ${ms} ms: la hoja queda abierta`, async ({ page }) => {
        const id = await betoActivity();
        await seed(id, FIVE);
        await page.goto("/home");
        const pill = row(cardOf(page, id)).getByRole("button", { name: "Reaccionar con 🔥, 3" });
        await expect(pill).toBeVisible();
        // Aire arriba y abajo, para poder llevar la ficha a cualquier altura de la pantalla.
        await page.addStyleTag({ content: "body { padding-block: 900px }" });
        await pill.evaluate((el, y) => window.scrollBy({ top: el.getBoundingClientRect().top - y, behavior: "instant" }), place === "arriba" ? 150 : 640);
        const box = (await pill.boundingBox())!;
        const at = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };

        const finger = await page.context().newCDPSession(page);
        await finger.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
        await page.waitForTimeout(ms);
        await finger.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await page.waitForTimeout(600); // lo que tardaría en cerrarse o en navegar
        const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
        await expect(who.getByRole("button", { name: "🔥, 3" })).toHaveAttribute("aria-pressed", "true");
        expect(new URL(page.url()).pathname).toBe("/home");

        // El toque siguiente es de verdad y cuenta.
        await who.getByRole("button", { name: "Todas, 3" }).tap();
        await expect(who.getByRole("button", { name: "Todas, 3" })).toHaveAttribute("aria-pressed", "true");
        await who.getByRole("button", { name: "Cerrar" }).tap();
        await expect(who).toBeHidden();
        await expect(pill).toHaveAttribute("aria-pressed", "false");
      });
    }
  }

  test("mantener apretado con el mouse: la hoja queda abierta, y al cerrarla el teclado reacciona", async ({ page }) => {
    const id = await betoActivity();
    await seed(id, FIVE);
    await page.goto("/home");
    const pill = row(cardOf(page, id)).getByRole("button", { name: /^Reaccionar con 🔥/ });
    await pill.click({ delay: 600 });
    const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
    await page.waitForTimeout(600);
    await expect(who.getByRole("button", { name: "🔥, 3" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(who).toBeHidden();
    await expect(pill).toHaveAttribute("aria-pressed", "false");
    await pill.press("Enter");
    await expect(pill).toHaveAttribute("aria-pressed", "true");
  });

  for (const [where, path] of [["Inicio", () => "/home"], ["el detalle", (id: string) => `/workout/${id}`]] as const) {
    test(`sin red, en ${where}: avisa, la ficha vuelve a como estaba y la pantalla sigue`, async ({ page, context }) => {
      const id = await betoActivity();
      await seed(id, FIVE);
      await page.goto(path(id));
      const reactions = row(where === "Inicio" ? cardOf(page, id) : page);
      const pill = reactions.getByRole("button", { name: /^Reaccionar con 🔥/ });
      const offline = page.getByText("No pudimos conectarnos. Probá de nuevo.");
      await expect(pill).toHaveAccessibleName("Reaccionar con 🔥, 3");
      await context.setOffline(true);
      await pill.click();
      await expect(offline).toHaveCount(1);
      await expect(pill).toHaveAccessibleName("Reaccionar con 🔥, 3");
      await expect(pill).toHaveAttribute("aria-pressed", "false");

      // Desde la grilla es el mismo camino.
      await reactions.getByRole("button", { name: "Elegir una reacción" }).click();
      await page.getByRole("dialog", { name: "Reaccionar", exact: true }).getByRole("group", { name: "De siempre" }).getByRole("button", { name: "Reaccionar con 🫡" }).click();
      await expect(offline).toHaveCount(2);
      await expect(reactions.getByRole("button", { name: /^Reaccionar con 🫡, / })).toHaveCount(0);

      // Con red, la misma pantalla sigue andando.
      await context.setOffline(false);
      await pill.click();
      await expect(pill).toHaveAccessibleName("Reaccionar con 🔥, 4");
      await expect(pill).toHaveAttribute("aria-pressed", "true");
    });
  }
});
