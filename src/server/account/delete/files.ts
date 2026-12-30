import "server-only";
import { keyFromPublicUrl, keyPrefix, thumbKeyFor, type KeyTarget } from "@/src/server/media/keys";
import { deleteObject, isStorageConfigured, listKeys, publicBaseUrl } from "@/src/server/media/storage";

const ATTEMPTS = 3;
const PARALLEL = 10;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tryDelete(key: string, backoffMs: number): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    try {
      await deleteObject(key); // idempotente: borrar algo que ya no está no falla
      return true;
    } catch (e) {
      if (attempt === ATTEMPTS) {
        console.error("[delete-account] no se pudo borrar el archivo", key, e);
        return false;
      }
      await wait(backoffMs * attempt);
    }
  }
}

/**
 * Borra archivos con tres intentos cada uno y devuelve los que quedaron. A diferencia de
 * `deleteActivityObjects`, no calla: quien llama decide qué hacer con lo que falló.
 */
export async function deleteFiles(keys: (string | null | undefined)[], opts: { backoffMs?: number } = {}): Promise<string[]> {
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  if (unique.length === 0) return [];
  if (!isStorageConfigured()) {
    console.error("[delete-account] sin almacenamiento configurado: quedan archivos", unique.length);
    return unique;
  }
  const failed: string[] = [];
  for (let i = 0; i < unique.length; i += PARALLEL) {
    const batch = unique.slice(i, i + PARALLEL);
    const done = await Promise.all(batch.map((k) => tryDelete(k, opts.backoffMs ?? 200)));
    batch.forEach((k, j) => {
      if (!done[j]) failed.push(k);
    });
  }
  return failed;
}

/** Solo las claves de la carpeta de ese destino. Las demás son de otro, o de un dato roto: no se borran y se registran. */
function onlyOwn(keys: (string | null)[], target: KeyTarget): string[] {
  const prefix = keyPrefix(target);
  return keys.filter((k): k is string => {
    if (!k) return false;
    if (k.startsWith(prefix)) return true;
    console.error("[delete-account] archivo fuera de su carpeta: queda sin borrar", prefix, k);
    return false;
  });
}

/** Original y miniatura de una foto de entrenamiento. */
export function activityFileKeys(activityId: string, m: { storageKey: string | null; url: string; thumbUrl: string | null }): string[] {
  const base = isStorageConfigured() ? publicBaseUrl() : null;
  const key = m.storageKey ?? (base ? keyFromPublicUrl(m.url, base) : null);
  const thumb = base ? keyFromPublicUrl(m.thumbUrl, base) : null;
  return [...new Set(onlyOwn([key, key ? thumbKeyFor(key) : null, thumb], { kind: "activity", activityId }))];
}

/** Original y miniatura de la captura de un reporte. */
export function reportFileKeys(userId: string, mediaKey: string | null): string[] {
  return mediaKey ? onlyOwn([mediaKey, thumbKeyFor(mediaKey)], { kind: "report", userId }) : [];
}

/**
 * Foto de perfil o de grupo. Solo si está en la carpeta de ESE destino: `photoUrl` puede apuntar afuera
 * o a la foto de otra persona (ver `confirmUpload` en `media/service.ts`). La que no se puede resolver se
 * registra: su fila se vacía y después no hay otra forma de encontrarla.
 */
export function photoFileKeys(photoUrl: string | null, target: KeyTarget): string[] {
  if (!photoUrl) return [];
  const key = isStorageConfigured() ? keyFromPublicUrl(photoUrl, publicBaseUrl()) : null;
  if (key?.startsWith(keyPrefix(target))) return [key, thumbKeyFor(key)];
  console.error("[delete-account] foto fuera de su carpeta: queda sin borrar", keyPrefix(target), key ?? photoUrl);
  return [];
}

/**
 * Vacía carpetas enteras: también lo que se subió y nunca quedó en una fila (una captura de reporte que no se
 * mandó, una foto de perfil anterior). `true` si no quedó nada.
 */
export async function deleteFolders(targets: KeyTarget[], opts: { backoffMs?: number } = {}): Promise<boolean> {
  try {
    const keys = (await Promise.all(targets.map((t) => listKeys(keyPrefix(t))))).flat();
    return (await deleteFiles(keys, opts)).length === 0;
  } catch (e) {
    console.error("[delete-account] no se pudo leer la carpeta", targets, e); // sin `keyPrefix`, que lanza si el id no es válido
    return false;
  }
}
