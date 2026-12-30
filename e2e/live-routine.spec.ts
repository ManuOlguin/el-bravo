import { expect, test, type Page } from "@playwright/test";
import { addExercise, elsewhere, expectSummary, liveBlock, logQuickWorkout, passCelebration, signInOnce } from "./fixtures/helpers";

const block = (page: Page, name: string) =>
  page.getByRole("region", { name: "Ejercicios" }).locator("section").filter({ has: page.getByRole("heading", { name, exact: true, level: 3 }) });

signInOnce("rita");

test("rutina con un ejercicio por tiempo: en vivo, retomar, terminar y actualizar la rutina", async ({ page }) => {
  // Crear la rutina.
  await page.goto("/routines");
  await page.getByRole("link", { name: "Crear una" }).click();
  await expect(page).toHaveURL(/\/routines\/new$/);
  await page.getByLabel("Nombre").fill("Core E2E");
  await addExercise(page, "plancha", /^Plancha(?! Lateral)/);
  const plank = block(page, "Plancha");
  await expect(plank.getByLabel("Segundos de la serie 1", { exact: true })).toBeVisible();
  await plank.getByRole("button", { name: "Serie", exact: true }).click();
  await plank.getByLabel("Segundos de la serie 1", { exact: true }).fill("45");
  await plank.getByLabel("Segundos de la serie 2", { exact: true }).fill("60");

  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = block(page, "Press de Banca");
  for (const n of [1, 2, 3]) {
    await bench.getByLabel(`Kilos de la serie ${n}`, { exact: true }).fill("50");
    await bench.getByLabel(`Repeticiones de la serie ${n}`, { exact: true }).fill("10");
  }
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  const card = page.locator('li[data-routine-name="Core E2E"]');
  await expect(card).toContainText("2 ejercicios");

  // Empezar en vivo y tildar 2 series.
  await card.getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+\/live$/);
  const liveUrl = page.url();
  const routineId = liveUrl.split("/").at(-2)!;
  await expect(page.getByText("0 de 5 series", { exact: true })).toBeVisible();
  await liveBlock(page, "Plancha").getByRole("button", { name: "Serie 1 de Plancha hecha" }).click();
  await liveBlock(page, "Press de Banca").getByLabel("Kilos, serie 1 de Press de Banca", { exact: true }).fill("55");
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(page.getByText("2 de 5 series", { exact: true })).toBeVisible();

  // Recargar: sigue donde estaba, sin preguntar, y conserva lo tildado.
  await page.reload();
  await expect(page.getByText("2 de 5 series", { exact: true })).toBeVisible();
  // El descanso que corría antes de recargar sigue (no vuelve a empezar ni se pierde).
  await expect(page.getByRole("timer", { name: "Descanso" })).toBeVisible();
  await expect(liveBlock(page, "Press de Banca").getByLabel("Kilos, serie 1 de Press de Banca", { exact: true })).toHaveValue("55");
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Serie 2 de Press de Banca hecha" }).click();
  await expect(page.getByText("3 de 5 series", { exact: true })).toBeVisible();

  // Terminar: 3 de 5 series, categoría Fuerza por defecto.
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "¿Terminamos Core E2E?" });
  await expect(sheet.getByRole("button", { name: "Actividad: Fuerza. Cambiar" })).toBeVisible();
  // Elegir la actividad es otra hoja, y al volver sigue la de terminar.
  await sheet.getByRole("button", { name: "Actividad: Fuerza. Cambiar" }).click();
  await page.getByRole("dialog", { name: "¿Qué hiciste?" }).getByRole("radio", { name: "Otra", exact: true }).click();
  const picking = page.getByRole("dialog", { name: "¿Qué hiciste?" });
  // "Otra" pide el nombre: sin él no se sigue, y con él la fila lo muestra.
  await picking.getByRole("button", { name: "Listo" }).click();
  await expect(picking.getByText("Escribí qué hiciste.")).toBeVisible();
  await picking.getByRole("textbox", { name: "¿Qué hiciste?" }).fill("Pádel");
  await picking.getByRole("button", { name: "Listo" }).click();
  await sheet.getByRole("button", { name: "Actividad: Pádel. Cambiar" }).click();
  await picking.getByRole("radio", { name: "Fuerza" }).click();
  await sheet.getByRole("button", { name: "Guardar 3 series" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByRole("region", { name: "Lo que hiciste" })).toContainText(/ejercicios\s*2\s*series\s*3/); // en el código, cada rótulo va antes de su número

  // Actualizar la rutina con lo que se hizo.
  await page.getByRole("button", { name: "Revisar" }).click();
  const changes = page.getByRole("dialog", { name: "Cambios en Core E2E" });
  await expect(changes).toContainText("50 → 55 kg");
  await changes.getByRole("button", { name: "Guardar en la rutina" }).click();
  await expect(page.getByText("Tu rutina Core E2E quedó actualizada.")).toBeVisible();

  await page.goto(`/routines/${routineId}/edit`);
  await expect(block(page, "Press de Banca").getByLabel("Kilos de la serie 1", { exact: true })).toHaveValue("55");
  await expect(block(page, "Plancha").getByLabel("Segundos de la serie 1", { exact: true })).toHaveValue("45");

  // Volver a abrir el modo en vivo empieza de cero (el borrador se limpió al guardar).
  await page.goto(liveUrl);
  // Siguen las cinco: también las dos que no se tildaron.
  await expect(page.getByText("0 de 5 series", { exact: true })).toBeVisible();
});

test("entrenamiento olvidado: avisa en toda la app y al volver propone guardarlo con la hora de la última serie", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Olvidada E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = block(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("40");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Olvidada E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+\/live$/);
  const liveUrl = page.url();
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();

  // Sale a otra pantalla: el aviso de "entrenando" lo sigue a todos lados.
  await page.getByRole("button", { name: "Salir" }).click();
  const notice = page.getByRole("link", { name: /Entrenando · Olvidada E2E/ });
  await page.goto("/stats");
  await expect(notice).toBeVisible();
  for (const path of ["/home", "/routines"]) {
    await page.goto(path);
    await expect(notice).toBeVisible();
  }

  // Al registrar otra cosa va arriba de "Guardar", sin taparlo.
  await page.goto("/workout/new");
  await expect(notice).toBeVisible();
  // Primero los dos a la vista: el aviso puede llegar antes que el botón, y ahí todavía ocupa su lugar.
  const saveButton = page.getByRole("button", { name: "Guardar entrenamiento" });
  await expect(saveButton).toBeVisible();
  const above = await notice.boundingBox();
  const save = await saveButton.boundingBox();
  expect(above!.y + above!.height).toBeLessThanOrEqual(save!.y);
  await page.goto("/stats");

  // Pasan 4 horas (empezó hace 4 h, la serie fue hace 3 h 40 min): el borrador en este dispositivo se corre.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("workout-draft:live:"))!;
    const stored = JSON.parse(localStorage.getItem(key)!);
    const now = Date.now();
    stored.draft.startedAtMs = now - 4 * 3600_000;
    for (const e of stored.draft.exercises) for (const s of e.sets) if (s.completed) s.completedAt = now - 220 * 60_000;
    localStorage.setItem(key, JSON.stringify(stored));
  });
  await page.reload();
  await expect(page.getByRole("link", { name: /¿Terminaste Olvidada E2E\?/ })).toBeVisible();

  await page.goto(liveUrl);
  const forgotten = page.getByRole("dialog", { name: "¿Terminaste?" });
  await expect(forgotten.getByRole("button", { name: /^Guardar terminado a las \d\d:\d\d$/ })).toBeVisible();
  await forgotten.getByRole("button", { name: "Elegir la hora" }).click();
  const sheet = page.getByRole("dialog", { name: "¿Terminamos Olvidada E2E?" });
  const end = sheet.getByRole("radiogroup", { name: "¿Cuándo terminaste?" });
  // Sugerida: la última serie + 5 min → 25 min desde el inicio.
  await expect(end.getByRole("radio", { name: /Después de mi última serie.*25 min/ })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.locator("header").filter({ hasText: "Olvidada E2E" })).toContainText("25 min");

  // Guardado: el aviso desaparece.
  await page.goto("/stats");
  await expect(page.getByRole("link", { name: /Entrenando · Olvidada E2E|¿Terminaste Olvidada E2E\?/ })).toHaveCount(0);
});

test("en vivo: escribir un peso reemplaza, falta un dato y se pregunta, y se puede descartar con series hechas", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Descarte E2E");
  await addExercise(page, "sentadillas", /^Sentadillas/);
  const plan = block(page, "Sentadillas");
  await plan.getByLabel("Kilos de la serie 1", { exact: true }).fill("36");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Descarte E2E" }).getByRole("link", { name: "Empezar" }).click();
  const live = liveBlock(page, "Sentadillas");

  // Con el teclado, no con fill(): fill() reemplaza siempre y taparía la falla.
  const kg = live.getByLabel("Kilos, serie 1 de Sentadillas", { exact: true });
  await expect(kg).toHaveValue("36");
  await kg.click();
  await page.keyboard.type("80");
  await expect(kg).toHaveValue("80");

  // Sin repeticiones ni vez pasada: pregunta y no la tilda.
  const done = live.getByRole("button", { name: "Serie 1 de Sentadillas hecha" });
  await done.click();
  await expect(live.getByRole("alert")).toHaveText("¿Cuántas hiciste?");
  await expect(done).toHaveAttribute("aria-pressed", "false");
  const reps = live.getByLabel("Repeticiones, serie 1 de Sentadillas", { exact: true });
  await expect(reps).toBeFocused();
  await page.keyboard.type("5");
  await done.click();
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();

  // Descartar dice lo que se pierde, y se puede deshacer.
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("button", { name: "Descartar entrenamiento" }).click();
  const discard = page.getByRole("dialog", { name: "¿Descartar Descarte E2E?" });
  await expect(discard).toContainText("Se borra la serie que hiciste.");
  // Los dos botones van juntos.
  const discardBox = await discard.getByRole("button", { name: "Descartar", exact: true }).boundingBox();
  const keepBox = await discard.getByRole("button", { name: "Seguir entrenando" }).boundingBox();
  expect(keepBox!.y - (discardBox!.y + discardBox!.height)).toBeLessThanOrEqual(20);
  await discard.getByRole("button", { name: "Descartar", exact: true }).click();
  await expect(page).not.toHaveURL(/\/live$/);
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page).toHaveURL(/\/live$/);
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();
});

test("en vivo: salir apenas se tilda una serie no la pierde", async ({ page }) => {
  await page.goto("/routines");
  await page.getByRole("listitem").filter({ hasText: "Descarte E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/live$/);
  const liveUrl = page.url();
  const live = liveBlock(page, "Sentadillas");
  await live.getByLabel("Repeticiones, serie 1 de Sentadillas", { exact: true }).fill("5");
  await live.getByRole("button", { name: "Serie 1 de Sentadillas hecha" }).click();
  await live.getByRole("button", { name: "Serie 2 de Sentadillas hecha" }).click();
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).not.toHaveURL(/\/live$/);
  await page.goto(liveUrl);
  await expect(page.getByText("2 de 3 series", { exact: true })).toBeVisible();
  // Limpieza: que no quede un entrenamiento abierto para el resto del archivo.
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("button", { name: "Descartar entrenamiento" }).click();
  await page.getByRole("dialog", { name: "¿Descartar Descarte E2E?" }).getByRole("button", { name: "Descartar 2 series" }).click();
});

// Va al final: el primer test necesita que Rita todavía no tenga rutinas.
test("dropset: se arma en la rutina, se entrena, cuenta como una serie y queda en el resumen", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Drop E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = liveBlock(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("80");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("8");
  await bench.getByRole("button", { name: /^Serie 1, Normal/ }).click();
  await page.getByRole("dialog", { name: "Serie 1 · Press de Banca" }).getByRole("button", { name: "Drop set (D)" }).click();
  await bench.getByLabel("Kilos de la bajada 1 de la serie D").fill("60");
  await bench.getByLabel("Repeticiones de la bajada 1 de la serie D").fill("6");
  await bench.getByRole("button", { name: "Agregar bajada a la serie D" }).click();
  await bench.getByLabel("Kilos de la bajada 2 de la serie D").fill("40");
  await bench.getByLabel("Repeticiones de la bajada 2 de la serie D").fill("10");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);

  await page.getByRole("listitem").filter({ hasText: "Drop E2E" }).getByRole("link", { name: "Empezar" }).click();
  const live = liveBlock(page, "Press de Banca");
  await expect(live.getByLabel("Kilos, bajada 1 de la serie D de Press de Banca")).toHaveValue("60");
  await live.getByRole("button", { name: "Quitar la bajada 2 de la serie D de Press de Banca" }).click();
  await live.getByRole("button", { name: "Serie D de Press de Banca hecha" }).click();
  // La bajada no cuenta como otra serie.
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();

  // Recargar en medio del entrenamiento conserva las bajadas.
  await page.reload();
  await expect(live.getByLabel("Repeticiones, bajada 1 de la serie D de Press de Banca")).toHaveValue("6");

  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Drop E2E?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  // 80×8 + 60×6 = 1.000 kilos.
  await expect(page.getByRole("dialog", { name: "Festejo del entrenamiento" })).toContainText("1.000");
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByRole("region", { name: "Lo que hiciste" })).toContainText(/ejercicio\s*1\s*serie\s*1\s*kg\s*1\.000/); // en el código, cada rótulo va antes de su número
  await expect(page.getByText("80 kg × 8 → 60 kg × 6")).toBeVisible();

  // Recargar no pregunta nada: no hay cambios que perder.
  let asked = false;
  page.on("dialog", async (d) => {
    asked = true;
    await d.accept();
  });
  await page.reload();
  await expect(page.getByRole("region", { name: "Recién guardado" })).toBeVisible();
  expect(asked).toBe(false);
  // La barra se va cuando la pantalla ya responde: recién ahí atrás tiene adónde llevar.
  await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
});

test("historial por serie y notas: quedan al entrenar, sobreviven a editar la rutina y no se mezclan con otra", async ({ page }) => {
  const createRoutine = async (name: string) => {
    await page.goto("/routines/new");
    await page.getByLabel("Nombre").fill(name);
    await addExercise(page, "press de banca", /^Press de Banca/);
    const bench = block(page, "Press de Banca");
    await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("50");
    await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("10");
    await page.getByRole("button", { name: "Guardar rutina" }).click();
    await expect(page).toHaveURL(/\/routines$/);
    await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
    await expect(page).toHaveURL(/\/routines\/[a-z0-9]+$/);
    return page.url();
  };
  const other = await createRoutine("Otra E2E");
  const routine = await createRoutine("Historial E2E");

  // Entrenar: 55 kg en la serie 1 y una nota de hoy.
  await page.goto(`${routine}/live`);
  const live = liveBlock(page, "Press de Banca");
  await live.getByRole("button", { name: "Nota de hoy de Press de Banca", exact: true }).click();
  const note = page.getByRole("dialog", { name: "Nota de hoy · Press de Banca" });
  await note.getByLabel("Nota", { exact: true }).fill("cuidar las muñecas");
  await note.getByRole("button", { name: "Guardar nota" }).click();
  await live.getByLabel("Kilos, serie 1 de Press de Banca", { exact: true }).fill("55");
  await live.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Historial E2E?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);

  // Una fila por serie: los valores se leen y el historial se abre con su botón.
  const openHistory = async () => {
    const rows = page.getByRole("list", { name: "Series de Press de Banca" }).getByRole("listitem");
    await expect(rows).toHaveCount(3);
    await expect(rows.first().getByText("50 kilos,", { exact: true })).toBeVisible();
    await rows.first().getByRole("button", { name: "Historial de la serie 1 de Press de Banca", exact: true }).click();
  };
  const history = page.getByRole("dialog", { name: "Press de Banca · Serie 1" });
  await page.goto(routine);
  await openHistory();
  await expect(history).toContainText("55 kg × 10");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Opciones de Press de Banca" }).click();
  await page.getByRole("button", { name: "Notas anteriores" }).click();
  await expect(page.getByRole("dialog", { name: "Notas · Press de Banca" })).toContainText("cuidar las muñecas");

  // Editar la rutina no pierde el historial.
  await page.goto(`${routine}/edit`);
  await block(page, "Press de Banca").getByLabel("Repeticiones de la serie 1", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  await page.goto(routine);
  await openHistory();
  await expect(history).toContainText("55 kg × 10");

  // La otra rutina, con el mismo ejercicio, no lo muestra.
  await page.goto(other);
  await openHistory();
  await expect(history).toContainText("Todavía no hiciste esta serie");

  // Al volver a entrenar, la última nota aparece como recordatorio y el historial se abre desde "Vez pasada".
  await page.goto(`${routine}/live`);
  await expect(live).toContainText("cuidar las muñecas");
  await live.getByRole("button", { name: /Ver historial de la serie 1 de Press de Banca$/ }).click();
  await expect(history).toContainText("55 kg × 10");
});

test("el aviso de entrenando no saca de una pantalla con cambios sin guardar: pregunta", async ({ page }) => {
  await logQuickWorkout(page, { category: "Running", minutes: 30 });
  const workoutUrl = page.url().split("?")[0];

  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Aviso E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Aviso E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+\/live$/);
  const liveUrl = page.url();
  await liveBlock(page, "Press de Banca").getByLabel("Repeticiones, serie 1 de Press de Banca").fill("8");
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();

  const notice = page.getByRole("link", { name: /Entrenando · Aviso E2E/ });
  const ask = page.getByRole("dialog", { name: "¿Guardás los cambios del entrenamiento?" });
  await page.goto(workoutUrl);
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await expect(page).toHaveURL(/\/edit$/);
  const minutes = page.getByLabel("Duración en minutos");
  await minutes.fill("50");
  await notice.click();
  await ask.getByRole("button", { name: "Seguir editando" }).click();
  await expect(ask).toBeHidden();
  await expect(page).toHaveURL(/\/edit$/);
  await expect(minutes).toHaveValue("50");

  // Vuelve a preguntar cada vez. Al salir queda el detalle, con el aviso a mano y sin nada que perder: va directo.
  await notice.click();
  await ask.getByRole("button", { name: "Salir sin guardar" }).click();
  await expect(page).toHaveURL(workoutUrl);
  await notice.click();
  await expect(page).toHaveURL(liveUrl);
  await page.goBack();
  await expect(page).toHaveURL(workoutUrl);
});

test("si la rutina se borró mientras se entrena, el entrenamiento se retoma y se guarda igual", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Borrada E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Borrada E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/live$/);
  const liveUrl = page.url();
  const live = liveBlock(page, "Press de Banca");
  for (const n of [1, 2]) {
    await live.getByLabel(`Repeticiones, serie ${n} de Press de Banca`).fill("8");
    await live.getByRole("button", { name: `Serie ${n} de Press de Banca hecha` }).click();
  }
  // Destildar una no corta el descanso de otra; destildar la que lo empezó, sí.
  const skip = page.getByRole("button", { name: "Saltar", exact: true });
  await expect(skip).toBeVisible();
  await live.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await expect(skip).toBeVisible();
  await live.getByRole("button", { name: "Serie 2 de Press de Banca hecha" }).click();
  await expect(skip).toHaveCount(0);
  await live.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();

  await elsewhere("DELETE FROM Routine WHERE id = ?", [liveUrl.split("/").at(-2)!]);
  await page.goto("/stats");
  await page.getByRole("link", { name: /Entrenando · Borrada E2E/ }).click();
  await expect(page).toHaveURL(liveUrl);
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Borrada E2E?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByText("La rutina ya no existe. El entrenamiento quedó guardado igual.")).toBeVisible();

  // Sin nada guardado en el teléfono, esa dirección no existe.
  await page.goto(liveUrl);
  await expect(page.getByText("No encontramos esta rutina")).toBeVisible();
});

test("si la rutina se borra con el entrenamiento abierto, se guarda y se ve el festejo entero", async ({ page }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Abierta E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Abierta E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/live$/);
  const live = liveBlock(page, "Press de Banca");
  await live.getByLabel("Repeticiones, serie 1 de Press de Banca").fill("8");
  await live.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await elsewhere("DELETE FROM Routine WHERE id = ?", [page.url().split("/").at(-2)!]);
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Abierta E2E?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByText("La rutina ya no existe. El entrenamiento quedó guardado igual.")).toBeVisible();
});

test("el aviso del descanso no promete llegar con el teléfono bloqueado", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "default" });
    Notification.requestPermission = async () => "granted";
  });
  await page.goto("/routines");
  await page.getByRole("listitem").filter({ hasText: "Descarte E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/live$/);
  const live = liveBlock(page, "Sentadillas");
  await live.getByLabel("Repeticiones, serie 1 de Sentadillas", { exact: true }).fill("5");
  await live.getByRole("button", { name: "Serie 1 de Sentadillas hecha" }).click();
  const offer = page.getByRole("region", { name: "Notificaciones del descanso" });
  await expect(offer).toContainText("Te avisa si estás en otra app. Con el teléfono bloqueado puede no llegar.");
  await offer.getByRole("button", { name: "Activar" }).click();
  await expect(page.getByText("Listo: te avisamos si estás en otra app.")).toBeVisible();
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("button", { name: "Descartar entrenamiento" }).click();
  await page.getByRole("dialog", { name: "¿Descartar Descarte E2E?" }).getByRole("button", { name: "Descartar", exact: true }).click();
});
