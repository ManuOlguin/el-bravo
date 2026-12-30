import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, expectSummary, passCelebration, rewindLive, signInOnce, storedLive, user } from "./fixtures/helpers";

const forget = () =>
  elsewhere("DELETE FROM Routine WHERE userId = ? AND copiedFromRoutineId IN (?, ?)", [user("wanda").id, creds().routines.walterPull, creds().routines.wilmaCore]);
const nav = (page: Page) => page.getByRole("navigation", { name: "Navegación principal" });
const banner = (page: Page) => page.getByTestId("bottom-stack").locator("div[data-live-state]").first();
const center = (page: Page) => nav(page).locator("a[data-live-state]");

/** Los dos anchos, y 375 con la letra del teléfono al doble. */
const SIZES = [
  { width: 375, big: false },
  { width: 320, big: false },
  { width: 375, big: true },
];
/** Lo que se mira en la captura es la pantalla quieta: sin esqueletos, sin mensajes que tapen y con la hoja ya arriba. */
async function settle(page: Page, keepToast = false) {
  await expect(page.locator(".animate-pulse:visible")).toHaveCount(0);
  if (!keepToast) await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
  await page.waitForTimeout(500); // las entradas de hojas y mensajes duran menos
}
const folder = (s: (typeof SIZES)[number]) => `test-results/wf2/${s.width}${s.big ? "-letra-200" : ""}`;
const bigText = (page: Page, big: boolean) =>
  big
    ? page.addInitScript(() => {
        const set = () => document.documentElement?.style.setProperty("font-size", "200%");
        set();
        document.addEventListener("DOMContentLoaded", set);
      })
    : undefined;

for (const size of SIZES) {
  const { width, big } = size;
  test.describe(`recorrido completo a ${width} px${big ? " con letra al 200 %" : ""}`, () => {
    signInOnce("wanda");
    test.use({ viewport: { width, height: 740 } });
    test.beforeEach(forget);
    test.afterAll(forget);

    test("entrenar en blanco, pausar acá y desde otra pantalla, terminar sin contar la pausa, anotar y copiar una rutina", async ({ page }) => {
      test.setTimeout(150_000);
      await bigText(page, big);
      let n = 0;
      const shot = async (name: string, keepToast = false) => {
        await settle(page, keepToast);
        // Ninguna pantalla del recorrido se desliza de costado.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `scroll horizontal en ${name}`).toBe(true);
        await page.screenshot({ path: `${folder(size)}/${String(++n).padStart(2, "0")}-${name}.png` });
      };

      // 1. El botón del medio abre la hoja.
      await page.goto("/home");
      await expect(page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" })).toBeVisible();
      await shot("inicio");
      await nav(page).getByRole("button", { name: "Entrenar" }).click();
      const sheet = page.getByRole("dialog", { name: "Entrenar" });
      await expect(sheet.getByRole("link", { name: /^(Empezar|Repetir) Empuje WF2/ })).toBeVisible();
      await shot("hoja-entrenar");

      // 2. En blanco.
      await sheet.getByRole("link", { name: "Entrenamiento en blanco" }).click();
      await expect(page).toHaveURL(/\/workout\/live$/);
      await expect(page.getByRole("button", { name: "Agregar ejercicio", exact: true })).toBeVisible();
      await shot("en-blanco-vacio");
      await page.getByRole("button", { name: "Agregar ejercicio", exact: true }).click();
      const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
      await picker.getByLabel("Buscar ejercicio").fill("press de banca");
      await picker.getByRole("button", { name: /Press de Banca/ }).first().click();
      await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
      await page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
      await page.getByLabel("Kilos, serie 1 de Press de Banca", { exact: true }).fill("60");
      await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
      await expect.poll(async () => (await storedLive(page, "blank"))?.draft.exercises[0].sets[0].completed).toBe(true);
      await shot("en-vivo");

      // 3. Pausa en la pantalla en vivo.
      await page.getByRole("button", { name: "Pausar" }).click();
      const foot = page.getByRole("region", { name: "En pausa" });
      await expect(foot).toContainText("Este tiempo no cuenta en la duración.");
      await shot("en-vivo-en-pausa");

      // 4. Salir: en Inicio, el aviso y el botón del medio dicen que está en pausa, y los "Empezar" están apagados.
      await page.getByRole("button", { name: "Salir" }).click();
      await expect(page).toHaveURL(/\/home$/);
      await expect(banner(page)).toHaveAttribute("data-live-state", "paused");
      await expect(banner(page).getByRole("link")).toContainText("Entrenamiento en pausa");
      await expect(center(page)).toHaveAttribute("data-live-state", "paused");
      await expect(center(page)).toContainText("En pausa");
      const start = page.locator("main").getByRole("link", { name: /^(Empezar|Repetir) Empuje WF2/ }).first();
      await expect(start).toHaveAttribute("aria-disabled", "true");
      await shot("inicio-en-pausa");
      // Con letra grande el aviso ocupa media pantalla: el botón se lleva a la franja libre de arriba, como haría la persona.
      await start.evaluate((a) => window.scrollBy(0, a.getBoundingClientRect().top - 130));
      await start.click({ force: true }); // apagado para la vista, pero al tocarlo avisa
      await expect(page.getByText("Estás entrenando. Terminá ese entrenamiento para empezar otra.")).toBeVisible();
      await expect(page).toHaveURL(/\/home$/);
      await shot("inicio-empezar-apagado", true);

      // 5. Desde otra pantalla: reanudar, pausar y reanudar con el aviso, sin entrar al entrenamiento.
      await page.goto("/stats");
      await banner(page).getByRole("button", { name: "Reanudar el entrenamiento" }).click();
      await expect(banner(page)).not.toHaveAttribute("data-live-state", "paused");
      await expect(center(page)).toContainText(/Seguir|Descanso/);
      await shot("stats-entrenando");
      await banner(page).getByRole("button", { name: "Pausar el entrenamiento" }).click();
      await expect(banner(page)).toHaveAttribute("data-live-state", "paused");
      await shot("stats-en-pausa");
      await banner(page).getByRole("button", { name: "Reanudar el entrenamiento" }).click();
      await expect(banner(page)).not.toHaveAttribute("data-live-state", "paused");
      await expect(page).toHaveURL(/\/stats$/);
      expect((await storedLive(page, "blank"))?.draft.pauses?.every((p) => p.resumedAtMs !== null)).toBe(true);

      // 6. Como si hubiera empezado hace 30 minutos, con 8 de pausa (del minuto 10 al 18).
      await rewindLive(page, "blank", 30, [[20, 12]]);
      await page.reload();

      // 7. Terminar desde el aviso: abre el entrenamiento con la hoja; la duración no cuenta la pausa.
      await banner(page).getByRole("button", { name: "Terminar el entrenamiento" }).click();
      await expect(page).toHaveURL(/\/workout\/live$/);
      const finish = page.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" });
      await expect(finish.getByRole("button", { name: "22 min" })).toBeVisible();
      await expect(finish.getByText("Sin contar 8 min en pausa.")).toBeVisible();
      await shot("terminar");
      await finish.getByRole("button", { name: "Guardar 1 serie" }).click();
      await passCelebration(page);
      await expectSummary(page);
      const id = page.url().match(/\/workout\/([a-z0-9]+)/)![1];
      const [saved] = (await elsewhere("SELECT durationMinutes, routineId FROM Activity WHERE id = ?", [id])) as { durationMinutes: number; routineId: string | null }[];
      expect(saved).toEqual({ durationMinutes: 22, routineId: null });
      await expect(page.getByTestId("bottom-stack").locator("[data-live-state]")).toHaveCount(0);

      // 8. El resumen: tres números, dos teclas, las dos notas.
      await expect(page.getByRole("region", { name: "Lo que hiciste" })).toBeVisible();
      await shot("resumen");
      const keyBox = async (name: string) => (await page.getByRole("button", { name, exact: true }).boundingBox())!;
      const [photoKey, noteKey] = [await keyBox("Sumar foto"), await keyBox("Escribir nota")];
      if (!big) expect([photoKey.y, photoKey.width, photoKey.height], "las dos teclas son gemelas").toEqual([noteKey.y, noteKey.width, noteKey.height]);
      await page.getByRole("button", { name: "Escribir nota" }).click();
      const notes = page.getByRole("dialog", { name: /^Notas de / });
      await notes.getByLabel("Para tus amigos").fill(`Recorrido a ${width}`);
      await notes.getByLabel("Solo para vos").fill("Subir 2,5 kg la próxima");
      await shot("notas");
      await notes.getByRole("button", { name: "Guardar" }).click();
      await expect(notes).toBeHidden();
      await page.goto(`/workout/${id}`);
      const mine = page.getByRole("region", { name: "Tus notas" });
      await expect(mine.getByRole("button", { name: /Para tus amigos/ })).toContainText(`Recorrido a ${width}`);
      await expect(mine.getByRole("button", { name: /Solo para vos/ })).toContainText("Subir 2,5 kg la próxima");
      await shot("entrenamiento-propio");

      // 9. Copiar una rutina: desde las caras y desde el buscador.
      await nav(page).getByRole("button", { name: "Entrenar" }).click(); // ya no hay nada en curso: vuelve a abrir la hoja
      await page.getByRole("dialog", { name: "Entrenar" }).getByRole("link", { name: /^(Empezar|Repetir) Empuje WF2/ }).waitFor();
      await page.goBack();
      await page.goto("/routines");
      await page.getByRole("link", { name: "Copiar la de un amigo" }).click();
      await expect(page.getByRole("heading", { name: "Las de Walter" })).toBeVisible();
      await shot("rutinas-de-tu-gente");
      await page.getByRole("button", { name: "Copiar Tirón de Walter" }).click();
      await expect(page.getByText("Copiada")).toBeVisible();
      await page.getByLabel("Buscar personas").fill("wil");
      await expect(page.getByRole("region", { name: "Otras personas" })).toBeVisible();
      await shot("buscar-persona");
      await page.getByRole("region", { name: "Otras personas" }).getByRole("button", { name: /Wilma E2E/ }).click();
      await expect(page.getByRole("heading", { name: "Las de Wilma" })).toBeVisible();
      await page.getByRole("button", { name: "Copiar Core de Wilma" }).click();
      await expect(page.getByText("Copiada")).toBeVisible();
      await shot("persona-buscada");
      // Con tres rutinas la fila de la hoja se desliza y asoma la tercera; con dos, van lado a lado.
      const covers = async (count: number, name: string) => {
        await page.goto("/stats");
        await nav(page).getByRole("button", { name: "Entrenar" }).click();
        await expect(page.getByRole("dialog", { name: "Entrenar" }).getByRole("list", { name: "Tus rutinas" }).getByRole("listitem")).toHaveCount(count);
        await settle(page);
        const items = page.getByRole("list", { name: "Tus rutinas" }).last().getByRole("listitem");
        const boxes = await Promise.all((await items.all()).map(async (i) => (await i.boundingBox())!));
        expect(boxes[0].x, "la primera respeta el margen de la hoja").toBeGreaterThanOrEqual(16);
        if (count > 2) {
          expect(boxes[2].x, "la tercera asoma").toBeLessThan(width - 8);
          expect(boxes[2].x + boxes[2].width, "y no entra entera").toBeGreaterThan(width);
        }
        await page.screenshot({ path: `${folder(size)}/${name}.png` });
      };
      await covers(3, "26-hoja-tres-rutinas");
      const copies = (await elsewhere("SELECT id FROM Routine WHERE userId = ? AND copiedFromRoutineId IS NOT NULL", [user("wanda").id])) as unknown[];
      expect(copies).toHaveLength(2);
      await elsewhere("DELETE FROM Routine WHERE userId = ? AND copiedFromRoutineId = ?", [user("wanda").id, creds().routines.wilmaCore]);
      await covers(2, "27-hoja-dos-rutinas");
    });
  });
}

/** Los estados que el recorrido no pisa: cada uno se arma, se comprueba y se fotografía. */
for (const size of SIZES) {
  const { width, big } = size;
  test.describe(`estados a ${width} px${big ? " con letra al 200 %" : ""}`, () => {
    test.use({ viewport: { width, height: 740 } });
    const shot = async (page: Page, name: string) => {
      await settle(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `scroll horizontal en ${name}`).toBe(true);
      await page.screenshot({ path: `${folder(size)}/${name}.png` });
    };

    test.describe("con uno en curso", () => {
      signInOnce("walter");
      const id = () => creds().routines.walterPull;

      test("descanso, pausa con descanso, registrar, rutinas y olvidado", async ({ page }) => {
        await bigText(page, big);
        await page.goto(`/routines/${id()}/live`);
        await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
        await expect(page.getByRole("timer", { name: "Descanso" })).toBeVisible();
        await expect.poll(async () => (await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
        await page.goto("/stats");
        await expect(center(page)).toHaveAttribute("data-live-state", "rest");
        await shot(page, "17-descanso");

        await page.goto("/workout/new");
        await expect(banner(page).getByRole("link")).toContainText(/\d:\d\d/);
        await shot(page, "19-registrar-con-uno-en-curso");

        await page.goto("/routines");
        await expect(page.locator("main").getByRole("link", { name: /^Empezar Tirón de Walter/ })).toHaveAttribute("aria-disabled", "true");
        await shot(page, "20-rutinas-en-curso");

        await page.goto(`/routines/${id()}/live`);
        await page.getByRole("button", { name: "Pausar" }).click();
        await expect(page.getByRole("region", { name: "En pausa" })).toContainText(/Descanso frenado: quedan \d:\d\d/);
        await shot(page, "23-en-vivo-pausa-con-descanso");

        await page.goto("/stats");
        await rewindLive(page, id(), 112);
        await page.evaluate((key) => {
          const stored = JSON.parse(localStorage.getItem(key)!);
          stored.draft.exercises[0].sets[0].completedAt = Date.now() - 70 * 60_000;
          localStorage.setItem(key, JSON.stringify(stored));
        }, `workout-draft:live:${id()}`);
        await page.reload();
        await expect(banner(page)).toHaveAttribute("data-live-state", "stale");
        await shot(page, "18-olvidado");
      });

      test("la nota de una amiga, en el feed y en su entrenamiento", async ({ page }) => {
        const activity = `e2e-nota-${width}${big ? "-b" : ""}`;
        await elsewhere(
          "INSERT INTO Activity (id, userId, activityCategoryId, routineId, startedAt, durationMinutes, notes, publicNote) SELECT ?, ?, id, ?, UTC_TIMESTAMP(), 48, 'solo mía', 'Volví después de la lesión y la rodilla aguantó. Banca a 72,5.' FROM ActivityCategory WHERE slug = 'strength'",
          [activity, user("wanda").id, creds().routines.wandaPush]
        );
        try {
          await bigText(page, big);
          await page.goto("/home");
          const bubble = page.locator("#tus-amigos").getByText("Volví después de la lesión").first();
          await bubble.scrollIntoViewIfNeeded();
          await page.locator("#tus-amigos").evaluate((el) => el.scrollIntoView({ block: "start" }));
          await shot(page, "24-feed-con-nota");
          await page.goto(`/workout/${activity}`);
          await expect(page.getByText("Volví después de la lesión")).toBeVisible();
          expect(await page.content()).not.toContain("solo mía");
          await shot(page, "25-entrenamiento-ajeno-con-nota");
        } finally {
          await elsewhere("DELETE FROM Activity WHERE id = ?", [activity]);
        }
      });
    });

    test.describe("sin rutinas", () => {
      signInOnce("tomi");
      test("la hoja ofrece crear o copiar, y en blanco pasa a ser lo principal", async ({ page }) => {
        await bigText(page, big);
        await page.goto("/stats");
        await nav(page).getByRole("button", { name: "Entrenar" }).click();
        const sheet = page.getByRole("dialog", { name: "Entrenar" });
        await expect(sheet.getByText("Todavía no tenés rutinas.")).toBeVisible();
        await expect(sheet.getByRole("link", { name: "Entrenamiento en blanco" })).toHaveClass(/key-primary/);
        await shot(page, "21-hoja-sin-rutinas");
      });
    });

    test.describe("sin gente", () => {
      signInOnce("wilma");
      test("invita a buscar y a invitar", async ({ page }) => {
        await bigText(page, big);
        await page.goto("/routines/people");
        await expect(page.getByRole("heading", { name: "Todavía no seguís a nadie" })).toBeVisible();
        await shot(page, "22-gente-vacio");
      });
    });
  });
}

