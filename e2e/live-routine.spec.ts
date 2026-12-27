import { expect, test, type Page } from "@playwright/test";
import { addExercise, confirmDialog, liveBlock, login, passCelebration } from "./fixtures/helpers";

const block = (page: Page, name: string) =>
  page.getByRole("region", { name: "Ejercicios" }).locator("section").filter({ has: page.getByRole("heading", { name, exact: true, level: 3 }) });

test("rutina con un ejercicio por tiempo: en vivo, retomar, terminar y actualizar la rutina", async ({ page }) => {
  await login(page, "rita");

  // Crear la rutina.
  await page.goto("/routines");
  await page.getByRole("link", { name: "Crear rutina" }).click();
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
  await page.getByRole("button", { name: "Crear rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  const card = page.getByRole("listitem").filter({ hasText: "Core E2E" });
  await expect(card).toContainText("2 ejercicios · 5 series");

  // Empezar en vivo y tildar 2 series.
  await card.getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+\/live$/);
  const liveUrl = page.url();
  const routineId = liveUrl.split("/").at(-2)!;
  await expect(page.getByText("0/5 series")).toBeVisible();
  await liveBlock(page, "Plancha").getByRole("button", { name: "Marcar serie 1 como hecha" }).click();
  await liveBlock(page, "Press de Banca").getByLabel("Kilos de la serie 1", { exact: true }).fill("55");
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Marcar serie 1 como hecha" }).click();
  await expect(page.getByText(/^2\/5 series/)).toBeVisible();

  // Recargar: ofrece retomar y conserva lo tildado.
  await page.reload();
  await expect(page.getByText("Tenés un entrenamiento en curso")).toBeVisible();
  await page.getByRole("button", { name: "Retomar entrenamiento" }).click();
  await expect(page.getByText(/^2\/5 series/)).toBeVisible();
  // El descanso que corría antes de recargar sigue (no vuelve a empezar ni se pierde).
  await expect(page.getByRole("timer", { name: /^Descanso: faltan/ })).toBeVisible();
  await expect(liveBlock(page, "Press de Banca").getByLabel("Kilos de la serie 1", { exact: true })).toHaveValue("55");
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Marcar serie 2 como hecha" }).click();
  await expect(page.getByText(/^3\/5 series/)).toBeVisible();

  // Terminar: 3 de 5 series, categoría Fuerza por defecto.
  await page.getByRole("button", { name: "Terminar" }).click();
  await confirmDialog(page, "Terminar");
  const sheet = page.getByRole("dialog", { name: "¿Qué hiciste?" });
  await expect(sheet.getByRole("radio", { name: "Fuerza" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  const result = page.getByRole("dialog", { name: "Resultado del entrenamiento" });
  await expect(result.getByRole("heading", { name: "¡Bien ahí! 💪" })).toBeVisible();
  await expect(result.getByText("Series", { exact: true }).locator("..")).toContainText("3");

  // Actualizar la rutina con lo que se hizo.
  await result.getByRole("button", { name: "Actualizar la rutina con estos pesos" }).click();
  await expect(result.getByRole("button", { name: "Rutina actualizada ✓" })).toBeVisible();

  await page.goto(`/routines/${routineId}/edit`);
  await expect(block(page, "Press de Banca").getByLabel("Kilos de la serie 1", { exact: true })).toHaveValue("55");
  await expect(block(page, "Plancha").getByLabel("Segundos de la serie 1", { exact: true })).toHaveValue("45");

  // Volver a abrir el modo en vivo ya no ofrece retomar (el borrador se limpió al guardar).
  await page.goto(liveUrl);
  await expect(page.getByText(/^0\/\d+ series/)).toBeVisible();
  await expect(page.getByText("Tenés un entrenamiento en curso")).toHaveCount(0);
});

test("entrenamiento olvidado: avisa en toda la app y al volver propone guardarlo con la hora de la última serie", async ({ page }) => {
  await login(page, "rita");

  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Olvidada E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = block(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("40");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Crear rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Olvidada E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/routines\/[a-z0-9]+\/live$/);
  const liveUrl = page.url();
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Marcar serie 1 como hecha" }).click();
  await expect(page.getByText(/^1\/3 series/)).toBeVisible();

  // Sale a otra pantalla: el aviso de "entrenando" lo sigue a todos lados.
  await page.getByRole("button", { name: "Salir (el entrenamiento queda guardado)" }).click();
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /Entrenando · Olvidada E2E/ })).toBeVisible();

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
  await expect(page.getByRole("link", { name: /¿Terminaste «Olvidada E2E»\?/ })).toBeVisible();

  await page.goto(liveUrl);
  await expect(page.getByText("¿Te olvidaste de terminarlo?")).toBeVisible();
  await page.getByRole("button", { name: /^Guardarlo terminado a las \d\d:\d\d$/ }).click();
  const sheet = page.getByRole("dialog", { name: "¿Qué hiciste?" });
  const end = sheet.getByRole("radiogroup", { name: "Hora de fin" });
  // Sugerida: la última serie + 5 min → 25 min desde el inicio.
  await expect(end.getByRole("radio", { name: /Después de mi última serie.*25 min/ })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  const result = page.getByRole("dialog", { name: "Resultado del entrenamiento" });
  await expect(result.getByText("Duración", { exact: true }).locator("..")).toContainText("25 min");

  // Guardado: el aviso desaparece.
  await page.goto("/home");
  await expect(page.getByRole("link", { name: /Entrenando · Olvidada E2E|¿Terminaste «Olvidada E2E»\?/ })).toHaveCount(0);
});

// Va al final: el primer test necesita que Rita todavía no tenga rutinas.
test("dropset: se arma en la rutina, se entrena, cuenta como una serie y queda en el resumen", async ({ page }) => {
  await login(page, "rita");
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Drop E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = liveBlock(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("80");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("8");
  // Normal → Calentamiento → Aproximación → Drop set
  await bench.getByRole("button", { name: /^Serie 1, Normal/ }).click();
  await bench.getByRole("button", { name: /^Serie W, Calentamiento/ }).click();
  await bench.getByRole("button", { name: /^Serie A, Aproximación/ }).click();
  await bench.getByLabel("Kilos de la bajada 1 de la serie D").fill("60");
  await bench.getByLabel("Repeticiones de la bajada 1 de la serie D").fill("6");
  await bench.getByRole("button", { name: "Agregar bajada a la serie D" }).click();
  await bench.getByLabel("Kilos de la bajada 2 de la serie D").fill("40");
  await bench.getByLabel("Repeticiones de la bajada 2 de la serie D").fill("10");
  await page.getByRole("button", { name: "Crear rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);

  await page.getByRole("listitem").filter({ hasText: "Drop E2E" }).getByRole("link", { name: "Empezar" }).click();
  const live = liveBlock(page, "Press de Banca");
  await expect(live.getByLabel("Kilos de la bajada 1 de la serie D")).toHaveValue("60");
  await live.getByRole("button", { name: "Quitar última bajada de la serie D" }).click();
  await live.getByRole("button", { name: "Marcar serie D como hecha" }).click();
  // 80×8 + 60×6 = 1.000 kg, y cuenta como una sola serie.
  await expect(page.getByText(/^1\/3 series · 1\.000 kg/)).toBeVisible();

  // Recargar en medio del entrenamiento conserva las bajadas.
  await page.reload();
  await page.getByRole("button", { name: "Retomar entrenamiento" }).click();
  await expect(live.getByLabel("Repeticiones de la bajada 1 de la serie D")).toHaveValue("6");

  await page.getByRole("button", { name: "Terminar" }).click();
  await confirmDialog(page, "Terminar");
  await page.getByRole("dialog", { name: "¿Qué hiciste?" }).getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  await page.getByRole("dialog", { name: "Resultado del entrenamiento" }).locator('a[href^="/workout/"]').click();
  await expect(page.getByText("80×8 → 60×6")).toBeVisible();
});

test("historial por serie y notas: quedan al entrenar, sobreviven a editar la rutina y no se mezclan con otra", async ({ page }) => {
  await login(page, "rita");
  const createRoutine = async (name: string) => {
    await page.goto("/routines/new");
    await page.getByLabel("Nombre").fill(name);
    await addExercise(page, "press de banca", /^Press de Banca/);
    const bench = block(page, "Press de Banca");
    await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("50");
    await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("10");
    await page.getByRole("button", { name: "Crear rutina" }).click();
    await expect(page).toHaveURL(/\/routines$/);
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(/\/routines\/[a-z0-9]+$/);
    return page.url();
  };
  const other = await createRoutine("Otra E2E");
  const routine = await createRoutine("Historial E2E");

  // Entrenar: 55 kg en la serie 1 y una nota de hoy.
  await page.goto(`${routine}/live`);
  const live = liveBlock(page, "Press de Banca");
  await live.getByRole("button", { name: "Nota de hoy para Press de Banca" }).click();
  await live.getByLabel("Notas de Press de Banca").fill("cuidar las muñecas");
  await live.getByLabel("Kilos de la serie 1", { exact: true }).fill("55");
  await live.getByRole("button", { name: "Marcar serie 1 como hecha" }).click();
  await page.getByRole("button", { name: "Terminar" }).click();
  await confirmDialog(page, "Terminar");
  await page.getByRole("dialog", { name: "¿Qué hiciste?" }).getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);

  const openHistory = () => page.getByRole("button", { name: "Historial de la serie 1 de Press de Banca" }).click();
  const history = page.getByRole("dialog", { name: "Press de Banca · Serie 1" });
  await page.goto(routine);
  await openHistory();
  await expect(history).toContainText("55×10");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Notas de Press de Banca (1)" }).click();
  await expect(page.getByRole("dialog", { name: "Notas · Press de Banca" })).toContainText("cuidar las muñecas");

  // Editar la rutina no pierde el historial.
  await page.goto(`${routine}/edit`);
  await block(page, "Press de Banca").getByLabel("Repeticiones de la serie 1", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).not.toHaveURL(/\/edit$/);
  await page.goto(routine);
  await openHistory();
  await expect(history).toContainText("55×10");

  // La otra rutina, con el mismo ejercicio, no lo muestra.
  await page.goto(other);
  await openHistory();
  await expect(history).toContainText("Todavía no hiciste esta serie");

  // Al volver a entrenar, la última nota aparece como recordatorio y el historial se abre desde "Anterior".
  await page.goto(`${routine}/live`);
  await expect(live).toContainText("cuidar las muñecas");
  await openHistory();
  await expect(history).toContainText("55×10");
});
