const DISMISS_KEY = "elbravo:install-dismissed-at";
const SHOWN_KEY = "elbravo:install-shown";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

type Store = Pick<Storage, "getItem" | "setItem">;

/**
 * Cuándo la app puede ofrecer instalarse por su cuenta: una vez por sesión de navegación, y si la cerraste, recién a los
 * 30 días. Se pregunta cada vez que se la va a mostrar: Chrome repite su aviso en cada cambio de pantalla.
 */
export function createInstallOffer(device: Store, session: Store) {
  // Copia en memoria: si el navegador no deja guardar, igual no se insiste mientras la app sigue abierta.
  let done = false;
  const read = (store: Store, key: string) => {
    try {
      return store.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (store: Store, key: string, value: string) => {
    done = true;
    try {
      store.setItem(key, value);
    } catch {
      // queda la copia en memoria
    }
  };
  return {
    allowed: () => !done && read(session, SHOWN_KEY) === null && Date.now() - (Number(read(device, DISMISS_KEY)) || 0) >= SNOOZE_MS,
    shown: () => write(session, SHOWN_KEY, "1"),
    dismissed: () => write(device, DISMISS_KEY, String(Date.now())),
  };
}
