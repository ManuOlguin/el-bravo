import { LinkButton } from "@/src/components/ui";

export const LOG_WORKOUT_HREF = "/workout/new";

/** "Registrar uno que ya hice": la salida chica. Igual en Inicio y en la hoja "Entrenar", haya o no un entrenamiento en curso. */
export function RegisterQuietLink() {
  return (
    <LinkButton href={LOG_WORKOUT_HREF} variant="plain" fullWidth icon="history" className="min-h-11 text-fg-muted">
      Registrar uno que ya hice
    </LinkButton>
  );
}
