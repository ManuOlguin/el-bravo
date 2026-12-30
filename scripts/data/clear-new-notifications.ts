/**
 * Solo para volver a la app anterior: saca las notificaciones y preferencias de los tipos que esa app no conoce.
 * Con una sola de esas filas, la lista de Notificaciones de la persona falla.
 *
 *   npx tsx scripts/data/clear-new-notifications.ts [--apply | --revert <archivo>] [--confirm-db <base>@<host>/<usuario>]
 */
import type { Notification, NotificationPreference, NotificationType } from "@prisma/client";
import { runIfMain, type DataScript } from "./lib/cli";

export const NEW_TYPES: NotificationType[] = [
  "season_rules_changed",
  "season_closed_early",
  "group_owner_changed",
  "season_results_pending",
  "week_last_day",
  "season_days_left",
  "rival_close",
];
export type Cleared = { notifications: Notification[]; preferences: NotificationPreference[] };

export const clearNewNotifications: DataScript<Cleared, Cleared> = {
  name: "clear-new-notifications",
  async plan() {
    const { prisma } = await import("@/src/lib/db");
    const where = { type: { in: NEW_TYPES } };
    return { notifications: await prisma.notification.findMany({ where }), preferences: await prisma.notificationPreference.findMany({ where }) };
  },
  print(plan, log) {
    log(`Notificaciones que se borran: ${plan.notifications.length}`);
    for (const t of NEW_TYPES) {
      const n = plan.notifications.filter((x) => x.type === t).length;
      if (n) log(`  ${t}: ${n}`);
    }
    log(`Preferencias que se borran: ${plan.preferences.length}`);
  },
  async apply(plan, save) {
    const { prisma } = await import("@/src/lib/db");
    save(plan);
    await prisma.notification.deleteMany({ where: { id: { in: plan.notifications.map((n) => n.id) } } });
    // Por persona y tipo: solo lo que quedó guardado para deshacer.
    for (const p of plan.preferences) await prisma.notificationPreference.deleteMany({ where: { userId: p.userId, type: p.type } });
  },
  async revert(data, log) {
    const { prisma } = await import("@/src/lib/db");
    const n = await prisma.notification.createMany({ data: data.notifications.map(({ data: d, ...x }) => ({ ...x, ...(d === null ? {} : { data: d }) })), skipDuplicates: true });
    const p = await prisma.notificationPreference.createMany({ data: data.preferences, skipDuplicates: true });
    log(`Volvieron ${n.count} notificaciones y ${p.count} preferencias.`);
  },
};
runIfMain(clearNewNotifications);
