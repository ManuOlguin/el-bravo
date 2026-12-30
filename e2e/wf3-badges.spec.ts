import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { FEW, MANY, setBadges } from "./fixtures/badges";
import { loggedInPage, signInOnce, user } from "./fixtures/helpers";

// Insignias por rango. Con WF3_SHOTS_DIR=/ruta/absoluta/fuera/del/repo guarda además las capturas.
const DIR = process.env.WF3_SHOTS_DIR;
async function shot(page: Page, name: string, fullPage = false) {
  if (!DIR) return;
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(DIR, `${name}-${page.viewportSize()!.width}.png`), fullPage });
}

const RANKS = ["sin ganar", "Bronce", "Plata", "Oro", "Platino"];
const tiles = (page: Page) => page.locator(".badge-tile");
const labels = (page: Page) => tiles(page).evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!));

/** Ningún nombre se sale de su lugar, se parte por la mitad de una palabra ni deja solo el artículo. */
async function expectTidy(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "scroll horizontal").toBe(0);
  const bad = await tiles(page).evaluateAll((els) =>
    els.flatMap((el) => {
      const name = el.querySelector(".badge-name")!;
      const range = document.createRange();
      range.selectNodeContents(name);
      const text = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      const words = name.textContent!.split(" ").length;
      return text.left < box.left - 0.5 || text.right > box.right + 0.5 || lines > Math.min(2, words) ? [`${name.textContent} (${lines})`] : [];
    })
  );
  expect(bad).toEqual([]);
}

async function openAt(page: Page, url: string, width: number, scale = 100) {
  await page.setViewportSize({ width, height: 812 });
  await page.goto(url);
  if (scale !== 100) await page.addStyleTag({ content: `html { font-size: ${scale}% }` });
  await expect(tiles(page).first()).toBeVisible();
}
const card = (page: Page, name = "Insignias") => page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) });

test.describe("las tuyas", () => {
  signInOnce("flor");

  test("con muchas: nueve en el perfil y las 34 en su pantalla, de mayor a menor rango", async ({ page }) => {
    await setBadges("flor", MANY);
    for (const width of [320, 375]) {
      await openAt(page, "/profile", width);
      await expect(card(page)).toContainText("17 de 34");
      await expect(tiles(page)).toHaveCount(9);
      await expectTidy(page);
      await card(page).scrollIntoViewIfNeeded();
      await shot(page, "perfil-muchas", true);
    }
    expect((await labels(page)).join()).not.toContain("Foto o No Pasó");

    await page.getByRole("link", { name: "Ver las 34" }).click();
    await expect(page).toHaveURL(/\/profile\/badges$/);
    await expect(tiles(page)).toHaveCount(34);
    const ranks = (await labels(page)).map((l) => RANKS.indexOf(l.split(", ")[1]));
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    expect(new Set(ranks).size).toBe(5);
    await expectTidy(page);
    await shot(page, "todas", true);
    await openAt(page, "/profile/badges", 320);
    await expectTidy(page);
    await shot(page, "todas", true);
  });

  test("el detalle dice cuánto llevás, cuánto falta y los cuatro rangos", async ({ page }) => {
    await setBadges("flor", MANY);
    for (const width of [320, 375]) {
      await openAt(page, "/profile/badges", width);
      for (const [name, texts, file] of [
        ["El Piernas, Plata", ["Llevás 610 series", "Te faltan 390 series para Oro."], "detalle-plata"],
        ["La Grúa, Platino", ["Llevás 2.400.000 kg", "Llegaste al rango más alto."], "detalle-platino"],
        ["Al Podio, sin ganar", ["Llevás 0 podios", "Te falta 1 podio para Bronce."], "detalle-sin-ganar"],
      ] as const) {
        await page.getByRole("button", { name }).click();
        const sheet = page.getByRole("dialog");
        for (const t of texts) await expect(sheet).toContainText(t);
        await expect(sheet.getByRole("listitem")).toHaveCount(4);
        await shot(page, file);
        await page.keyboard.press("Escape");
        await expect(sheet).toBeHidden();
        await page.waitForTimeout(300); // la hoja cierra volviendo en el historial
      }
    }
  });

  test("con pocas, sobra lugar para las empezadas", async ({ page }) => {
    await setBadges("flor", FEW);
    for (const width of [320, 375]) {
      await openAt(page, "/profile", width);
      expect(await labels(page)).toEqual(["El Persistente, Bronce", "Todoterreno, Bronce", "Maratonista, sin ganar", "Gym Rat, sin ganar", "Lunes sin Excusas, sin ganar"]);
      await expectTidy(page);
      await shot(page, "perfil-pocas", true);
    }
  });

  test("sin ninguna: la que tiene más cerca", async ({ page }) => {
    await setBadges("flor", { TODOTERRENO: 2 });
    for (const width of [320, 375]) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto("/profile");
      await expect(card(page, "Tu primera insignia")).toContainText("Probá una actividad más y es tuya.");
      await shot(page, "perfil-ninguna", true);
    }
    await page.getByRole("button", { name: /Todoterreno/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Te falta 1 actividad para Bronce.");
  });

  test("con la letra al 200 %, la grilla pasa a lista", async ({ page }) => {
    await setBadges("flor", MANY);
    for (const width of [320, 375]) {
      for (const scale of [130, 200]) {
        await openAt(page, "/profile/badges", width, scale);
        await expectTidy(page);
        await shot(page, `todas-letra-${scale}`);
        await openAt(page, "/profile", width, scale);
        await expectTidy(page);
        await card(page).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 60));
        await shot(page, `perfil-letra-${scale}`);
        await tiles(page).first().click();
        await shot(page, `detalle-letra-${scale}`);
      }
    }
  });
});

test("las de otra persona: solo las ganadas, sin cuánto le falta", async ({ browser }) => {
  await setBadges("flor", MANY);
  const page = await loggedInPage(browser, "ana");
  const { id } = user("flor");
  for (const width of [320, 375]) {
    await openAt(page, `/u/${id}`, width);
    await expect(card(page)).toContainText("17 de 34");
    await expect(tiles(page)).toHaveCount(9);
    await expect(page.locator(".badge-ring-end")).toHaveCount(0);
    await expectTidy(page);
    await shot(page, "ajeno-perfil", true);
  }
  // Tampoco viaja escondido.
  expect(await (await page.request.get(`/u/${id}`)).text()).not.toContain("9120");
  await page.getByRole("link", { name: "Ver las 17" }).click();
  await expect(tiles(page)).toHaveCount(17);
  await shot(page, "ajeno-todas", true);
  await page.getByRole("button", { name: "Imparable, Platino" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("dialog")).not.toContainText(/falta|Llevás/);
  await shot(page, "ajeno-detalle");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${id}$`));
  await page.context().close();
});
