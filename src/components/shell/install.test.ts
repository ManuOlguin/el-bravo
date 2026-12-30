import { describe, expect, it, vi } from "vitest";
import { createInstallStore } from "./install";

function installEvent(outcome: "accepted" | "dismissed") {
  return Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome }),
  });
}

describe("createInstallStore", () => {
  it("guarda el permiso del navegador, avisa y sirve para un solo intento", async () => {
    const win = new EventTarget();
    const store = createInstallStore();
    const fn = vi.fn();
    store.subscribe(fn);
    store.listen(win);
    expect(store.canPrompt()).toBe(false);

    const e = installEvent("accepted");
    win.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(store.canPrompt()).toBe(true);

    expect(await store.prompt()).toBe("accepted");
    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(store.canPrompt()).toBe(false);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("sin permiso no hace nada", async () => {
    expect(await createInstallStore().prompt()).toBeNull();
  });

  it("si la app se instaló desde el menú del navegador, deja de ofrecerla", () => {
    const win = new EventTarget();
    const store = createInstallStore();
    store.listen(win);
    win.dispatchEvent(installEvent("dismissed"));
    win.dispatchEvent(new Event("appinstalled"));
    expect(store.canPrompt()).toBe(false);
  });
});
