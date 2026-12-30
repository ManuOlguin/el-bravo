import { Icon } from "@/src/components/ui";

/** Lo que no hace falta para seguir, plegado. */
export function Fold({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-ui-sm font-bold [&::-webkit-details-marker]:hidden">
        <Icon name="chevron-down" size={20} className="shrink-0 transition-transform group-open:rotate-180" />
        <span className="min-w-0 flex-1 break-words">{title}</span>
        {right === undefined ? null : <span className="shrink-0 text-ui-xs font-normal text-on-tone">{right}</span>}
      </summary>
      <div className="pt-1 pb-2">{children}</div>
    </details>
  );
}
