import Link from "next/link";
import { Card, cn, EmptyState, Icon, LinkButton, Section } from "@/src/components/ui";
import { LOG_WORKOUT_HREF, RegisterButton } from "./QuickStart";

/** Sin entrenamientos. Va arriba de "Tus rutinas" (o de su versión vacía), que es la que trae el botón de registrar. */
export function FirstSteps({ groupName, hasRoutine }: { groupName: string | null; hasRoutine: boolean }) {
  const steps = [
    { title: "Unite o creá un grupo", detail: groupName ? `Ya estás en ${groupName}.` : "Competí por temporadas con tus amigos.", href: "/groups", done: groupName !== null },
    { title: "Registrá tu primer entrenamiento", detail: "Cualquier actividad suma.", href: LOG_WORKOUT_HREF, done: false },
    { title: "Creá una rutina", detail: "Para arrancar más rápido la próxima vez.", href: "/routines/new", done: hasRoutine },
  ];
  return (
    <Section title="Arrancá en 3 pasos">
      <Card>
        <ol className="grid grid-cols-1 gap-1">
          {steps.map((s, i) => (
            <li key={s.href}>
              <Link href={s.href} className="flex min-h-14 items-center gap-3">
                <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-ui-sm font-bold", s.done ? "bg-primary text-on-primary" : "ring-2 ring-fg-muted ring-inset")}>{s.done ? <Icon name="check" size={18} /> : i + 1}</span>
                <span className="min-w-0 flex-1 hyphens-auto [overflow-wrap:anywhere]">
                  <span className="block text-ui-sm font-semibold">{s.title}</span>
                  <span className="block text-ui-xs text-fg-muted">{s.detail}</span>
                  {s.done ? <span className="sr-only">Hecho</span> : null}
                </span>
                <Icon name="chevron-right" size={18} className="shrink-0 text-fg-muted" />
              </Link>
            </li>
          ))}
        </ol>
      </Card>
    </Section>
  );
}

/** Sin rutinas: cuenta nueva, o ya entrenó con ejercicios. El link de arriba es la entrada a Rutinas (importar está ahí). */
export function NoRoutines() {
  return (
    <Section
      title="Tus rutinas"
      action={
        <Link href="/routines" className="inline-flex min-h-11 items-center px-1 text-ui-sm font-semibold text-fg-muted">
          Ir a Rutinas
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-3">
        <EmptyState
          tone="green"
          pose="lift"
          title="Todavía no tenés ninguna."
          description="Armá la tuya o arrancá con la de alguien del grupo."
          action={
            <>
              <LinkButton href="/routines/new" variant="secondary" fullWidth>
                Crear una
              </LinkButton>
              <LinkButton href="/routines/people" variant="secondary" fullWidth>
                Copiar la de un amigo
              </LinkButton>
            </>
          }
        />
        <RegisterButton />
      </div>
    </Section>
  );
}
