import { cn } from "@/src/components/ui";

/** La foto del grupo, o su inicial si no tiene. Decorativa: el nombre siempre está al lado. */
export function GroupPhoto({ name, url, size, className }: { name: string; url: string | null; size: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center overflow-hidden rounded-[16px] bg-pink-deep", className)}
      style={{ width: size, height: size }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- fotos de URLs externas (R2), sin optimizador
        <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        // En px: la letra del teléfono no agranda la caja.
        <b className="font-title" style={{ fontSize: Math.round(size * 0.38) }}>
          {[...name.trim()][0]?.toLocaleUpperCase("es-AR")}
        </b>
      )}
    </span>
  );
}
