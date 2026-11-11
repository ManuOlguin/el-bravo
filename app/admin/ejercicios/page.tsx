import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { requireAdminPage } from "@/src/server/auth/admin";
import { isAiEnabled } from "@/src/server/ai/openai";
import { loadCurationGroups, toGroupView, visibleGroups } from "@/src/server/curation/groups";
import { loadCurationContext, loadSuggestions } from "@/src/server/curation/analyze";
import { CurationScreen } from "@/src/features/curation/CurationScreen";

/** El título va después del chequeo de admin: a quien no lo es no se le filtra el nombre de la pantalla. */
export async function generateMetadata(): Promise<Metadata> {
  await requireAdminPage();
  return { title: "Curaduría de ejercicios", robots: { index: false, follow: false } };
}
/** "Analizar los 20 más usados" llama a la IA varias veces (las Server Actions usan el límite de la página). */
export const maxDuration = 300;

export default async function CurationPage() {
  await requireAdminPage();
  const groups = visibleGroups(await loadCurationGroups());
  const [suggestions, ctx] = await Promise.all([loadSuggestions(groups), loadCurationContext()]);
  return (
    <div className="mx-auto max-w-screen-md space-y-4 pb-24">
      <PageHeader
        title="Curaduría de ejercicios"
        subtitle={`${groups.length} ${groups.length === 1 ? "grupo" : "grupos"} de ejercicios creados por usuarios, los más usados primero.`}
        back="/settings"
      />
      <CurationScreen
        groups={groups.map(toGroupView)}
        suggestions={suggestions}
        catalog={ctx.catalog.map(({ id, name, measureType }) => ({ id, name, measureType }))}
        muscles={ctx.muscles}
        aiEnabled={isAiEnabled()}
      />
    </div>
  );
}
