"use client";

import { useState } from "react";
import { Button, ListRow, Sheet, toast } from "@/src/components/ui";
import { formatDate } from "@/src/lib/time";
import { unregisterDeviceAction } from "@/src/server/actions/devices";
import type { PushDeviceView } from "@/src/server/notifications/push";

const PLATFORM: Record<PushDeviceView["platform"], string> = { web: "Navegador", android: "Android", ios: "iPhone" };
const nameOf = (d: PushDeviceView) => d.label || PLATFORM[d.platform];

/** Los aparatos que reciben notificaciones, y la hoja para quitar uno. Sin aparatos no se dibuja. */
export function DevicesRow({ devices, tz }: { devices: PushDeviceView[]; tz: string }) {
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const left = devices.filter((d) => !removed.includes(d.id));

  async function remove(d: PushDeviceView) {
    setRemoving(d.id);
    try {
      const r = await unregisterDeviceAction(d.id);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setRemoved((prev) => [...prev, d.id]);
      toast.success(`Quitaste ${nameOf(d)}`);
    } catch {
      toast.error("No pudimos conectarnos. Probá de nuevo.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <>
      {left.length ? (
        <ul className="mt-2 border-t border-surface-3 pt-2">
          <ListRow className="px-0" title="Aparatos con notificaciones" detail={left.length === 1 ? "1 aparato" : `${left.length} aparatos`} onClick={() => setOpen(true)} />
        </ul>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="Aparatos con notificaciones">
        {left.length ? (
          <>
            <p className="text-ui-sm text-fg-muted">Si quitás uno, deja de recibirlas.</p>
            <ul className="mt-3 grid gap-3">
              {left.map((d) => (
                <ListRow
                  key={d.id}
                  className="px-0"
                  title={nameOf(d)}
                  detail={`Desde el ${formatDate(new Date(d.createdAt), tz, "short")}`}
                  trailing={
                    <Button variant="secondary" size="sm" pending={removing === d.id} aria-label={`Quitar ${nameOf(d)}`} onClick={() => remove(d)}>
                      Quitar
                    </Button>
                  }
                />
              ))}
            </ul>
          </>
        ) : (
          <p className="text-ui-sm">No queda ninguno.</p>
        )}
      </Sheet>
    </>
  );
}
