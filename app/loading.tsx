import { Skeleton } from "@/src/components/ui/Skeleton";

/** Un gris más que el de `Skeleton`: estos van sobre un módulo. */
const bone = "rounded-xl bg-surface-3";

/** La silueta de lo que viene: un título y tres módulos con filas. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="grid grid-cols-1 gap-3">
      <h1 className="sr-only">Cargando</h1>
      <Skeleton className={`${bone} h-9 w-2/3`} />
      {[3, 2, 2].map((rows, i) => (
        <div key={i} className="grid grid-cols-1 gap-3 rounded-card bg-surface-1 p-4">
          <Skeleton className={`${bone} h-5 w-1/2`} />
          {Array.from({ length: rows }, (_, k) => (
            <div key={k} className="flex items-center gap-3">
              <Skeleton className={`${bone} h-11 w-11 shrink-0`} />
              <Skeleton className={`${bone} h-4 flex-1`} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
