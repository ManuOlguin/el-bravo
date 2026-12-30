/**
 * Fotos que no subieron al guardar, por entrenamiento. Viven en memoria hasta reintentar: un `File` no se puede guardar
 * en localStorage. Si se recarga la página se pierden, pero el entrenamiento ya está guardado.
 */
const failed = new Map<string, File[]>();
const listeners = new Set<() => void>();
const NONE: File[] = [];

export const getFailedPhotos = (activityId: string): File[] => failed.get(activityId) ?? NONE;

export function setFailedPhotos(activityId: string, files: File[]) {
  if (files.length > 0) failed.set(activityId, files);
  else failed.delete(activityId);
  listeners.forEach((l) => l());
}

export function subscribeFailedPhotos(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const failedPhotosText = (n: number) => (n === 1 ? "1 foto no subió." : `${n} fotos no subieron.`);
