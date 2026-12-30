"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Card, ListRow, Section, Sheet, toast } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { markProblemReportReadAction } from "@/src/server/actions/support";

export type ReportView = { id: string; who: string; when: string; text: string; facts: string; photoUrl: string | null; read: boolean };

export function ReportList({ reports }: { reports: ReportView[] }) {
  const router = useRouter();
  /** Aparte de `open`: mientras la hoja se cierra, sigue mostrando el mismo. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, start] = useTransition();
  const current = reports.find((r) => r.id === chosen);
  const markRead = (id: string) =>
    start(async () => {
      const result = await markProblemReportReadAction(id).catch(() => null);
      if (!result?.ok) return void toast.error(result?.error ?? "No pudimos conectarnos. Probá de nuevo.");
      closeSheetThen(() => router.refresh());
    });
  const groups = [
    { title: "Sin leer", items: reports.filter((r) => !r.read) },
    { title: "Leídos", items: reports.filter((r) => r.read) },
  ].filter((g) => g.items.length);
  return (
    <div className="grid grid-cols-1 gap-5">
      {groups.map((g) => (
        <Section key={g.title} title={g.title}>
          <Card tone="gray">
            <ul>
              {g.items.map((r) => (
                <ListRow
                  key={r.id}
                  className="px-0"
                  title={<span className="line-clamp-2 [overflow-wrap:anywhere]">{r.text}</span>}
                  detail={`${r.who} · ${r.when}`}
                  onClick={() => {
                    setChosen(r.id);
                    setOpen(true);
                  }}
                />
              ))}
            </ul>
          </Card>
        </Section>
      ))}
      <Sheet open={open && !!current} onClose={() => setOpen(false)} title={current?.who ?? ""}>
        {current ? (
          <div className="grid grid-cols-1 gap-3">
            <p className="text-ui-sm whitespace-pre-line [overflow-wrap:anywhere]">{current.text}</p>
            <p className="text-ui-xs text-fg-muted [overflow-wrap:anywhere]">{`${current.when} · ${current.facts}`}</p>
            {current.photoUrl ? (
              <a href={current.photoUrl} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-ui-sm font-semibold underline">
                Ver la foto
              </a>
            ) : null}
            {current.read ? null : (
              <Button fullWidth pending={saving} onClick={() => markRead(current.id)}>
                Marcar leído
              </Button>
            )}
          </div>
        ) : null}
      </Sheet>
    </div>
  );
}
