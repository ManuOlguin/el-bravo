import { expect, test, type Page } from "@playwright/test";
import { addDays, signInOnce, todayLocal } from "./fixtures/helpers";
import { FLOR, monday, setFlorWeeks, weeksOf } from "./fixtures/stats-weeks";

signInOnce("flor");

const dayOfMonth = (date: string) => String(Number(date.slice(8)));
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

/** Algo del detalle de un entrenamiento que solo está con la pantalla viva. */
const row = (page: Page) => page.getByRole("group", { name: "Reacciones", exact: true });

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
/** Va con la flecha hasta el mes de `date`. */
async function showMonth(page: Page, date: string) {
  const title = `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
  const shown = page.locator(".stats-calendar h3");
  await expect(shown).toBeVisible();
  for (let i = 0; i < 24 && (await shown.innerText()) !== title; i++) await page.getByRole("button", { name: "Mes anterior" }).click();
  await expect(shown).toHaveText(title);
}

/** Con la flecha, hasta el mes de hoy. */
async function showMonthForward(page: Page) {
  const next = page.getByRole("button", { name: "Mes siguiente" });
  while (await next.isEnabled()) await next.click();
}

for (const width of [375, 320]) {
  test.describe(`Stats a ${width} px`, () => {
    test.use({ viewport: { width, height: 812 } });

    test("¿Venís cumpliendo?: la racha, un cuadradito por día y las 12 fechas a la vista", async ({ page }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/stats");
      const card = page.getByRole("region", { name: "Tu constancia" });
      await expect(card).toContainText("7semanas seguidasEs tu mejor racha.");
      await expect(card).toContainText("tu objetivo: 3 días");
      await expect(card.getByRole("button")).toHaveCount(0);

      const chart = card.locator('[data-weeks="many"]');
      await expect(chart).toBeVisible();
      await expect(card.locator('[data-weeks="few"]')).toBeHidden();
      await expect(chart.locator('.stats-day[data-state="met"]')).toHaveCount(4 * 3 + 3 * 4);
      await expect(chart.locator('.stats-day[data-state="missing"]')).toHaveCount(2);

      // Las doce, en orden, adentro de la tarjeta y sin pisarse.
      const dates = chart.locator(".stats-date");
      await expect(dates).toHaveText(Array.from({ length: 12 }, (_, i) => dayOfMonth(monday(11 - i))));
      const text = await dates.evaluateAll((els) =>
        els.map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const { left, right } = range.getBoundingClientRect();
          return { left, right };
        })
      );
      const box = (await card.boundingBox())!;
      for (const [i, t] of text.entries()) {
        expect(t.left).toBeGreaterThanOrEqual(i ? text[i - 1].right : box.x);
        expect(t.right).toBeLessThanOrEqual(box.x + box.width);
      }

      const weeks = card.getByRole("list", { name: "Tus últimas semanas" }).getByRole("listitem");
      await expect(weeks).toHaveCount(12);
      await expect(weeks.last()).toHaveText(/^Semana del \d+ de [a-z]+: 1 día entrenado, objetivo 3 días, en curso\.$/);
      await noSideScroll(page);
    });

    test("una semana de siete días: el cuadradito sigue siendo legible", async ({ page }) => {
      await setFlorWeeks(weeksOf("2 2 2 2 3 7 1 1"));
      await page.goto("/stats");
      const chart = page.locator('[data-weeks="many"]');
      await expect(chart).toBeVisible();
      await expect(chart.locator('.stats-day[data-state="met"]')).toHaveCount(3 + 7);
      expect((await chart.locator(".stats-day").first().boundingBox())!.height).toBeGreaterThanOrEqual(13);
      await noSideScroll(page);
    });

    test("letra al 200 %: quedan las últimas seis semanas", async ({ page }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/stats");
      await page.addStyleTag({ content: "html { font-size: 200% }" });
      const few = page.locator('[data-weeks="few"]');
      await expect(few).toBeVisible();
      await expect(page.locator('[data-weeks="many"]')).toBeHidden();
      await expect(few.locator(".stats-date")).toHaveText(Array.from({ length: 6 }, (_, i) => dayOfMonth(monday(5 - i))));
      await noSideScroll(page);
    });

    test("Historial: abajo del calendario, los del mes que se mira; tocar un día deja ese día, y la cruz vuelve al mes", async ({ page }) => {
      // Dos turnos el lunes de la semana pasada.
      const weeks = [...FLOR.slice(0, -2), [0, 0, 3], [0]];
      await setFlorWeeks(weeks);
      await page.goto("/stats");
      const history = page.getByRole("region", { name: "Historial" });
      const list = history.getByRole("region", { name: /^Entrenamientos de / });
      // De hoy para atrás: cada mes, los suyos y ninguno más.
      const dates = weeks.flatMap((days, i) => days.map((d) => addDays(monday(weeks.length - 1 - i), d)));
      for (const day of [todayLocal(), monday(6), monday(10)]) {
        await showMonth(page, day);
        const title = await page.locator(".stats-calendar h3").innerText();
        const n = dates.filter((d) => d.slice(0, 7) === day.slice(0, 7)).length;
        await expect(list.getByRole("heading")).toHaveText(title.split(" ")[0]);
        await expect(list).toContainText(`${n} ${n === 1 ? "entrenamiento" : "entrenamientos"}`);
        await expect(list.getByRole("listitem")).toHaveCount(n);
      }

      const day = monday(1);
      await page.goto("/stats");
      await showMonth(page, day);
      const inMonth = await list.getByRole("listitem").count();
      const button = history.getByRole("button", { name: new RegExp(`^lunes ${dayOfMonth(day)} de [a-z]+, 2 entrenamientos$`) });
      await button.click();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      const only = history.getByRole("region", { name: /^Entrenamientos del lun/ });
      await expect(only.getByRole("listitem")).toHaveCount(2);
      await expect(list).toHaveCount(0);

      const all = history.getByRole("button", { name: /^lun \d+ [a-z]+, volver a ver el mes$/ });
      expect((await all.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await all.click();
      await expect(list.getByRole("listitem")).toHaveCount(inMonth);
      await expect(button).toBeFocused();
      // Tocar de nuevo el mismo día también lo suelta, y cambiar de mes saca el día.
      await button.click();
      await button.click();
      await expect(list.getByRole("listitem")).toHaveCount(inMonth);
      await button.click();
      await page.getByRole("button", { name: "Mes anterior" }).click();
      await expect(only).toHaveCount(0);
      await expect(list.getByRole("heading")).toHaveText((await page.locator(".stats-calendar h3").innerText()).split(" ")[0]);

      // Todo lo que se toca en el calendario mide 44 × 44, y nada se sale de costado.
      for (const b of await history.locator(".stats-calendar button").all()) {
        const box = (await b.boundingBox())!;
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await noSideScroll(page);
    });

    test("Historial: el primer mes, y Semana por semana lleva al mes de esa semana y saca el día", async ({ page }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/stats?range=all");
      const history = page.getByRole("region", { name: "Historial" });
      await expect(history.getByRole("button", { name: "Mes siguiente" })).toBeDisabled();
      const day = monday(15); // el primer entrenamiento
      await showMonth(page, day);
      await expect(history.getByRole("button", { name: "Mes anterior" })).toBeDisabled();
      await history.getByRole("button", { name: new RegExp(`^lunes ${dayOfMonth(day)} de [a-z]+, 1 entrenamiento$`) }).click();
      await expect(history.getByRole("region", { name: /^Entrenamientos del lun/ }).getByRole("listitem")).toHaveCount(1);

      for (const [week, last] of [[/^Esta semana/, monday(0)], [new RegExp(`^${dayOfMonth(monday(8))} `), addDays(monday(8), 3)]] as const) {
        await page.getByRole("button", { name: "Ver semana por semana" }).click();
        await page.getByRole("dialog").getByRole("button", { name: week }).first().click();
        await expect(page.locator(".stats-calendar h3")).toHaveText(`${MONTHS[Number(last.slice(5, 7)) - 1]} ${last.slice(0, 4)}`);
        const row = history.getByRole("link").and(page.locator(":focus"));
        await expect(row).toBeInViewport();
        if (last !== monday(0)) await expect(row).toContainText(new RegExp(` ${Number(last.slice(8))} [a-z]{3}, `));
        await expect(history.getByRole("button", { name: /volver a ver el mes/ })).toHaveCount(0);
      }
    });

    test("Historial: al volver de un entrenamiento siguen el día o el mes elegido, y la altura", async ({ page }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/home");
      await page.getByRole("navigation").getByRole("link", { name: "Stats" }).click();
      const history = page.getByRole("region", { name: "Historial" });
      const rows = history.getByRole("region", { name: /^Entrenamientos de/ }).getByRole("listitem");
      for (const [day, pick, leave] of [[monday(1), true, "flecha"], [monday(10), false, "atrás"], [monday(15), true, "atrás"]] as const) {
        await showMonth(page, day);
        const button = history.getByRole("button", { name: new RegExp(`^lunes ${dayOfMonth(day)} de [a-z]+, 1 entrenamiento$`) });
        const steps = await page.evaluate(() => window.history.length);
        if (pick) {
          await button.click();
          await expect(rows).toHaveCount(1);
        } else await expect(rows).not.toHaveCount(0);
        const n = await rows.count();
        expect(await page.evaluate(() => window.history.length), "elegir no suma un paso atrás").toBe(steps);
        const month = await page.locator(".stats-calendar h3").innerText();
        // Al medio: contra el borde la barra lo tapa, y el toque de abajo movería la pantalla.
        await rows.last().getByRole("link").evaluate((el) => el.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(200);
        const y = await page.evaluate(() => window.scrollY);
        expect(y).toBeGreaterThan(400);

        await rows.last().getByRole("link").click();
        await page.waitForURL(/\/workout\//);
        await expect(row(page)).toBeVisible();
        if (leave === "flecha") await page.getByRole("link", { name: "Volver" }).click();
        else await page.goBack();
        await expect(rows).toHaveCount(n);
        await expect(button).toHaveAttribute("aria-pressed", String(pick));
        await expect(page.locator(".stats-calendar h3")).toHaveText(month);
        await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - y)).toBeLessThanOrEqual(60);
      }

      // Recargar tampoco lo pierde, y volver al mes de hoy limpia la dirección.
      const title = await page.locator(".stats-calendar h3").innerText();
      await page.reload();
      await expect(page.locator(".stats-calendar h3")).toHaveText(title);
      await showMonthForward(page);
      await expect(page).toHaveURL(/\/stats$/);
    });

    test("Historial: cambiar el período no pierde el día elegido", async ({ page }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/stats");
      const history = page.getByRole("region", { name: "Historial" });
      const day = monday(9);
      await showMonth(page, day);
      const button = history.getByRole("button", { name: new RegExp(`^lunes ${dayOfMonth(day)} de `) });
      await button.click();
      await page.getByRole("button", { name: "Todo", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`dia=${day}.*range=all`));
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await history.getByRole("region", { name: /^Entrenamientos del / }).getByRole("link").click();
      await page.waitForURL(/\/workout\//);
      await expect(row(page)).toBeVisible();
      await page.goBack();
      await expect(button).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Todo", exact: true })).toHaveAttribute("aria-pressed", "true");
    });

    test("Historial: si el mes no se pudo traer, se puede reintentar y nada se pierde", async ({ page, context }) => {
      await setFlorWeeks(FLOR);
      await page.goto("/stats");
      await page.waitForLoadState("networkidle");
      const history = page.getByRole("region", { name: "Historial" });
      const day = monday(9);
      await context.setOffline(true);
      await showMonth(page, day);
      await history.getByRole("button", { name: new RegExp(`^lunes ${dayOfMonth(day)} de `) }).click();
      const retry = history.getByRole("button", { name: "Reintentar" });
      await expect(retry).toBeVisible();
      await context.setOffline(false);
      await retry.click();
      await expect(history.getByRole("region", { name: /^Entrenamientos del lun/ }).getByRole("listitem")).toHaveCount(1);
    });
  });
}

test("dos entrenamientos el mismo día son un cuadradito", async ({ page }) => {
  await setFlorWeeks([[0, 0, 2], [0]]);
  await page.goto("/stats");
  await expect(page.locator('[data-weeks="many"] .stats-day[data-state="partial"]')).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Tu constancia" })).toContainText("1de 3días esta semana");
});
