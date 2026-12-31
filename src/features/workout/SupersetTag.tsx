import { Icon, cn } from "@/src/components/ui";

/** Va montado sobre las dos tarjetas y no les tapa los toques: solo los recibe el botón. */
export const linkRow = "pointer-events-none relative z-10 grid place-items-center";
export const tagClass = "flex min-h-8 items-center gap-1.5 rounded-full bg-cream px-3 py-1 text-ui-xs font-bold text-on-primary ring-4 ring-bg";

/** Los dos ganchos que agarran la tarjeta de arriba y la de abajo. `short`: entre renglones plegados, para no tapar el nombre.
 * Con la letra agrandada se corren hacia el borde, para no pisar la etiqueta. */
export function SupersetHooks({ short }: { short?: boolean }) {
  return ["left-[min(36px,calc(50%-3.35rem-17px))]", "right-[min(36px,calc(50%-3.35rem-17px))]"].map((side) => (
    <span key={side} aria-hidden="true" className={cn("absolute top-1/2 w-[10px] -translate-y-1/2 rounded-full bg-cream", short ? "h-6" : "h-11", side)} />
  ));
}

/** El enganche entre dos ejercicios unidos, solo para ver. `inline`: los dos están en la misma tarjeta, y va en su propio renglón. */
export function SupersetTag({ inline }: { inline?: boolean }) {
  return (
    <div data-superset-link className={cn(linkRow, "min-h-11", inline ? "-mx-4 mt-3 -mb-1" : "-my-6")}>
      <SupersetHooks />
      <p className={cn(tagClass, inline && "ring-0")}>
        <Icon name="link" size={16} className="shrink-0" />
        Superserie
      </p>
    </div>
  );
}
