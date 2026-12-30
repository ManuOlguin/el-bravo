import { expect, it, vi } from "vitest";
import { getFailedPhotos, setFailedPhotos, subscribeFailedPhotos } from "./failed-photos";

it("guarda las fotos por entrenamiento, avisa a la pantalla y se vacía al subirlas", () => {
  const listener = vi.fn();
  const stop = subscribeFailedPhotos(listener);
  const photo = new File(["x"], "a.jpg");
  setFailedPhotos("w1", [photo]);
  expect(getFailedPhotos("w1")).toEqual([photo]);
  // Misma referencia si no hay nada: `useSyncExternalStore` no entra en bucle.
  expect(getFailedPhotos("w2")).toBe(getFailedPhotos("w3"));
  setFailedPhotos("w1", []);
  expect(getFailedPhotos("w1")).toEqual([]);
  expect(listener).toHaveBeenCalledTimes(2);
  stop();
  setFailedPhotos("w1", [photo]);
  expect(listener).toHaveBeenCalledTimes(2);
});
