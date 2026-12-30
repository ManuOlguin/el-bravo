"use client";

import { useState } from "react";
import { Card, InlineNotice, Sheet, Switch, toast } from "@/src/components/ui";
import { updatePreferenceAction } from "@/src/server/actions/notifications";
import type { Channel, ChannelPrefs, PreferenceRow } from "@/src/server/notifications/preferences";
import type { PushDeviceView } from "@/src/server/notifications/push";
import { DevicesRow } from "./DevicesRow";
import { usePushSubscription } from "./EnablePushCard";
import { digestSaved, notificationFamilies, shownChannels } from "./families";
import { PhoneSwitch } from "./PhoneSwitch";

type Type = PreferenceRow["type"];
const OFFLINE = "No pudimos conectarnos. Probá de nuevo.";

/**
 * Qué te llega y por dónde: este teléfono, el resumen y un interruptor por tipo, agrupados en familias.
 * Tocar el nombre abre los canales. Guarda cada cambio al instante (optimista; si falla, vuelve atrás).
 */
export function PreferencesForm({
  initialRows,
  initialWeeklyDigest,
  emailEnabled,
  vapidPublicKey,
  devices,
  tz,
}: {
  initialRows: PreferenceRow[];
  initialWeeklyDigest: boolean;
  emailEnabled: boolean;
  vapidPublicKey: string | null;
  devices: PushDeviceView[];
  tz: string;
}) {
  const [rows, setRows] = useState(initialRows);
  const [digest, setDigest] = useState(initialWeeklyDigest);
  /** Las filas que se están guardando. Varias a la vez: cada una se bloquea sola. */
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<Type | null>(null);
  const [open, setOpen] = useState(false);
  const phone = usePushSubscription(vapidPublicKey);

  const one = rows.find((r) => r.type === chosen);
  const show = (type: Type) => {
    setChosen(type);
    setOpen(true);
  };

  async function save(type: Type | "weekly_digest", channel: Channel, value: boolean): Promise<ChannelPrefs | null> {
    setSaving((prev) => new Set(prev).add(type));
    try {
      const res = await updatePreferenceAction({ type, channel, value });
      if (res.ok) return res.data;
      toast.error(res.error);
      return null;
    } catch {
      toast.error(OFFLINE);
      return null;
    } finally {
      setSaving((prev) => new Set([...prev].filter((t) => t !== type)));
    }
  }

  async function change(type: Type, channel: Channel, value: boolean) {
    const put = (next: Partial<ChannelPrefs>) => setRows((prev) => prev.map((r) => (r.type === type ? { ...r, ...next } : r)));
    put({ [channel]: value });
    // Prender una que nació apagada prende también el teléfono: valen los canales que quedaron guardados.
    put((await save(type, channel, value)) ?? { [channel]: !value });
  }

  async function changeDigest(value: boolean) {
    setDigest(value);
    if (await save("weekly_digest", "email", value)) toast.success(digestSaved(value, emailEnabled));
    else setDigest(!value);
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <Card as="section" label="Dónde te avisamos">
        <PhoneSwitch state={phone.state} pending={phone.pending} onEnable={() => phone.enable()} onDisable={() => phone.disable()} />
        <DevicesRow devices={devices} tz={tz} />
      </Card>

      {emailEnabled ? null : <InlineNotice kind="info">El envío de mails todavía no está activo. Lo que elijas queda guardado.</InlineNotice>}

      <Card as="section" label="Resumen semanal">
        <Switch
          checked={digest}
          disabled={saving.has("weekly_digest")}
          onChange={changeDigest}
          label="Resumen de los lunes, por mail"
          description="Tus puestos, lo que entrenaste y las novedades"
        />
      </Card>

      <p className="mt-2 px-1 text-ui-sm text-fg-muted">Tocá una para elegir por dónde te llega.</p>

      {notificationFamilies(rows).map((f) => (
        <Card key={f.title} as="section" title={f.title}>
          <ul className="mt-1.5 divide-y divide-surface-3">
            {f.rows.map((r) => (
              <li key={r.type} className="flex items-center gap-2.5 py-1">
                <button type="button" aria-haspopup="dialog" onClick={() => show(r.type)} className="min-h-16 min-w-0 flex-1 rounded-key py-2 text-left active:bg-fg/10">
                  <b className="block text-ui-sm break-words">{r.label}</b>
                  <span className="block text-ui-xs text-on-tone">{r.description}</span>
                </button>
                <Switch
                  className="shrink-0 gap-x-0"
                  checked={r.inApp}
                  disabled={saving.has(r.type)}
                  onChange={(v) => {
                    void change(r.type, "inApp", v);
                    if (v) show(r.type);
                  }}
                  label={<span className="sr-only">{r.label}</span>}
                />
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Card as="section" title="La app">
        <div className="mt-1.5 py-2">
          <b className="block text-ui-sm">Ejercicios del catálogo</b>
          <span className="block text-ui-xs text-on-tone">Un ejercicio tuyo pasó al catálogo. Este llega siempre.</span>
        </div>
      </Card>

      <p className="px-1 text-ui-sm text-fg-muted">Se guarda solo.</p>

      <Sheet open={open && !!one} onClose={() => setOpen(false)} title="Por dónde te llega">
        {one ? (
          <>
            <p className="text-ui-sm">
              <b className="block">{one.label}</b>
              <span className="text-fg-muted">{one.description}</span>
            </p>
            <div className="mt-3 grid gap-2">
              <Switch
                checked={one.inApp}
                disabled={saving.has(one.type)}
                onChange={(v) => change(one.type, "inApp", v)}
                label="En la app"
                description={one.inApp ? "En la campana" : "Apagado: no llega por ningún lado"}
              />
              <Switch
                checked={shownChannels(one).push}
                disabled={!one.inApp || saving.has(one.type)}
                onChange={(v) => change(one.type, "push", v)}
                label="Al teléfono"
                description={phone.state === "on" || phone.state === "checking" ? undefined : "Este teléfono hoy no recibe notificaciones"}
              />
              <Switch
                checked={shownChannels(one).email}
                disabled={!one.inApp || saving.has(one.type)}
                onChange={(v) => change(one.type, "email", v)}
                label="Por mail"
                description={emailEnabled ? undefined : "Los mails todavía no están activos"}
              />
            </div>
          </>
        ) : null}
      </Sheet>
    </div>
  );
}
