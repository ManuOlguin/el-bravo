import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = { configured: true };
vi.mock("@/src/server/media/storage", () => ({
  isStorageConfigured: () => state.configured,
  publicBaseUrl: () => "https://media.test",
  deleteObject: vi.fn(async () => {}),
  listKeys: vi.fn(async () => []),
}));

import { deleteObject, listKeys } from "@/src/server/media/storage";
import { activityFileKeys, deleteFiles, deleteFolders, photoFileKeys, reportFileKeys } from "./files";

const del = vi.mocked(deleteObject);

beforeEach(() => {
  state.configured = true;
  del.mockReset();
  del.mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("deleteFiles", () => {
  it("borra cada archivo una vez e ignora los vacíos", async () => {
    expect(await deleteFiles(["a", null, "b", "a", undefined])).toEqual([]);
    expect(del.mock.calls.map(([k]) => k)).toEqual(["a", "b"]);
  });

  it("reintenta: si el tercer intento sale, no queda nada pendiente", async () => {
    del.mockRejectedValueOnce(new Error("red")).mockRejectedValueOnce(new Error("red"));
    expect(await deleteFiles(["a"], { backoffMs: 0 })).toEqual([]);
    expect(del).toHaveBeenCalledTimes(3);
  });

  it("devuelve y registra lo que no pudo borrar, sin frenar el resto", async () => {
    del.mockImplementation(async (k: string) => {
      if (k === "mala") throw new Error("red");
    });
    expect(await deleteFiles(["mala", "buena"], { backoffMs: 0 })).toEqual(["mala"]);
    expect(del.mock.calls.filter(([k]) => k === "mala")).toHaveLength(3);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("no se pudo borrar"), "mala", expect.any(Error));
  });

  it("sin almacenamiento configurado, todo queda pendiente", async () => {
    state.configured = false;
    expect(await deleteFiles(["a"])).toEqual(["a"]);
    expect(del).not.toHaveBeenCalled();
  });
});

describe("deleteFolders", () => {
  const mine = [{ kind: "avatar", userId: "yo" }, { kind: "report", userId: "yo" }] as const;

  it("borra todo lo que haya en las carpetas", async () => {
    vi.mocked(listKeys).mockImplementation(async (prefix) => [`${prefix}suelta.webp`]);
    expect(await deleteFolders([...mine])).toBe(true);
    expect(del.mock.calls.map(([k]) => k)).toEqual(["avatars/yo/suelta.webp", "reports/yo/suelta.webp"]);
  });

  it("si no puede leer una carpeta o borrar algo, avisa que falta", async () => {
    vi.mocked(listKeys).mockRejectedValueOnce(new Error("red"));
    expect(await deleteFolders([...mine])).toBe(false);
    vi.mocked(listKeys).mockResolvedValue(["avatars/yo/f.webp"]);
    del.mockRejectedValue(new Error("red"));
    expect(await deleteFolders([mine[0]], { backoffMs: 0 })).toBe(false);
  });
});

describe("deleteFolders con un id que no es un id", () => {
  it.each(["", "a/b", ".."])("%j: avisa que falta, sin lanzar ni borrar", async (id) => {
    vi.mocked(listKeys).mockResolvedValue(["avatars/otra/f.webp"]);
    expect(await deleteFolders([{ kind: "avatar", userId: id }])).toBe(false);
    expect(await deleteFolders([{ kind: "group", groupId: id }])).toBe(false);
    expect(del).not.toHaveBeenCalled();
  });
});

describe("claves de los archivos", () => {
  it("entrenamiento: original y miniatura, también si solo está la URL", () => {
    const thumbUrl = "https://media.test/activities/x/f-thumb.webp";
    const keys = new Set(["activities/x/f.webp", "activities/x/f-thumb.webp"]);
    expect(new Set(activityFileKeys("x", { storageKey: "activities/x/f.webp", url: "https://otro.test/f", thumbUrl }))).toEqual(keys);
    expect(new Set(activityFileKeys("x", { storageKey: null, url: "https://media.test/activities/x/f.webp", thumbUrl: null }))).toEqual(keys);
  });

  it("entrenamiento: saltea y registra lo que está en la carpeta de otro", () => {
    const other = { storageKey: "activities/otro/f.webp", url: "https://media.test/activities/otro/f.webp", thumbUrl: "https://media.test/activities/otro/f-thumb.webp" };
    expect(activityFileKeys("x", other)).toEqual([]);
    expect(activityFileKeys("x", { ...other, storageKey: null })).toEqual([]);
    expect(activityFileKeys("x", { ...other, storageKey: "activities/x/f.webp" })).toEqual(["activities/x/f.webp", "activities/x/f-thumb.webp"]);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("fuera de su carpeta"), "activities/x/", "activities/otro/f.webp");
  });

  it("reporte: solo su captura", () => {
    expect(reportFileKeys("yo", "reports/yo/f.webp")).toEqual(["reports/yo/f.webp", "reports/yo/f-thumb.webp"]);
    for (const key of ["reports/otra/f.webp", "avatars/yo/f.webp"]) expect(reportFileKeys("yo", key)).toEqual([]);
    expect(reportFileKeys("yo", null)).toEqual([]);
  });

  it("perfil: nunca toca la foto de otra persona ni una de afuera, y las registra", () => {
    const mine = { kind: "avatar", userId: "yo" } as const;
    expect(photoFileKeys("https://media.test/avatars/yo/f.webp", mine)).toEqual(["avatars/yo/f.webp", "avatars/yo/f-thumb.webp"]);
    expect(photoFileKeys("https://media.test/avatars/otra/f.webp", mine)).toEqual([]);
    expect(photoFileKeys("https://afuera.test/f.webp", mine)).toEqual([]);
    expect(photoFileKeys(null, mine)).toEqual([]);
    for (const lost of ["avatars/otra/f.webp", "https://afuera.test/f.webp"]) {
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining("fuera de su carpeta"), "avatars/yo/", lost);
    }
  });
});
