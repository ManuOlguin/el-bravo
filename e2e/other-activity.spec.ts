import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

signInOnce("ana");

/** Lo peor que puede escribir otra persona en "¿Qué hiciste?": 40 caracteres, sin un espacio y con HTML. */
const NAME = "<b>WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW</b>";

type Row = { id: string; activityCategoryId: string };
let rows: Row[] = [];

// Los entrenamientos de Beto pasan a ser "Otra" y después vuelven a lo que eran: los usan otros specs.
test.beforeAll(async () => {
  expect(NAME).toHaveLength(40);
  rows = (await elsewhere("SELECT id, activityCategoryId FROM Activity WHERE userId IN (?, ?)", [user("beto").id, user("caro").id])) as Row[];
  for (const r of rows) {
    await elsewhere("UPDATE Activity SET customCategoryName = ?, activityCategoryId = (SELECT id FROM ActivityCategory WHERE slug = 'other') WHERE id = ?", [NAME, r.id]);
  }
  await elsewhere(
    "INSERT INTO Notification (id, recipientId, type, actorId, activityId, data, dedupeKey, createdAt) VALUES ('e2e-otra', ?, 'friend_workout', ?, ?, ?, 'e2e-otra', NOW(3))",
    [user("ana").id, user("beto").id, rows[0].id, JSON.stringify({ categoryName: NAME, durationMinutes: 45 })]
  );
});
test.afterAll(async () => {
  await elsewhere("DELETE FROM Notification WHERE id = 'e2e-otra'", []);
  for (const r of rows) await elsewhere("UPDATE Activity SET customCategoryName = NULL, activityCategoryId = ? WHERE id = ?", [r.activityCategoryId, r.id]);
});

/** Se lee tal cual, como texto, y no se sale de la pantalla ni queda tapado a la mitad de una letra. */
async function expectSafe(page: Page) {
  await expect(page.getByText(NAME).first()).toBeVisible();
  const problems = await page.evaluate((name) => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) found.push(`la página mide ${document.documentElement.scrollWidth}`);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      if (!node.textContent!.includes(name) || el.closest("script, .sr-only")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = el.getBoundingClientRect();
      const ellipsis = getComputedStyle(el).textOverflow === "ellipsis";
      for (const r of range.getClientRects()) {
        if (!ellipsis && r.right > Math.min(box.right, window.innerWidth) + 1) found.push(`${el.tagName}.${el.className}: el texto llega a ${Math.round(r.right)} y su caja a ${Math.round(box.right)}`);
      }
    }
    return found;
  }, NAME);
  expect(problems).toEqual([]);
}

for (const width of [375, 320]) {
  test(`el nombre de "Otra" de otra persona se ve escapado y entra, a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const { bravos } = creds().groups;
    const screens = ["/home", "/notifications", `/u/${user("beto").id}`, `/group/${bravos.id}`, `/workout/${rows[0].id}`, `/group/${bravos.id}/season/${bravos.publishedSeasonId}`];
    for (const path of screens) {
      await test.step(path, async () => {
        await page.goto(path);
        // Los resultados empiezan por la entrega de premios.
        if (path.includes("/season/")) await page.getByRole("button", { name: "Ir a la tabla" }).click();
        await expectSafe(page);
      });
    }
  });
}
