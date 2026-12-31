"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, Icon, toast } from "@/src/components/ui";
import { armRest, askRestNotifications, isRestSoundOn, primeRestAudio, readRestTimer, restPermissionPending, setRestSound, writeRestTimer } from "../rest-alerts";
import { adjustRest, formatClock, isFrozen, restLeft, type RestTimerState } from "../rest-timer";

const subscribeNothing = () => () => undefined;

/**
 * Estado del descanso. Con `persistKey` se guarda en localStorage (sobrevive a recargas y a que el
 * celular cierre la pestaña) y programa el aviso de fin (`armRest`). Cambiar o saltar el descanso cancela el
 * pendiente; salir de la pantalla, no.
 */
export function useRestTimer(persistKey?: string) {
  const [timer, setTimer] = useState<RestTimerState | null>(null);
  const restored = useRef(false);

  // Restaurar después de montar (localStorage no existe en el servidor y así no hay diferencias al hidratar).
  // `setTimeout` y no `requestAnimationFrame`: este último no corre con la pestaña en segundo plano. Nunca
  // pisa un descanso que el usuario ya haya empezado.
  useEffect(() => {
    if (!persistKey) return;
    const id = setTimeout(() => {
      restored.current = true;
      setTimer((cur) => cur ?? readRestTimer(persistKey, Date.now()));
    }, 0);
    return () => clearTimeout(id);
  }, [persistKey]);

  useEffect(() => {
    // Un descanso empezado se guarda siempre; el `null` inicial solo después de restaurar (si no, lo borraría).
    // Con el aviso es igual: el que ya estaba programado sigue.
    if (!persistKey || (!timer && !restored.current)) return;
    writeRestTimer(persistKey, timer);
    armRest(persistKey, timer, window.location.pathname);
  }, [timer, persistKey]);

  // Otra pestaña frenó, siguió o saltó este descanso. El evento no llega a la que escribió, y escribir lo mismo no lo dispara.
  useEffect(() => {
    if (!persistKey) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === persistKey) setTimer(readRestTimer(persistKey, Date.now()));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [persistKey]);

  return [timer, setTimer] as const;
}

/** Cuenta regresiva: los segundos que faltan. Al llegar a cero llama a `onEnd`, una vez por descanso. */
function useRestCountdown(timer: RestTimerState | null, onEnd: () => void): number {
  const [now, setNow] = useState(() => Date.now());
  const finished = useRef<number | null>(null);

  useEffect(() => {
    if (!timer) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [timer]);

  const left = timer ? restLeft(timer, now) : 0;

  useEffect(() => {
    if (!timer || isFrozen(timer) || left > 0 || finished.current === timer.id) return;
    finished.current = timer.id;
    onEnd();
  }, [left, timer, onEnd]);

  return left;
}

/** Cuánto queda a la vista "Descanso terminado". */
const ENDED_MS = 5000;

/** Hay un campo de texto enfocado: el teclado está abierto y no sobra alto. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && t.matches("input, textarea");
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = (e: FocusEvent) => setTyping(isField(e.relatedTarget));
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return typing;
}

/** Tocar abajo con el teclado abierto no tiene que cerrarlo: todo se correría antes del toque. */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/**
 * El descanso, al pie del entrenamiento en vivo: cuenta regresiva, −15, +15 y "Saltar"; tocar el reloj prende o apaga
 * el sonido. Al llegar a cero lo dice unos segundos. El sonido, la vibración y la notificación los programa `useRestTimer`.
 */
export function RestBar({
  timer,
  onChange,
  lastSet,
  upNext,
}: {
  timer: RestTimerState | null;
  onChange(next: RestTimerState | null): void;
  /** Cuántas series se hicieron, si ya están todas. */
  lastSet: number | null;
  /** Qué viene después de este descanso. Con el teclado abierto no entra. */
  upNext?: React.ReactNode;
}) {
  // Preferencia guardada (en el servidor: prendido) + lo que se toque en esta pantalla.
  const storedSound = useSyncExternalStore(subscribeNothing, isRestSoundOn, () => true);
  const [soundOverride, setSoundOverride] = useState<boolean | null>(null);
  const sound = soundOverride ?? storedSound;
  const typing = useTyping();
  const [ended, setEnded] = useState(false);
  const onEnd = useCallback(() => {
    setEnded(true);
    onChange(null);
  }, [onChange]);
  const left = useRestCountdown(timer, onEnd);

  useEffect(() => {
    if (!ended) return;
    const t = setTimeout(() => setEnded(false), ENDED_MS);
    return () => clearTimeout(t);
  }, [ended]);

  if (lastSet !== null) return <p className="text-center font-title text-ui-md">{lastSet === 1 ? "Hiciste la serie" : `Hiciste las ${lastSet} series`}</p>;

  if (!timer)
    return ended ? (
      <p role="status" className="flex min-h-[68px] items-center justify-center gap-2 rounded-[20px] bg-well px-3.5">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-on-primary">
          <Icon name="check" size={18} />
        </span>
        <b className="font-title text-ui-md">Descanso terminado</b>
      </p>
    ) : null;

  const move = (deltaS: number) => onChange({ ...timer, totalS: adjustRest(timer.totalS, deltaS) });
  const skip = () => onChange(null);

  if (typing)
    return (
      <div role="timer" aria-label="Descanso" className="flex min-h-11 flex-wrap items-center gap-1 rounded-key bg-well pr-1 pl-3.5">
        <p className="min-w-[4.5rem] flex-1 text-ui-sm leading-tight">
          Descanso <b className="font-number text-ui-md">{formatClock(left)}</b>
        </p>
        <Button variant="plain" size="sm" className="min-w-11 px-2.5" aria-label="Quince segundos menos" onMouseDown={keepFocus} onClick={() => move(-15)}>
          −15
        </Button>
        <Button variant="plain" size="sm" className="min-w-11 px-2.5" aria-label="Quince segundos más" onMouseDown={keepFocus} onClick={() => move(15)}>
          +15
        </Button>
        <Button variant="plain" size="sm" className="min-w-11 px-2.5" onMouseDown={keepFocus} onClick={skip}>
          Saltar
        </Button>
      </div>
    );

  const toggleSound = () => {
    if (!sound) {
      primeRestAudio();
      if (restPermissionPending()) void askRestNotifications();
    }
    setRestSound(!sound);
    setSoundOverride(!sound);
    // Reprograma (o cancela) los pitidos del descanso en curso.
    onChange({ ...timer });
    toast(sound ? "El descanso termina sin sonido." : "El descanso vuelve a sonar.");
  };
  const side = "relative min-h-[60px] w-[60px] shrink-0 text-ui-sm font-bold min-[360px]:w-[68px]";

  return (
    <>
      {upNext}
      {/* Con la letra grande, "Saltar" baja de renglón y el descanso queda a todo el ancho. */}
      <div className="flex flex-wrap items-stretch gap-1.5">
        <div role="timer" aria-label="Descanso" className="relative flex min-h-[68px] min-w-[min(100%,13rem)] flex-1 items-center overflow-hidden rounded-[20px] bg-well py-1">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-green/45 transition-[width] duration-1000 ease-linear"
            style={{ width: `${timer.totalS > 0 ? Math.min(100, (left / timer.totalS) * 100) : 0}%` }}
          />
          <button type="button" aria-label="Quince segundos menos" className={side} onClick={() => move(-15)}>
            −15
          </button>
          <button type="button" aria-label="Sonido al terminar el descanso" aria-pressed={sound} onClick={toggleSound} className="relative flex min-h-[60px] flex-1 flex-col items-center justify-center">
            <span className="flex items-center gap-1 text-ui-xs">
              Descanso
              <Icon name={sound ? "bell" : "bell-off"} size={18} />
            </span>
            <span className="font-number text-ui-xl whitespace-nowrap tabular-nums">{formatClock(left)}</span>
          </button>
          <button type="button" aria-label="Quince segundos más" className={side} onClick={() => move(15)}>
            +15
          </button>
        </div>
        <Button variant="plain" className="min-w-13 rounded-[20px] bg-well px-2 hover:bg-well active:bg-surface-3" onClick={skip}>
          Saltar
        </Button>
      </div>
    </>
  );
}
