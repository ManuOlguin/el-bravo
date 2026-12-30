import { expect, test, type Locator, type Page } from "@playwright/test";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

const WIDTHS = [375, 320];
const at = (page: Page, width: number) => page.setViewportSize({ width, height: 812 });
/** Contra el ancho pedido y no contra `innerWidth`: en un teléfono emulado, si algo se sale, `innerWidth` crece con eso. */
const fits = async (page: Page) => (await page.evaluate(() => document.documentElement.scrollWidth)) <= page.viewportSize()!.width;
/** Cómo se dibuja un elemento: lo que distingue tu fila y tu escalón de los demás. */
const look = (el: Locator) =>
  el.evaluate((e) => {
    const s = getComputedStyle(e);
    return { background: s.backgroundColor, image: s.backgroundImage, shadow: s.boxShadow, color: s.color };
  });
const shortSides = (els: Locator) => els.evaluateAll((list) => list.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)));
/** La tabla final de la temporada publicada, salteando la entrega de premios. */
async function openFinalTable(page: Page) {
  const { bravos } = creds().groups;
  await page.goto(`/group/${bravos.id}/season/${bravos.publishedSeasonId}`);
  await page.getByRole("button", { name: "Ir a la tabla" }).click();
}

test.describe("como Ana", () => {
  signInOnce("ana");

  // Ana sigue a Caro y Caro sigue a Beto: Caro es una seguidora en común. Estos specs corren últimos; se borra al terminar.
  test.beforeAll(async () => {
    const [ana, beto, caro] = [user("ana"), user("beto"), user("caro")];
    await elsewhere("INSERT IGNORE INTO Follow (followerId, followingId, createdAt) VALUES (?, ?, NOW(3)), (?, ?, NOW(3))", [ana.id, caro.id, caro.id, beto.id]);
  });
  test.afterAll(async () => {
    const [ana, beto, caro] = [user("ana"), user("beto"), user("caro")];
    await elsewhere("DELETE FROM Follow WHERE (followerId = ? AND followingId = ?) OR (followerId = ? AND followingId = ?)", [ana.id, caro.id, caro.id, beto.id]);
  });

  for (const width of WIDTHS) {
    test(`a ${width} px, Inicio: tus puntos van en una ficha con la palabra`, async ({ page }) => {
      await at(page, width);
      await page.goto("/home");
      const box = page.locator(`a[href="/group/${creds().groups.bravos.id}"]`).first().locator(".game-points-box");
      await expect(box).toBeVisible();
      await expect(box).toContainText(/Tus puntos: [\d.]+/);
      await expect(box).toContainText("puntos");
      const r = (await box.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(width);
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, tabla final: tu fila es un lavado, no un bloque`, async ({ page }) => {
      await at(page, width);
      await openFinalTable(page);
      const own = page.locator(".game-standing[data-me]");
      await expect(own).toHaveCount(1);
      const mine = await look(own);
      expect(mine.image).toBe("none");
      expect(mine.shadow).toBe("none");
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, hoja de la tabla: tu fila se distingue por el fondo y nada más`, async ({ page }) => {
      await at(page, width);
      await page.goto(`/group/${creds().groups.bravos.id}`);
      await page.getByRole("button", { name: /^Ver (los \d+|la tabla)$/ }).click();
      const sheet = page.getByRole("dialog", { name: /^(Los \d+|La tabla)$/ });
      const own = sheet.locator(".game-standing[data-me]");
      await expect(own).toHaveCount(1);
      const [mine, theirs] = [await look(own), await look(sheet.locator(".game-standing:not([data-me])").first())];
      expect(mine.image).toBe("none");
      expect(mine.background).not.toBe(theirs.background);
      expect(mine.color).toBe(theirs.color);
      expect(mine.shadow).toBe(theirs.shadow);
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, tu perfil: contadores, un solo botón y cuatro fichas`, async ({ page }) => {
      await at(page, width);
      await page.goto("/profile");
      const head = page.locator('section[aria-label="Quién sos"]');
      await expect(head.getByRole("heading", { level: 1 })).toHaveText(user("ana").name);
      const follows = head.getByRole("navigation", { name: "Seguidores y seguidos" }).getByRole("link");
      await expect(follows).toHaveText([/^\d+ seguidor(es)?$/, /^\d+ seguidos?$/]);
      expect(Math.min(...(await shortSides(follows)))).toBeGreaterThanOrEqual(44);
      await expect(head.getByRole("link", { name: /^(Editar|Completar) perfil$/ })).toBeVisible();
      await expect(head.locator("dt")).toHaveText(["Entrenos", "Tiempo entrenado", "Racha actual", "Semanas cumplidas"]);
      // De a dos por renglón, también a 320 px.
      const tops = await head.locator("dt").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      expect([tops[0] === tops[1], tops[2] === tops[3], tops[2] > tops[0]]).toEqual([true, true, true]);
      // "Ajustes" ya no es un botón del perfil: el único es el engranaje.
      await expect(page.getByRole("link", { name: "Ajustes", exact: true })).toHaveCount(1);
      await expect(head.getByRole("link", { name: "Ajustes" })).toHaveCount(0);
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, perfil de otra persona: la relación, seguidores en común y las fichas`, async ({ page }) => {
      await at(page, width);
      await page.goto(`/u/${user("beto").id}`);
      const head = page.locator('section[aria-label="Quién es"]');
      await expect(head).toContainText("Se siguen");
      await expect(head).toContainText("Seguidores en común: Caro");
      // El nombre es el título de la pantalla: en la tarjeta no se repite como título.
      await expect(head.getByRole("heading", { level: 1 })).toHaveCount(0);
      await expect(head.getByRole("navigation", { name: "Seguidores y seguidos" }).getByRole("link")).toHaveCount(2);
      await expect(head.locator("dt")).toHaveCount(4);
      await expect(head.getByRole("button").first()).toBeVisible();
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, cabecera: engranaje en las cuatro pestañas; adentro, flecha y nada de campana`, async ({ page }) => {
      await at(page, width);
      for (const root of ["/home", "/groups", "/stats", "/profile"]) {
        await page.goto(root);
        const gear = page.getByRole("link", { name: "Ajustes", exact: true });
        const bell = page.getByRole("link", { name: /^Notificaciones/ });
        await expect(gear).toHaveCount(1);
        await expect(bell).toBeVisible();
        expect(Math.min(...(await shortSides(gear)), ...(await shortSides(bell))), root).toBeGreaterThanOrEqual(44);
        expect(await fits(page), root).toBe(true);
      }
      await page.getByRole("link", { name: "Ajustes", exact: true }).click();
      await expect(page).toHaveURL(/\/settings$/);
      for (const inner of [`/u/${user("beto").id}`, `/group/${creds().groups.bravos.id}`, "/routines"]) {
        await page.goto(inner);
        await expect(page.getByRole("link", { name: "Volver" })).toBeVisible();
        await expect(page.getByRole("link", { name: /^Notificaciones/ })).toBeHidden();
      }
    });
  }

  for (const width of WIDTHS) {
    test(`a ${width} px con la letra al 200 %: nada se corta ni se sale`, async ({ page }) => {
      test.setTimeout(120_000);
      await at(page, width);
      /** Lo que no entra en su caja, y lo que se pasa del borde de la pantalla. */
      const cut = (root: string) =>
        page.locator(root).first().evaluate((el, width) => {
          const shown = [...el.querySelectorAll("*")].filter((e) => e.getClientRects().length > 0 && !e.closest("svg, .sr-only, .no-scrollbar, [role=tablist]") && !e.querySelector(":scope > .no-scrollbar"));
          return shown
            .filter((e) => (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) || e.getBoundingClientRect().right > width + 1)
            .map((e) => `${e.tagName} ${e.className} ${e.textContent?.slice(0, 40)}`);
        }, width);
      const open = async (url: string) => {
        await page.goto(url);
        await page.addStyleTag({ content: "html { font-size: 200% }" });
        // La tipografía y lo que aparece al hidratar cambian los anchos.
        await page.waitForLoadState("networkidle");
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1000);
      };
      await open("/home");
      expect(await cut(".game-points-box"), "ficha de puntos").toEqual([]);
      expect(await cut('#tus-amigos [aria-label="Reacciones"]'), "fichas").toEqual([]);
      expect(await fits(page), "Inicio").toBe(true);
      await page.locator("#tus-amigos").getByRole("button", { name: "Elegir una reacción" }).first().click();
      await expect(page.getByRole("dialog", { name: "Reaccionar", exact: true })).toBeVisible();
      expect(await cut("dialog[open]"), "grilla").toEqual([]);

      // Alguien que puso las doce: su renglón baja, no se corta.
      const [{ id }] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt DESC LIMIT 1", [user("beto").id])) as { id: string }[];
      const keys = ["fire", "muscle", "clap", "joy", "salute", "1f410", "1f3c6", "1f451", "1f389", "1f9c9", "1f680", "1f4af"];
      for (const key of keys) await elsewhere("INSERT INTO Reaction (id, activityId, userId, emoji, createdAt) VALUES (?, ?, ?, ?, NOW(3))", [`wf1-letra-${key}`, id, user("caro").id, key]);
      try {
        for (const zoom of [100, 200]) {
          await page.goto(`/workout/${id}`);
          await page.addStyleTag({ content: `html { font-size: ${zoom}% }` });
          expect(await fits(page), `detalle al ${zoom} %`).toBe(true);
          await page.getByRole("button", { name: "Ver quién reaccionó" }).click();
          const row = page.getByRole("dialog", { name: "Reacciones", exact: true }).getByRole("link", { name: /^Caro/ });
          await expect(row).toBeVisible();
          expect(await cut("dialog[open]"), `quién reaccionó al ${zoom} %`).toEqual([]);
          // El nombre no se parte letra por letra.
          expect((await row.locator("span", { hasText: "Caro E2E" }).last().boundingBox())!.width).toBeGreaterThanOrEqual(90);
        }
      } finally {
        await elsewhere("DELETE FROM Reaction WHERE id LIKE ?", ["wf1-letra-%"]);
      }
      for (const [url, head] of [["/profile", "Quién sos"], [`/u/${user("beto").id}`, "Quién es"]]) {
        await open(url);
        expect(await cut(`section[aria-label="${head}"]`), head).toEqual([]);
        expect(await fits(page), url).toBe(true);
      }
    });
  }

  test("en la hoja de la foto, + abre la grilla encima; al elegir, la foto sigue abierta y la ficha queda en los dos lados", async ({ page }) => {
    const [{ id }] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt DESC LIMIT 1", [user("beto").id])) as { id: string }[];
    await elsewhere("INSERT INTO ActivityMedia (id, activityId, url, position, status) VALUES ('wf1-foto', ?, '/icons/icon-192.png', 0, 'ready')", [id]);
    try {
      await at(page, 360);
      await page.goto("/home");
      const card = page.locator("#tus-amigos").getByRole("listitem").filter({ has: page.locator(`a[href="/workout/${id}"]`) }).first();
      await card.getByRole("button", { name: /foto/ }).click();
      const photo = page.getByRole("dialog").filter({ has: page.getByRole("img", { name: "Foto 1 de Beto E2E" }) });
      await expect(photo).toBeVisible();
      await photo.getByRole("button", { name: "Elegir una reacción" }).click();
      const pick = page.getByRole("dialog", { name: "Reaccionar", exact: true });
      await page.goBack();
      await expect(pick).toBeHidden();
      await expect(photo).toBeVisible();
      await photo.getByRole("button", { name: "Elegir una reacción" }).click();
      await pick.getByRole("group", { name: "De siempre" }).getByRole("button", { name: "Reaccionar con 🫡" }).click();
      await expect(pick).toBeHidden();
      const mine = photo.getByRole("button", { name: "Reaccionar con 🫡, 1" });
      await expect(mine).toHaveAttribute("aria-pressed", "true");
      // Desde "quién reaccionó", el link cierra las dos hojas y abre el perfil.
      await mine.click({ button: "right" });
      await page.getByRole("dialog", { name: "Reacciones", exact: true }).getByRole("link", { name: /^Vos/ }).click();
      await expect(page).toHaveURL(/\/profile$/);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.goto("/home");
      await card.getByRole("button", { name: "Reaccionar con 🫡, 1" }).click();
      await expect(card.getByRole("button", { name: "Reaccionar con 🫡, 1" })).toHaveCount(0);
    } finally {
      await elsewhere("DELETE FROM ActivityMedia WHERE id = 'wf1-foto'", []);
      await elsewhere("DELETE FROM Reaction WHERE userId = ? AND activityId = ?", [user("ana").id, id]);
    }
  });
});

test.describe("como Lucas", () => {
  signInOnce("lucas");

  for (const width of WIDTHS) {
    test(`a ${width} px, podio: tu escalón va en lima y sin borde`, async ({ page }) => {
      await at(page, width);
      await openFinalTable(page);
      const step = page.locator(".game-step[data-me]");
      await expect(step).toHaveCount(1);
      const [mine, theirs] = [await look(step), await look(page.locator(".game-step:not([data-me])").first())];
      expect(mine.shadow).toBe("none");
      expect(mine.image).toContain("gradient");
      expect(mine.image).not.toBe(theirs.image);
      expect(await fits(page)).toBe(true);
    });

    test(`a ${width} px, módulo del grupo: tu fila, fuera del podio, con el lavado`, async ({ page }) => {
      await at(page, width);
      await page.goto(`/group/${creds().groups.bravos.id}`);
      const own = page.locator("main .game-standing[data-me]:visible");
      await expect(own).toHaveCount(1);
      const mine = await look(own);
      expect(mine.image).toBe("none");
      expect(mine.shadow).toBe("none");
      // Sigue siendo la fila alta: el nombre y los puntos van más grandes.
      expect((await own.boundingBox())!.height).toBeGreaterThanOrEqual(80);
      expect(await fits(page)).toBe(true);
    });
  }
});
