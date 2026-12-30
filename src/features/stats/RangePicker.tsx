"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Segmented } from "@/src/components/ui";
import type { StatsRange } from "@/src/server/stats";
import { RANGE_LABEL } from "./range";

const OPTIONS = (["4w", "12w", "all"] as const).map((id) => ({ id, label: RANGE_LABEL[id] }));

/** El período de todo lo que está debajo. Va en la dirección: lo lee la página en el servidor. */
export function RangePicker({ value, path }: { value: StatsRange; path: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  return (
    <div aria-busy={pending || undefined}>
      <Segmented
        label="Período"
        // Los tres en un renglón también a 320.
        className="[&>button]:flex-1 [&>button]:px-2"
        options={OPTIONS}
        value={shown}
        onChange={(id) =>
          startTransition(() => {
            setShown(id);
            // El resto de la dirección queda: ahí están el día y el mes elegidos en el calendario.
            const params = new URLSearchParams(window.location.search);
            params.set("range", id);
            router.replace(`${path}?${params}`, { scroll: false });
          })
        }
      />
    </div>
  );
}
