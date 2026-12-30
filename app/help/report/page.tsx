import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/src/components/ui";
import { reportRoute } from "@/src/features/account/problem-report";
import { CHANGELOG_VERSION } from "@/src/features/home/changelog";
import { deviceLabel } from "@/src/features/notifications/device-label";
import { requirePageUser } from "@/src/server/auth/dal";
import { ReportForm } from "./ReportForm";

export const metadata: Metadata = { title: "Contanos un problema" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await requirePageUser();
  const { from } = await searchParams;
  const route = reportRoute(typeof from === "string" ? from : undefined);
  const device = deviceLabel((await headers()).get("user-agent") ?? "");
  return (
    <>
      <PageHeader title="Contanos un problema" parent="/help" />
      <ReportForm route={route ?? "/help"} fromError={route !== null} version={CHANGELOG_VERSION} device={device} />
    </>
  );
}
