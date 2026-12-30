"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BottomSlot, useHasBar } from "@/src/components/shell/BottomStack";
import { Icon, cn, toast } from "@/src/components/ui";
import { closeSheetThen, useArrow, useSheetLinks } from "@/src/lib/nav/back";
import { hidesLiveBanner } from "./banner-routes";
import { useDraftOwner } from "./draft-owner";
import { requestFinish, setLivePaused } from "./live-controls";
import { bannerText } from "./live-view";
import { useLiveView } from "./useLiveView";

const KEY = "key grid size-[min(2.75rem,48px)] shrink-0 place-items-center rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg";

/**
 * Aviso en toda la app mientras hay un entrenamiento en vivo abierto en este teléfono. Tocar el cuerpo lo abre; a la derecha,
 * pausa y terminar. Donde hay barra no dice el tiempo (lo dice el botón del medio); donde no hay, sí. Va en la pila de abajo,
 * arriba de lo que la pantalla guarda.
 */
export function LiveWorkoutBanner() {
  const pathname = usePathname();
  const router = useRouter();
  const owner = useDraftOwner();
  const view = useLiveView();
  const bar = useHasBar();
  // Está justo arriba de "Guardar": con cambios sin guardar, un toque de más pregunta en vez de salir.
  const guardedLink = useSheetLinks();

  // "Terminar": abre el entrenamiento con su hoja de terminar. Con cambios sin guardar en esta pantalla, primero pregunta.
  const finish = useArrow("/home", () => {
    if (!view) return;
    requestFinish(view.id, Date.now());
    closeSheetThen(() => router.push(view.href));
  });

  // Sin señal la pantalla del entrenamiento no carga, y en su lugar queda el cartel de error de toda la app.
  const offline = () => {
    if (navigator.onLine) return false;
    toast.error("No hay conexión. Tu entrenamiento sigue guardado en este teléfono.", { id: "live-offline" });
    return true;
  };

  // `view` es `null` en el servidor y al hidratar: acá ya hay dirección. A mitad de un cambio de pantalla las dos rutas no coinciden.
  if (!view || window.location.pathname !== pathname || hidesLiveBanner(pathname, window.location.search)) return null;

  const { title, line } = bannerText(view, false);
  const timed = bannerText(view, true).line;
  const stale = view.state === "stale";
  // En pausa el aviso se apaga a gris; si además parece olvidado, manda la pregunta y vuelve al verde.
  const grey = view.paused && !stale;
  const togglePause = () => {
    if (!setLivePaused(view.id, !view.paused, owner, Date.now())) toast.error("No pudimos cambiar la pausa. Abrí el entrenamiento y probá ahí.");
  };

  return (
    <BottomSlot slot="live">
      <div data-live-state={view.state} className={cn("flex min-h-15 flex-wrap items-center gap-2 rounded-[18px] py-2 pr-2 pl-4", grey ? "bg-surface-3" : "tone-green")}>
        <Link href={view.href} onClickCapture={(e) => (offline() ? e.preventDefault() : guardedLink(e))} className="flex min-h-11 min-w-[min(100%,7.5rem)] flex-1 items-center gap-x-3">
          {grey ? (
            <Icon name="pause" size={16} className="shrink-0 text-fg-muted" />
          ) : (
            <span aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0 rounded-full bg-primary", view.state === "work" && "motion-safe:animate-pulse")} />
          )}
          <span className="min-w-0 flex-1">
            <b className="line-clamp-3 text-ui-sm break-words">{title}</b>
            <span className={cn("block text-ui-xs", grey ? "text-fg-muted" : "text-on-tone")}>
              {/* En computadora la barra de abajo no se ve: ahí el tiempo lo dice el aviso. */}
              {bar ? (
                <>
                  <span className="sm:hidden">{line}</span>
                  <span className="hidden sm:inline">{timed}</span>
                </>
              ) : (
                timed
              )}
            </span>
          </span>
        </Link>
        <span className="ml-auto flex gap-2">
        {/* Un solo botón en lima: reanudar si está en pausa, terminar si parece olvidado. */}
        <button type="button" aria-label={view.paused ? "Reanudar el entrenamiento" : "Pausar el entrenamiento"} onClick={togglePause} className={cn(KEY, grey ? "key-primary" : "key-secondary")}>
          <Icon name={view.paused ? "play" : "pause"} size={20} />
        </button>
        <button type="button" aria-label="Terminar el entrenamiento" onClick={() => offline() || finish()} className={cn(KEY, stale ? "key-primary" : "key-secondary")}>
          <Icon name="stop" size={20} />
        </button>
        </span>
      </div>
    </BottomSlot>
  );
}
