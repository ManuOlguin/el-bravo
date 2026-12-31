"use client";
import Link from "next/link";
import { Fragment, useState } from "react";
import { coverClass, coverFor, RoutineCover } from "@/src/components/game";
import { Avatar, Button, Card, cn, IconButton, LinkButton, PageHeader, Pill } from "@/src/components/ui";
import type { Who } from "@/src/components/ui/who";
import { ExerciseNameButton, GROUP_LABEL } from "@/src/features/exercises";
import { useCopyRoutine } from "@/src/features/routines-share/useCopyRoutine";
import { restLabel } from "@/src/features/workout/format";
import { joinedToNext, supersetRestAt } from "@/src/features/workout/superset";
import { SupersetTag } from "@/src/features/workout/SupersetTag";
import type { NotesLog } from "@/src/features/workout/types";
import { closeSheetThen, useLeaveTo } from "@/src/lib/nav/back";
import { plural } from "@/src/lib/plural";
import type { RoutineView } from "@/src/schemas/routine";
import { sharedRest } from "./editor";
import { ExerciseMenu } from "./ExerciseMenu";
import { agoLabel } from "./list";
import { useLiveRoutine } from "./live-now";
import { RoutineMenu } from "./RoutineMenu";
import { RoutineSetRows } from "./RoutineSetRows";
import { RoutineShareSheet } from "./RoutineShareSheet";
import { StartGuard } from "./StartGuard";

type Props = {
  routine: RoutineView;
  owner: Who;
  shareUrl: string | null;
  /** Solo de una propia: las notas que dejaste en cada ejercicio. */
  notesLog?: NotesLog;
  lastUsedOn: string | null;
  today: string;
};

/** `/routines/[id]`: tu rutina, o la pública de otra persona para copiarla. */
export function RoutineDetailScreen({ routine, owner, shareUrl, notesLog, lastUsedOn, today }: Props) {
  const { id, name, isOwner, exercises, visibility } = routine;
  const live = useLiveRoutine();
  const leaveTo = useLeaveTo();
  const { pending: copying, copy } = useCopyRoutine();
  const [copyId, setCopyId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"menu" | "share" | null>(null);

  const action = live?.routineId === id ? "Seguir" : "Empezar";
  const ownerHref = `/u/${owner.id}`;
  const cover = { id, name, muscles: routine.muscles };
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const groups = [...new Set(exercises.map((e) => e.exercise.primaryGroupKey).filter((k) => k !== null))].map((k) => GROUP_LABEL[k] ?? k);

  return (
    <>
      <PageHeader title={name} parent={isOwner ? "/routines" : ownerHref} action={isOwner && visibility === "public" ? <Pill>Pública</Pill> : undefined} />
      <StartGuard live={live} keepCurrent>
        <section aria-label="La rutina" data-routine-name={name} className={cn("@container relative rounded-sheet px-4.5 pt-4.5 pb-4", coverClass[coverFor(cover).color])}>
          <div className="absolute top-2 right-2 rounded-2xl bg-scrim/35">
            <IconButton icon="more" label={`Opciones de ${name}`} aria-haspopup="dialog" onClick={() => setSheet("menu")} className="h-11 w-11" />
          </div>
          {/* El texto y el dibujo no se pisan: van uno al lado del otro y, sin lugar, el dibujo baja. */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-[min(9rem,100%)] flex-1">
              {/* Con la letra muy grande el dibujo baja y este renglón queda al lado del ⋯. */}
              <p className="font-title text-ui-lg @max-[12rem]:pr-12">{plural(exercises.length, "ejercicio", "ejercicios")}</p>
              {isOwner ? (
                <p className="mt-1 text-ui-sm font-semibold">{lastUsedOn ? `La hiciste ${agoLabel(lastUsedOn, today)}` : "Todavía no la hiciste"}</p>
              ) : (
                <div className="flex min-h-11 items-center gap-2 text-ui-sm font-semibold">
                  <Avatar who={owner} size="sm" />
                  <span className="min-w-0">
                    De{" "}
                    <Link href={ownerHref} className="inline-flex min-h-11 min-w-11 items-center underline underline-offset-4">
                      {owner.name}
                    </Link>
                  </span>
                </div>
              )}
              <p className="mt-1.5 text-ui-sm text-(--cover-soft)">
                <span className="block">{plural(sets, "serie", "series")}</span>
                {groups.length > 0 ? <span className="block">{groups.join(", ")}</span> : null}
              </p>
            </div>
            <div className="[&>span]:bg-none [&>span]:p-0!">
              <RoutineCover routine={cover} size={96} />
            </div>
          </div>
          {routine.notes ? <p className="mt-2.5 text-ui-sm break-words whitespace-pre-line">{routine.notes}</p> : null}
          {routine.copiedFromUserName ? <p className="mt-2.5 text-ui-sm text-(--cover-soft)">Basada en la rutina de {routine.copiedFromUserName}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {isOwner ? (
              <>
                <LinkButton size="lg" icon="play" href={`/routines/${id}/live`} aria-label={`${action} ${name}`} className="max-w-full flex-1 px-[min(1.25rem,5.5vw)]">
                  {action}
                </LinkButton>
                <LinkButton size="lg" variant="secondary" href={`/routines/${id}/edit`}>
                  Editar
                </LinkButton>
              </>
            ) : copyId ? (
              <LinkButton size="lg" icon="play" fullWidth href={`/routines/${copyId}/live`} aria-label={`Empezar ${name}`}>
                Empezar
              </LinkButton>
            ) : (
              <Button size="lg" fullWidth pending={copying} onClick={() => copy(id, "Copiaste la rutina a las tuyas", setCopyId)}>
                Copiar a mis rutinas
              </Button>
            )}
          </div>
        </section>

        <section aria-label="Ejercicios" className="mt-3 grid grid-cols-1 gap-3">
          <h2 className="sr-only">Ejercicios</h2>
          {exercises.map((e, i) => {
            const superset = supersetRestAt(exercises, i);
            const rest = superset ?? sharedRest(e);
            return (
              <Fragment key={e.id ?? i}>
                <Card>
                  <div className="flex items-center gap-2">
                    <h3 className="min-w-0 flex-1 font-title text-[min(1.125rem,7vw)] leading-tight">
                      <ExerciseNameButton exerciseId={e.exercise.id} name={e.exercise.name} />
                    </h3>
                    <ExerciseMenu exerciseId={e.exercise.id} name={e.exercise.name} notes={(isOwner && e.id && notesLog?.[e.id]) || []} />
                  </div>
                  {rest !== null && rest !== "varies" ? <p className="text-ui-sm text-on-tone">{restLabel(rest)}</p> : null}
                  {e.notes ? <p className="mt-1.5 text-ui-sm break-words whitespace-pre-line">{e.notes}</p> : null}
                  {/* En una superserie, el descanso de cada serie no se usa. */}
                  <RoutineSetRows exercise={superset === null ? e : { ...e, sets: e.sets.map((s) => ({ ...s, restSeconds: null })) }} canSeeHistory={isOwner} />
                </Card>
                {joinedToNext(exercises, i) ? <SupersetTag /> : null}
              </Fragment>
            );
          })}
        </section>
      </StartGuard>

      <RoutineMenu
        routine={{ id, name, visibility, shareUrl }}
        open={sheet === "menu"}
        onClose={() => setSheet((s) => (s === "menu" ? null : s))}
        edit={false}
        isOwner={isOwner}
        onShare={() => setSheet("share")}
        onDeleted={() => closeSheetThen(() => leaveTo("/routines"))}
      />
      <RoutineShareSheet
        routineId={id}
        name={name}
        visibility={visibility}
        isOwner={isOwner}
        routine={routine}
        shareUrl={shareUrl}
        open={sheet === "share"}
        onClose={() => setSheet((s) => (s === "share" ? null : s))}
      />
    </>
  );
}
