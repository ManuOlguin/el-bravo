"use client";
// Secciones "Color", "Letra", "Íconos" y "Marca" del catálogo /dev/ui.
import { Card, Icon, Section, iconNames, type Tone } from "@/src/components/ui";

const grays = [
  ["bg-well", "well"],
  ["bg-bg", "bg"],
  ["bg-surface-1", "surface-1"],
  ["bg-surface-2", "surface-2"],
  ["bg-surface-3", "surface-3"],
] as const;

const tones: { tone: Tone; name: string; what: string }[] = [
  { tone: "green", name: "Verde", what: "Entrenar: rutinas, registrar, un entrenamiento" },
  { tone: "orange", name: "Naranja", what: "Constancia: días, semana, semanas seguidas" },
  { tone: "blue", name: "Azul", what: "Competencia: temporada, puestos, premios" },
  { tone: "pink", name: "Rosa", what: "La gente: perfiles, seguir, miembros, invitar" },
  { tone: "gray", name: "Gris", what: "Herramientas: ajustes, administrar, notificaciones" },
];

const sizes = [
  ["text-ui-xs", "13"],
  ["text-ui-sm", "15"],
  ["text-ui-md", "18"],
  ["text-ui-lg", "24"],
  ["text-ui-xl", "34"],
] as const;

export function FoundationsSection() {
  return (
    <>
      <Section title="Color">
        <div className="grid grid-cols-5 gap-2 text-ui-xs">
          {grays.map(([bg, name]) => (
            <div key={name}>
              <div className={`h-14 rounded-2xl ring-1 ring-surface-3 ${bg}`} />
              <p className="mt-1 break-words">{name}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3">
          {tones.map((t) => (
            <Card key={t.tone} tone={t.tone} title={t.name} right={t.tone}>
              <p className="mt-1 text-ui-sm text-on-tone">{t.what}</p>
            </Card>
          ))}
        </div>
      </Section>
      <Section title="Letra">
        <Card>
          {sizes.map(([size, px]) => (
            <p key={px} className={`${size} flex flex-wrap items-baseline justify-between gap-x-3`}>
              <span className="min-w-0 font-title break-words">Entrenaste</span>
              <span className="font-number">{px}</span>
            </p>
          ))}
        </Card>
      </Section>
      <Section title="Íconos">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(4.5rem,100%),1fr))] gap-2">
          {iconNames.map((name) => (
            <li
              key={name}
              className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-surface-1 p-2 text-center text-ui-xs [--icon-ball:var(--color-primary)]"
            >
              <Icon
                name={name}
                size={name.startsWith("sport-") ? 36 : 24}
                className={name.startsWith("sport-") ? "text-green" : undefined}
              />
              <span className="max-w-full break-words text-fg-muted">{name}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Marca">
        <Card className="flex flex-wrap items-center gap-4">
          {["icon-192.png", "icon-maskable-512.png", "apple-touch-icon.png", "badge-96.png"].map((file) => (
            // eslint-disable-next-line @next/next/no-img-element -- son los archivos tal como los pide el sistema
            <img key={file} src={`/icons/${file}`} alt={file} width={64} height={64} />
          ))}
        </Card>
      </Section>
    </>
  );
}
