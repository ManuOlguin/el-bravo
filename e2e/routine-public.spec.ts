import { expect, test } from "@playwright/test";
import { creds, loggedInPage, user } from "./fixtures/helpers";

test("rutina pública: la autora la publica, otro la ve en su perfil y la copia", async ({ browser }) => {
  const vale = user("vale");
  const routineId = creds().routines.valeBack;
  // Nombre único por corrida: la copia de Juli conserva el nombre, así que una segunda corrida sobre la
  // misma DB (E2E_SKIP_SEED=1) no confunde su copia con la de la corrida anterior.
  const name = `Espalda de Vale ${Date.now()}`;

  // Punto de partida fijo: la rutina de Vale queda PRIVADA y con el nombre único (también si una corrida
  // anterior la dejó pública).
  const author = await loggedInPage(browser, "vale");
  await author.goto(`/routines/${routineId}/edit`);
  await author.getByLabel("Nombre").fill(name);
  await author.getByRole("button", { name: "Privada", exact: true }).click();
  await author.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(author).toHaveURL(new RegExp(`/routines/${routineId}$`));
  await author.goto("/routines");
  await expect(author.getByRole("listitem").filter({ hasText: name })).toBeVisible();

  // Privada: no aparece en el perfil y su link da 404 (nunca 403).
  const juli = await loggedInPage(browser, "juli");
  await juli.goto(`/u/${vale.id}`);
  await expect(juli.getByRole("heading", { name: vale.name })).toBeVisible();
  await expect(juli.getByRole("region", { name: "Rutinas" })).toHaveCount(0);
  await juli.goto(`/routines/${routineId}`);
  await expect(juli.getByText("No encontramos esta rutina")).toBeVisible();

  // Vale la hace pública desde el editor.
  await author.goto("/routines");
  const card = author.getByRole("listitem").filter({ hasText: name });
  await card.getByRole("button", { name: `Opciones de ${name}` }).click();
  await author.getByRole("dialog", { name }).getByRole("link", { name: "Editar" }).click();
  await author.getByRole("button", { name: "Pública", exact: true }).click();
  await author.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(author).toHaveURL(new RegExp(`/routines/${routineId}$`));
  await author.goto("/routines");
  await expect(card).toContainText(/pública/i);
  await author.context().close();

  // Juli la ve en el perfil de Vale y la abre.
  await juli.goto(`/u/${vale.id}`);
  await juli.getByRole("region", { name: "Rutinas" }).getByRole("link", { name: new RegExp(name) }).click();
  await expect(juli).toHaveURL(new RegExp(`/routines/${routineId}$`));
  await expect(juli.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(juli.getByRole("link", { name: vale.name, exact: true })).toBeVisible();
  const privateExercise = juli.getByRole("heading", { name: "Remo Vale E2E", level: 3 });
  await expect(privateExercise).toBeVisible();

  // Es un ejercicio propio de Vale: para Juli no existe, y volver a pedirlo daría lo mismo.
  await privateExercise.getByRole("button").click();
  const info = juli.getByRole("dialog", { name: "Remo Vale E2E" });
  await expect(info.getByText("No encontramos ese ejercicio.")).toBeVisible();
  await expect(info.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  await juli.keyboard.press("Escape");
  await expect(info).toBeHidden();

  // Compartir abre el diálogo con el texto de la rutina (sin aserciones sobre el portapapeles).
  await juli.getByRole("button", { name: `Opciones de ${name}` }).click();
  await juli.getByRole("dialog", { name, exact: true }).getByRole("button", { name: "Compartir" }).click();
  const share = juli.getByRole("dialog", { name: `Compartir ${name}` });
  await expect(share).toContainText(name);
  await expect(share).toContainText("Remo Vale E2E");
  await juli.keyboard.press("Escape");
  await expect(share).toBeHidden();

  // El email de la autora no viaja ni en el HTML ni en el payload RSC. Control positivo: primero se
  // comprueba que la respuesta ES la página de la rutina (200 y con su nombre).
  for (const headers of [undefined, { RSC: "1" }]) {
    const res = await juli.request.get(`/routines/${routineId}`, headers ? { headers } : undefined);
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain(name);
    expect(body).not.toContain(vale.email);
  }

  // Copiar: se queda en la pantalla y ofrece ver la copia, privada y con la atribución.
  await juli.getByRole("button", { name: "Copiar a mis rutinas" }).click();
  await expect(juli.getByText("Copiaste la rutina a las tuyas")).toBeVisible();
  await expect(juli).toHaveURL(new RegExp(`/routines/${routineId}$`));
  await expect(juli.getByRole("button", { name: "Copiar a mis rutinas" })).toHaveCount(0);
  await juli.getByRole("button", { name: "Ver", exact: true }).click();
  await expect(juli.getByText("Basada en la rutina de Vale E2E")).toBeVisible();
  await expect(juli).not.toHaveURL(new RegExp(`/routines/${routineId}$`));
  const summary = juli.getByRole("region", { name: "La rutina" });
  await expect(summary).toContainText("2 ejercicios");
  await expect(summary).toContainText("5 series");
  await expect(juli.getByText("Pública", { exact: true })).toHaveCount(0);

  // El ejercicio propio de Vale se copió como de Juli: la copia se guarda sin "Alguno de los ejercicios ya no existe".
  await juli.getByRole("link", { name: "Editar", exact: true }).click();
  // Esperar al editor: mientras dura la transición sigue montada la lista (con las copias de otras corridas).
  await expect(juli.getByRole("heading", { name: "Editar rutina", level: 1 })).toBeVisible();
  await expect(juli.getByText("Basada en la rutina de Vale E2E")).toBeVisible();
  await expect(juli.getByRole("heading", { name: "Remo Vale E2E", level: 3 })).toBeVisible();
  await juli.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(juli).toHaveURL(/\/routines\/[a-z0-9]+$/);
  await juli.goto("/routines");
  await expect(juli.getByRole("listitem").filter({ hasText: name })).toHaveCount(1);
  await juli.context().close();
});
