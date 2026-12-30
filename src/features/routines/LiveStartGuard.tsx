"use client";
import { useLiveRoutine } from "./live-now";
import { StartGuard } from "./StartGuard";

/** `StartGuard` con el entrenamiento en curso de este teléfono, para una pantalla que se arma en el servidor. */
export function LiveStartGuard({ children }: { children: React.ReactNode }) {
  return <StartGuard live={useLiveRoutine()}>{children}</StartGuard>;
}
