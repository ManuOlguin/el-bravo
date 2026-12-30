/** Por qué falló el pedido de leer con IA. Lo pegado o adjuntado sigue en pantalla. */
export function readFailure(kind: "text" | "files", error: unknown, online: boolean): { reason: string; detail: string } {
  // `fetch` tira un `TypeError` si no hubo respuesta; si la función se cortó por tiempo, hay respuesta y el error es otro.
  if (!online || error instanceof TypeError) {
    return { reason: "No pudimos conectarnos.", detail: `${kind === "text" ? "Lo que pegaste sigue acá" : "Los archivos siguen acá"}. Revisá tu conexión y probá de nuevo.` };
  }
  return kind === "text"
    ? { reason: "La IA tardó demasiado.", detail: "Lo que pegaste sigue acá. Si tiene varios días, probá de a uno." }
    : { reason: "No pudimos leer los archivos.", detail: "Siguen acá. Probá de nuevo o con menos fotos." };
}
