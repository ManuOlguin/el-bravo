import { expect, test } from "@playwright/test";
import type { NotificationType } from "@prisma/client";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

/** Entrar a una notificación la deja leída: en la base, en el contador y en la lista al volver. */

signInOnce("ana");

type Kind = { season?: boolean; activity?: boolean; data?: object };
// `Record`: un tipo nuevo de notificación no compila hasta sumarlo acá.
const KINDS: Record<Exclude<NotificationType, "weekly_digest">, Kind> = {
  first_workout_of_week: {},
  weekly_goal_met: {},
  streak_milestone: { season: true, data: { n: 3 } },
  badge_level_up: { data: { badgeName: "Constancia", level: 1 } },
  rank_overtaken: { season: true },
  season_started: { season: true },
  season_results_published: { season: true },
  new_follower: {},
  member_joined: {},
  friend_workout: { activity: true },
  reaction_received: { activity: true, data: { emoji: "muscle" } },
  exercise_promoted: { data: { exerciseName: "Remo" } },
  season_rules_changed: { season: true },
  season_closed_early: { season: true },
  group_owner_changed: {},
  season_results_pending: { season: true },
  week_last_day: {},
  season_days_left: { season: true, data: { days: 2 } },
  rival_close: { season: true, data: { points: 5 } },
};
const CASES: { id: string; type: string; kind: Kind }[] = [
  ...Object.entries(KINDS).map(([type, kind]) => ({ id: `read-${type}`, type, kind })),
  { id: "read-invite", type: "member_joined", kind: { data: { kind: "invite", href: "/groups/join?token=abc" } } },
];

async function seed(cases: typeof CASES) {
  const ana = user("ana").id;
  await elsewhere("DELETE FROM Notification WHERE recipientId = ?", [ana]);
  const [activity] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? LIMIT 1", [ana])) as { id: string }[];
  const { id: groupId, seasonId } = creds().groups.bravos;
  for (const [i, { id, type, kind }] of cases.entries()) {
    await elsewhere(
      `INSERT INTO Notification (id, recipientId, type, actorId, groupId, seasonId, activityId, data, dedupeKey, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
      [id, ana, type, user("beto").id, groupId, kind.season ? seasonId : null, kind.activity ? activity.id : null, JSON.stringify(kind.data ?? {}), id, String(i + 1)] as string[]
    );
  }
}
const unreadIds = async () =>
  ((await elsewhere("SELECT id FROM Notification WHERE recipientId = ? AND readAt IS NULL", [user("ana").id])) as { id: string }[]).map((r) => r.id);

test("entrar a una notificación de cualquier tipo la deja leída, también al volver a la lista", async ({ page }) => {
  test.setTimeout(180_000);
  await seed(CASES);
  await page.goto("/home");
  await page.getByRole("link", { name: `Notificaciones, ${CASES.length} sin ver` }).click();
  const items = page.getByRole("main").getByRole("listitem");
  await expect(items).toHaveCount(CASES.length);

  for (const [i, { id }] of CASES.entries()) {
    await test.step(id, async () => {
      await expect(items.nth(i).getByText("Nuevo")).toHaveCount(1);
      await items.nth(i).getByRole("link").first().click();
      await page.waitForURL((u) => u.pathname !== "/notifications");
      await expect.poll(unreadIds).not.toContain(id);
      // Desde el inicio, "atrás" sale de la app: se vuelve por la campana.
      if (new URL(page.url()).pathname === "/home") await page.getByRole("link", { name: /^Notificaciones/ }).click();
      else await page.goBack();
      await expect(items).toHaveCount(CASES.length);
      await expect(items.nth(i).getByText("Nuevo")).toHaveCount(0);
      await expect(page.getByRole("main").getByText("Nuevo")).toHaveCount(CASES.length - i - 1);
    });
  }
  await page.goto("/home");
  await expect(page.getByRole("link", { name: "Notificaciones", exact: true })).toBeVisible();
});

test("el contador baja al entrar; las otras reacciones de ese entrenamiento también quedan leídas", async ({ page }) => {
  await seed([
    { id: "read-r1", type: "reaction_received", kind: KINDS.reaction_received },
    { id: "read-r2", type: "reaction_received", kind: KINDS.reaction_received },
    { id: "read-week", type: "week_last_day", kind: {} },
    { id: "read-follow", type: "new_follower", kind: {} },
  ]);
  await page.goto("/notifications");
  const news = page.getByRole("main").getByText("Nuevo");
  await expect(news).toHaveCount(4);
  await page.getByRole("link", { name: /reaccionó/ }).first().click();
  await page.waitForURL(/\/workout\//);
  await expect.poll(unreadIds).toHaveLength(2);
  await page.goBack();
  await expect(news).toHaveCount(2);
  await page.getByRole("link", { name: /último día/ }).click();
  await page.waitForURL("**/home");
  await expect(page.getByRole("link", { name: "Notificaciones, 1 sin ver" })).toBeVisible();
});

test("marcar todas, entrar a una y volver: siguen todas leídas", async ({ page }) => {
  await seed(CASES.slice(0, 3));
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expect(page.getByRole("main").getByText("Nuevo")).toHaveCount(0);
  await page.getByRole("main").getByRole("listitem").first().getByRole("link").click();
  await page.waitForURL(/\/group\//);
  await page.goBack();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("main").getByText("Nuevo")).toHaveCount(0);
});

test("si no se pudo marcar, al volver sigue como nueva", async ({ page }) => {
  await seed(CASES.slice(0, 1));
  await page.goto("/notifications");
  await page.waitForLoadState("networkidle");
  await page.route("**/*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await page.getByRole("main").getByRole("listitem").getByRole("link").click();
  await page.waitForURL(/\/group\//);
  await page.goBack();
  await expect(page.getByRole("main").getByText("Nuevo")).toHaveCount(1);
});
