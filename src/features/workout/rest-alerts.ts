"use client";
/**
 * Avisos del fin del descanso (modo en vivo), pensados para el gym con el celular en el bolsillo:
 * - Con la app a la vista, en cualquier pantalla: suena y vibra.
 * - Sonido: se programa en el reloj del motor de audio al EMPEZAR el descanso, así suena a tiempo aunque
 *   el navegador frene los timers de JS (pestaña en segundo plano). En iPhone respeta el modo silencio.
 * - Notificación del sistema: si la app quedó abierta en segundo plano y hay permiso. La lanza la propia
 *   página, así que si el sistema la congela (teléfono bloqueado; en iPhone, siempre) no llega.
 * Todo con try/catch: sin soporte, el descanso funciona igual (la barra y la vibración en pantalla).
 */
import { isFrozen, type RestTimerState } from "./rest-timer";

const SOUND_KEY = "elbravo:rest-sound";
const NOTIFY_ASKED_KEY = "elbravo:rest-notify-asked";
export const REST_PREFIX = "rest-timer:";
/** Un descanso que terminó hace más de esto no se restaura al recargar (ya no sirve avisar). */
const RESTORE_GRACE_MS = 30_000;

/* ───────── descanso guardado (sobrevive a recargas y a que el celular cierre la pestaña) ───────── */

export const restTimerKey = (draftKey: string) => `${REST_PREFIX}${draftKey}`;

export function readRestTimer(key: string, nowMs: number): RestTimerState | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const t = JSON.parse(raw) as RestTimerState;
    if (typeof t?.id !== "number" || typeof t.startMs !== "number" || typeof t.totalS !== "number") return null;
    // Frenado por la pausa: no vence. Sigue cuando se reanuda.
    if (typeof t.frozenLeftS === "number") return t;
    return t.startMs + t.totalS * 1000 + RESTORE_GRACE_MS < nowMs ? null : t;
  } catch {
    return null;
  }
}

export function writeRestTimer(key: string, timer: RestTimerState | null) {
  try {
    if (timer) window.localStorage.setItem(key, JSON.stringify(timer));
    else window.localStorage.removeItem(key);
  } catch {
    // sin storage: el descanso no sobrevive a una recarga
  }
}

/* ───────── sonido ───────── */

export function isRestSoundOn(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setRestSound(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // ídem
  }
}

let audio: AudioContext | null = null;

/** Crea o despierta el contexto de audio. Hay que llamarlo dentro de un toque (los navegadores lo exigen). */
export function primeRestAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state !== "running") void audio.resume().catch(() => undefined);
  } catch {
    audio = null;
  }
}

/** `onTime`: el reloj del audio llegó a la hora. Si el sistema lo suspendió, quedó atrás y los pitidos sonarían tarde. */
type Beeps = { cancel(): void; onTime(): boolean };
const NO_BEEPS: Beeps = { cancel: () => undefined, onTime: () => false };

/** Tres pitidos dentro de `delayS` segundos. */
function scheduleBeeps(delayS: number): Beeps {
  const ctx = audio;
  if (!ctx) return NO_BEEPS;
  try {
    const t0 = ctx.currentTime + Math.max(0, delayS);
    const oscillators = [0, 0.22, 0.44].map((dt, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = i === 2 ? 1320 : 880;
      gain.gain.setValueAtTime(0.0001, t0 + dt);
      gain.gain.exponentialRampToValueAtTime(0.5, t0 + dt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.17);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + dt);
      osc.stop(t0 + dt + 0.2);
      return osc;
    });
    return {
      cancel: () =>
        oscillators.forEach((o) => {
          try {
            o.stop();
          } catch {
            // ya terminó
          }
        }),
      onTime: () => ctx.state === "running" && t0 - ctx.currentTime < 1,
    };
  } catch {
    return NO_BEEPS;
  }
}

/** Para cuando lo programado no sonó: después de recargar no había audio, o el sistema lo había suspendido. */
function beepNow() {
  // Sin ningún toque en la página, el navegador no deja sonar.
  if (navigator.userActivation?.hasBeenActive === false) return;
  primeRestAudio();
  const ctx = audio;
  if (!ctx) return;
  if (ctx.state === "running") return void scheduleBeeps(0);
  const askedMs = Date.now();
  // Si recién despierta con un toque de más tarde, ya no viene al caso.
  ctx.resume().then(
    () => {
      if (Date.now() - askedMs < 2000) scheduleBeeps(0);
    },
    () => undefined
  );
}

/* ───────── fin del descanso ───────── */

type Armed = { key: string; id: number; endMs: number; sound: boolean; href: string; timeout: ReturnType<typeof setTimeout>; beeps: Beeps };
let armed: Armed | null = null;
/** El último descanso del que ya se avisó: volver a la pantalla antes de que venza no avisa de nuevo. */
let announced: string | null = null;

function buzz() {
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // algunos navegadores lanzan si no hubo interacción
  }
}

function announce(rest: Armed) {
  clearTimeout(rest.timeout);
  armed = null;
  announced = `${rest.key}:${rest.id}`;
  const visible = document.visibilityState !== "hidden";
  if (visible) buzz();
  else void notifyRestEnd(rest.href);
  if (!rest.sound || rest.beeps.onTime()) return;
  rest.beeps.cancel();
  if (visible && Date.now() - rest.endMs <= RESTORE_GRACE_MS) beepNow();
}

/** Lo que estaba programado deja de valer. Si ya era la hora, primero avisa: el reloj de la pantalla puede ganarle al `setTimeout`. */
function release(rest: Armed) {
  if (Date.now() >= rest.endMs) return announce(rest);
  clearTimeout(rest.timeout);
  rest.beeps.cancel();
  armed = null;
}

/**
 * Programa el aviso del descanso guardado en `key`, o lo cancela (`null`, o frenado por la pausa). Vive fuera de React:
 * salir del entrenamiento a otra pantalla de la app no lo corta. Con el mismo descanso no hace nada.
 */
export function armRest(key: string, timer: RestTimerState | null, href: string) {
  if (!timer || isFrozen(timer)) {
    if (armed?.key === key) release(armed);
    return;
  }
  const endMs = timer.startMs + timer.totalS * 1000;
  const sound = isRestSoundOn();
  if (armed && armed.key === key && armed.id === timer.id && armed.endMs === endMs && armed.sound === sound) return;
  if (armed) release(armed);
  if (announced === `${key}:${timer.id}`) return;
  const leftMs = endMs - Date.now();
  if (leftMs <= 0) {
    // Se acortó hasta cero, o terminó con la app cerrada.
    announced = `${key}:${timer.id}`;
    buzz();
    return;
  }
  const rest: Armed = { key, id: timer.id, endMs, sound, href, beeps: sound ? scheduleBeeps(leftMs / 1000) : NO_BEEPS, timeout: setTimeout(() => announce(rest), leftMs) };
  armed = rest;
}

/** El entrenamiento se cerró: su descanso ya no avisa, ni siquiera si justo era la hora. */
export function dropRest(key?: string) {
  if (!armed || (key && armed.key !== key)) return;
  clearTimeout(armed.timeout);
  armed.beeps.cancel();
  armed = null;
}

/* ───────── notificación del sistema ───────── */

/** El sistema todavía no preguntó: tocar la campanita del descanso para prenderla es buen momento. */
export function restPermissionPending(): boolean {
  try {
    return "Notification" in window && Notification.permission === "default";
  } catch {
    return false;
  }
}

export function canAskRestNotifications(): boolean {
  try {
    return restPermissionPending() && window.localStorage.getItem(NOTIFY_ASKED_KEY) === null;
  } catch {
    return false;
  }
}

/** Pide permiso (una sola vez: si dice que no, no se vuelve a ofrecer). */
export async function askRestNotifications(): Promise<boolean> {
  try {
    window.localStorage.setItem(NOTIFY_ASKED_KEY, "1");
  } catch {
    // ídem
  }
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

export function dismissRestNotifications() {
  try {
    window.localStorage.setItem(NOTIFY_ASKED_KEY, "1");
  } catch {
    // ídem
  }
}

/** Solo si la app no está a la vista: con la app abierta ya avisan la barra, el sonido y la vibración. */
async function notifyRestEnd(href: string) {
  try {
    if (document.visibilityState !== "hidden" || !("Notification" in window) || Notification.permission !== "granted") return;
    const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
      body: "Terminó el descanso. Tocá para volver.",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: "rest-timer",
      renotify: true,
      vibrate: [200, 100, 200],
      // Si el entrenamiento ya está abierto alcanza con traerlo adelante: recargarlo no suma nada.
      data: { href, focusOnly: true },
    };
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification("¡A la próxima serie!", options);
    else new Notification("¡A la próxima serie!", options);
  } catch {
    // sin permiso / sin soporte
  }
}
