import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, logQuickWorkout, signInOnce, user } from "./fixtures/helpers";

test.describe("con grupo y temporada", () => {
  signInOnce("ana");

  test("Inicio: orden de las secciones, la rutina que toca y sin lo que se sacó", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 2 }).filter({ hasText: /^(Tus rutinas|Tu semana|Tus temporadas|Tus amigos)$/ })).toHaveText([
      "Tus rutinas",
      "Tu semana",
      "Tus temporadas",
      "Tus amigos",
    ]);
    await expect(page.getByRole("link", { name: "Empezar Empuje E2E" })).toHaveAttribute("href", `/routines/${creds().routines.anaPush}/live`);
    await expect(page.getByRole("link", { name: "Registrar uno que ya hice" }).first()).toBeVisible();
    await expect(page.getByText(/^Hola/)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Novedades" })).toHaveCount(0);
    await expect(page.getByText("Qué hay de nuevo")).toHaveCount(0); // está en Ajustes

    // Una sola región con ese nombre, aunque el título lo ponga la sección y la caja la pieza.
    await expect(page.getByRole("region", { name: "Tu semana" })).toHaveCount(1);
    // El mismo puesto y los mismos puntos que en el grupo salen de `standingsView`: acá se ve la temporada.
    await expect(page.locator(`a[href="/group/${creds().groups.bravos.id}"]`).first()).toContainText("Temporada E2E");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("reaccionar desde Inicio: una sugerida, la grilla, quién reaccionó y los recientes", async ({ page }) => {
    await page.goto("/home");
    const card = page.locator("#tus-amigos").getByRole("listitem").filter({ hasText: "Beto E2E" }).first();
    await card.getByRole("button", { name: "Reaccionar con 🔥" }).click();
    await expect(card.getByRole("button", { name: "Reaccionar con 🔥, 1" })).toHaveAttribute("aria-pressed", "true");
    await expect(card.getByRole("button", { name: "Reaccionar con 💪" })).toHaveCount(0);

    // "+" abre la hoja con la grilla: las de siempre y las seis categorías.
    await card.getByRole("button", { name: "Elegir una reacción" }).click();
    const pick = page.getByRole("dialog", { name: "Reaccionar", exact: true });
    const classic = pick.getByRole("group", { name: "De siempre" });
    await expect(classic.getByRole("button")).toHaveCount(5);
    await expect(classic.getByRole("button", { name: "Reaccionar con 🔥" })).toHaveAttribute("aria-pressed", "true");
    await expect(pick.getByRole("tab")).toHaveCount(6);
    await pick.getByRole("tab", { name: "Festejo y premios" }).click();
    await pick.getByRole("group", { name: "Festejo y premios" }).getByRole("button", { name: "Reaccionar con 🐐" }).click();
    await expect(pick).toBeHidden();
    // La nueva va al final: nada cambia de lugar.
    await expect(card.getByRole("button", { name: /^Reaccionar con / })).toHaveText(["🔥1", "🐐1"]);

    // Mantener apretada una ficha abre quién reaccionó, filtrado, y no cambia la reacción.
    const box = (await card.getByRole("button", { name: "Reaccionar con 🔥, 1" }).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
    await expect(who).toBeVisible();
    await page.mouse.up();
    await expect(who.getByRole("button", { name: "🔥, 1" })).toHaveAttribute("aria-pressed", "true");
    await expect(who.getByRole("link", { name: /^Vos/ })).toHaveAttribute("href", "/profile");

    // Atrás cierra la hoja, no la pantalla.
    await page.goBack();
    await expect(who).toBeHidden();
    await expect(page).toHaveURL(/\/home$/);
    await expect(card.getByRole("button", { name: "Reaccionar con 🔥, 1" })).toHaveAttribute("aria-pressed", "true");

    // Lo que usaste queda en "Recientes", lo último primero.
    await card.getByRole("button", { name: "Elegir una reacción" }).click();
    await expect(pick.getByRole("group", { name: "Recientes" }).getByRole("button")).toHaveText(["🐐", "🔥"]);

    // Desde la hoja, un link la cierra y navega; atrás vuelve a Inicio de una vez.
    await pick.getByRole("button", { name: "Ver quién reaccionó" }).click();
    await who.getByRole("link", { name: /^Vos/ }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Deja todo como estaba. Se recarga para no depender de lo que el navegador guardó de la pantalla anterior.
    await page.reload();
    await card.getByRole("button", { name: "Reaccionar con 🔥, 1" }).click();
    await expect(card.getByRole("button", { name: "Reaccionar con 🔥, 1" })).toHaveCount(0);
    await card.getByRole("button", { name: "Reaccionar con 🐐, 1" }).click();
    await expect(card.getByRole("button", { name: "Reaccionar con 💪", exact: true })).toBeVisible();
  });

  test("las novedades se leen desde Ajustes, con un punto hasta abrirlas", async ({ page }) => {
    await page.goto("/settings");
    const row = page.getByRole("button", { name: /^Novedades/ });
    await expect(row).toContainText("Hay algo nuevo");
    await row.click();
    const sheet = page.getByRole("dialog", { name: "Qué hay de nuevo" });
    await expect(sheet.getByRole("heading", { name: "Importante" })).toBeVisible();
    await sheet.getByRole("button", { name: "Cerrar" }).click();
    await expect(row).not.toContainText("Hay algo nuevo");
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(row).not.toContainText("Hay algo nuevo");
  });

  test("una rutina tiene la misma portada en Inicio, en Rutinas y en su detalle", async ({ page }) => {
    const cover = async (path: string) => {
      await page.goto(path);
      const box = page.locator('main [data-routine-name="Empuje E2E"]').first();
      await expect(box).toBeVisible();
      return box.evaluate((el) => /cover-(emerald|olive|petrol|leaf|sage)/.exec(el.outerHTML)?.[0]);
    };
    const home = await cover("/home");
    expect(home).toBeTruthy();
    expect(await cover("/routines")).toBe(home);
    expect(await cover(`/routines/${creds().routines.anaPush}`)).toBe(home);
  });

  test("con rutinas propias se puede importar otra y copiar la de un amigo", async ({ page }) => {
    await page.goto("/routines");
    await expect(page.getByRole("link", { name: "Empezar Empuje E2E" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Importar una rutina" })).toHaveAttribute("href", "/routines/import");
    await page.getByRole("link", { name: "Copiar la de un amigo" }).click();
    await expect(page).toHaveURL(/\/routines\/people$/);
    await expect(page.getByRole("heading", { name: "Rutinas de tu gente", level: 1 })).toBeVisible();
  });

  test("en lo tuyo no se sugieren reacciones; en el detalle se elige de la grilla y se ve quién reaccionó", async ({ page }) => {
    await page.goto(`/group/${creds().groups.bravos.id}`);
    const cards = page.getByRole("region", { name: "Actividad", exact: true }).getByRole("listitem");
    const own = cards.filter({ has: page.getByRole("link", { name: /^Abrir tu / }) }).first();
    // Las filas de semana cumplida también nombran a la persona, pero no son un entrenamiento.
    const other = cards.filter({ has: page.getByRole("link", { name: /^Abrir / }) }).filter({ hasText: "Beto E2E" }).first();
    await expect(other.getByRole("button", { name: /^Reaccionar con / })).toHaveCount(2);
    await expect(own.getByRole("button", { name: "Elegir una reacción" })).toBeVisible();
    await expect(own.getByRole("button", { name: /^Reaccionar con / })).toHaveCount(0);

    await own.getByRole("link", { name: /^Abrir tu / }).click();
    await expect(page).toHaveURL(/\/workout\/[a-z0-9]+$/);
    const reactions = page.getByRole("group", { name: "Reacciones", exact: true });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 568 });
    const plus = reactions.getByRole("button", { name: "Elegir una reacción" });
    const target = (await plus.boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await plus.click();
    const pick = page.getByRole("dialog", { name: "Reaccionar", exact: true });
    const cells = await pick.getByRole("button", { name: /^Reaccionar con / }).evaluateAll((els) => els.map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)));
    expect(Math.min(...cells)).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);
    await pick.getByRole("group", { name: "De siempre" }).getByRole("button", { name: "Reaccionar con 👏" }).click();
    await page.setViewportSize(size);
    await expect(reactions.getByRole("button", { name: "Reaccionar con 👏, 1" })).toHaveAttribute("aria-pressed", "true");

    // En el detalle, "Ver quién reaccionó" está a la vista.
    await reactions.getByRole("button", { name: "Ver quién reaccionó" }).click();
    const who = page.getByRole("dialog", { name: "Reacciones", exact: true });
    await expect(who.getByRole("link", { name: /^Vos/ })).toBeVisible();
    await who.getByRole("button", { name: "Cerrar" }).click();
    await reactions.getByRole("button", { name: "Reaccionar con 👏, 1" }).click();
    await expect(reactions.getByRole("button", { name: "Reaccionar con 👏, 1" })).toHaveCount(0);
  });

  test("cada tarjeta lleva un solo link a la persona", async ({ page }) => {
    await page.goto("/home");
    const cards = page.locator("#tus-amigos").getByRole("listitem");
    await expect(cards.filter({ hasText: "Beto E2E" }).first().getByRole("link", { name: "Beto E2E" })).toHaveCount(1);
    // Con el teclado: la tarjeta y después el nombre, una sola vez.
    const card = cards.filter({ hasText: "Beto E2E" }).first();
    await card.getByRole("link", { name: /^Abrir / }).focus();
    await page.keyboard.press("Tab");
    await expect(card.getByRole("link", { name: "Beto E2E" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(card.getByRole("button", { name: /^Reaccionar con / }).first()).toBeFocused();
  });

  test("con una rutina borrada en curso, empezar otra avisa y el camino de vuelta es el aviso", async ({ page }) => {
    await page.goto(`/routines/${creds().routines.anaPush}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect(page.getByText("1 de 5 series", { exact: true })).toBeVisible();
    await page.goto("/home");
    // Como si la hubiera borrado desde otro teléfono: el entrenamiento a medias queda en este.
    await page.evaluate((id) => {
      const key = `workout-draft:live:${id}`;
      localStorage.setItem("workout-draft:live:borrada", localStorage.getItem(key)!);
      localStorage.removeItem(key);
    }, creds().routines.anaPush);
    await page.reload();
    const notice = page.getByRole("link", { name: /^Entrenando · Empuje E2E/ });
    await expect(notice).toBeVisible();
    await page.getByRole("link", { name: "Empezar Empuje E2E" }).click({ force: true });
    await expect(page.getByText("Estás entrenando Empuje E2E. Terminalo para empezar otra.")).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    await notice.click();
    await expect(page).toHaveURL(/\/routines\/borrada\/live$/);
  });

  test("ya entrenaste: lo de hoy va marcado, en filas y sin afiche", async ({ page }) => {
    const [{ id: category }] = (await elsewhere("SELECT id FROM ActivityCategory WHERE slug = ?", ["strength"])) as { id: string }[];
    await elsewhere("INSERT INTO Activity (id, userId, activityCategoryId, routineId, startedAt, durationMinutes) VALUES ('e2e-hoy', ?, ?, ?, UTC_TIMESTAMP(), 47)", [
      user("ana").id,
      category,
      creds().routines.anaPush,
    ]);
    try {
      await page.goto("/home");
      const row = page.locator('[data-routine-name="Empuje E2E"]');
      await expect(row).toContainText("Hoy, 47 min");
      await expect(row.getByRole("link", { name: /^Empezar/ })).toHaveCount(0);
      await expect(page.getByText("Todavía no la hiciste")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Registrar uno que ya hice" }).first()).toBeVisible();
    } finally {
      await elsewhere("DELETE FROM Activity WHERE id = 'e2e-hoy'", []);
    }
  });

  test("\"Ver más\" trae el resto, sin repetir ninguno", async ({ page }) => {
    await page.goto("/home");
    const opens = page.locator("#tus-amigos").getByRole("link", { name: /^Abrir / });
    const more = page.getByRole("button", { name: "Ver más" });
    await expect(opens).toHaveCount(3);
    const [{ total }] = (await elsewhere("SELECT COUNT(*) AS total FROM Activity WHERE userId IN (?, ?)", [user("ana").id, user("beto").id])) as { total: number }[];
    await more.click();
    await expect(opens).toHaveCount(Number(total));
    await expect(more).toHaveCount(0);
    const hrefs = await opens.evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  test("las fotos se abren enteras y atrás cierra la hoja", async ({ page }) => {
    const [{ id }] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt DESC LIMIT 1", [user("beto").id])) as { id: string }[];
    await elsewhere(
      "INSERT INTO ActivityMedia (id, activityId, url, thumbUrl, position, status) VALUES ('e2e-foto-1', ?, '/icons/icon-512.png', '/icons/icon-192.png', 0, 'ready'), ('e2e-foto-2', ?, '/icons/icon-512.png', NULL, 1, 'ready')",
      [id, id]
    );
    try {
      await page.goto("/home");
      const card = page.getByRole("button", { name: "Ver las 2 fotos de Beto E2E" });
      // A todo el ancho va la foto entera, no la miniatura.
      await expect(card.locator("img")).toHaveAttribute("src", "/icons/icon-512.png");
      await card.click();
      const sheet = page.getByRole("dialog", { name: /^Beto E2E: / });
      await expect(sheet.getByRole("img", { name: "Foto 1 de Beto E2E" })).toBeVisible();
      await sheet.getByRole("button", { name: "Foto siguiente" }).click();
      await expect(sheet.getByText("2 de 2")).toBeVisible();
      await page.goBack();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(/\/home$/);
      await expect(page.getByRole("heading", { name: "Tus amigos" })).toBeVisible();
    } finally {
      await elsewhere("DELETE FROM ActivityMedia WHERE id IN ('e2e-foto-1', 'e2e-foto-2')", []);
    }
  });

  test("entrenamiento en curso: el afiche lo dice y los botones de empezar quedan apagados, también el suyo", async ({ page }) => {
    await page.goto(`/routines/${creds().routines.anaPush}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await page.goto("/home");
    await expect(page.getByText("En curso, 1 de 5 series")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Entrenando · Empuje E2E/ })).toBeVisible();
    const start = page.locator("main").getByRole("link", { name: "Empezar Empuje E2E" });
    await expect(start).toHaveAttribute("aria-disabled", "true");
    await expect(start).toHaveCSS("box-shadow", /^(none|(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, )?)+)$/); // sin canto
    await expect(page.locator("main").getByRole("link", { name: /^Seguir / })).toHaveCount(0);
    await start.click({ force: true }); // apagado para la vista, pero al tocarlo avisa
    await expect(page.getByText("Estás entrenando Empuje E2E. Terminalo para empezar otra.")).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    // "Registrar uno que ya hice" no se apaga.
    await expect(page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" })).not.toHaveAttribute("aria-disabled", "true");

    await page.goto("/routines");
    await expect(page.locator("main").getByRole("link", { name: "Empezar Empuje E2E" })).toHaveAttribute("aria-disabled", "true");
    // "Seguir" está solo adentro de la rutina en curso, y anda.
    await page.goto(`/routines/${creds().routines.anaPush}`);
    await expect(page.locator("main").getByRole("link", { name: /^Seguir/ })).not.toHaveAttribute("aria-disabled", "true");
  });
});

test.describe("grupo sin temporada", () => {
  signInOnce("sara");

  test("grupo sin temporada en juego", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByText("Ahora no hay ninguna temporada en juego.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Crear una temporada" })).toHaveAttribute("href", `/group/${creds().groups.temporadas.id}/season/new`);
  });
});

/** Los bloques de Inicio, en el orden en que se leen. */
const sectionOrder = (page: Page) => page.locator("main section[aria-label]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));

test.describe("cuenta nueva", () => {
  signInOnce("juli");

  test("con una rutina y sin entrenamientos, los pasos siguen, con el tercero hecho", async ({ page }) => {
    await elsewhere("INSERT INTO Routine (id, name, userId) VALUES ('e2e-pasos', 'Primera E2E', ?)", [user("juli").id]);
    try {
      await page.goto("/home");
      await expect(page.getByRole("link", { name: "Empezar Primera E2E" })).toBeVisible();
      const steps = page.getByRole("region", { name: "Arrancá en 3 pasos" }).getByRole("listitem");
      await expect(steps).toHaveCount(3);
      await expect(steps.filter({ hasText: "Creá una rutina" })).toContainText("Hecho");
      await expect(steps.filter({ hasText: "Registrá tu primer entrenamiento" })).not.toContainText("Hecho");
      await expect(page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" })).toHaveCount(1);
      // Los pasos van arriba de las rutinas, no en su lugar.
      const order = await sectionOrder(page);
      expect(order.indexOf("Arrancá en 3 pasos")).toBeGreaterThanOrEqual(0);
      expect(order.indexOf("Arrancá en 3 pasos")).toBeLessThan(order.indexOf("Tus rutinas"));
    } finally {
      await elsewhere("DELETE FROM Routine WHERE id = 'e2e-pasos'", []);
    }
  });

  test("cuenta nueva: primeros pasos; y dos entrenamientos el mismo día son un día", async ({ page }) => {
    await page.goto("/home");
    await expect(page.getByRole("heading", { name: "Arrancá en 3 pasos" })).toBeVisible();
    // Sin rutinas, el bloque de rutinas igual está, debajo de los pasos, con la entrada a la pantalla de Rutinas.
    const routines = page.getByRole("region", { name: "Tus rutinas" });
    await expect(routines.getByRole("link", { name: "Ir a Rutinas" })).toHaveAttribute("href", "/routines");
    await expect(routines.getByRole("link", { name: "Crear una" })).toBeVisible();
    const order = await sectionOrder(page);
    expect(order.indexOf("Arrancá en 3 pasos")).toBeGreaterThanOrEqual(0);
    expect(order.indexOf("Arrancá en 3 pasos")).toBeLessThan(order.indexOf("Tus rutinas"));
    await expect(page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" })).toHaveCount(1);
    await expect(page.getByText("Con 3 días cumplís la semana")).toBeVisible();
    await expect(page.getByText("Competí con tus amigos", { exact: true })).toBeVisible();
    await expect(page.getByText("Seguí a alguien")).toBeVisible();

    await logQuickWorkout(page, { category: "Running", minutes: 30 });
    await logQuickWorkout(page, { category: "Running", minutes: 25 });
    await page.goto("/home");
    await expect(page.getByText(/^1 de 3 días/).first()).toBeVisible();
    await expect(page.getByText("¿Qué hiciste?")).toBeVisible();
  });
});
