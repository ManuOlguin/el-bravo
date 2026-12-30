"use client";
import { Button, Sheet } from "@/src/components/ui";
import { formatDuration, localTimeOf } from "@/src/lib/time";
import { forgottenText } from "../live-copy";
import type { LiveStatus } from "../live-session";

/** Un entrenamiento que quedó abierto: guardarlo con la hora de la última serie, elegir la hora o seguir. */
export function ForgottenWorkout({
  open,
  name,
  status,
  done,
  tz,
  onFinish,
  onPickTime,
  onResume,
}: {
  open: boolean;
  name: string | null;
  status: LiveStatus;
  done: number;
  tz: string;
  onFinish(): void;
  onPickTime(): void;
  onResume(): void;
}) {
  const at = (ms: number) => localTimeOf(new Date(ms), tz);
  const idle = formatDuration(Math.max(1, Math.round(status.idleMs / 60_000)));
  return (
    <Sheet open={open} onClose={onResume} title="¿Terminaste?">
      <p className="text-ui-sm text-fg-muted">
        {forgottenText(name)}{status.lastSetAtMs !== null && ` Tu última serie fue a las ${at(status.lastSetAtMs)}, hace ${idle}.`} Van{" "}
        {done === 1 ? "1 serie" : `${done} series`}.
      </p>
      <Button size="lg" fullWidth className="mt-5" onClick={onFinish}>
        Guardar terminado a las {at(status.suggestedEndMs)}
      </Button>
      <Button variant="secondary" fullWidth className="mt-3" onClick={onPickTime}>
        Elegir la hora
      </Button>
      <Button variant="plain" fullWidth className="mt-3" onClick={onResume}>
        Seguir entrenando
      </Button>
    </Sheet>
  );
}
