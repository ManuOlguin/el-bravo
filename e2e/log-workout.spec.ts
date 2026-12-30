import { expect, test, type Page } from "@playwright/test";
import { PHOTO_PATH, addExercise, creds, dayPoints, elsewhere, expectSummary, loggedInPage, openLogPicker, passCelebration, signInOnce } from "./fixtures/helpers";

/** Bloque de un ejercicio en el editor (su nombre es un h3). */
const exerciseBlock = (page: Page, name: string) =>
  page.getByRole("region", { name: "Ejercicios" }).locator("section").filter({ has: page.getByRole("heading", { name, exact: true, level: 3 }) });

async function fillSet(page: Page, exercise: string, n: number, kg: string, reps: string) {
  const block = exerciseBlock(page, exercise);
  await block.getByLabel(`Kilos, serie ${n} de ${exercise}`, { exact: true }).fill(kg);
  await block.getByLabel(`Repeticiones, serie ${n} de ${exercise}`, { exact: true }).fill(reps);
}

/** Puntos y días de mi fila en la tabla completa, que se abre desde el grupo. */
async function expectMySeason(page: Page, points: number, days: string) {
  await page.goto(`/group/${creds().groups.bravos.id}`);
  await page.getByRole("button", { name: /^Ver los \d+$/ }).click();
  const mine = page.getByRole("dialog").getByRole("listitem").filter({ hasText: "Vos" });
  await expect(mine).toHaveText(new RegExp(`(?<!\\d)${points} puntos\\s*${days}$`));
}

signInOnce("lucas");

test("registrar fuerza con 2 ejercicios y 2 fotos, ver, editar y borrar", async ({ page }) => {
  await page.goto("/workout/new");

  await page.getByRole("radio", { name: "Fuerza" }).click();
  const picker = await openLogPicker(page);
  await picker.getByLabel("Buscar ejercicio").fill("press de banca");
  await picker.getByRole("button", { name: /^Press de Banca/ }).first().click();
  await picker.getByLabel("Buscar ejercicio").fill("sentadillas");
  await picker.getByRole("button", { name: /^Sentadillas/ }).first().click();
  await picker.getByRole("button", { name: "Agregar 2 ejercicios" }).click();
  await expect(picker).toBeHidden();

  await fillSet(page, "Press de Banca", 1, "60", "8");
  await fillSet(page, "Press de Banca", 2, "62,5", "6");
  await fillSet(page, "Sentadillas", 1, "80", "10");

  await page.getByRole("button", { name: "45", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles([PHOTO_PATH, PHOTO_PATH]);
  await expect(page.getByRole("button", { name: /^Quitar la foto \d$/ })).toHaveCount(2);

  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  // Festejo: una pantalla por logro (completo → puntos → … → insignias nuevas) y después el resumen.
  const party = page.getByRole("dialog", { name: "Festejo del entrenamiento" });
  await expect(party.getByRole("heading", { name: "¡Entrenamiento completo!" })).toBeVisible({ timeout: 30_000 });
  const titles: string[] = [];
  let seen = "";
  for (let last = false; !last; ) {
    titles.push((await party.getByRole("heading", { level: 2 }).innerText()).trim());
    seen += await party.innerText();
    const next = party.getByRole("button", { name: /^(Continuar|Ver resumen)$/ });
    last = (await next.innerText()).trim() === "Ver resumen";
    await next.click();
  }
  expect(titles).toContain("Sumaste puntos");
  expect(titles.length).toBeLessThanOrEqual(7);
  // Las tres insignias que quedaron más cerca, y ninguna que este entrenamiento no movió (Corre Forrest es de running).
  expect(seen).toContain("Todoterreno");
  expect(seen).toContain("El Persistente");
  expect(seen).not.toContain("Corre Forrest");

  // Resumen: puntos, series y fotos. 45 min el primer día de la semana en la temporada activa del grupo.
  await expectSummary(page);
  await expect(page.getByRole("region", { name: "Puntos" })).toContainText(`+${dayPoints(45)} en Temporada E2E`);
  await expect(page.getByText(/no subi/)).toHaveCount(0);
  const workoutUrl = page.url().split("?")[0];
  const exercises = page.getByRole("region", { name: "Ejercicios" });
  await expect(exercises).toContainText("Press de Banca");
  await expect(exercises).toContainText("60 kg × 8");
  await expect(exercises).toContainText("62,5 kg × 6");
  await expect(exercises).toContainText("80 kg × 10");
  await expect(page.getByRole("button", { name: "Ver las 2 fotos" })).toBeVisible();
  await expectMySeason(page, dayPoints(45), "1 día");

  // La foto que ya no está (se borró en otro lado): lo dice, y el visor no hace como si la hubiera borrado.
  await page.goto(`${workoutUrl}/edit`);
  await page.getByRole("button", { name: "Ver foto 2 de 2" }).click();
  await elsewhere("DELETE FROM ActivityMedia WHERE activityId = ? AND position = 1", [workoutUrl.split("/").at(-1)!]);
  await page.getByRole("button", { name: "Borrar foto" }).click();
  await page.getByRole("dialog", { name: "¿Borrar esta foto?" }).getByRole("button", { name: "Borrar foto" }).click();
  await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Foto 2 de 2" })).toBeVisible();

  // Editar: 90 min recalcula los puntos.
  await page.goto(`${workoutUrl}/edit`);
  await page.getByRole("button", { name: "60", exact: true }).click();
  await page.goBack();
  const ask = page.getByRole("dialog", { name: "¿Guardás los cambios del entrenamiento?" });
  await ask.getByRole("button", { name: "Seguir editando" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  // Guardar con algo que falta deja en la pantalla, y salir vuelve a preguntar.
  await page.getByLabel("Duración en minutos").fill("");
  await page.goBack();
  await ask.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(page.getByText("Falta la duración.").first()).toBeVisible();
  await page.goBack();
  await ask.getByRole("button", { name: "Seguir editando" }).click();
  await expect(page).toHaveURL(/\/edit$/);
  await page.getByRole("button", { name: "90", exact: true }).click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(workoutUrl);
  await expect(page.getByText(new RegExp(`Tus puntos en Temporada E2E: ${dayPoints(45)} → ${dayPoints(90)}`))).toBeVisible();
  await expect(page.getByRole("region", { name: "Puntos" })).toContainText(`+${dayPoints(90)} en Temporada E2E`);
  await expectMySeason(page, dayPoints(90), "1 día");

  // Borrar: vuelve al inicio y la temporada queda en 0.
  await page.goto(workoutUrl);
  await page.getByRole("button", { name: "Borrar", exact: true }).click();
  const askDelete = page.getByRole("dialog", { name: "¿Borrar este entrenamiento?" });
  await expect(askDelete).toContainText("Se borra de tu historial y se recalculan tus puntos.");
  await askDelete.getByRole("button", { name: "No borrar" }).click();
  await expect(askDelete).toBeHidden();
  // La hoja acepta toques a los 400 ms: confirmar enseguida tiene que borrar, y un doble toque en "Borrar" no.
  const pressed = await page.evaluate(async () => {
    const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const takesTouch = (el: Element) => getComputedStyle(el).pointerEvents !== "none";
    button("Borrar")!.click();
    await wait(100);
    const early = takesTouch(button("Borrar entrenamiento")!);
    for (let i = 0; i < 100 && !takesTouch(button("Borrar entrenamiento")!); i++) await wait(10);
    button("Borrar entrenamiento")!.click();
    return { early };
  });
  expect(pressed).toEqual({ early: false });
  await expect(page).toHaveURL(/\/home$/);
  await expectMySeason(page, 0, "0 días");
  // (Con app/loading.tsx la respuesta se streamea: el 404 llega como 200 con la página de "no encontrado".)
  await page.goto(workoutUrl);
  await expect(page.getByText("No encontramos esta página")).toBeVisible();
});

test("registrar desde una rutina: recargar no pierde lo cargado y sumar otra rutina no lo pisa", async ({ page }, testInfo) => {
  // Un nombre por intento: si se reintenta, la rutina del intento anterior sigue en la lista.
  const routine = `Registrar E2E ${testInfo.retry + 1}-${Date.now()}`;
  // Los toasts tapan lo que hay debajo por unos segundos.
  const toastsGone = () => expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill(routine);
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await toastsGone();
  await page.getByRole("link", { name: new RegExp(`^${routine}`) }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+$/);
  const routineId = page.url().split("/").at(-1)!;

  await page.goto(`/workout/new?routine=${routineId}`);
  await fillSet(page, "Press de Banca", 1, "70", "9");
  await page.reload();
  await expect(page.getByText("Recuperamos lo que no guardaste.")).toBeVisible();
  await expect(exerciseBlock(page, "Press de Banca").getByLabel("Kilos, serie 1 de Press de Banca")).toHaveValue("70");

  await page.getByRole("button", { name: "Cargar más ejercicios" }).click();
  await page.getByRole("dialog", { name: "Cargar ejercicios" }).getByRole("button", { name: new RegExp(`^${routine}`) }).click();
  await expect(page.getByRole("heading", { name: "Press de Banca", exact: true, level: 3 })).toHaveCount(2);
  await expect(page.getByLabel("Kilos, serie 1 de Press de Banca").first()).toHaveValue("70");

  // El nombre del ejercicio abre cómo se hace.
  await toastsGone();
  const info = page.getByRole("dialog", { name: "Press de Banca", exact: true });
  await page.getByRole("heading", { name: "Press de Banca", exact: true }).first().getByRole("button").click();
  await expect(info).toBeVisible();
  await info.getByRole("button", { name: "Cerrar" }).click();
  await expect(info).toBeHidden();
  await page.getByLabel("Kilos, serie 1 de Press de Banca").nth(1).fill("40");
  await page.getByLabel("Repeticiones, serie 1 de Press de Banca").nth(1).fill("10");

  // Con dos cargas no se sabe de cuál es cada cosa: no se ofrece cambiar ninguna rutina.
  await page.getByLabel("Duración en minutos").fill("30");
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByRole("heading", { name: "Press de Banca", exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Revisar" })).toHaveCount(0);
  await page.getByRole("heading", { name: "Press de Banca", exact: true }).first().getByRole("button").click();
  await expect(info).toBeVisible();
});

test("de un entrenamiento ajeno se ve el total por temporada, con su grupo, y nada más", async ({ browser }) => {
  const page = await loggedInPage(browser, "beto");
  const ids = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt", [creds().users.ana.id])) as { id: string }[];
  expect(ids.length).toBeGreaterThan(2);
  for (const { id } of ids) {
    await page.goto(`/workout/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Ana");
    const points = page.getByRole("region", { name: "Puntos" });
    expect((await points.innerText()).replace(/\s+/g, " ").trim()).toMatch(/^\+\d+ en Temporada (anterior )?E2E Bravos E2E$/);
    await expect(points.getByRole("link", { name: "Bravos E2E" })).toHaveAttribute("href", `/group/${creds().groups.bravos.id}`);
    await expect(page.getByText(/El día|Por el tiempo|Semana|Bono de temporada|su semana|su día|tope|no llega a/)).toHaveCount(0);
  }
  await page.context().close();
});

test("'Otra' pide qué hiciste, y ese nombre es el que se ve, escapado", async ({ page }) => {
  await page.goto("/workout/new");
  await page.getByRole("radio", { name: "Otra", exact: true }).click();
  const name = page.getByRole("textbox", { name: "¿Qué hiciste?" });
  await expect(name).toBeFocused();
  await page.getByLabel("Duración en minutos").fill("50");
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.getByText("Escribí qué hiciste.").first()).toBeVisible();
  await expect(name).toBeFocused();
  await name.fill("<b>Pádel</b> & <i>mate</i>");
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("<b>Pádel</b> & <i>mate</i>");

  // Volver a editarlo trae lo escrito.
  await page.getByRole("link", { name: "Editar" }).click();
  await expect(name).toHaveValue("<b>Pádel</b> & <i>mate</i>");
});
