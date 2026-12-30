"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { createNavHistory, type NavHistory } from "./history";
import { sheetLinkHref } from "./sheet-link";

let instance: NavHistory | null = null;
/** El historial de esta pestaña del navegador. Solo desde efectos y eventos: en el servidor no hay `window`. */
function nav(): NavHistory {
  instance ??= createNavHistory(window);
  return instance;
}

/** El router de Next, para los links de las hojas: `Modal` se dibuja también en tests, donde `useRouter` falla. */
let appRouter: ReturnType<typeof useRouter> | null = null;

/**
 * Empieza a marcar el historial. Lo llama `AppShell`, una vez, en todas las pantallas. `home` y `tabs`: las pantallas
 * de la barra; desde una de `tabs`, atrás va a `home`. Tienen que ser siempre los mismos objetos.
 */
export function useNavHistory(home: string, tabs: readonly string[]): void {
  const router = useRouter();
  useEffect(() => {
    appRouter = router;
    nav().setRoots({ home, tabs, open: (href) => router.replace(href) });
  }, [router, home, tabs]);
}

/** Vuelve por historial si la pantalla anterior es de la app; si no, hace `replace(parent)`. */
export function useBack(parent: string): () => void {
  const router = useRouter();
  return useCallback(() => {
    closeSheetThen(() => {
      if (nav().canGoBack()) router.back();
      else router.replace(parent);
    });
  }, [router, parent]);
}

/**
 * Para salir después de guardar, borrar o cancelar. Si `href` ya está entre las pantallas anteriores, vuelve hasta
 * ella; si no, reemplaza la actual. La pantalla a la que se llega se vuelve a pedir al servidor.
 */
export function useLeaveTo(): (href: string) => void {
  const router = useRouter();
  return useCallback(
    (href: string) => {
      closeSheetThen(() => {
        const replace = () => {
          router.replace(href);
          router.refresh();
        };
        // Un paso después: primero Next tiene que enterarse del cambio de pantalla. Si no se llegó, se reemplaza.
        const settled = (arrived: boolean) => setTimeout(arrived ? () => router.refresh() : replace, 0);
        if (!nav().returnTo(href, settled)) replace();
      });
    },
    [router]
  );
}

/**
 * Mientras `dirty`, la flecha y el atrás del teléfono llaman a `ask` en lugar de salir, y cerrar o recargar la
 * página pide confirmación del navegador. `ask` abre la hoja; si la persona confirma, se sale con `useLeaveTo` o `useBack`.
 * Con `unload: false`, cerrar o recargar no pide nada.
 */
export function useLeaveGuard(dirty: boolean, ask: () => void, opts?: { unload?: boolean }): void {
  const unload = opts?.unload ?? true;
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  useEffect(() => {
    if (!dirty) return;
    const release = nav().guard(() => latest.current(), unload);
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!nav().blocksUnload()) return;
      e.preventDefault();
      // Para los navegadores que todavía no miran `preventDefault`.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      release();
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, unload]);
}

/** Lo que hace la flecha de `PageHeader`: pregunta si hay cambios sin guardar; si no, `onBack` o la regla de volver. */
export function useArrow(parent: string, onBack?: () => void): () => void {
  const back = useBack(parent);
  return useCallback(() => {
    if (!nav().askToLeave()) (onBack ?? back)();
  }, [back, onBack]);
}

/** Cierra la hoja abierta y recién después navega, para que atrás no quede con un paso de más. */
export function closeSheetThen(go: () => void): void {
  nav().closeSheetThen(go);
}

/** Mientras `open`, la hoja tiene su entrada en el historial: atrás llama a `onClose`. Lo usan `Modal` y las capas propias a pantalla completa. */
export function useSheetHistory(open: boolean, onClose: () => void): void {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    return nav().openSheet(() => latest.current());
  }, [open]);
}

function onSheetLink(e: React.MouseEvent) {
  const href = sheetLinkHref(e.nativeEvent, window.location.origin);
  if (!href) return;
  // `closeSheetThen` es una salida decidida y saca también la pregunta: con cambios sin guardar, primero se pregunta.
  if (nav().askToLeave()) return e.preventDefault();
  const router = appRouter;
  if (!router) return;
  // `Link` no navega si el evento ya viene frenado; su `onClick` corre igual.
  e.preventDefault();
  closeSheetThen(() => router.push(href));
}

/** Para `onClickCapture` de una hoja: un link de adentro primero cierra la hoja y después navega. Con cambios sin guardar, pregunta. */
export function useSheetLinks(): (e: React.MouseEvent) => void {
  return onSheetLink;
}

const subscribeTab = (fn: () => void) => nav().subscribe(fn);
const readTab = () => instance?.tab() ?? null;
const serverTab = () => null;

/**
 * La pestaña anotada en la entrada actual del historial, y cómo cambiarla. `next` recibe la anotada en ese momento:
 * al hidratar, el valor de la izquierda todavía es `null` aunque el historial ya tenga una.
 */
export function useHistoryTab(): [string | null, (next: (noted: string | null) => string | null) => void] {
  const tab = useSyncExternalStore(subscribeTab, readTab, serverTab);
  const setTab = useCallback((next: (noted: string | null) => string | null) => {
    const t = next(nav().tab());
    if (t) nav().setTab(t);
  }, []);
  return [tab, setTab];
}
