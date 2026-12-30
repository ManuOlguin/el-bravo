/**
 * El único camino por el que una tabla llega a una pantalla, un correo o una notificación (R5, contrato 5.5).
 * Revisa que quien mira sea del grupo: si no lo es, no devuelve nada.
 * Sin "server-only": lo usan `emit.ts` y `email.ts`, que se importan desde scripts con tsx.
 */
import { prisma } from "@/src/lib/db";
import { hasProfile, toWho } from "@/src/lib/person";
import { dbDateToLocalDate, localDateOf, weekKeysBetween } from "@/src/lib/time";
import { getActivityPoints, getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import type { ScoringEffect } from "@/src/server/scoring/types";
import { statusOfDbSeason } from "./lifecycle";
import {
  buildStandingsView,
  othersPointsVisible,
  sealedView,
  seasonPhase,
  viewEffect,
  type Phase,
  type PointsVisibility,
  type StandingsView,
  type ViewRow,
} from "./visibility-core";
import { loadPersonWeeks } from "./weeks";

export type { PointsVisibility, StandingsView, ViewRow } from "./visibility-core";

const ACTIVE = { leftAt: null, status: "accepted" } as const;

const hasEnded = (s: Parameters<typeof statusOfDbSeason>[0], now: Date) => {
  const status = statusOfDbSeason(s, now);
  return status === "ended" || status === "finalized";
};

export async function standingsView(input: { seasonId: string; viewerId: string; now?: Date }): Promise<StandingsView> {
  const { seasonId, viewerId, now = new Date() } = input;
  const s = await prisma.season.findUnique({
    where: { id: seasonId },
    select: {
      id: true,
      startDate: true,
      endDate: true,
      finalizedAt: true,
      resultsPublishedAt: true,
      resultsOpenedAt: true,
      pointsVisibility: true,
      group: { select: { timezone: true, ownerId: true, members: { where: { userId: viewerId, ...ACTIVE }, select: { role: true } } } },
      members: { where: { disqualifiedAt: { not: null } }, select: { userId: true, disqualifiedById: true } },
    },
  });
  const viewer = s?.group.members[0];
  if (!s || !viewer) return sealedView("hidden", 0);

  const startDate = dbDateToLocalDate(s.startDate);
  const endDate = dbDateToLocalDate(s.endDate);
  const totalWeeks = weekKeysBetween(startDate, endDate).length;
  const phase = seasonPhase({
    ended: hasEnded(s, now),
    closed: !!s.finalizedAt,
    published: !!s.resultsPublishedAt,
    opened: !!s.resultsOpenedAt,
    viewerIsAdmin: viewer.role === "admin",
  });
  // Sellada ni se lee la tabla: no hay nada que filtrar mal.
  if (phase === "sealed") return sealedView(s.pointsVisibility, totalWeeks);

  const [active, inactive] = await Promise.all([getSeasonStandings(seasonId), getInactiveStandings(seasonId)]);
  const weeks = await loadPersonWeeks(
    { id: s.id, startDate, endDate },
    localDateOf(now, s.group.timezone),
    [...active, ...inactive].map((r) => r.userId)
  );
  const { ownerId } = s.group;
  const annulledByOwner = new Set(viewer.role === "admin" && ownerId ? s.members.filter((m) => m.disqualifiedById === ownerId).map((m) => m.userId) : []);
  return buildStandingsView({ mode: s.pointsVisibility, phase, viewerId, totalWeeks, active, inactive, weeks, annulledByOwner });
}

export type SeasonGate = { mode: PointsVisibility; phase: Phase };

/** Modo y momento de varias temporadas, para lo que no es una tabla. La apertura de un admin no cuenta acá. */
export async function seasonGates(seasonIds: string[], now: Date = new Date()): Promise<Map<string, SeasonGate>> {
  if (!seasonIds.length) return new Map();
  const rows = await prisma.season.findMany({
    where: { id: { in: seasonIds } },
    select: { id: true, startDate: true, endDate: true, finalizedAt: true, resultsPublishedAt: true, pointsVisibility: true, group: { select: { timezone: true } } },
  });
  return new Map(
    rows.map((s) => [
      s.id,
      { mode: s.pointsVisibility, phase: seasonPhase({ ended: hasEnded(s, now), closed: !!s.finalizedAt, published: !!s.resultsPublishedAt, opened: false, viewerIsAdmin: false }) },
    ])
  );
}

/** De estas temporadas, las que dejan ver a `viewerId` los puntos que sumó otra persona con un entrenamiento. */
export async function openSeasonIds(viewerId: string, seasonIds: string[], now: Date = new Date()): Promise<Set<string>> {
  if (!seasonIds.length) return new Set();
  const mine = await prisma.season.findMany({
    where: { id: { in: seasonIds }, group: { members: { some: { userId: viewerId, ...ACTIVE } } } },
    select: { id: true },
  });
  const gates = await seasonGates(mine.map((s) => s.id), now);
  return new Set([...gates].filter(([, g]) => othersPointsVisible(g.mode, g.phase)).map(([id]) => id));
}

/** Puntos de cada entrenamiento que `viewerId` puede ver. Los propios, siempre; los ajenos, según `openSeasonIds`. */
export async function visibleActivityPoints(viewerId: string, activityIds: string[], now: Date = new Date()) {
  const all = await getActivityPoints(activityIds);
  if (!all.size) return all;
  const [owned, open] = await Promise.all([
    prisma.activity.findMany({ where: { id: { in: [...all.keys()] }, userId: viewerId }, select: { id: true } }),
    openSeasonIds(viewerId, [...new Set([...all.values()].flat().map((p) => p.seasonId))], now),
  ]);
  const own = new Set(owned.map((a) => a.id));
  const out: typeof all = new Map();
  for (const [id, points] of all) {
    const visible = own.has(id) ? points : points.filter((p) => open.has(p.seasonId));
    if (visible.length) out.set(id, visible);
  }
  return out;
}

/** Los efectos de guardar un entrenamiento, como los puede ver quien lo cargó. */
export async function visibleScoringEffects(effects: ScoringEffect[], now: Date = new Date()): Promise<ScoringEffect[]> {
  const gates = await seasonGates(effects.map((e) => e.seasonId), now);
  return effects.map((e) => {
    const g = gates.get(e.seasonId);
    return viewEffect(e, g?.mode ?? "hidden", g?.phase ?? "sealed");
  });
}

/** De los que `viewerId` pasó, solo quien tenía justo arriba: en `chase` es el único que podía ver. */
export async function passedPerson(seasonId: string, viewerId: string, rankBefore: number, rankAfter: number): Promise<Pick<ViewRow, "who" | "hasProfile"> | null> {
  const passed = (await getSeasonStandings(seasonId))
    .filter((r) => r.userId !== viewerId && r.rank > rankAfter && r.rank <= rankBefore)
    .sort((a, b) => b.rank - a.rank)[0];
  if (!passed) return null;
  const person = { id: passed.userId, name: passed.name, photoUrl: passed.photoUrl, deletedAt: passed.deletedAt };
  return { who: toWho(person), hasProfile: hasProfile(person) };
}
