import { expect, test, type Page } from "@playwright/test";
import { addExercise, signInOnce } from "./fixtures/helpers";

signInOnce("sofi");

const unique = (label: string) => `${label} ${Date.now()}`;

/** Crea una rutina con Press de Banca, 36 kg en la primera serie, y la abre. Devuelve la URL del detalle. */
async function createRoutine(page: Page, name: string): Promise<string> {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill(name);
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByLabel("Kilos de la serie 1", { exact: true }).fill("36");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  return page.url();
}

/** La primera serie en el detalle de la rutina. */
const firstSet = (page: Page) => page.getByRole("list", { name: "Series de Press de Banca" }).getByRole("listitem").first();

test("escribir sobre un peso precargado lo reemplaza", async ({ page }) => {
  const url = await createRoutine(page, unique("Pesos"));
  await page.goto(`${url}/edit`);
  const kilos = page.getByLabel("Kilos de la serie 1", { exact: true });
  await expect(kilos).toHaveValue("36");
  await kilos.click();
  await expect.poll(() => kilos.evaluate((el: HTMLInputElement) => (el.selectionEnd ?? 0) - (el.selectionStart ?? 0))).toBe(2);
  await page.keyboard.type("80");
  await expect(kilos).toHaveValue("80");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(url);
  await expect(firstSet(page).getByText("80 kilos,", { exact: true })).toBeVisible();
});

test("salir con cambios pregunta: flecha y atrás; sin cambios, no", async ({ page }) => {
  const name = unique("Salida");
  const url = await createRoutine(page, name);
  const sheet = page.getByRole("dialog", { name: `¿Guardás los cambios de ${name}?` });
  const notes = page.getByLabel("Notas (opcional)");
  const arrow = page.getByRole("link", { name: "Volver", exact: true });
  const edit = page.getByRole("link", { name: "Editar", exact: true });

  // Sin cambios, vuelve derecho.
  await edit.click();
  await expect(page).toHaveURL(`${url}/edit`);
  await arrow.click();
  await expect(page).toHaveURL(url);

  // La flecha pregunta, y seguir conserva lo escrito.
  await edit.click();
  await notes.fill("codos adentro");
  await expect(page.getByText("Sin guardar", { exact: true })).toBeVisible();
  await arrow.click();
  await sheet.getByRole("button", { name: "Seguir editando" }).click();
  await expect(sheet).toBeHidden();
  await expect(notes).toHaveValue("codos adentro");

  // El atrás del teléfono, dos veces: la segunda también pregunta.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Seguir editando" }).click();
    await expect(sheet).toBeHidden();
  }

  // Salir sin guardar vuelve al detalle, y no guardó.
  await arrow.click();
  await sheet.getByRole("button", { name: "Salir sin guardar" }).click();
  await expect(page).toHaveURL(url);
  await page.reload();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByText("codos adentro")).toHaveCount(0);

  // Guardar y salir: guarda y vuelve al detalle.
  await edit.click();
  await notes.fill("codos adentro");
  await arrow.click();
  await sheet.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(page).toHaveURL(url);
  await expect(page.getByText("codos adentro")).toBeVisible();
});

test("si no hay señal al guardar, no se pierde nada", async ({ page, context }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill(unique("Sin señal"));
  await addExercise(page, "press de banca", /^Press de Banca/);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No pudimos guardar. Lo que escribiste sigue acá." })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page).toHaveURL(/\/routines$/);
});

test("cómo se hace, a un toque del nombre, en el detalle", async ({ page }) => {
  await createRoutine(page, unique("Cómo"));
  await page.getByRole("heading", { name: "Press de Banca", exact: true, level: 3 }).getByRole("button").click();
  const sheet = page.getByRole("dialog", { name: "Press de Banca" });
  await expect(sheet.getByText("Músculos que trabaja")).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+$/);
});

test("el selector tolera un error de tipeo y dice qué ya está", async ({ page }) => {
  await page.goto("/routines/new");
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Agregar ejercicios", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await expect(picker.getByText("Ya está, sumar otra vez").first()).toBeVisible();
  await picker.getByLabel("Buscar ejercicio").fill("sentadila");
  await expect(picker.getByRole("button", { name: /^Sentadilla/ }).first()).toBeVisible();

  // Ocupa toda la pantalla, y atrás lo cierra sin salir del editor ni preguntar por los cambios.
  expect(await picker.evaluate((el) => el.getBoundingClientRect().height === window.innerHeight)).toBe(true);
  await page.goBack();
  await expect(picker).toBeHidden();
  await expect(page).toHaveURL(/\/routines\/new$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // La flecha del selector también lo cierra: los cambios son del editor, que sigue debajo.
  await page.getByRole("button", { name: "Agregar ejercicios", exact: true }).click();
  await picker.getByLabel("Volver", { exact: true }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/routines\/new$/);
});

test("crear un ejercicio propio pide un solo músculo", async ({ page }) => {
  const name = `Remo inventado ${Math.random().toString(36).slice(2, 10)}`;
  await page.goto("/routines/new");
  await page.getByRole("button", { name: "Agregar ejercicios", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill(name);
  await picker.getByRole("button", { name: "Crear ejercicio" }).click();
  const sheet = page.getByRole("dialog", { name: "Nuevo ejercicio" });
  await expect(sheet.getByLabel("Nombre")).toHaveValue(name);
  await sheet.getByRole("button", { name: "Crear ejercicio" }).click();
  await expect(sheet.getByText("Elegí el músculo principal.")).toBeVisible();
  const main = sheet.getByLabel("Músculo principal");
  await main.selectOption({ index: 1 });
  const muscle = await main.evaluate((el: HTMLSelectElement) => el.selectedOptions[0].text);
  await sheet.getByRole("button", { name: "Crear ejercicio" }).click();
  await page.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
  // Todo el trabajo queda en el músculo elegido.
  await page.getByRole("heading", { name, exact: true, level: 3 }).getByRole("button").click();
  const worked = page.getByRole("region", { name: "Músculos que trabaja" }).getByRole("listitem");
  await expect(worked).toHaveCount(1);
  await expect(worked).toContainText(muscle);
  await expect(worked).toContainText("100%");
});

test("guardar dos veces crea una sola rutina", async ({ page }) => {
  const name = unique("Doble");
  let posts = 0;
  await page.route("**/routines/new", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.postData()?.includes(name)) {
      posts++;
      await new Promise((r) => setTimeout(r, 2000));
    }
    await route.continue();
  });
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill(name);
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  // Con el guardado en camino, atrás pregunta: confirmar no manda otro.
  await page.goBack();
  const sheet = page.getByRole("dialog", { name: `¿Guardás los cambios de ${name}?` });
  await expect(sheet.getByRole("button", { name: "Salir sin guardar" })).toBeDisabled();
  await sheet.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.waitForTimeout(2500); // lo que tardaría en llegar el segundo guardado
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(1);
  expect(posts).toBe(1);
});

test("cambiar un ejercicio por el mismo no hace nada", async ({ page }) => {
  const url = await createRoutine(page, unique("Mismo"));
  await page.goto(`${url}/edit`);
  await page.getByRole("button", { name: "Opciones de Press de Banca" }).click();
  await page.getByRole("button", { name: "Cambiar ejercicio" }).click();
  const picker = page.getByRole("dialog", { name: "Cambiar ejercicio" });
  await picker.getByLabel("Buscar ejercicio").fill("press de banca");
  await picker.getByRole("button", { name: /^Press de Banca/ }).first().click();
  await expect(picker).toBeHidden();
  await expect(page.getByText(/^Cambiaste/)).toHaveCount(0);
  await expect(page.getByText("Sin guardar", { exact: true })).toHaveCount(0);
});

test("deshacer repone la serie sin pisar lo que editaste después", async ({ page }) => {
  const url = await createRoutine(page, unique("Deshacer"));
  await page.goto(`${url}/edit`);
  const kilos = (n: number) => page.getByLabel(`Kilos de la serie ${n}`, { exact: true });
  await kilos(2).fill("40");
  await page.getByRole("button", { name: /^Serie 2, Normal/ }).click();
  await page.getByRole("button", { name: "Borrar esta serie" }).click();
  await expect(kilos(3)).toHaveCount(0);
  await kilos(1).fill("50");
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(kilos(2)).toHaveValue("40");
  await expect(kilos(3)).toBeVisible();
  await expect(kilos(1)).toHaveValue("50");
});

test("«Ver» la copia, con cambios sin guardar en otra pantalla, pregunta", async ({ page }) => {
  const name = unique("Copia");
  await createRoutine(page, name);
  await page.getByRole("button", { name: `Opciones de ${name}` }).click();
  await page.getByRole("dialog", { name, exact: true }).getByRole("button", { name: "Duplicar" }).click();
  const see = page.getByRole("button", { name: "Ver", exact: true });
  await expect(see).toBeVisible();
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await page.getByLabel("Notas (opcional)").fill("codos adentro");
  await see.click();
  await expect(page.getByRole("dialog", { name: `¿Guardás los cambios de ${name}?` })).toBeVisible();
  await expect(page).toHaveURL(/\/edit$/);
});

for (const [label, parent] of [["una nueva", "/routines/new"], ["una importada", "/routines/import"]] as const) {
  test(`si "Guardar y salir" no guarda, atrás vuelve a preguntar: ${label}`, async ({ page, context }) => {
    await page.goto(parent);
    if (parent.endsWith("import")) {
      await page.getByLabel("Pegá tu rutina").fill("Pecho\nPress de banca — 4×8 @ 60 kg");
      await page.getByRole("button", { name: "Leer rutina" }).click();
      await page.getByRole("button", { name: "Continuar" }).click();
    } else {
      await addExercise(page, "press de banca", /^Press de Banca/);
    }
    const name = page.getByLabel("Nombre");
    const sheet = page.getByRole("dialog", { name: /^¿Guardás los cambios de/ });
    const saveAndLeave = async () => {
      await page.goBack();
      await sheet.getByRole("button", { name: "Guardar y salir" }).click();
      await expect(sheet).toBeHidden();
    };

    // Falta un dato.
    await name.fill("");
    await saveAndLeave();
    await expect(name).toBeFocused();

    // Falla la red.
    await name.fill(unique("Reintento"));
    await context.setOffline(true);
    await saveAndLeave();
    await expect(page.getByRole("alert").filter({ hasText: "No pudimos guardar." })).toBeVisible();
    await context.setOffline(false);

    // Las dos veces la pregunta sigue armada.
    await saveAndLeave();
    await expect(page).toHaveURL(/\/routines$/);
  });
}

test("usar un ejercicio que ya existía no lo muestra como recién creado", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByRole("button", { name: "Agregar ejercicios", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByRole("button", { name: "Crear ejercicio" }).click();
  const sheet = page.getByRole("dialog", { name: "Nuevo ejercicio" });
  await sheet.getByLabel("Nombre").fill("Press de Banca");
  await sheet.getByLabel("Músculo principal").selectOption({ index: 1 });
  await sheet.getByRole("button", { name: "Crear ejercicio" }).click();
  await sheet.getByRole("button", { name: "Usar «Press de Banca»" }).click();
  await expect(picker.getByRole("button", { name: "Agregar 1 ejercicio" })).toBeVisible();
  await expect(picker.getByRole("heading", { name: "Ya existía" })).toBeVisible();
  await expect(picker.getByText("Recién creado")).toHaveCount(0);
});

test("un error de validación dice en qué ejercicio y no ofrece reintentar", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill(unique("Muchas"));
  await addExercise(page, "press de banca", /^Press de Banca/);
  const add = page.getByRole("button", { name: "Serie", exact: true });
  for (let i = 0; i < 28; i++) await add.click();
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Press de Banca: Máximo 30 series por ejercicio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});

test("con una rutina en curso, empezar otra avisa; en el detalle de la que está en curso se sigue", async ({ page }) => {
  const a = unique("En curso");
  const b = unique("Otra");
  const urlA = await createRoutine(page, a);
  const urlB = await createRoutine(page, b);
  await page.goto(`${urlA}/live`);
  await expect(page.getByRole("button", { name: "Terminar", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("workout-draft:live:")))).toBe(true);
  await page.goto(urlB);
  const start = page.locator("main").getByRole("link", { name: "Empezar" });
  await expect(start).toHaveAttribute("aria-disabled", "true");
  await start.click({ force: true }); // apagado para la vista, pero al tocarlo avisa
  await expect(page.getByText(`Estás entrenando ${a}. Terminalo para empezar otra.`)).toBeVisible();
  await expect(page).toHaveURL(urlB);
  await page.goto(urlA);
  const go = page.locator("main").getByRole("link", { name: /^Seguir/ });
  await expect(go).not.toHaveAttribute("aria-disabled", "true");
  await go.click();
  await expect(page).toHaveURL(`${urlA}/live`);
});

test("borrar desde el detalle vuelve a la lista", async ({ page }) => {
  const name = unique("Borrar");
  const url = await createRoutine(page, name);
  await page.getByRole("button", { name: `Opciones de ${name}` }).click();
  await page.getByRole("dialog", { name, exact: true }).getByRole("button", { name: "Borrar", exact: true }).click();
  await page.getByRole("dialog", { name: `¿Borrar ${name}?` }).getByRole("button", { name: "Borrar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
  await page.goto(url);
  await expect(page.getByText("No encontramos esta rutina")).toBeVisible();
});

test("con un entrenamiento en curso, nada tapa Guardar", async ({ page }) => {
  const url = await createRoutine(page, unique("En curso"));
  await page.goto(`${url}/live`);
  // Entrar ya deja el borrador en el teléfono.
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("workout-draft:live:")))).toBe(true);
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Tapada");
  await expect(page.locator(`a[href="${new URL(url).pathname}/live"]`)).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  // `trial` falla si otro elemento recibe el toque.
  await page.getByRole("button", { name: "Guardar rutina" }).click({ trial: true });
});

test("el cartel de entrenando, con cambios sin guardar en el editor, pregunta y no pierde nada", async ({ page }) => {
  const training = unique("Entrenando");
  const trainingUrl = await createRoutine(page, training);
  const name = unique("Editada");
  const url = await createRoutine(page, name);
  await page.goto(`${trainingUrl}/live`);
  const reps = page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true });
  await reps.fill("8");
  await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('"completed":true')))).toBe(true);

  await page.goto(url);
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await expect(page).toHaveURL(`${url}/edit`);
  const kilos = page.getByLabel("Kilos de la serie 1", { exact: true });
  await kilos.fill("80");
  await expect(page.getByText("Sin guardar", { exact: true })).toBeVisible();

  const notice = page.getByRole("link", { name: new RegExp(`Entrenando · ${training}`) });
  const ask = page.getByRole("dialog", { name: `¿Guardás los cambios de ${name}?` });
  // Dos veces: la segunda también pregunta.
  for (let i = 0; i < 2; i++) {
    await notice.click();
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Seguir editando" }).click();
    await expect(ask).toBeHidden();
    await expect(page).toHaveURL(`${url}/edit`);
    await expect(kilos).toHaveValue("80");
  }

  // Salir sin guardar deja el detalle, como estaba.
  await notice.click();
  await ask.getByRole("button", { name: "Salir sin guardar" }).click();
  await expect(page).toHaveURL(url);
  await page.reload();
  await expect(firstSet(page).getByText("36 kilos,", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await kilos.fill("80");
  // Guardar y salir guarda lo cambiado; el entrenamiento sigue abierto, con su serie hecha.
  await notice.click();
  await ask.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(page).toHaveURL(url);
  await expect(firstSet(page).getByText("80 kilos,", { exact: true })).toBeVisible();
  await notice.click();
  await expect(page).toHaveURL(`${trainingUrl}/live`);
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();
});
