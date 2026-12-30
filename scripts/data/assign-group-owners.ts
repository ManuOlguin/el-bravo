/**
 * Le pone dueño a cada grupo: quien lo creó si sigue siendo admin; si no, el admin más antiguo;
 * si no hay admins, el miembro más antiguo, que pasa a ser admin.
 * También corrige un dueño que ya no es admin vigente: el código anterior al deploy deja salir al dueño.
 *
 *   npx tsx scripts/data/assign-group-owners.ts [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import { runIfMain, type DataScript, type Log, type SaveRevert } from "./lib/cli";

type Member = { userId: string; role: "admin" | "member"; joinedAt: Date };
export type OwnerReason = "creator" | "oldest_admin" | "oldest_member";
export type OwnerChange = {
  groupId: string;
  groupName: string;
  previousOwnerId: string | null;
  userId: string;
  userName: string | null;
  reason: OwnerReason;
  /** No era admin: hay que subirlo. */
  promote: boolean;
};
export type OwnersPlan = { changes: OwnerChange[]; withoutMembers: { id: string; name: string }[] };

/** `members`: solo los vigentes. `null` si no queda nadie. */
export function pickOwner(createdBy: string | null, members: Member[]): { userId: string; reason: OwnerReason } | null {
  const byAge = [...members].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || a.userId.localeCompare(b.userId));
  const admins = byAge.filter((m) => m.role === "admin");
  if (createdBy && admins.some((m) => m.userId === createdBy)) return { userId: createdBy, reason: "creator" };
  if (admins[0]) return { userId: admins[0].userId, reason: "oldest_admin" };
  return byAge[0] ? { userId: byAge[0].userId, reason: "oldest_member" } : null;
}

export async function planOwners(): Promise<OwnersPlan> {
  const { prisma } = await import("@/src/lib/db");
  const groups = await prisma.group.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      createdBy: true,
      ownerId: true,
      members: {
        where: { leftAt: null, status: "accepted" },
        select: { userId: true, role: true, joinedAt: true, user: { select: { name: true } } },
      },
    },
  });
  const plan: OwnersPlan = { changes: [], withoutMembers: [] };
  for (const g of groups) {
    if (g.ownerId && g.members.some((m) => m.userId === g.ownerId && m.role === "admin")) continue;
    const pick = pickOwner(g.createdBy, g.members);
    if (!pick) {
      plan.withoutMembers.push({ id: g.id, name: g.name });
      continue;
    }
    const member = g.members.find((m) => m.userId === pick.userId)!;
    plan.changes.push({
      groupId: g.id,
      groupName: g.name,
      previousOwnerId: g.ownerId,
      ...pick,
      userName: member.user.name,
      promote: member.role !== "admin",
    });
  }
  return plan;
}

const REASON: Record<OwnerReason, string> = {
  creator: "lo creó y sigue siendo admin",
  oldest_admin: "es el admin más antiguo",
  oldest_member: "es el miembro más antiguo; no había admins",
};

export function printOwners(plan: OwnersPlan, log: Log) {
  log(`Grupos a los que se les pone dueño: ${plan.changes.length}`);
  for (const c of plan.changes) {
    log(`  ${c.groupName} (${c.groupId}) → ${c.userName ?? c.userId}: ${REASON[c.reason]}${c.promote ? " → pasa a admin" : ""}${c.previousOwnerId ? " · el dueño anterior ya no es admin vigente" : ""}`);
  }
  if (plan.withoutMembers.length) {
    log(`Grupos sin nadie adentro, quedan sin dueño: ${plan.withoutMembers.length}`);
    for (const g of plan.withoutMembers) log(`  ${g.name} (${g.id})`);
  }
}

export async function applyOwners(plan: OwnersPlan, save: SaveRevert<OwnerChange[]>, log: Log = () => {}): Promise<void> {
  if (!plan.changes.length) return;
  save(plan.changes);
  const { prisma } = await import("@/src/lib/db");
  for (const c of plan.changes) {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`Group\` WHERE id = ${c.groupId} FOR UPDATE`; // entrar, salir y cambiar roles esperan
      const still = await tx.groupMember.count({ where: { groupId: c.groupId, userId: c.userId, leftAt: null, status: "accepted", ...(c.promote ? {} : { role: "admin" }) } });
      if (!still) {
        log(`  ${c.groupName}: ${c.userName ?? c.userId} ya no ${c.promote ? "está en el grupo" : "es admin del grupo"}, no se toca. Corré el script de nuevo.`);
        return;
      }
      // Si alguien lo cambió desde que se armó el plan, no se pisa.
      const { count } = await tx.group.updateMany({ where: { id: c.groupId, ownerId: c.previousOwnerId }, data: { ownerId: c.userId } });
      if (count && c.promote) {
        await tx.groupMember.updateMany({ where: { groupId: c.groupId, userId: c.userId, leftAt: null }, data: { role: "admin" } });
      }
    });
  }
}

export async function revertOwners(changes: OwnerChange[], log: Log): Promise<void> {
  const { prisma } = await import("@/src/lib/db");
  for (const c of changes) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.group.updateMany({ where: { id: c.groupId, ownerId: c.userId }, data: { ownerId: c.previousOwnerId } });
      if (!count) log(`  ${c.groupName}: el dueño cambió después, no se toca`);
      else if (c.promote) await tx.groupMember.updateMany({ where: { groupId: c.groupId, userId: c.userId }, data: { role: "member" } });
    });
  }
}

export const assignGroupOwners: DataScript<OwnersPlan, OwnerChange[]> = {
  name: "assign-group-owners",
  plan: planOwners,
  print: printOwners,
  apply: applyOwners,
  revert: revertOwners,
};
runIfMain(assignGroupOwners);
