// Doble del almacenamiento: guarda claves, registra lo que se borra y permite que falle una.
import { BASE } from "./fixtures";

export const stored = new Set<string>();
export const deletedKeys: string[] = [];
export const failing = new Set<string>();
/** Corre antes de cada borrado: para meter algo en el medio. */
export const hooks: { beforeDelete?: (key: string) => Promise<void> } = {};

export const storageMock = {
  isStorageConfigured: () => true,
  publicBaseUrl: () => BASE,
  listKeys: async (prefix: string) => [...stored].filter((k) => k.startsWith(prefix)),
  deleteObject: async (key: string) => {
    await hooks.beforeDelete?.(key);
    if (failing.has(key)) throw new Error("almacenamiento caído");
    stored.delete(key);
    deletedKeys.push(key);
  },
};

export function resetStorageMock() {
  stored.clear();
  deletedKeys.length = 0;
  failing.clear();
  hooks.beforeDelete = undefined;
}
