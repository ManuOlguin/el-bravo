import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { creds, loggedInPage, user } from "./fixtures/helpers";

/** La barra de abajo en el celular, o el menú de arriba en la computadora: siempre hay una sola visible. */
const nav = (page: Page) => page.getByRole("navigation", { name: "Navegación principal" });
const marked = (page: Page) => nav(page).locator('[aria-current="page"]');
const back = (page: Page) => page.getByRole("link", { name: "Volver" });

/** Entra por un link directo, como desde una notificación, y espera a que la página responda. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

// Una sola entrada para todo el archivo: el servidor acepta pocas por conexión cada 15 minutos, y las cuenta de todos los specs.
let session: Awaited<ReturnType<BrowserContext["cookies"]>>;
let bioBefore = "";
test.beforeAll(async ({ browser }) => {
  const page = await loggedInPage(browser, "ana");
  session = await page.context().cookies();
  await open(page, "/settings/profile");
  bioBefore = await page.getByLabel("Algo sobre vos", { exact: true }).inputValue();
  await page.context().close();
});

// Los demás specs comparten la base: Ana queda como estaba.
test.afterAll(async ({ browser }) => {
  const context = await browser.newContext();
  await context.addCookies(session);
  const page = await context.newPage();
  await open(page, "/settings/profile");
  await page.getByLabel("Algo sobre vos", { exact: true }).fill(bioBefore);
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await context.close();
});

test.beforeEach(async ({ page, context }) => {
  await context.addCookies(session);
  await open(page, "/home");
});

test("entre pestañas no se acumula historial", async ({ page }) => {
  const before = await page.evaluate(() => window.history.length);
  for (const [name, path] of [["Grupos", "/groups"], ["Stats", "/stats"], ["Perfil", "/profile"], ["Inicio", "/home"], ["Stats", "/stats"], ["Inicio", "/home"]]) {
    await nav(page).getByRole("link", { name, exact: true }).click();
    await page.waitForURL(`**${path}`);
    await page.waitForTimeout(200);
  }
  // Solo el paso que hay entre Inicio y la pestaña en la que estés.
  expect(await page.evaluate(() => window.history.length)).toBe(before + 1);
});

test("toda pantalla con barra marca su pestaña", async ({ page }) => {
  test.setTimeout(120_000);
  const { bravos } = creds().groups;
  const routine = creds().routines.anaPush;
  const cases: [string, string][] = [
    ["/home", "Inicio"],
    [`/group/${bravos.id}`, "Grupos"],
    ["/stats", "Stats"],
    ["/profile", "Perfil"],
    ["/settings/notifications", "Perfil"],
    ["/licenses", "Perfil"],
    ["/routines", "Inicio"],
    [`/routines/${routine}`, "Inicio"],
    ["/u", "Inicio"],
    ["/notifications", "Inicio"],
  ];
  for (const [path, tab] of cases) {
    await open(page, path);
    await expect(marked(page), path).toHaveCount(1);
    await expect(marked(page), path).toHaveText(tab);
  }
});

test("una persona abierta desde el grupo queda en Grupos", async ({ page }) => {
  await open(page, `/group/${creds().groups.bravos.id}`);
  await page.locator(`main a[href="/u/${user("beto").id}"]:visible`).first().click();
  await expect(page).toHaveURL(new RegExp(`/u/${user("beto").id}$`));
  await expect(marked(page)).toHaveText("Grupos");
});

test("la pestaña heredada sobrevive a una recarga", async ({ page }) => {
  await open(page, `/group/${creds().groups.bravos.id}`);
  await page.locator(`main a[href="/u/${user("beto").id}"]:visible`).first().click();
  await expect(page).toHaveURL(new RegExp(`/u/${user("beto").id}$`));
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(marked(page)).toHaveText("Grupos");
  // Y la hereda la pantalla siguiente.
  await page.getByRole("link", { name: /seguidor(es)?$/ }).click();
  await expect(page).toHaveURL(/\/followers$/);
  await expect(marked(page)).toHaveText("Grupos");
});

test("atrás recupera la pestaña de la pantalla a la que se vuelve", async ({ page }) => {
  const group = `/group/${creds().groups.bravos.id}`;
  const beto = `/u/${user("beto").id}`;
  await open(page, group);
  await page.locator(`main a[href="${beto}"]:visible`).first().click();
  await page.waitForURL(`**${beto}`);
  await page.getByRole("link", { name: /seguidor(es)?$/ }).click();
  await page.waitForURL("**/followers");
  await page.goBack();
  await page.waitForURL(`**${beto}`);
  await page.waitForTimeout(300);
  await expect(marked(page)).toHaveText("Grupos");
});

test("el final del contenido queda por encima de la pila", async ({ page }) => {
  await open(page, "/settings");
  // Una pila más alta que la reserva fija de las clases, como cuando suma "Guardar" y el aviso en curso.
  await page.getByTestId("bottom-stack").evaluate((el) => (el.style.minHeight = "300px"));
  await expect
    .poll(async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const last = await page.locator("main > *").last().boundingBox();
      const stack = await page.getByTestId("bottom-stack").boundingBox();
      return stack!.y - (last!.y + last!.height);
    })
    .toBeGreaterThanOrEqual(26); // lo que sobresale el (+)
});

test("las raíces tienen logotipo, campana y engranaje; el resto, flecha y nada más", async ({ page }) => {
  for (const root of ["/home", "/groups", "/stats", "/profile"]) {
    await open(page, root);
    await expect(page.getByRole("link", { name: "El Bravo, ir a Inicio" })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Notificaciones/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ajustes", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tu perfil" })).toHaveCount(0);
    await expect(back(page)).toHaveCount(0);
  }

  await open(page, "/settings");
  await expect(back(page)).toBeVisible();
  await expect(page.getByRole("link", { name: "El Bravo, ir a Inicio" })).toBeHidden();

  // Una pantalla interna que antes mostraba la campana ya no la lleva.
  await open(page, `/group/${creds().groups.bravos.id}`);
  await expect(back(page)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Notificaciones/ })).toBeHidden();
});

test("el engranaje abre Ajustes desde cualquier pestaña y queda marcada la de donde venís", async ({ page }) => {
  await open(page, "/groups");
  await page.getByRole("link", { name: "Ajustes", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.waitForTimeout(300);
  await expect(marked(page)).toHaveText("Grupos");
  await back(page).click();
  await expect(page).toHaveURL(/\/groups$/);
});

test("en computadora queda el menú de arriba, sin barra abajo", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, "/settings");
  await expect(nav(page)).toHaveCount(1);
  await expect(marked(page)).toHaveText("Perfil");
  const box = await nav(page).boundingBox();
  expect(box!.y).toBeLessThan(80);
  await expect(page.getByRole("link", { name: "Ajustes", exact: true })).toBeVisible();
});

test("las pantallas de tarea no llevan barra ni menú", async ({ page }) => {
  test.setTimeout(120_000);
  const { bravos } = creds().groups;
  const tasks = [
    "/workout/new",
    "/routines/new",
    "/routines/import",
    `/routines/${creds().routines.anaPush}/edit`,
    "/groups/new",
    `/group/${bravos.id}/settings`,
    "/settings/profile",
    "/settings/password",
  ];
  for (const path of tasks) {
    await open(page, path);
    await expect(page.locator("main h1"), path).toBeVisible();
    await expect(nav(page), path).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(nav(page)).toHaveCount(0);
  await back(page).click();
  await expect(nav(page)).toHaveCount(1);
});

test("la flecha hace lo mismo que el atrás del teléfono y no arma un círculo", async ({ page }) => {
  await nav(page).getByRole("link", { name: "Perfil" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByRole("link", { name: "Ajustes", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: /^Cambiar contraseña/ }).click();
  await expect(page).toHaveURL(/\/settings\/password$/);

  await back(page).click();
  await expect(page).toHaveURL(/\/settings$/);
  // Antes la flecha agregaba historial y esto volvía a Contraseña.
  await page.goBack();
  await expect(page).toHaveURL(/\/profile$/);
});

test("sin pantalla anterior, la flecha abre el padre y lo reemplaza", async ({ page }) => {
  await open(page, "/settings/password");
  await back(page).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("la flecha recuerda de dónde venís después de recargar", async ({ page }) => {
  await open(page, `/u/${user("beto").id}`);
  await page.getByRole("link", { name: /seguidor(es)?$/ }).click();
  await expect(page).toHaveURL(/\/followers$/);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await back(page).click();
  await expect(page).toHaveURL(new RegExp(`/u/${user("beto").id}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

for (const width of [375, 360, 320]) {
  test(`el armazón entra a ${width} px y todo se puede tocar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const path of ["/home", "/settings"]) {
      await open(page, path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
      const links = await nav(page).locator("a, button").all(); // cuatro pestañas y el botón del medio
      expect(links).toHaveLength(5);
      const header =
        path === "/home"
          ? [
              page.getByRole("link", { name: "El Bravo, ir a Inicio" }),
              page.getByRole("link", { name: /^Notificaciones/ }),
              page.getByRole("link", { name: "Ajustes", exact: true }),
            ]
          : [back(page)];
      for (const link of [...links, ...header]) {
        const box = await link.boundingBox();
        expect(Math.min(box!.width, box!.height), `${path} ${await link.getAttribute("href")}`).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
    }
  });
}

test("después de guardar se vuelve a donde estabas, sin la pantalla repetida", async ({ page }) => {
  await nav(page).getByRole("link", { name: "Perfil" }).click();
  await page.waitForURL("**/profile");
  await page.getByRole("link", { name: "Ajustes", exact: true }).click();
  await page.waitForURL("**/settings");
  await page.getByRole("link", { name: /Editar perfil/ }).click();
  await page.waitForURL("**/settings/profile");
  await page.getByLabel("Algo sobre vos", { exact: true }).fill("Corro los martes");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("Corro los martes")).toBeVisible();
});

test("entrando directo, guardar reemplaza la pantalla", async ({ page }) => {
  await open(page, "/settings/profile");
  await page.getByLabel("Algo sobre vos", { exact: true }).fill("Corro los jueves");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("con cambios sin guardar, la flecha y el atrás del teléfono preguntan", async ({ page }) => {
  await open(page, "/settings");
  await page.getByRole("link", { name: /Editar perfil/ }).click();
  await page.waitForURL("**/settings/profile");
  const bio = page.getByLabel("Algo sobre vos", { exact: true });
  const saved = await bio.inputValue();
  const sheet = page.getByRole("dialog", { name: "¿Guardás los cambios de tu perfil?" });
  await bio.fill("Esto no se guarda");

  await back(page).click();
  await sheet.getByRole("button", { name: "Seguir editando" }).click();
  await expect(sheet).toBeHidden();

  // Dos veces: la segunda también pregunta.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Seguir editando" }).click();
    await expect(sheet).toBeHidden();
  }
  await expect(page).toHaveURL(/\/settings\/profile$/);
  await expect(bio).toHaveValue("Esto no se guarda");

  await page.goBack();
  await sheet.getByRole("button", { name: "Salir sin guardar" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);

  // Sin cambios, sale derecho.
  await open(page, "/settings/profile");
  await expect(bio).toHaveValue(saved);
  await back(page).click();
  await expect(page).toHaveURL(/\/settings$/);
});

/** Cambia la bio arriba de todo y baja 300 px: el historial tiene la entrada de la pregunta. */
async function editAndScroll(page: Page) {
  await page.setViewportSize({ width: 375, height: 500 });
  await open(page, "/settings/profile");
  await page.getByLabel("Algo sobre vos", { exact: true }).click();
  await page.keyboard.type("Z");
  await expect.poll(() => page.evaluate(() => window.history.state.elbravoNav.sheet)).toBe(1);
  // Un cuadro para que el navegador anote el scroll de la entrada de abajo.
  await page.waitForTimeout(300);
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(() => scrollTop(page)).toBe(300);
  await page.waitForTimeout(300);
}
const scrollTop = (page: Page) => page.evaluate(() => Math.round(window.scrollY));

test("preguntar por los cambios no mueve la pantalla", async ({ page }) => {
  await editAndScroll(page);
  await page.goBack();
  await page.getByRole("button", { name: "Seguir editando" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await scrollTop(page)).toBe(300);
});

test("deshacer el cambio a mano no mueve la pantalla", async ({ page }) => {
  await editAndScroll(page);
  await page.getByLabel("Algo sobre vos", { exact: true }).evaluate((el) => {
    const field = el as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, field.value.replace("Z", ""));
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect.poll(() => page.evaluate(() => window.history.state.elbravoNav.sheet)).toBe(0);
  await page.waitForTimeout(500);
  expect(await scrollTop(page)).toBe(300);
  // La vuelta entre pantallas la sigue manejando el navegador.
  expect(await page.evaluate(() => window.history.scrollRestoration)).toBe("auto");
});

test("con una hoja abierta, atrás cierra la hoja y no cambia de pantalla", async ({ page }) => {
  await nav(page).getByRole("link", { name: "Grupos", exact: true }).click();
  await page.waitForURL("**/groups");
  await page.getByRole("button", { name: "Tengo un código" }).click();
  const sheet = page.getByRole("dialog", { name: "Tengo un código" });
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/groups$/);
});

test("cerrar la hoja con su botón no deja un paso de más", async ({ page }) => {
  await open(page, "/routines");
  await page.getByRole("button", { name: "Opciones de Empuje E2E" }).click();
  const sheet = page.getByRole("dialog", { name: "Empuje E2E" });
  await sheet.getByRole("button", { name: "Cerrar" }).click();
  await expect(sheet).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("un link de adentro de una hoja: atrás vuelve a la pantalla, con la hoja cerrada", async ({ page }) => {
  await open(page, "/routines");
  await page.getByRole("button", { name: "Opciones de Empuje E2E" }).click();
  await page.getByRole("link", { name: "Registrar con esta rutina" }).click();
  await expect(page).toHaveURL(/\/workout\/new\?routine=/);
  await page.goBack();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("la hoja que pregunta por los cambios: atrás la cierra y lo escrito queda", async ({ page }) => {
  await open(page, "/settings/profile");
  const bio = page.getByLabel("Algo sobre vos", { exact: true });
  // Un toque de verdad: sin uno, la pregunta todavía no tiene entrada propia.
  await bio.click();
  await bio.fill("Esto no se guarda");
  const sheet = page.getByRole("dialog", { name: "¿Guardás los cambios de tu perfil?" });
  // Se alternan: una vuelta pregunta y la siguiente cierra la pregunta, sin salir nunca.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(sheet).toBeVisible();
    // Con la hoja sin entrada propia: comparte la de la pregunta.
    await expect.poll(() => page.evaluate(() => window.history.state.elbravoNav.sheet)).toBe(1);
    await page.goBack();
    await expect(sheet).toBeHidden();
  }
  await expect(page).toHaveURL(/\/settings\/profile$/);
  await expect(bio).toHaveValue("Esto no se guarda");
});

/** Palabras del título que quedaron en más de un renglón. */
const brokenWords = (page: Page) =>
  page.locator("main header h1").evaluate((h1) => {
    const text = h1.firstChild as Text;
    return [...text.data.matchAll(/\S+/g)]
      .filter((m) => {
        const range = document.createRange();
        range.setStart(text, m.index);
        range.setEnd(text, m.index + m[0].length);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1;
      })
      .map((m) => m[0]);
  });

const rightEdge = (root: Locator) =>
  root.evaluate((el) =>
    Math.max(
      ...[...el.querySelectorAll("a, a > *, button, h1")]
        .filter((c) => c.getClientRects().length > 0)
        // Lo escrito puede salirse de su caja.
        .map((c) => (c.tagName === "H1" ? c.getBoundingClientRect().left + c.scrollWidth : c.getBoundingClientRect().right))
    )
  );

for (const zoom of [100, 200]) {
  test(`a 320 px y letra al ${zoom} %, el título no parte palabras y la acción entra`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 812 });
    const { bravos } = creds().groups;
    const paths = ["/notifications", "/routines", "/routines/new", "/settings/notifications", "/workout/new", "/groups/new", `/group/${bravos.id}/settings`];
    for (const path of paths) {
      await open(page, path);
      await page.addStyleTag({ content: `html { font-size: ${zoom}% }` });
      expect(await brokenWords(page), path).toEqual([]);
      expect(await rightEdge(page.locator("main header")), path).toBeLessThanOrEqual(320);
      // Un nombre puesto por una persona puede no entrar en ningún renglón: ahí sí se parte.
      await page.locator("main header h1").evaluate((h1) => (h1.textContent = "Supercalifragilisticoespialidoso"));
      expect(await rightEdge(page.locator("main header")), `${path}, palabra larga`).toBeLessThanOrEqual(320);
    }

    await open(page, "/home");
    await page.addStyleTag({ content: `html { font-size: ${zoom}% }` });
    expect(await rightEdge(page.locator("header").first()), "cabecera de las raíces").toBeLessThanOrEqual(320);
    const cut = await nav(page).evaluate((el) => [...el.querySelectorAll("a > span:last-child")].filter((t) => t.scrollWidth > t.clientWidth).map((t) => t.textContent));
    expect(cut, "nombres de la barra").toEqual([]);
  });
}

test("cambiar el rol de alguien deja en la lista de miembros, y atrás la cierra sin salir del grupo", async ({ page }) => {
  const group = `/group/${creds().groups.bravos.id}`;
  await nav(page).getByRole("link", { name: "Grupos", exact: true }).click();
  await page.waitForURL("**/groups");
  await page.locator(`main a[href="${group}"]`).first().click();
  await page.waitForURL(`**${group}`);
  await page.getByRole("button", { name: /miembros$/ }).click();
  const list = page.getByRole("dialog", { name: /miembros$/ });
  const beto = list.getByRole("listitem").filter({ hasText: "Beto" });
  for (const [option, admin] of [["Hacer admin", true], ["Quitar admin", false]] as const) {
    await beto.getByRole("button", { name: /^Opciones para Beto/ }).click();
    await page.getByRole("button", { name: option }).click();
    await expect(page.getByRole("button", { name: option })).toHaveCount(0);
    await expect(list).toBeVisible();
    await expect(beto.getByText("Admin", { exact: true })).toHaveCount(admin ? 1 : 0);
  }
  await page.goBack();
  await expect(list).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${group}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/groups$/);
});
