import type { ActivityInput } from "@/src/schemas/workout";

/**
 * El servidor contestó "ya lo tenía" (`replayed`): se guardó en un intento cuya respuesta se perdió, con lo que se mandó
 * esa vez. Hay que actualizarlo salvo que se haya mandado siempre lo mismo. Sin intentos anteriores (se cerró la app en
 * el medio) no hay con qué comparar: se actualiza.
 */
export function mustUpdate(replayed: boolean, earlier: ActivityInput[], input: ActivityInput): boolean {
  const same = JSON.stringify(input);
  return replayed && (earlier.length === 0 || earlier.some((e) => JSON.stringify(e) !== same));
}
