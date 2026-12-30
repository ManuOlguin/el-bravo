"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui";

/** Una foto opcional. Se sube recién al enviar. */
export function ReportPhoto({ file, onChange }: { file: File | null; onChange(file: File | null): void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);
  const pick = (next: File | null) => {
    setPreview(next ? URL.createObjectURL(next) : null);
    onChange(next);
  };
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Foto del problema"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          pick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
      {file && preview ? (
        <div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- es un archivo local, no pasa por el optimizador */}
          <img src={preview} alt="" className="size-18 shrink-0 rounded-key object-cover" />
          <b className="min-w-28 flex-1 text-ui-sm">1 foto</b>
          <Button variant="plain" size="sm" aria-label="Quitar la foto" onClick={() => pick(null)}>
            Quitar
          </Button>
        </div>
      ) : (
        <Button variant="secondary" icon="plus" fullWidth onClick={() => input.current?.click()}>
          Sumar una foto (opcional)
        </Button>
      )}
    </div>
  );
}
