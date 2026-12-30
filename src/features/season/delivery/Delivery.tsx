"use client";

import { useEffect, useRef, useState } from "react";
import { Face, hasFace } from "@/src/components/game/Face";
import { Figure } from "@/src/components/game";
import { podiumOrder } from "@/src/components/game/podium-order";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, Card, cn, IconButton, Medal, PageHeader, toast, whoName, type Who } from "@/src/components/ui";
import { Scallop } from "@/src/components/ui/Medal";
import { useReducedMotion } from "@/src/features/workout/celebration/motion";
import { Papers } from "@/src/features/workout/celebration/StepFrame";
import { useLeaveTo } from "@/src/lib/nav/back";
import { plural } from "@/src/lib/plural";
import { ordinal } from "../board";
import type { DeliveryAward, DeliveryData } from "./build";
import { markRevealed } from "./revealed";
import { nextStep, type DeliveryStep } from "./steps";

const REVEAL_MS = 1500;
const BIG = "font-title text-[length:min(2.125rem,10.5vw)] leading-[1.1] [overflow-wrap:anywhere]";
const RAYS = "bg-[repeating-conic-gradient(color-mix(in_srgb,var(--color-fg)_16%,transparent)_0_14deg,transparent_14deg_36deg)]";

/** La entrega de premios: apertura, cada premio (primero tapado), el podio de a uno y quién ganó. Se avanza tocando. */
export function Delivery({ data }: { data: DeliveryData }) {
  const { group, season, awards, podium } = data;
  const [step, setStep] = useState<DeliveryStep>({ kind: "opening" });
  const reduced = useReducedMotion();
  const leaveTo = useLeaveTo();
  const stage = useRef<HTMLButtonElement>(null);
  const ending = useRef<HTMLHeadingElement>(null);
  const results = `/group/${group.id}/season/${season.id}`;

  const covered = step.kind === "award" && !step.shown;
  const advance = () =>
    setStep((s) => {
      const next = nextStep(s, { awards: awards.length, podium: podium.length });
      return reduced && next.kind === "award" && !next.shown ? { ...next, shown: true } : next;
    });
  const finish = () => {
    markRevealed(season.id);
    leaveTo(results);
  };

  // El premio se ve primero; quién lo ganó, un rato después.
  useEffect(() => {
    if (!covered) return;
    const t = setTimeout(() => setStep((s) => (s.kind === "award" ? { ...s, shown: true } : s)), REVEAL_MS);
    return () => clearTimeout(t);
  }, [covered]);
  // El foco pasa al botón grande y, al final, al título: nunca se pierde.
  const touching = step.kind === "award" || step.kind === "podium";
  useEffect(() => {
    if (touching) stage.current?.focus({ preventScroll: true });
  }, [touching]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    if (step.kind !== "final") return;
    markRevealed(season.id);
    ending.current?.focus({ preventScroll: true });
  }, [step.kind, season.id]);

  return (
    <div className={cn("mx-auto flex max-w-screen-sm flex-col", step.kind === "opening" ? "min-h-[calc(100dvh-12rem)]" : "min-h-[calc(100dvh-9.5rem)]")}>
      <PageHeader title="La entrega" detail={`${season.name} · ${group.name}`} parent={results} />
      {step.kind === "opening" ? <Opening data={data} /> : null}
      {touching ? (
        <Card tone="blue" className="relative flex flex-1 flex-col items-center justify-center gap-4 text-center">
          {step.kind === "award" ? <Award key={step.index} award={awards[step.index]} index={step.index} total={awards.length} shown={step.shown} /> : <PodiumRising data={data} up={step.up} />}
          <p className={cn("text-ui-sm text-on-tone", covered && "invisible")}>tocá para seguir</p>
          <p aria-live="polite" className="sr-only">
            {said(step, data)}
          </p>
          {/* Encima de todo y aparte: el premio se lee como texto y no como el nombre de un botón. */}
          <button ref={stage} type="button" aria-label={covered ? "Ver quién ganó" : "Seguir"} onClick={advance} className="absolute inset-0 rounded-card focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-fg" />
        </Card>
      ) : null}
      {step.kind === "final" ? <Ending data={data} heading={ending} /> : null}

      <BottomSlot slot="save">
        {step.kind === "opening" ? (
          <Button size="lg" fullWidth onClick={advance}>
            {awards.length ? "Ver los premios" : podium.length ? "Ver el podio" : "Seguir"}
          </Button>
        ) : null}
        {step.kind === "final" ? (
          <div className="flex gap-2.5">
            {data.me ? <IconButton label="Compartir" icon="share" variant="secondary" className="size-14 shrink-0" onClick={() => void share(data.me!.share)} /> : null}
            <Button size="lg" className="min-w-0 flex-1" onClick={finish}>
              Ver la tabla final
            </Button>
          </div>
        ) : (
          <Button variant="plain" fullWidth className={step.kind === "opening" ? "mt-1" : undefined} onClick={finish}>
            Ir a la tabla
          </Button>
        )}
      </BottomSlot>
    </div>
  );
}

/** Lo que dice el lector de pantalla al destaparse cada cosa. */
function said(step: DeliveryStep, { awards, podium }: DeliveryData): string {
  if (step.kind === "award" && step.shown) {
    const a = awards[step.index];
    return [a.names, a.value, a.reward].filter(Boolean).join(", ");
  }
  if (step.kind === "podium") {
    const e = podium[podium.length - step.up];
    return `${ordinal(e.rank)} ${whoName(e.who)}, ${plural(e.points, "punto", "puntos")}`;
  }
  return "";
}

async function share(text: string) {
  try {
    if (typeof navigator.share === "function") return await navigator.share({ text });
    await navigator.clipboard.writeText(text);
    toast.success("Copiado");
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("No pudimos compartirlo.");
  }
}

function Opening({ data: { season, group, facts } }: { data: DeliveryData }) {
  return (
    <>
      <Card tone="blue" className="relative flex min-h-64 flex-1 flex-col items-center justify-center overflow-hidden text-center">
        <span aria-hidden className={cn("absolute inset-0", RAYS)} />
        <span className="relative">
          <Figure pose="podium" size={176} />
        </span>
        <h2 className={cn("relative mt-1", BIG)}>{season.name}</h2>
        <p className="relative mt-1 text-ui-md font-semibold text-on-tone wrap-anywhere">{group.name}</p>
      </Card>
      {facts.length ? (
        <dl className="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
          {facts.map((f) => (
            <div key={f.label} className="tone-blue game-season-low flex flex-col-reverse rounded-card p-2.5 text-center">
              <dt className="text-ui-sm text-on-tone">{f.label}</dt>
              <dd className="font-number text-ui-xl">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );
}

const MAX_FACES = 3;

/** Las caras de quienes comparten un lugar, encimadas. De una cuenta eliminada no hay cara. */
function Faces({ people, size }: { people: Who[]; size: number }) {
  const faces = people.filter(hasFace);
  const shown = faces.slice(0, MAX_FACES);
  return (
    <span className="flex justify-center">
      {shown.map((w, i) => (
        <span key={w.id} className={i ? "-ml-3" : undefined}>
          <Face who={w} size={size * [1, 1, 0.56, 0.44][shown.length]} />
        </span>
      ))}
    </span>
  );
}

function Award({ award: a, index, total, shown }: { award: DeliveryAward; index: number; total: number; shown: boolean }) {
  // Lo tapado ya ocupa su lugar: al aparecer, nada salta.
  const reveal = shown ? "animate-rise-in motion-reduce:animate-none" : "invisible";
  return (
    <>
      <div className="w-full">
        <p className="text-ui-sm font-bold text-on-tone">
          Premio {index + 1} de {total}
        </p>
        <span aria-hidden className="mt-2 flex flex-wrap justify-center gap-[5px]">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={cn("h-2 w-5 max-w-full rounded-full", i <= index ? "bg-gold" : "bg-fg/20")} />
          ))}
        </span>
        <h2 className={cn("mt-3.5", BIG)}>{a.name}</h2>
        <p className="mt-1.5 text-ui-sm text-on-tone">{a.description}</p>
      </div>
      <span aria-hidden className="relative grid size-[176px] shrink-0 place-items-center text-on-medal [--medal-edge:var(--color-gold-edge)] [--medal-face:var(--color-gold)] [@media(max-height:700px)]:size-[128px]">
        <Scallop className="absolute inset-0 size-full" face={35} />
        {shown ? (
          <span className={cn("relative", reveal)}>{a.faces.some(hasFace) ? <Faces people={a.faces} size={88} /> : <span className="font-number text-[44px]">–</span>}</span>
        ) : (
          <span className="relative font-number text-[64px] leading-none">?</span>
        )}
      </span>
      <div aria-hidden={!shown || undefined} className={cn("flex w-full flex-col items-center gap-1", reveal)}>
        <p className={cn("font-title text-gold [overflow-wrap:anywhere]", a.faces.length > 3 ? "text-ui-lg" : "text-[length:min(2.125rem,10.5vw)] leading-[1.1]")}>{a.names}</p>
        {a.value ? <p className="text-ui-sm font-semibold">{a.value}</p> : null}
        {a.reward ? <p className={cn("mt-1.5", a.honor ? "text-ui-sm text-on-tone" : "rounded-2xl bg-gold px-4 py-2 font-number text-ui-md text-on-medal")}>{a.reward}</p> : null}
      </div>
    </>
  );
}

/** `Podium` sube solo; acá sube de a uno, al tocar, y el lugar de quien falta ya se ve. */
function PodiumRising({ data: { podium }, up }: { data: DeliveryData; up: number }) {
  return (
    <>
      <div>
        <h2 className={BIG}>El podio</h2>
        <p className={cn("mt-1.5 text-ui-md font-semibold", up !== podium.length - 1 && "invisible")}>Falta uno.</p>
      </div>
      <ol aria-label="Podio" className="flex w-full items-end gap-2">
        {podiumOrder(podium).map(({ entry: e, step }) => {
          const shown = step > podium.length - up;
          return (
            <li key={e.who.id} className="flex min-w-0 flex-1 flex-col items-center">
              <div aria-hidden={!shown || undefined} className="grid w-full grid-cols-1 justify-items-center [&>*]:[grid-area:1/1]">
                {shown ? null : <span className="self-center font-number text-ui-xl text-on-tone">?</span>}
                <span className={cn("flex w-full min-w-0 flex-col items-center", shown ? "animate-rise-in motion-reduce:animate-none" : "invisible")}>
                  <Face who={e.who} size={56} />
                  <b className="game-podium-name truncate" data-me={e.who.you || undefined}>
                    {whoName(e.who)}
                  </b>
                </span>
              </div>
              <span className="game-step mt-2" data-step={step} data-me={(shown && e.who.you) || undefined}>
                {shown ? <Medal rank={e.rank} size={44} /> : <Medal rank={0} size={44} />}
                <span className={cn("game-podium-points font-number", !shown && "invisible")}>{e.points}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Ending({ data: { season, winner, me }, heading }: { data: DeliveryData; heading: React.RefObject<HTMLHeadingElement | null> }) {
  return (
    <>
      <Card tone="blue" className="relative flex min-h-96 flex-1 flex-col items-center justify-center overflow-hidden text-center">
        <span aria-hidden className={cn("absolute inset-0", RAYS)} />
        {winner ? (
          <div className="relative grid w-full place-items-center py-6">
            <Papers />
            <span aria-hidden className="relative flex animate-pop-in flex-col items-center motion-reduce:animate-none">
              <Faces people={winner.faces} size={112} />
              <span className="relative -mt-6 flex">
                <Medal rank={1} size={64} />
              </span>
            </span>
          </div>
        ) : null}
        <h2 ref={heading} tabIndex={-1} className="relative font-title outline-none">
          {winner ? (
            <>
              <span className={cn("block text-gold", BIG)}>{winner.names}</span>
              <span className="mt-1 block text-ui-lg wrap-anywhere">{winner.line}</span>
            </>
          ) : (
            <span className={cn("block", BIG)}>Nadie sumó puntos</span>
          )}
        </h2>
        {winner ? <p className="relative mt-1.5 font-number text-ui-xl">{winner.points}</p> : null}
      </Card>
      {me ? (
        <Card as="section" tone="blue" label={`Tu ${season.name}`} className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Medal rank={me.rank} size={52} />
          <div className="min-w-[min(100%,9rem)] flex-1">
            <h3 className="font-title text-ui-md wrap-anywhere">Tu {season.name}</h3>
            {me.lines.map((l, i) => (
              <p key={l} className={i ? "text-ui-sm text-on-tone" : "text-ui-sm"}>
                {l}
              </p>
            ))}
          </div>
          <Face who={me.who} size={44} />
        </Card>
      ) : null}
    </>
  );
}
