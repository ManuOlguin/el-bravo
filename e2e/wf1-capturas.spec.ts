import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

// Capturas "para el dueño" de WF-1. No corre con el resto:
//   WF1_SHOTS=antes|despues WF1_SHOTS_DIR=/ruta/absoluta/fuera/del/repo npx playwright test e2e/wf1-capturas.spec.ts --project mobile
const MODE = process.env.WF1_SHOTS;
const DIR = process.env.WF1_SHOTS_DIR;
test.skip(!MODE || !DIR, "Solo con WF1_SHOTS y WF1_SHOTS_DIR");
const after = MODE === "despues";
const WIDTHS = [375, 320];

// Una pantalla que se ve bien con errores en la consola no está bien.
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

/** La pantalla como se ve en el teléfono, con `target` al medio. */
async function shot(page: Page, name: string, width: number, target?: Locator) {
  const dir = path.join(DIR!, MODE!);
  mkdirSync(dir, { recursive: true });
  await page.waitForLoadState("networkidle");
  if (target) await target.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(dir, `${name}-${width}.png`) });
}

const INSERT = "INSERT INTO Reaction (id, activityId, userId, emoji, createdAt) VALUES (?, ?, ?, ?, ?)";
// Solo las cinco de siempre: se ven igual con el código de antes.
const FIVE: [string, "caro" | "lucas" | "beto"][] = [
  ["fire", "caro"], ["fire", "lucas"], ["fire", "beto"], ["muscle", "caro"], ["muscle", "lucas"], ["clap", "caro"], ["joy", "caro"], ["salute", "caro"],
];
const MORE = ["1f410", "1f3c6", "1f451", "1f389", "1f9c9", "1f680", "1f4af"];
async function betoActivity(): Promise<string> {
  const rows = (await elsewhere("SELECT id FROM Activity WHERE userId = ? ORDER BY startedAt DESC LIMIT 1", [user("beto").id])) as { id: string }[];
  return rows[0].id;
}
const stamp = (i: number) => `2026-01-01 00:00:${String(i).padStart(2, "0")}.000`;
const clean = () => elsewhere("DELETE FROM Reaction WHERE id LIKE ?", ["wf1-%"]);

test.describe("capturas como Ana", () => {
  signInOnce("ana");
  test.beforeAll(async () => {
    const [ana, beto, caro] = [user("ana"), user("beto"), user("caro")];
    await clean();
    const id = await betoActivity();
    for (const [i, [key, who]] of FIVE.entries()) await elsewhere(INSERT, [`wf1-shot-${i}`, id, user(who).id, key, stamp(i)]);
    await elsewhere("INSERT IGNORE INTO Follow (followerId, followingId, createdAt) VALUES (?, ?, NOW(3)), (?, ?, NOW(3))", [ana.id, caro.id, caro.id, beto.id]);
  });
  test.afterAll(clean);

  for (const width of WIDTHS) {
    test(`Ana a ${width} px`, async ({ page }) => {
      test.setTimeout(120_000);
      const { bravos } = creds().groups;
      const id = await betoActivity();
      await page.setViewportSize({ width, height: 812 });

      await page.goto("/home");
      await shot(page, "6a-cabecera-inicio", width);
      await shot(page, "1-ficha-de-puntos", width, page.locator(`a[href="/group/${bravos.id}"]`));
      const card = page.locator("#tus-amigos").getByRole("listitem").filter({ has: page.locator(`a[href="/workout/${id}"]`) });
      await shot(page, "2a-reacciones-inicio", width, card);
      // Con el código de antes, si ya están las cinco puede no haber "+".
      const plus = card.getByRole("button", { name: "Elegir una reacción" });
      if (await plus.count()) {
        await plus.click();
        await shot(page, "2c-reacciones-elegir", width);
      }

      await page.goto(`/workout/${id}`);
      await shot(page, "2b-reacciones-detalle", width, page.getByRole("heading", { name: "Reacciones" }));
      if (after) {
        await page.getByRole("button", { name: "Ver quién reaccionó" }).click();
        await shot(page, "2d-reacciones-quien", width);
      }

      await page.goto("/profile");
      await shot(page, "5a-perfil-propio", width);
      await page.goto(`/u/${user("beto").id}`);
      await shot(page, "5b-perfil-ajeno", width);
      await page.goto(`/group/${bravos.id}`);
      await shot(page, "6c-cabecera-interna", width);
      await page.getByRole("button", { name: /^Ver (los \d+|la tabla)$/ }).click();
      await shot(page, "4b-fila-propia-hoja-ana", width);
    });
  }

  for (const width of WIDTHS) {
    test(`letra al 200 % a ${width} px, solo después`, async ({ page }) => {
      test.skip(!after, "Se compara contra la hoja elegida, no contra lo de antes");
      test.setTimeout(120_000);
      const id = await betoActivity();
      await page.setViewportSize({ width, height: 812 });
      const open = async (url: string) => {
        await page.goto(url);
        await page.addStyleTag({ content: "html { font-size: 200% }" });
        await page.waitForTimeout(1000);
      };
      await open("/home");
      await shot(page, "7a-letra-200-inicio", width, page.locator(".game-points-box"));
      await shot(page, "7b-letra-200-reacciones", width, page.locator("#tus-amigos").getByRole("listitem").filter({ has: page.locator(`a[href="/workout/${id}"]`) }).getByRole("group", { name: "Reacciones" }));
      await open(`/workout/${id}`);
      await shot(page, "7c-letra-200-detalle", width, page.getByRole("heading", { name: "Reacciones" }));
      await page.getByRole("button", { name: "Elegir una reacción" }).click();
      await shot(page, "7d-letra-200-elegir", width);
      await page.goBack();
      await page.getByRole("button", { name: "Ver quién reaccionó" }).click();
      await shot(page, "7e-letra-200-quien", width);
      await open("/profile");
      await shot(page, "7f-letra-200-perfil", width);
      await shot(page, "7g-letra-200-fichas", width, page.locator("dt").nth(2));
      await open(`/u/${user("beto").id}`);
      await shot(page, "7h-letra-200-perfil-ajeno", width);
      await open(`/group/${creds().groups.bravos.id}`);
      await page.getByRole("button", { name: /^Ver (los \d+|la tabla)$/ }).click();
      await shot(page, "7i-letra-200-tabla", width);
    });
  }

  test("el tope de 12, solo después", async ({ page }) => {
    test.skip(!after, "La hoja con el tope no existe antes");
    const id = await betoActivity();
    for (const [i, key] of MORE.entries()) await elsewhere(INSERT, [`wf1-shot-more-${i}`, id, user("caro").id, key, stamp(20 + i)]);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 812 });
      await page.goto(`/workout/${id}`);
      await shot(page, "2e-reacciones-doce-detalle", width, page.getByRole("heading", { name: "Reacciones" }));
      await page.getByRole("button", { name: "Elegir una reacción" }).click();
      await shot(page, "2f-reacciones-tope", width);
    }
  });
});

test.describe("capturas como Lucas", () => {
  signInOnce("lucas");
  for (const width of WIDTHS) {
    test(`Lucas a ${width} px`, async ({ page }) => {
      const { bravos } = creds().groups;
      await page.setViewportSize({ width, height: 812 });
      await page.goto(`/group/${bravos.id}/season/${bravos.publishedSeasonId}`);
      await page.getByRole("button", { name: "Ir a la tabla" }).click();
      await shot(page, "3-podio", width, page.locator(".game-step[data-me]"));
      await page.goto(`/group/${bravos.id}`);
      await shot(page, "4a-fila-propia-modulo", width, page.locator("main .game-standing[data-me]:visible"));
      await page.getByRole("button", { name: /^Ver (los \d+|la tabla)$/ }).click();
      await shot(page, "4b-fila-propia-hoja", width);
    });
  }
});
