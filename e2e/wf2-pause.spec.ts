import { expect, test } from "@playwright/test";
import { creds, elsewhere, expectSummary, passCelebration, rewindLive, signInOnce, storedLive, user } from "./fixtures/helpers";

test.describe("pausa en el entrenamiento en vivo", () => {
  signInOnce("wanda");
  const id = () => creds().routines.wandaPush;

  test("pausar frena el reloj y el descanso; reanudar sigue; tildar una serie en pausa reanuda solo", async ({ page }) => {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect(page.getByRole("timer", { name: "Descanso" })).toBeVisible();

    await page.getByRole("button", { name: "Pausar" }).click();
    const foot = page.getByRole("region", { name: "En pausa" });
    await expect(foot).toContainText("Este tiempo no cuenta en la duración.");
    await expect(foot).toContainText(/Descanso frenado: quedan 1:(30|2\d)/);
    await expect(page.getByText("En pausa · 1 de 5 series")).toBeVisible();
    await expect(page.getByRole("timer", { name: "Descanso" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Ejercicios" })).toHaveCSS("opacity", "0.45");

    const clock = page.getByRole("timer", { name: "Tiempo de entrenamiento" });
    const frozen = await clock.innerText();
    const rest = (await foot.innerText()).match(/quedan (\d:\d\d)/)?.[1];
    await page.waitForTimeout(2200);
    await expect(clock).toHaveText(frozen);
    await expect(foot).toContainText(`quedan ${rest}`);
    await expect.poll(async () => (await storedLive(page, id()))?.draft.pauses?.length).toBe(1);

    await foot.getByRole("button", { name: "Reanudar" }).click();
    await expect(foot).toHaveCount(0);
    await expect(page.getByRole("timer", { name: "Descanso" })).toBeVisible();

    // En pausa se puede corregir un número sin reanudar; tildar una serie sí reanuda, y lo dice.
    await page.getByRole("button", { name: "Pausar" }).click();
    await page.getByLabel("Repeticiones, serie 2 de Press de Banca", { exact: true }).fill("9");
    await expect(foot).toBeVisible();
    await page.getByRole("button", { name: "Serie 2 de Press de Banca hecha" }).click();
    await expect(page.getByText("Se reanudó el entrenamiento.")).toBeVisible();
    await expect(foot).toHaveCount(0);
    await expect.poll(async () => (await storedLive(page, id()))?.draft.pauses?.every((p) => p.resumedAtMs !== null)).toBe(true);
  });

  test("cerrar la app en pausa: al volver sigue en pausa", async ({ page }) => {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await page.getByRole("button", { name: "Pausar" }).click();
    await expect.poll(async () => (await storedLive(page, id()))?.draft.pauses?.length).toBe(1);
    await page.goto("/stats");
    await page.goto(`/routines/${id()}/live`);
    await expect(page.getByRole("region", { name: "En pausa" })).toBeVisible();
    await expect(page.getByText("En pausa · 1 de 5 series")).toBeVisible();
  });

  test("al terminar, la duración no cuenta la pausa, lo dice, y se puede corregir", async ({ page }) => {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
    // Empezó hace 63 minutos y estuvo en pausa del minuto 20 al 35.
    await rewindLive(page, id(), 63, [[43, 28]]);
    await page.reload();
    await page.getByRole("button", { name: "Terminar", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "¿Terminamos Empuje WF2?" });
    await expect(sheet.getByRole("button", { name: "48 min" })).toBeVisible();
    await expect(sheet.getByText("Sin contar 15 min en pausa.")).toBeVisible();

    // Corregida a mano vale lo que la persona dice: el renglón de la pausa se va.
    await sheet.getByRole("button", { name: "48 min" }).click();
    await sheet.getByRole("button", { name: "Un minuto más" }).click();
    await expect(sheet.getByRole("button", { name: "49 min" })).toBeVisible();
    await expect(sheet.getByText(/Sin contar/)).toHaveCount(0);
    await sheet.getByRole("button", { name: "Un minuto menos" }).click();

    await sheet.getByRole("button", { name: "Guardar 1 serie" }).click();
    await passCelebration(page);
    await expectSummary(page);
    const [{ durationMinutes }] = (await elsewhere("SELECT durationMinutes FROM Activity WHERE userId = ? ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { durationMinutes: number }[];
    expect(durationMinutes).toBe(48);
  });

  test("arrancó la app tarde: la duración se puede corregir por encima del reloj", async ({ page }) => {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
    await rewindLive(page, id(), 10, [[8, 5]]); // 10 minutos de reloj, 3 en pausa
    await page.reload();
    await page.getByRole("button", { name: "Terminar", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "¿Terminamos Empuje WF2?" });
    await sheet.getByRole("button", { name: "7 min" }).click();
    const more = sheet.getByRole("button", { name: "Un minuto más" });
    for (let i = 0; i < 5; i++) await more.click();
    await expect(sheet.getByRole("button", { name: "12 min" })).toBeVisible();
    await expect(sheet.getByText(/Sin contar/)).toHaveCount(0);
    await sheet.getByRole("button", { name: "Guardar 1 serie" }).click();
    await passCelebration(page);
    await expectSummary(page);
    const [{ durationMinutes }] = (await elsewhere("SELECT durationMinutes FROM Activity WHERE userId = ? ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { durationMinutes: number }[];
    expect(durationMinutes).toBe(12);
  });

  test("en pausa durante horas: pregunta si terminó y propone la última serie, sin las pausas", async ({ page }) => {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
    // Empezó hace 5 h. La única serie quedó tildada a los 30 minutos y pausó a los 32; antes, una pausa de 5 minutos.
    await rewindLive(page, id(), 300, [[285, 280], [268, null]]);
    await page.evaluate((key) => {
      const stored = JSON.parse(localStorage.getItem(key)!);
      stored.draft.exercises[0].sets[0].completedAt = stored.draft.startedAtMs + 30 * 60_000;
      localStorage.setItem(key, JSON.stringify(stored));
    }, `workout-draft:live:${id()}`);
    await page.reload();
    const ask = page.getByRole("dialog", { name: "¿Terminaste?" });
    await expect(ask).toBeVisible();
    await ask.getByRole("button", { name: "Elegir la hora" }).click();
    const sheet = page.getByRole("dialog", { name: "¿Terminamos Empuje WF2?" });
    // 35 minutos de reloj hasta la última serie + 5, menos 5 de la primera pausa y 3 de la que seguía abierta.
    await expect(sheet.getByRole("radio", { name: /Después de mi última serie/ })).toContainText("27 min");
    await expect(sheet.getByRole("radio", { name: /Recién/ })).toContainText("27 min");
    await expect(sheet.getByText("Sin contar 8 min en pausa.")).toBeVisible();
  });
});
