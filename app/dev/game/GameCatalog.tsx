"use client";

import { useState, type ReactNode } from "react";
import {
  ActivityCard, AwardCard, COVER_COLORS, COVER_FIGURES, coverFor, Figure, HiddenChip, HiddenMedal, PersonRow, Podium, ReactionPills, ROW_FIT, RoutineCover, RoutinePoster,
  RoutineRow, RoutineTile, SeasonModule, StandingRow, SUGGESTED_REACTIONS, WeekDays, weekDaysView, weekMarks, WeekModule, WeekRing, WeekStrip, WeekStripLegend, WeekTicks,
  type ReactionCount, type StandingData,
} from "@/src/components/game";
import { Button, Card, Icon, IconButton, type Who } from "@/src/components/ui";
import { type ReactionEmoji } from "@/src/server/social/reaction-types";
import { DuelCases } from "./DuelCases";

const HERE = "/dev/game";
const person = (id: string, name: string, initials: string): Who => ({ id, name, initials });
const me: Who = { ...person("u1", "Fede", "FE"), you: true };
const flor = person("u2", "Flor", "FL");
const nacho = person("u3", "Nacho", "NA");
const maca = person("u4", "Maca", "MA");
const gone = person("u6", "Cuenta eliminada", "");
const long = person("u5", "Maximiliano Fernández Etcheverry", "MF");

const week = (...counts: number[]) => counts.map((count, i) => ({ date: `2026-12-${21 + i}`, count }));
const muscles = (...keys: string[]) => keys.map((groupKey) => ({ groupKey, weight: 1 }));
const routines = [
  { id: "r1", name: "Piernas y glúteos", muscles: muscles("legs") },
  { id: "r2", name: "Empuje", muscles: muscles("chest", "shoulders", "arms") },
  { id: "r3", name: "Lunes sin excusas", muscles: muscles("back", "arms") },
  { id: "r4", name: "Brazos", muscles: muscles("arms") },
  { id: "r5", name: "Abdominales", muscles: muscles("core") },
  { id: "r6", name: "Full body", muscles: muscles("legs", "chest", "back") },
  { id: "r7", name: "HIIT de 20 minutos" },
  { id: "r8", name: "Movilidad de cadera y hombros para los días de descanso" },
];
const row = (who: Who, over: Partial<StandingData> = {}): StandingData => ({ who, hasProfile: who !== gone, state: "active", rank: 1, points: 512, weekDays: 2, weeksMet: [true, false, true, false], totalDays: 18, ...over });
const marks = weekMarks({ weeksMet: [true, false, true, false], totalWeeks: 6 });
const hidden = { rank: null, points: null, totalDays: null };

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid grid-cols-1 gap-[12px]">
    <h2 className="font-title text-ui-lg">{title}</h2>
    {children}
  </section>
);

function Reactions({ start, own }: { start: ReactionCount[]; own?: boolean }) {
  const [reactions, setReactions] = useState(start);
  const [mine, setMine] = useState<ReactionEmoji[]>([]);
  const toggle = (emoji: ReactionEmoji) => {
    const on = mine.includes(emoji);
    const count = (reactions.find((r) => r.emoji === emoji)?.count ?? 0) + (on ? -1 : 1);
    // Sin cambiar de lugar, como en la app.
    setReactions(reactions.some((r) => r.emoji === emoji) ? reactions.map((r) => (r.emoji === emoji ? { emoji, count } : r)) : [...reactions, { emoji, count }]);
    setMine(on ? mine.filter((e) => e !== emoji) : [...mine, emoji]);
  };
  // Sin hoja: "+" suma una de muestra, para ver cómo crece la fila hasta "+N".
  const next = ["🙌", "🐐", "👑", "🧉", "🏆"].find((e) => !reactions.some((r) => r.emoji === e && r.count > 0)) ?? "🙌";
  return <ReactionPills reactions={reactions} mine={mine} suggested={own ? [] : SUGGESTED_REACTIONS} fit={ROW_FIT} onToggle={toggle} onPick={() => toggle(next)} onWho={() => undefined} />;
}

export function GameCatalog() {
  const [picked, setPicked] = useState("nadie");
  return (
    <div className="grid grid-cols-1 gap-[32px]">
      <h1 className="font-title text-ui-xl">Piezas del juego</h1>

      <Block title="Portadas">
        <ul className="grid grid-cols-4 gap-[8px]">
          {routines.map((r) => (
            <li key={r.id} className="min-w-0 text-ui-xs">
              <RoutineCover routine={r} />
              {coverFor(r).figure}
            </li>
          ))}
        </ul>
        <p className="text-ui-xs text-fg-muted">
          {COVER_COLORS.length} colores por {COVER_FIGURES.length} figuras.
        </p>
      </Block>

      <Block title="Afiche">
        <RoutinePoster routine={routines[0]} reason="Te toca, fue hace 9 días" facts={["5 ejercicios", "1 h 05"]} href={HERE} startHref={HERE} menu={<IconButton label="Opciones de Piernas y glúteos" icon="more" />} />
        <RoutinePoster routine={routines[1]} reason="En curso, 7 de 17 series" facts={["6 ejercicios"]} href={HERE} startHref={HERE} inProgress />
        <RoutinePoster routine={routines[7]} reason="Todavía no la hiciste" facts={["4 ejercicios", "pública"]} startHref={HERE} compact />
      </Block>

      <Block title="Fichas">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-[10px]">
          <RoutineTile routine={routines[2]} detail="Hace 6 días, 58 min" href={HERE} startHref={HERE} />
          <RoutineTile routine={routines[7]} detail="Todavía no la hiciste" href={HERE} startHref={HERE} state="never" />
          <RoutineTile routine={routines[4]} detail="Hoy, 24 min" href={HERE} startHref={HERE} state="done-today" />
          <RoutineTile routine={routines[5]} detail="En curso" href={HERE} startHref={HERE} state="in-progress" />
        </div>
      </Block>

      <Block title="Filas de rutina">
        <ul className="grid grid-cols-1 gap-[10px]">
          <RoutineRow routine={routines[0]} detail="Hace 9 días, 1 h 05" href={HERE} startHref={HERE} />
          <RoutineRow routine={routines[1]} detail="En curso, 7 de 17 series" href={HERE} startHref={HERE} state="in-progress" />
          <RoutineRow routine={routines[2]} detail="Hoy, 1 h 04" href={HERE} startHref={HERE} state="done-today" />
          <RoutineRow routine={routines[7]} detail="Copiada de Flor, todavía no la hiciste" href={HERE} startHref={HERE} state="never" />
          <RoutineRow routine={routines[3]} detail="4 ejercicios" href={HERE} />
          <RoutineRow routine={routines[5]} detail="Hoy, 52 min" href={HERE} state="done-today" right={<span className="text-ui-xs">Reaccionó Flor</span>} />
        </ul>
      </Block>

      <Block title="Semana">
        <WeekModule state="on-track" title="Falta un día, y es hoy" detail="2 de 3 días" days={weekDaysView(week(2, 0, 1, 0, 0, 0, 0), "2026-12-24")} streak={13} href={HERE} />
        <WeekModule state="met" title="Semana cumplida" detail="3 de 3 días" days={weekDaysView(week(1, 0, 1, 0, 0, 0, 1), "2026-12-27")} streak={14} />
        <WeekModule state="met" title="Semana cumplida" detail="3 de 3 días" days={weekDaysView(week(1, 1, 1, 0, 0, 0, 0), "2026-12-24")} streak={14} />
        <WeekModule state="empty" title="Semana nueva" detail="Con 3 días la cumplís" days={weekDaysView(week(0, 0, 0, 0, 0, 0, 0), "2026-12-21")} streak={0} />
        <WeekModule state="broken" title="Se cortó la racha" detail="Hoy arranca otra" days={weekDaysView(week(0, 0, 0, 0, 0, 0, 0), "2026-12-23")} streak={0} />
        <Card>
          <WeekDays days={weekDaysView(week(1, 0, 1, 0, 0, 0, 0), "2026-12-24")} />
          <WeekTicks days={2} of={3} />
          <WeekStrip weeks={marks} />
          <WeekStripLegend />
          <WeekRing who={nacho} days={2} of={3} />
          <WeekRing who={flor} days={3} of={3} />
        </Card>
      </Block>

      <Block title="Temporada">
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={{ rank: 3, points: 380 }} weeklyGoal={3} href={HERE} phrase={<>Estás a <b>110</b> de Nacho.</>} rivals={[{ who: flor, points: 512 }, { who: nacho, points: 490 }, { who: maca, points: 372 }]} />
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={{ rank: 3, points: 380 }} weeklyGoal={3} href={HERE} phrase={<>Estás a <b>110</b> de Nacho.</>} rivals={[{ who: nacho, points: 490 }]} hideNumbers />
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={{ rank: null, points: 380 }} weeklyGoal={3} href={HERE} phrase="Llevás 1 de 3 días esta semana." trained={[{ who: flor, weekDays: 2 }, { who: maca, weekDays: 3 }, { who: nacho, weekDays: 1 }]} />
        <SeasonModule state="live" compact group="La oficina" season="Apertura 27" timeLeft="Quedan 30 días" standing={{ rank: 2, points: 118 }} weeklyGoal={3} href={HERE} phrase="A 24 de Juli" />
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={null} outside="disqualified" href={HERE} />
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={null} outside="left" href={HERE} />
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={null} outside="pending" href={HERE} />
        <SeasonModule state="live" compact group="La oficina" season="Apertura 27" timeLeft="Quedan 30 días" standing={null} outside="disqualified" href={HERE} />
        <SeasonModule state="upcoming" season="Otoño 27" days={12} detail="Los Bravos" href={HERE} />
        <SeasonModule state="upcoming" season="Temporada de pretemporada y otoño" days={120} detail="11 ene al 28 mar" action={<Button variant="plain" size="sm" fullWidth>¿Cómo se suman?</Button>} />
        <SeasonModule state="upcoming" season="Otoño 27" days={0} detail="11 ene al 28 mar" />
        <SeasonModule state="upcoming" small season="Otoño 27" days={1} detail="11 ene al 28 mar" action={<Button variant="plain" size="sm" fullWidth>¿Cómo se suman?</Button>} />
        <SeasonModule state="unpublished" group="Los Bravos" season="Primavera 26" href={HERE} />
        <SeasonModule state="unpublished" group="Los Bravos" season="Primavera 26" publishHref={HERE} />
        <SeasonModule state="published" season="Primavera 26" detail="10 personas, 4 semanas" href={HERE} />
        <SeasonModule state="none" group="Los Bravos" />
        <SeasonModule state="none" group="Los Bravos" createHref={HERE} />
      </Block>

      <Block title="Duelo">
        <DuelCases />
      </Block>

      <Block title="Podio">
        <Card tone="blue">
          <Podium weeklyGoal={3} entries={[{ who: flor, rank: 1, points: 512, weekDays: 3, href: HERE }, { who: long, rank: 2, points: 490, weekDays: 1, href: HERE }, { who: me, rank: 3, points: 380, weekDays: 2, href: HERE }]} />
        </Card>
        <Card tone="blue">
          <Podium weeklyGoal={3} animate onSelect={setPicked} entries={[{ who: me, rank: 1, points: 300 }, { who: nacho, rank: 1, points: 300 }]} />
        </Card>
      </Block>

      <Block title="Tabla, todos a la vista">
        <Card tone="blue">
          <ol className="grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(flor)} weeklyGoal={3} href={HERE} change={1} />
            <StandingRow row={row(long, { rank: 4, points: 340 })} weeklyGoal={3} href={HERE} change={-2} marks={marks} />
            <StandingRow row={row(me, { rank: 9, points: 120, weekDays: 1 })} weeklyGoal={3} onSelect={() => setPicked("vos")} separated detail="A 24 de Nacho" />
            <StandingRow row={row(maca, { rank: 2 })} weeklyGoal={3} hideWeek medals={false} value={{ amount: "19", label: "días" }} caption="días" marks={marks} />
          </ol>
          <ul aria-label="Ya no compiten" className="mt-[14px] grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(nacho, { state: "left", rank: null, points: 210 })} weeklyGoal={3} href={HERE} />
            <StandingRow row={row(maca, { state: "disqualified", rank: null, points: 300 })} weeklyGoal={3} />
            <StandingRow row={row(me, { state: "left", rank: null, points: 180 })} weeklyGoal={3} href={HERE} />
          </ul>
        </Card>
      </Block>

      <Block title="Tabla a ciegas">
        <Card tone="blue">
          <ol aria-label="Tu lugar" className="grid grid-cols-1">
            <StandingRow row={row(nacho, { rank: 2, points: 490 })} weeklyGoal={3} marks={marks} gap={110} linked href={HERE} />
            <StandingRow row={row(me, { rank: 3, points: 380 })} weeklyGoal={3} marks={marks} href={HERE} />
          </ol>
          <ul aria-label="Los demás, por orden alfabético" className="mt-[14px] grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(flor, hidden)} weeklyGoal={3} marks={marks} href={HERE} />
            <StandingRow row={row(long, hidden)} weeklyGoal={3} marks={marks} href={HERE} />
          </ul>
        </Card>
        <Card tone="blue">
          <ul aria-label="Nadie" className="grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(me, { rank: null, points: 380 })} weeklyGoal={3} marks={marks} href={HERE} />
            <StandingRow row={row(me, { rank: null, points: 380 })} weeklyGoal={3} marks={marks} showRank={false} hideWeek caption="18 días" href={HERE} />
            <StandingRow row={row(flor, hidden)} weeklyGoal={3} marks={marks} showRank={false} hideWeek href={HERE} />
          </ul>
        </Card>
        <p className="flex items-center gap-[12px]">
          <HiddenChip /> <HiddenMedal /> <HiddenMedal size={44} /> <HiddenMedal size={60} label="Tu puesto está tapado" />
        </p>
        <p className="text-ui-sm">Última elegida: {picked}</p>
      </Block>

      <Block title="Para mostrarle al dueño del producto: cuenta eliminada">
        <Card tone="blue">
          <Podium weeklyGoal={3} entries={[{ who: flor, rank: 1, points: 512, href: HERE }, { who: gone, hasProfile: false, rank: 2, points: 490 }, { who: me, rank: 3, points: 380, href: HERE }]} />
        </Card>
        <Card tone="blue">
          <ol className="grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(flor)} weeklyGoal={3} hideWeek marks={marks} href={HERE} />
            <StandingRow row={row(gone, { rank: 2, points: 490 })} weeklyGoal={3} hideWeek marks={marks} href={HERE} />
            <StandingRow row={row(gone, { rank: 5, points: 210 })} weeklyGoal={3} hideWeek />
          </ol>
          <ul aria-label="Ya no compiten" className="mt-[14px] grid grid-cols-1 gap-[8px]">
            <StandingRow row={row(gone, { state: "left", rank: null, points: 210 })} weeklyGoal={3} hideWeek />
          </ul>
        </Card>
      </Block>

      <Block title="Premios">
        <Card tone="blue">
          <ul className="grid grid-cols-1 gap-[12px]">
            <AwardCard award={{ name: "El más constante", description: "Más días entrenados", points: 10 }} leader="Va Nacho, con 17 días" />
            <AwardCard award={{ name: "Pecho Paloma", description: "Más series de pecho", points: 0 }} />
            <AwardCard award={{ name: "Forrest Gump", description: "Más minutos corriendo", points: null }} />
            <AwardCard award={{ name: "El más constante", description: "Más días entrenados", points: 10 }} winners={[{ who: flor, value: "19 días", href: HERE }, { who: me, value: "19 días", href: HERE }]} />
            <AwardCard award={{ name: "Asistencia perfecta", description: "Cumplió el objetivo todas las semanas", points: 10 }} winners={[]} />
          </ul>
        </Card>
      </Block>

      <Block title="Actividad">
        <ul className="grid grid-cols-1 gap-[12px]">
          <ActivityCard who={flor} title="Running" icon={<Icon name="sport-running" size={20} className="shrink-0" />} detail="52 min, hoy 8:10" photo={{ src: "/icons/icon-512.png", count: 2, onOpen: () => setPicked("foto") }} milestone={{ kind: "rivalry", text: "Quedó a 28 puntos tuyos" }} reactions={<Reactions start={[]} />} href={HERE} profileHref={HERE} />
          <ActivityCard who={long} title="Tren superior con un nombre bastante largo" detail="1 h 04, ayer" points={25} pointsLabel="Verano 27" milestone={{ kind: "constancy", text: "Cumplió su semana" }} reactions={<Reactions start={[{ emoji: "💪", count: 2 }, { emoji: "👏", count: 1 }]} />} href={HERE} profileHref={HERE} />
          <ActivityCard who={me} title="Piernas y glúteos" detail="1 h 05, hoy 19:30" reactions={<Reactions start={[]} own />} href={HERE} profileHref={HERE} />
        </ul>
      </Block>

      <Block title="Gente">
        <Card tone="pink">
          <ul className="grid grid-cols-1 gap-[4px]">
            <PersonRow who={flor} detail="3 días esta semana" href={HERE} action={<button type="button" className="min-h-[44px] text-ui-sm font-bold">Seguir</button>} />
            <PersonRow who={long} href={HERE} />
            <PersonRow who={gone} />
          </ul>
        </Card>
      </Block>

      <Block title="Figuras">
        <div className="flex flex-wrap gap-[8px]">
          <Card tone="pink"><Figure pose="wave" /></Card>
          <Card tone="blue"><Figure pose="podium" /></Card>
          <Card tone="green"><Figure pose="lift" /></Card>
          <Card><Figure pose="search" tone="gray" /></Card>
        </div>
      </Block>
    </div>
  );
}
