import { expect, test, type Page } from "@playwright/test";
import { addDays, confirmDialog, creds, dayPoints, logQuickWorkout, loggedInPage, mondayOf, todayLocal } from "./fixtures/helpers";

const next = (page: Page) => page.getByRole("button", { name: "Siguiente", exact: true }).click();
const stepTitle = (page: Page, name: string) => expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
/** Puesto de alguien en el podio del grupo. */
const podiumItem = (page: Page, name: string) => page.getByRole("list", { name: "Podio" }).getByRole("listitem").filter({ hasText: name });

/** El atrás del teléfono. La espera deja que el guardián de salida reponga su entrada del historial. */
async function phoneBack(page: Page) {
  await page.waitForTimeout(300);
  await page.goBack();
}

async function groupOption(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "Opciones del grupo" }).click();
  await page.getByRole("dialog").getByText(name).click();
}

test("temporada: asistente, todos adentro, tabla en el grupo, editar, cerrar, publicar y resultados", async ({ browser }) => {
  test.setTimeout(150_000);
  const groupId = creds().groups.temporadas.id;
  const groupUrl = `/group/${groupId}`;
  const inGroup = new RegExp(`/group/${groupId}$`);
  const admin = await loggedInPage(browser, "sara");
  const member = await loggedInPage(browser, "nico");

  // La temporada arranca el lunes pasado: la semana pasada es completa y ya terminó.
  const start = addDays(mondayOf(todayLocal()), -7);
  const end = addDays(start, 27);

  // --- El admin crea la temporada en cinco pasos ---
  await admin.goto(groupUrl);
  await admin.getByRole("link", { name: "Crear temporada" }).click();
  await stepTitle(admin, "Nombre y fechas");
  await next(admin); // sin nombre no avanza
  await stepTitle(admin, "Nombre y fechas");
  await admin.getByLabel("Nombre").fill("Liga E2E");
  await admin.getByLabel("Empieza", { exact: true }).fill(start);
  await admin.getByLabel("Termina", { exact: true }).fill(end);
  await next(admin);
  await stepTitle(admin, "Objetivo y puntos");

  // Atrás vuelve un paso y no pierde lo cargado; en el primero, pregunta.
  await phoneBack(admin);
  await stepTitle(admin, "Nombre y fechas");
  await expect(admin.getByLabel("Nombre")).toHaveValue("Liga E2E");
  await phoneBack(admin);
  await expect(admin.getByText("¿Salís sin crearla?")).toBeVisible();
  await admin.getByRole("button", { name: "Seguir editando" }).click();
  await next(admin);
  await stepTitle(admin, "Objetivo y puntos");
  await next(admin);

  // Los minutos de fuerza valen el doble.
  await stepTitle(admin, "Qué actividades cuentan");
  await admin.getByText("Cambiar cuánto vale cada una").click();
  await admin.getByLabel("Peso de Fuerza").fill("2");
  await next(admin);

  await stepTitle(admin, "Premios");
  const mostDays = admin.getByRole("switch", { name: /El más constante/ });
  if (!(await mostDays.isChecked())) await mostDays.click();
  await admin.locator("#award-bonus-most_days").fill("10");
  // El reveal espera un solo premio con ganador.
  const streak = admin.getByRole("switch", { name: /racha/i }).first();
  if (await streak.isChecked()) await streak.click();
  await next(admin);

  await stepTitle(admin, "Reglas");
  await admin.getByRole("button", { name: "Crear temporada" }).click();
  await admin.waitForURL(inGroup);
  await expect(admin.getByRole("heading", { name: "Liga E2E" })).toBeVisible();

  // --- El miembro ya está adentro: estar en el grupo es estar en la temporada ---
  await member.goto(groupUrl);
  await expect(member.getByRole("heading", { name: "Liga E2E" })).toBeVisible();
  await expect(member.getByRole("button", { name: "Sumarme a la temporada" })).toHaveCount(0);

  // --- 3 entrenamientos de fuerza de 30 min la semana pasada (lun, mar, mié) ---
  for (const d of [0, 1, 2]) await logQuickWorkout(member, { category: "Fuerza", minutes: 30, date: addDays(start, d) });

  // 30 min × peso 2 = 60 min efectivos por día → 3 días + semana cumplida (+20).
  const expected = 3 * dayPoints(60) + 20;
  await member.goto(groupUrl);
  await member.getByRole("button", { name: "Ver los 2" }).click();
  await member.getByRole("dialog").getByRole("listitem").filter({ hasText: "Vos" }).getByRole("button").click();
  await expect(member.getByText(`1.º, con ${expected} puntos`)).toBeVisible();
  await admin.reload();
  await expect(podiumItem(admin, "Nico")).toContainText(String(expected));

  // --- Editar el objetivo (3 → 4 días) recalcula: la semana ya no se cumple ---
  await groupOption(admin, /^Editar la temporada/);
  await admin.waitForURL(/\/season\/[a-z0-9]+\/edit$/);
  const seasonId = new URL(admin.url()).pathname.split("/")[4];
  const seasonUrl = `${groupUrl}/season/${seasonId}`;

  // "Guardar y salir" que no llega a guardar (un error, o sin red) deja en la pantalla, y salir vuelve a preguntar.
  const ask = admin.getByRole("dialog", { name: "¿Guardás los cambios?" });
  await admin.getByLabel("Termina", { exact: true }).fill(addDays(start, -1));
  await phoneBack(admin);
  await ask.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(ask).toHaveCount(0);
  await expect(admin.getByLabel("Termina", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await phoneBack(admin);
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Seguir editando" }).click();
  await admin.getByLabel("Termina", { exact: true }).fill(addDays(end, 1));
  const editUrl = `**${new URL(admin.url()).pathname}`;
  await admin.route(editUrl, (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await phoneBack(admin);
  await ask.getByRole("button", { name: "Guardar y salir" }).click();
  await expect(admin.getByText("No pudimos guardar la temporada. Probá de nuevo.")).toBeVisible();
  await expect(admin.getByLabel("Termina", { exact: true })).toHaveValue(addDays(end, 1));
  await phoneBack(admin);
  await expect(ask).toBeVisible();
  await admin.unroute(editUrl);
  await ask.getByRole("button", { name: "Seguir editando" }).click();
  await admin.getByLabel("Termina", { exact: true }).fill(end);

  await admin.getByRole("button", { name: "Ir a Objetivo y puntos" }).click();
  await admin.getByLabel("Objetivo semanal").fill("4");
  await admin.getByRole("button", { name: "Guardar", exact: true }).click();
  await admin.waitForURL(inGroup);
  const recalculated = 3 * dayPoints(60);
  await expect(podiumItem(admin, "Nico")).toContainText(String(recalculated));

  // En juego, la ruta de la temporada lleva al grupo.
  await member.goto(seasonUrl);
  await member.waitForURL(inGroup);

  // --- Cerrar: el miembro espera, el admin entrega en la app ---
  await groupOption(admin, /^Cerrar la temporada ahora/);
  await confirmDialog(admin, "Cerrar temporada");
  await expect(admin.getByRole("heading", { name: "Terminó Liga E2E" })).toBeVisible();
  await member.goto(groupUrl);
  await expect(member.getByText("Los resultados todavía no se publicaron. Los publica Sara E2E.")).toBeVisible();
  await expect(member.getByRole("list", { name: "Podio" })).toHaveCount(0);
  await member.goto(seasonUrl); // sin publicar, la ruta lleva al grupo
  await member.waitForURL(inGroup);

  await admin.getByRole("button", { name: "Entregar en la app" }).click();
  await admin.getByRole("button", { name: "Publicar y entregar" }).click();
  await admin.waitForURL(/\/delivery$/);
  await admin.getByRole("button", { name: "Ir a la tabla" }).click();
  await expect(admin.getByRole("button", { name: "Reabrir la temporada" })).toBeVisible();

  // --- El miembro ve el premio, el podio y después todo ---
  await member.goto(seasonUrl);
  await member.waitForURL(/\/delivery$/);
  await member.getByRole("button", { name: "Ver los premios" }).click();
  await expect(member.getByText("Premio 1 de 1")).toBeVisible();
  await expect(member.getByText("El más constante")).toBeVisible();
  const final = recalculated + 10; // + premio "El más constante"
  const seeFinal = member.getByRole("button", { name: "Ver la tabla final" });
  while (!(await seeFinal.isVisible())) {
    await member.getByRole("button", { name: /^(Ver quién ganó|Seguir)$/ }).click();
    await member.waitForTimeout(300);
  }
  await expect(member.getByText(`${final} puntos`).first()).toBeVisible();
  await seeFinal.click();
  await expect(member.getByRole("heading", { name: "Premios" })).toBeVisible();
  await member.getByRole("button", { name: "Días", exact: true }).click();
  await expect(member.getByRole("listitem").filter({ hasText: "Vos" }).last()).toContainText("3");

  // El grupo muestra la publicada en el módulo.
  await member.goto(groupUrl);
  await expect(member.getByText(`Ganaste con ${final} puntos`)).toBeVisible();

  await admin.context().close();
  await member.context().close();
});
