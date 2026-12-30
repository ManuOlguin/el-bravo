import { NotificationType, Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { LOOSE_USER_IDS, NOTIFICATION_NAMES, USER_COLUMNS_CLEARED, USER_COLUMNS_KEPT, USER_RELATIONS } from "./registry";

const models = Prisma.dmmf.datamodel.models;
const sorted = (list: readonly string[]) => [...list].sort();

describe("el borrado de cuenta contempla todo el schema", () => {
  it("cada relación con User tiene decidido qué se hace", () => {
    const found = models.flatMap((m) => m.fields.filter((f) => f.type === "User").map((f) => `${m.name}.${f.name}`));
    expect(sorted(found)).toEqual(sorted(Object.keys(USER_RELATIONS)));
  });

  it("cada columna propia de User se vacía o se conserva a sabiendas", () => {
    const user = models.find((m) => m.name === "User")!;
    const columns = user.fields.filter((f) => f.kind !== "object").map((f) => f.name);
    expect(sorted(columns)).toEqual(sorted([...USER_COLUMNS_CLEARED, ...USER_COLUMNS_KEPT]));
  });

  it("cada tipo de notificación tiene decidido si guarda el nombre de otra persona", () => {
    expect(sorted(Object.keys(NOTIFICATION_NAMES))).toEqual(sorted(Object.values(NotificationType)));
  });

  it("no hay ids de personas sueltos sin contemplar", () => {
    // Nombres que usa el schema para guardar "quién" sin una relación: `createdBy`, `respondedBy`, `algoById`.
    const found = models.flatMap((m) =>
      m.fields.filter((f) => f.kind === "scalar" && f.type === "String" && /By(Id)?$/.test(f.name)).map((f) => `${m.name}.${f.name}`)
    );
    expect(sorted(found)).toEqual(sorted(LOOSE_USER_IDS));
  });
});
