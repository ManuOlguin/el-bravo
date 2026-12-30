"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/src/lib/db";
import { problemReportSchema, type ProblemReportInput } from "@/src/features/account/problem-report";
import { CHANGELOG_VERSION } from "@/src/features/home/changelog";
import { requireAdmin } from "@/src/server/auth/admin";
import { requireUser } from "@/src/server/auth/dal";
import { fail, ok, parseInput, runAction, type ActionResult } from "@/src/server/http/result";
import { isOwnKeyFor } from "@/src/server/media/keys";

const MAX_PER_HOUR = 5;
const HOUR_MS = 60 * 60_000;
const REPEAT_MS = 10 * 60_000;

/** Guarda un reporte. El límite se cuenta en la base: el de memoria es por instancia. */
export async function submitProblemReportAction(input: ProblemReportInput): Promise<ActionResult<void>> {
  return runAction(async () => {
    const me = await requireUser();
    const parsed = parseInput(problemReportSchema, input);
    if (!parsed.ok) return parsed.result;
    const { text, route, mediaKey } = parsed.data;
    if (mediaKey && !isOwnKeyFor({ kind: "report", userId: me.id }, mediaKey)) return fail("La foto no corresponde a este mensaje.");

    const userAgent = ((await headers()).get("user-agent") ?? "").slice(0, 512);
    const saved = await prisma.$transaction(async (tx) => {
      // Dos envíos a la vez se ponen en fila: si no, los dos cuentan antes de que el otro guarde.
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${me.id} FOR UPDATE`;
      const now = Date.now();
      const recent = await tx.problemReport.findMany({
        where: { userId: me.id, createdAt: { gte: new Date(now - HOUR_MS) } },
        select: { id: true, text: true, mediaKey: true, createdAt: true },
      });
      // Un reintento después de perder la red no se guarda dos veces.
      const same = recent.find((r) => r.text === text && now - r.createdAt.getTime() < REPEAT_MS);
      if (same) {
        // Si entre medio sumó una foto, no se pierde.
        if (mediaKey && !same.mediaKey) await tx.problemReport.update({ where: { id: same.id }, data: { mediaKey } });
        return true;
      }
      if (recent.length >= MAX_PER_HOUR) return false;
      await tx.problemReport.create({
        data: { userId: me.id, text, route, appVersion: CHANGELOG_VERSION, userAgent, mediaKey: mediaKey ?? null },
      });
      return true;
    });
    if (!saved) return fail("Ya mandaste varios. Probá de nuevo en un rato.");
    revalidatePath("/admin/reports");
    return ok(undefined);
  });
}

export async function markProblemReportReadAction(id: string): Promise<ActionResult<void>> {
  return runAction(async () => {
    await requireAdmin();
    const parsed = parseInput(z.string().min(1).max(64), id);
    if (!parsed.ok) return parsed.result;
    await prisma.problemReport.updateMany({ where: { id: parsed.data, readAt: null }, data: { readAt: new Date() } });
    revalidatePath("/admin/reports");
    return ok(undefined);
  });
}
