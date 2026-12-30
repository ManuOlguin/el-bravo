"use client";

import { Sheet } from "@/src/components/ui";
import { CHANGELOG, CHANGELOG_VERSION } from "@/src/features/home/changelog";

/** Qué hay de nuevo en esta versión. */
export function ChangelogSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Qué hay de nuevo">
      <p className="text-ui-sm text-fg-muted">{CHANGELOG_VERSION}</p>
      {CHANGELOG.map((s) => (
        <section key={s.label} className="mt-4.5">
          <h3 className="font-title text-ui-md">{s.label}</h3>
          <ul className="mt-2 grid gap-3">
            {s.items.map((i) => (
              <li key={i.title} className="text-ui-sm">
                <b className="block">{i.title}</b>
                <span className="text-fg-muted">{i.desc}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
