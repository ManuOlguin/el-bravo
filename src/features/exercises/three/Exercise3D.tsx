"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Chip, InlineNotice, Segmented, Spinner } from "@/src/components/ui";
import type { ExercisePlayer } from "@/src/vendor/exercise-player";
import type { ExerciseModel3D } from "../types";

type Sex = "male" | "female";
const SEX_KEY = "elbravo:3d-body";
const readSex = (): Sex => {
  try {
    return window.localStorage.getItem(SEX_KEY) === "female" ? "female" : "male";
  } catch {
    return "male";
  }
};

/** Modelo animado. Este archivo se importa recién al tocar "Ver en 3D": arrastra three.js. */
export default function Exercise3D({ model, name }: { model: ExerciseModel3D; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  const [sex, setSex] = useState<Sex>(readSex);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const controls = useRef({ playing, slow });

  useEffect(() => {
    controls.current = { playing, slow };
    const p = player.current;
    if (!p) return;
    p.speed = slow ? 0.35 : 1;
    if (playing) p.play();
    else p.pause();
  }, [playing, slow]);

  useEffect(() => {
    let cancelled = false;
    let created: ExercisePlayer | null = null;
    const target = canvas.current;
    (async () => {
      const { ExercisePlayer } = await import("@/src/vendor/exercise-player");
      if (cancelled || !target) return;
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--color-green").trim();
      created = new ExercisePlayer(target, { data: model.dataUrl, accent: accent || undefined });
      await created.load(model.clip, sex, model.shares);
      if (cancelled) return;
      player.current = created;
      created.speed = controls.current.slow ? 0.35 : 1;
      if (!controls.current.playing) created.pause();
      setStatus("ready");
    })().catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      player.current = null;
      if (!created) return;
      created.dispose();
      // `dispose` no libera el contexto WebGL y el navegador admite pocos: abrir y cerrar varias veces los agotaba.
      target?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [model, sex, attempt]);

  const pickSex = (s: Sex) => {
    if (s === sex) return;
    setStatus("loading");
    setSex(s);
    try {
      window.localStorage.setItem(SEX_KEY, s);
    } catch {
      // sin storage: no se recuerda
    }
  };

  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="relative h-80 overflow-hidden rounded-key bg-well">
        {/* key: un contexto WebGL descartado no se puede reusar en el mismo canvas */}
        <canvas key={`${sex}-${attempt}`} ref={canvas} className="h-full w-full touch-none" role="img" aria-label={`Animación 3D de ${name}`} />
        {status === "loading" && (
          <div className="absolute inset-0 grid place-items-center">
            <Spinner />
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 grid grid-cols-1 content-center p-4">
            <InlineNotice
              kind="danger"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setStatus("loading");
                    setAttempt((a) => a + 1);
                  }}
                >
                  Reintentar
                </Button>
              }
            >
              No pudimos mostrar el modelo 3D en este dispositivo.
            </InlineNotice>
          </div>
        )}
      </div>
      <p className="text-ui-xs text-fg-muted">Arrastrá para girar. En verde, los músculos que trabajan.</p>
      <div role="group" aria-label="Animación" className="flex flex-wrap gap-2">
        <Chip selected={!playing} onClick={() => setPlaying((v) => !v)}>
          Pausa
        </Chip>
        <Chip selected={slow} onClick={() => setSlow((v) => !v)}>
          Cámara lenta
        </Chip>
      </div>
      <Segmented<Sex>
        label="Cuerpo"
        value={sex}
        onChange={pickSex}
        options={[
          { id: "male", label: "Hombre" },
          { id: "female", label: "Mujer" },
        ]}
      />
    </div>
  );
}
