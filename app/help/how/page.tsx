import type { Metadata } from "next";
import { Card, PageHeader } from "@/src/components/ui";
import { HELP_FOOTNOTE, HELP_ITEMS } from "@/src/features/account/help-content";
import { requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Cómo funciona El Bravo" };

export default async function HowItWorksPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Cómo funciona El Bravo" parent="/help" />
      <div className="grid grid-cols-1 gap-3">
        {HELP_ITEMS.map((item) => (
          <Card key={item.question} tone="gray" title={item.question}>
            <p className="mt-1.5 text-ui-sm text-on-tone">{item.answer}</p>
          </Card>
        ))}
        <p className="px-1 text-ui-sm text-fg-muted">{HELP_FOOTNOTE}</p>
      </div>
    </>
  );
}
