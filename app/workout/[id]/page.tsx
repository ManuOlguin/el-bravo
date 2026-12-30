import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar, Card, Icon, LinkButton, PageHeader } from "@/src/components/ui";
import { ReactionBar } from "@/src/features/social/ReactionBar";
import { DeleteWorkoutButton } from "@/src/features/workout/DeleteWorkoutButton";
import { JustSaved } from "@/src/features/workout/detail/JustSaved";
import { WorkoutExercises } from "@/src/features/workout/detail/WorkoutExercises";
import { WorkoutNumbers } from "@/src/features/workout/detail/WorkoutNumbers";
import { WorkoutPhotos } from "@/src/features/workout/detail/WorkoutPhotos";
import { WeekPoints, WorkoutPoints, WorkoutTotals } from "@/src/features/workout/detail/WorkoutPoints";
import { audienceText } from "@/src/features/workout/audience-text";
import { formatVolume, shortDate, whenText } from "@/src/features/workout/format";
import { WorkoutNoteRows } from "@/src/features/workout/notes/WorkoutNoteRows";
import { getAudience } from "@/src/features/workout/server/audience";
import { getWorkoutPoints, getWorkoutTotals } from "@/src/features/workout/server/points";
import { getWorkoutRoutineChanges } from "@/src/features/workout/server/routine-changes";
import { getWorkoutFor } from "@/src/features/workout/server/viewer";
import { hasProfile, personName, toWho } from "@/src/lib/person";
import { plural } from "@/src/lib/plural";
import { setVolumeKg } from "@/src/lib/sets";
import { formatDuration, localDateOf } from "@/src/lib/time";
import { categoryLabel } from "@/src/server/activities/category-label";
import { requirePageUser } from "@/src/server/auth/dal";
import { weekMetIds } from "@/src/server/social/feed";
import { getReactionSummaries } from "@/src/server/social/reactions";

export const metadata: Metadata = { title: "Entrenamiento" };

const HOUR_MS = 3_600_000;
const requestTime = () => Date.now();

/** La pantalla de un entrenamiento, propio o ajeno. Con `?just=1`, recién guardado, es también el resumen. */
export default async function WorkoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ just?: string; mixed?: string }> }) {
  const viewer = await requirePageUser();
  const [{ id }, { just, mixed }] = await Promise.all([params, searchParams]);
  const w = await getWorkoutFor(viewer.id, id);
  if (!w) notFound(); // sin permiso o no existe: lo mismo, para no decir cuál
  const own = w.userId === viewer.id;
  const now = requestTime();
  const justSaved = just === "1" && own && now - w.createdAt.getTime() < HOUR_MS;
  // El resumen es de un rato: después el mismo link abre el detalle común, con su barra.
  if (just !== undefined && !justSaved) redirect(`/workout/${w.id}`);

  // De uno ajeno se pide solo el total: el desglose y las pistas son del dueño, y ni siquiera viajan.
  const [points, totals, reactions, changes, audience, weekMet] = await Promise.all([
    own ? getWorkoutPoints(w.id, viewer.id) : [],
    own ? [] : getWorkoutTotals(w.id, viewer.id, new Date(now)),
    getReactionSummaries([w.id], viewer.id),
    justSaved && !mixed ? getWorkoutRoutineChanges(viewer.id, w.id) : null,
    own ? getAudience(viewer.id) : null,
    own ? weekMetIds([w]) : null,
  ]);

  const activity = categoryLabel(w);
  const name = w.routine?.name ?? activity;
  const duration = formatDuration(w.durationMinutes);
  const sets = w.exercises.flatMap((e) => e.sets);
  const volumeKg = sets.reduce((n, s) => n + setVolumeKg(s), 0);
  const facts = [
    ...(w.exercises.length > 0 ? [plural(w.exercises.length, "ejercicio", "ejercicios"), plural(sets.length, "serie", "series")] : [duration]),
    ...(volumeKg > 0 ? [formatVolume(volumeKg)] : []),
  ].join(" · ");
  // "Fuerza del 30 dic". Se ofrece al terminar y queda en el detalle, por si salió sin guardarla.
  const localDay = (d: Date) => localDateOf(d, w.user.timezone);
  const newRoutineName = own && w.canBecomeRoutine ? `${activity} del ${shortDate(localDay(w.startedAt), localDay(new Date(now)))}` : null;
  const profile = own ? "/profile" : hasProfile(w.user) ? `/u/${w.userId}` : undefined;
  const audienceLine = audience && audienceText(audience.names.map((n) => personName(n)), audience.total);
  // Con la letra muy grande, el texto baja debajo de la cara en vez de cortarse.
  const personRow = "flex flex-wrap items-center gap-3";
  const person = (
    <>
      <Avatar who={toWho(w.user, viewer.id)} size="md" />
      <span className="max-w-full min-w-min flex-1">
        <b className="block text-ui-md break-words">{personName(w.user)}</b>
        <span className="block text-ui-sm text-on-tone">{facts}</span>
      </span>
    </>
  );

  return (
    <div>
      <PageHeader
        title={own ? name : `${name} de ${personName(w.user)}`}
        detail={[...(w.routine ? [activity] : []), whenText(w.startedAt, w.user.timezone, new Date(now)), duration].join(" · ")}
        parent={justSaved ? "/home" : (profile ?? "/home")}
      />
      <div className="grid grid-cols-1 gap-2.5">
        {justSaved && (
          <JustSaved activityId={w.id} audience={audienceLine} photoCount={w.media.length} notes={{ title: name, publicNote: w.publicNote, privateNote: w.notes }} routine={changes} newRoutineName={newRoutineName} />
        )}
        {own && !justSaved && (
          <Card as="section" title="Tus notas" label="Tus notas" className="grid grid-cols-1 gap-2.5">
            <WorkoutNoteRows activityId={w.id} title={name} publicNote={w.publicNote} privateNote={w.notes} audience={audienceLine} />
          </Card>
        )}
        <WorkoutPhotos photos={w.media} />

        {own ? (
          <WorkoutNumbers exercises={w.exercises.length} sets={sets.length} volumeKg={volumeKg} duration={duration} weekMet={!!weekMet?.has(w.id) && !points.some((p) => p.week?.met)} />
        ) : (
          <Card tone="pink" className="py-3">
            {profile ? (
              <Link href={profile} className={personRow}>
                {person}
                <Icon name="chevron-right" size={20} className="shrink-0 text-pink" />
              </Link>
            ) : (
              <div className={personRow}>{person}</div>
            )}
            {w.publicNote ? <p className="mt-3 rounded-2xl bg-scrim/25 px-3.5 py-2.5 text-ui-sm break-words whitespace-pre-wrap">{w.publicNote}</p> : null}
          </Card>
        )}

        {own ? <WorkoutPoints points={points} /> : <WorkoutTotals totals={totals} />}
        {own && <WeekPoints points={points} />}
        <WorkoutExercises exercises={w.exercises} routine={w.routine} own={own} saveAs={newRoutineName && !justSaved ? { activityId: w.id, defaultName: newRoutineName } : null} />

        <Card as="section" title={<span className="text-[length:min(1em,10vw)]">Reacciones</span>}>
          <div className="mt-2.5">
            <ReactionBar activityId={w.id} initial={reactions.get(w.id) ?? []} viewer={{ id: viewer.id, name: viewer.name }} all />
          </div>
        </Card>

        {own && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            <LinkButton href={`/workout/${w.id}/edit`} variant="secondary" icon="pencil" className="flex-1">
              Editar
            </LinkButton>
            <DeleteWorkoutButton activityId={w.id} />
          </div>
        )}
      </div>
    </div>
  );
}
