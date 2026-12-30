import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@/src/components/ui";
import { deviceLabel } from "@/src/features/notifications/device-label";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { formatDateTime } from "@/src/lib/time";
import { requireAdminPage } from "@/src/server/auth/admin";
import { publicUrlFor } from "@/src/server/media/keys";
import { isStorageConfigured, publicBaseUrl } from "@/src/server/media/storage";
import { ReportList, type ReportView } from "./ReportList";

/** El título va después del chequeo: a quien no administra no se le dice que la pantalla existe. */
export async function generateMetadata(): Promise<Metadata> {
  await requireAdminPage();
  return { title: "Reportes", robots: { index: false, follow: false } };
}

export default async function ReportsPage() {
  const admin = await requireAdminPage();
  const rows = await prisma.problemReport.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const users = await prisma.user.findMany({
    where: { id: { in: rows.flatMap((r) => (r.userId ? [r.userId] : [])) } },
    select: { id: true, name: true, deletedAt: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  const reports: ReportView[] = rows.map((r) => {
    const user = r.userId ? byId.get(r.userId) : undefined;
    return {
      id: r.id,
      who: user ? personName(user) : "Cuenta eliminada",
      when: formatDateTime(r.createdAt, admin.timezone),
      text: r.text,
      facts: `${r.route} · ${r.appVersion} · ${deviceLabel(r.userAgent)}`,
      photoUrl: r.mediaKey && isStorageConfigured() ? publicUrlFor(r.mediaKey, publicBaseUrl()) : null,
      read: !!r.readAt,
    };
  });
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Reportes" parent="/settings" />
      {reports.length ? (
        <ReportList reports={reports} />
      ) : (
        <EmptyState tone="gray" pose="search" title="No hay reportes" description="Cuando alguien cuente un problema, aparece acá." />
      )}
    </div>
  );
}
