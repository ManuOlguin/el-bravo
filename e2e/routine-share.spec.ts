import { expect, test } from "@playwright/test";
import { signInOnce } from "./fixtures/helpers";

signInOnce("sofi");

test("importar una rutina en texto: encuentra los conocidos, crea el nuevo al guardar", async ({ page }) => {
  // Nombre único: el test no depende de otras corridas ni de otros specs.
  const name = `Rutina de Juan ${Date.now()}`;
  // El ejercicio nuevo también se crea (como propio de sofi) al guardar: nombre único para que una
  // segunda corrida sin re-sembrar no lo encuentre. Sufijo aleatorio (no numérico correlativo) para
  // que no caiga dentro de la tolerancia de 1-2 letras del matching contra el de la corrida anterior.
  const newExercise = `Remo en máquina Hammer ${Math.random().toString(36).slice(2, 10)}`;

  await page.goto("/routines/import");
  await page.getByLabel("Pegá tu rutina").fill(`🏋️ ${name}
Press de banca — 4×8 @ 60 kg · desc 90s
Plancha — 3×45s
${newExercise} — 3×12`);
  await page.getByRole("button", { name: "Leer rutina" }).click();

  const list = page.getByRole("list", { name: "Ejercicios importados" });
  await expect(list.getByText("Encontrado", { exact: true })).toHaveCount(2);
  await expect(list.getByText("Nuevo", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("heading", { name: "Revisá la rutina importada" })).toBeVisible();
  await expect(page.getByText(/Nuevo: se crea al guardar/)).toBeVisible();
  await page.getByRole("button", { name: "Guardar rutina" }).click();

  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  const summary = page.getByRole("region", { name: "La rutina" });
  await expect(summary).toContainText("3 ejercicios");
  await expect(summary).toContainText("10 series");
});

test("la revisión avisa de líneas sin leer, deja cargar músculos y frena nombres que ya existen", async ({ page }) => {
  await page.goto("/routines/import");
  await page.getByLabel("Pegá tu rutina").fill(`Rutina de prueba
Press de banca — 4×8 @ 60 kg
Remo Hammer review — 3×12
Entreno 18:00`);
  await page.getByRole("button", { name: "Leer rutina" }).click();

  await expect(page.getByText("No pudimos leer esta línea")).toBeVisible();
  await expect(page.getByText("«Entreno 18:00»")).toBeVisible();

  const cont = page.getByRole("button", { name: "Continuar" });
  await page.getByRole("button", { name: /Músculos y equipo/ }).click();
  await page.getByLabel(/^Equipo de/).selectOption("machine");
  await page.getByLabel("Agregar músculo").selectOption({ index: 1 });
  await expect(page.getByText("Suma: 100%")).toBeVisible();
  await expect(cont).toBeEnabled();

  // Renombrar a un ejercicio que ya existe: se frena con un aviso.
  const name = page.getByLabel(/^Nombre del ejercicio nuevo/);
  await name.fill("Plancha");
  await expect(page.getByText(/Ya existe: cambiá el nombre/)).toBeVisible();
  await expect(cont).toBeDisabled();
  await name.fill("Remo Hammer review");
  await expect(cont).toBeEnabled();
});

test.describe("con la rutina de Ana", () => {
  signInOnce("ana");

  test("compartir una rutina muestra el texto El Bravo para copiar", async ({ page }) => {
    await page.goto("/routines");

    const card = page.getByRole("listitem").filter({ hasText: "Empuje E2E" });
    await card.getByRole("button", { name: "Opciones de Empuje E2E" }).click();
    await page.getByRole("dialog", { name: "Empuje E2E", exact: true }).getByRole("button", { name: "Compartir" }).click();

    const sheet = page.getByRole("dialog", { name: "Compartir Empuje E2E" });
    const text = sheet.locator("pre");
    await expect(text).toBeVisible();
    await expect(text).toContainText(/^🏋️ Empuje E2E/);
    await expect(text).toContainText("Press de Banca — ");
    await expect(text).toContainText("Sentadillas — ");
    await expect(sheet.getByRole("button", { name: "Copiar texto" })).toBeVisible();
  });
});

test("sin OPENAI_API_KEY, un texto libre no ofrece leer con IA", async ({ page }) => {
  await page.goto("/routines/import");
  await page.getByLabel("Pegá tu rutina").fill(`Día 1: hacé 4 series de banca pesada, después remo y terminá con abs.
Descansá bien entre series.`);
  await page.getByRole("button", { name: "Leer rutina" }).click();
  await expect(page.getByText(/No pudimos leer la rutina/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Leer con IA" })).toHaveCount(0);
  await expect(page.getByText(/enviamos el texto o los archivos y los nombres de tus ejercicios a OpenAI/)).toHaveCount(0);
});

test("adjuntar un .txt en formato El Bravo lo lee sin IA", async ({ page }) => {
  const name = `Rutina del archivo ${Date.now()}`;
  await page.goto("/routines/import");
  await page.locator('input[type="file"]').setInputFiles({
    name: "rutina.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(`🏋️ ${name}\nPress de banca — 4×8 @ 60 kg\nPlancha — 3×45s\n`),
  });
  await expect(page.getByLabel("Pegá tu rutina")).toHaveValue(new RegExp(name));
  await page.getByRole("button", { name: "Leer rutina" }).click();
  const list = page.getByRole("list", { name: "Ejercicios importados" });
  await expect(list.getByText("Encontrado", { exact: true })).toHaveCount(2);
});

test("sin OPENAI_API_KEY, adjuntar no ofrece fotos ni PDF (y una foto forzada se rechaza)", async ({ page }) => {
  await page.goto("/routines/import");
  const input = page.locator('input[type="file"]');
  expect(await input.getAttribute("accept")).not.toMatch(/image|pdf/);
  await expect(page.getByText(/Fotos \(hasta 4\)/)).toHaveCount(0);
  await expect(page.getByText(/con la rutina en formato El Bravo\./)).toBeVisible();
  await input.setInputFiles("e2e/fixtures/photo.jpg");
  await expect(page.getByText(/Sin IA solo podemos leer archivos de texto/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Archivos adjuntos" })).toHaveCount(0);
});

test("volver del editor a la revisión se llama por lo que hace", async ({ page }) => {
  await page.goto("/routines/import");
  await page.getByLabel("Pegá tu rutina").fill("Pecho\nPress de banca — 4×8 @ 60 kg");
  await page.getByRole("button", { name: "Leer rutina" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("link", { name: "Volver", exact: true }).or(page.getByRole("button", { name: "Volver", exact: true })).click();
  await page.getByRole("button", { name: "Volver sin guardar" }).click();
  await expect(page.getByRole("heading", { name: "Revisá los ejercicios" })).toBeVisible();
});
