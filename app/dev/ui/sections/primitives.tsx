"use client";
// Secciones de las primitivas nuevas en el catálogo /dev/ui: listas, menús, mensajes en línea, campos y lo que borra.
import { useState } from "react";
import {
  ActionMenu,
  Avatar,
  Button,
  Card,
  ConfirmDanger,
  DateInput,
  DurationInput,
  EmptyState,
  Field,
  Input,
  InlineNotice,
  ListRow,
  Medal,
  NumberInput,
  Pill,
  SearchInput,
  Section,
  Segmented,
  Sheet,
  SheetOption,
  toast,
  type EmptyPose,
  type Tone,
  type Who,
} from "@/src/components/ui";

const people: Who[] = [
  { id: "fede", name: "Fede Ruiz", initials: "FR", you: true },
  { id: "nacho", name: "Nacho Gil", initials: "NG" },
  { id: "flor", name: "Flor Díaz", initials: "FD" },
  { id: "juli", name: "Juli Sosa", initials: "JS" },
];

const empties: { tone: Tone; pose: EmptyPose; title: string }[] = [
  { tone: "pink", pose: "wave", title: "Todavía no seguís a nadie" },
  { tone: "blue", pose: "podium", title: "No hay temporada en juego" },
  { tone: "green", pose: "lift", title: "Todavía no tenés rutinas" },
  { tone: "gray", pose: "search", title: "No encontramos nada" },
  { tone: "blue", pose: "clock", title: "Arranca en 3 días" },
  { tone: "green", pose: "chart", title: "Todavía no hay nada" },
  { tone: "green", pose: "sit", title: "Nadie entrenó todavía" },
  { tone: "gray", pose: "fall", title: "Algo salió mal" },
  { tone: "green", pose: "jump", title: "Todavía no tenés ninguna." },
];

export function ListsSection() {
  return (
    <>
      <Section title="Listas">
        <Card className="p-1">
          <ul>
            {people.map((p) => (
              <ListRow key={p.id} leading={<Avatar who={p} />} title={p.you ? "Vos" : p.name} detail="2 de 3 días" href="/dev/ui" />
            ))}
            <ListRow title="Cerrar sesión" onClick={() => toast.info("Tocaste un renglón")} />
            <ListRow title="Versión" trailing={<span className="text-ui-sm text-fg-muted">2.0</span>} />
          </ul>
        </Card>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {[0, 1, 2, 3, 4, 12].map((rank) => (
            <Medal key={rank} rank={rank} />
          ))}
          <Medal rank={1} size={64} />
          <Medal rank={5} size={32} />
        </div>
      </Section>
      <Section title="Vacíos">
        <div className="grid grid-cols-1 gap-3">
          {empties.map((e) => (
            <EmptyState
              key={e.pose}
              {...e}
              description="Qué falta y qué hacer, en una línea."
              action={<Button variant="secondary">Empezar</Button>}
            />
          ))}
        </div>
      </Section>
      <Section title="Mensajes en línea">
        <div className="grid grid-cols-1 gap-2">
          <InlineNotice>Recuperamos lo que habías cargado.</InlineNotice>
          <InlineNotice kind="success">Copiaste el link.</InlineNotice>
          <InlineNotice
            kind="danger"
            action={
              <Button size="sm" variant="secondary">
                Reintentar
              </Button>
            }
          >
            No se guardó. Revisá tu conexión.
          </InlineNotice>
        </div>
      </Section>
    </>
  );
}

export function PickersSection() {
  const [mode, setMode] = useState<"all" | "chase" | "hidden">("all");
  const [query, setQuery] = useState("");
  const [minutes, setMinutes] = useState<number | null>(45);
  const [weight, setWeight] = useState<number | null>(82.5);
  const [date, setDate] = useState("2026-12-28");
  return (
    <Section title="Campos nuevos">
      <Card className="flex flex-col gap-4">
        <Segmented<"all" | "chase" | "hidden">
          label="Puntos"
          value={mode}
          onChange={setMode}
          options={[
            { id: "all", label: "Todos" },
            { id: "chase", label: "Al de arriba" },
            { id: "hidden", label: "Nadie" },
          ]}
        />
        <SearchInput label="Buscar ejercicio" placeholder="Buscar ejercicio" value={query} onChange={setQuery} />
        <Field label="¿Cuánto duró?" htmlFor="dev-duration">
          <DurationInput value={minutes} onChange={setMinutes} max={600} />
        </Field>
        <DateInput label="¿Qué día?" today="2026-12-28" yesterday="2026-12-27" value={date} onChange={setDate} />
        <Field label="Peso" htmlFor="dev-stepper">
          <NumberInput value={weight} onChange={setWeight} stepper="Peso" step={2.5} min={0} suffix="kg" />
        </Field>
      </Card>
      {(["green", "blue"] as const).map((tone) => (
        <Card key={tone} tone={tone} title="Con error" right={<Pill tone="danger">Vencida</Pill>} className="mt-3 flex flex-col gap-4">
          <Field label="Nombre" htmlFor={`dev-error-${tone}`} error="Falta el nombre">
            <Input defaultValue="" />
          </Field>
          <DateInput label="¿Qué día?" today="2026-12-28" yesterday="2026-12-27" value="2026-12-01" onChange={() => {}} error="Esa fecha es muy vieja" />
        </Card>
      ))}
    </Section>
  );
}

export function SheetsSection() {
  const [choice, setChoice] = useState("week");
  const [choosing, setChoosing] = useState(false);
  const [deleting, setDeleting] = useState<"plain" | "typed" | null>(null);
  return (
    <Section title="Hojas y lo que borra">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setChoosing(true)}>
          Elegir
        </Button>
        <Button variant="secondary" onClick={() => setDeleting("plain")}>
          Borrar
        </Button>
        <Button variant="secondary" onClick={() => setDeleting("typed")}>
          Borrar escribiendo
        </Button>
        <ActionMenu
          label="Opciones de Empuje A"
          title="Empuje A"
          items={[
            { id: "delete", label: "Borrar", icon: "trash", danger: true, onSelect: () => setDeleting("plain") },
            { id: "edit", label: "Editar", icon: "pencil", href: "/dev/ui" },
            { id: "share", label: "Compartir", detail: "Con un link", icon: "share", onSelect: () => toast.success("Copiaste el link") },
          ]}
        />
      </div>
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="¿Qué ver?">
        <div className="-mx-2 flex flex-col gap-1">
          {[
            ["week", "Esta semana", "Del lunes a hoy"],
            ["season", "La temporada", "Desde el 1 de diciembre"],
          ].map(([id, label, detail]) => (
            <SheetOption
              key={id}
              detail={detail}
              selected={choice === id}
              onClick={() => {
                setChoice(id);
                setChoosing(false);
              }}
            >
              {label}
            </SheetOption>
          ))}
        </div>
      </Sheet>
      <ConfirmDanger
        open={deleting !== null}
        title="¿Borrar la rutina?"
        description="Tus entrenamientos quedan. La rutina, no."
        confirmLabel="Borrar la rutina"
        safeLabel="No, dejarla"
        typeToConfirm={deleting === "typed" ? "BORRAR" : undefined}
        onConfirm={() => {
          setDeleting(null);
          toast.success("Borraste la rutina");
        }}
        onClose={() => setDeleting(null)}
      />
    </Section>
  );
}
