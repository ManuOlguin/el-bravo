import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { toWho } from "@/src/lib/person";
import { dbDateToLocalDate, localDateOf } from "@/src/lib/time";
import { daysBetween } from "@/src/features/season/format";
import { rateLimit, retryAfterMinutes } from "@/src/server/account/rate-limit";
import { statusOfDbSeason } from "@/src/server/seasons/lifecycle";
import { isInviteCodeShape, normalizeInviteCode } from "./invite";

/** Lo ÚNICO de un grupo que ve alguien sin cuenta. Sumar un campo acá es publicarlo. */
export type PublicGroupPreview = {
  name: string;
  description: string | null;
  photoUrl: string | null;
  memberCount: number;
  season: { name: string; startDate: string; daysLeft: number } | null;
  faces: { photoUrl: string | null; initials: string }[];
};

const LIMIT = { max: 20, windowMs: 15 * 60_000 };

async function buildPreview(where: Prisma.GroupWhereInput, now: Date): Promise<PublicGroupPreview | null> {
  const g = await prisma.group.findFirst({
    where,
    select: {
      name: true,
      description: true,
      photoUrl: true,
      timezone: true,
      members: {
        where: { leftAt: null, status: "accepted" },
        orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
        select: { user: { select: { id: true, name: true, photoUrl: true } } },
      },
      seasons: { where: { finalizedAt: null }, select: { name: true, startDate: true, endDate: true, finalizedAt: true } },
    },
  });
  if (!g) return null;
  const season = g.seasons.find((s) => statusOfDbSeason({ ...s, group: { timezone: g.timezone } }, now) === "active");
  const users = g.members.map((m) => m.user);
  const faces = [...users.filter((u) => u.photoUrl), ...users.filter((u) => !u.photoUrl)].slice(0, 3);
  return {
    name: g.name,
    description: g.description,
    photoUrl: g.photoUrl,
    memberCount: users.length,
    season: season
      ? {
          name: season.name,
          startDate: dbDateToLocalDate(season.startDate),
          daysLeft: daysBetween(localDateOf(now, g.timezone), dbDateToLocalDate(season.endDate)),
        }
      : null,
    faces: faces.map((u) => ({ photoUrl: u.photoUrl, initials: toWho(u).initials })),
  };
}

/** Por código vigente. Es la que ve alguien sin cuenta. */
export async function getPublicGroupPreview(rawCode: string, now: Date = new Date()): Promise<PublicGroupPreview | null> {
  const code = normalizeInviteCode(rawCode);
  if (!isInviteCodeShape(code)) return null;
  return buildPreview({ inviteCode: code, inviteCodeExpiresAt: { gt: now } }, now);
}

/** Por id, para una invitación personal ya verificada. */
export function getGroupPreviewById(groupId: string, now: Date = new Date()): Promise<PublicGroupPreview | null> {
  return buildPreview({ id: groupId }, now);
}

/** Con límite por IP: el código es corto y esta consulta no pide cuenta. */
export async function limitedGroupPreview(
  rawCode: string,
  ip: string
): Promise<{ status: "ok"; preview: PublicGroupPreview } | { status: "invalid" } | { status: "limited"; minutes: number }> {
  const limit = rateLimit(`group-preview:${ip}`, LIMIT);
  if (!limit.ok) return { status: "limited", minutes: retryAfterMinutes(limit.retryAfterS) };
  const preview = await getPublicGroupPreview(rawCode);
  return preview ? { status: "ok", preview } : { status: "invalid" };
}
