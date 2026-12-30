"use client";

import { useState, type ReactNode } from "react";
import { Duel, SeasonModule, type DuelProps, type DuelRival } from "@/src/components/game";
import { Button, Card, Medal, type Who } from "@/src/components/ui";

const person = (id: string, name: string, initials: string): Who => ({ id, name, initials });
const maca = person("u4", "Maca", "MS");
const nacho = person("u3", "Nacho", "NP");
const flor = person("u2", "Flor", "FG");
const long = person("u5", "Maximilianofernández Etcheverry", "ME");
const longer = person("u7", "Guillermina-Constanza", "GC");
const gone = person("u6", "Cuenta eliminada", "");
const photo: Who = { ...nacho, photoUrl: "/icons/icon-192.png" };
const at = (who: Who, points: number): DuelRival => ({ who, points });

type Case = DuelProps & { title: string; rank: number };
const CASES: Case[] = [
  { title: "Uno atrás y dos adelante", rank: 3, me: 380, rivals: [at(maca, 352), at(nacho, 490), at(flor, 502)] },
  { title: "Uno pegado adelante", rank: 3, me: 240, rivals: [at(nacho, 243), at(flor, 330)] },
  { title: "Tres empatados con vos", rank: 1, me: 120, rivals: [at(maca, 120), at(nacho, 120), at(flor, 120)] },
  { title: "Todos en cero", rank: 1, me: 0, rivals: [at(maca, 0), at(nacho, 0), at(flor, 0)] },
  { title: "Vas primero, con uno pegado atrás", rank: 1, me: 410, rivals: [at(nacho, 406), at(maca, 300)] },
  { title: "Empate parcial: vos y Maca, con Nacho adelante", rank: 2, me: 200, rivals: [at(maca, 200), at(nacho, 240)] },
  { title: "Al de arriba: ves la diferencia con quien tenés adelante y nada más", rank: 3, me: 380, rivals: [at(nacho, 490)], hideNumbers: true },
  { title: "Después de sumar 22 y pasar a Nacho", rank: 2, me: 262, rivals: [at(nacho, 243), at(flor, 330)] },
  { title: "Al de arriba, yendo primero", rank: 1, me: 410, rivals: [at(nacho, 406)], hideNumbers: true },
  { title: "Un solo rival", rank: 2, me: 380, rivals: [at(nacho, 381)] },
  { title: "Cuenta eliminada adelante y otra atrás", rank: 2, me: 380, rivals: [at(gone, 490), at({ ...gone, id: "u8" }, 352)] },
  { title: "Nombres largos y cuatro cifras", rank: 3, me: 1380, rivals: [at(long, 2490), at(longer, 352)] },
  { title: "Empate de tres con alguien adelante", rank: 2, me: 200, rivals: [at(maca, 200), at(flor, 200), at(nacho, 1240)] },
  { title: "Con foto", rank: 2, me: 380, rivals: [at(photo, 490), at(maca, 352)] },
];

const PARTY: Case[] = [
  { title: "Te acercás", rank: 3, before: 380, me: 438, rivals: [at(maca, 352), at(nacho, 490)] },
  { title: "Lo pasás y quedás primero", rank: 1, before: 380, me: 438, rivals: [at(nacho, 400), at(maca, 352)] },
  { title: "Lo pasás y aparece el próximo", rank: 2, before: 240, me: 262, rivals: [at(nacho, 243), at(flor, 330)] },
  { title: "Quedan empatados", rank: 1, before: 90, me: 120, rivals: [at(nacho, 120), at(flor, 120)] },
];

function Module({ title, rank, children, me }: { title: string; rank: number; me: number; children: ReactNode }) {
  return (
    <div data-duel-case={title}>
      <h3 className="mb-[6px] text-ui-sm font-bold">{title}</h3>
      <Card tone="blue">
        <div className="flex items-center gap-[12px]">
          <Medal rank={rank} size={44} />
          <p className="min-w-0 flex-1 font-title text-ui-md">Los Bravos</p>
          <p className="font-number text-ui-lg">{me}</p>
        </div>
        {children}
      </Card>
    </div>
  );
}

export function DuelCases() {
  const [turn, setTurn] = useState(0);
  return (
    <>
      {CASES.map(({ title, rank, ...duel }) => (
        <Module key={title} title={title} rank={rank} me={duel.me}>
          <Duel {...duel} />
        </Module>
      ))}
      <div data-duel-case="En el módulo de temporada">
        <h3 className="mb-[6px] text-ui-sm font-bold">En el módulo de temporada</h3>
        <SeasonModule state="live" group="Los Bravos" season="Verano 27" timeLeft="Quedan 14 días" standing={{ rank: 3, points: 380 }} href="/dev/game" phrase="Esta frase no se ve: el duelo ya lo dice." rivals={CASES[0].rivals} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <h3 className="font-title text-ui-md">Festejo</h3>
        <Button variant="secondary" onClick={() => setTurn(turn + 1)}>
          Repetir
        </Button>
      </div>
      {PARTY.map(({ title, rank, ...duel }) => (
        <Module key={title} title={title} rank={rank} me={duel.me}>
          <Duel key={turn} {...duel} />
        </Module>
      ))}
    </>
  );
}
