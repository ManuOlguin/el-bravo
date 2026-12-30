"use client";
import { useState } from "react";
import { Button, Card, Sheet } from "@/src/components/ui";

type Project = { name: string; use: string; url: string; copyright: string };

/** Los proyectos, cada uno con su licencia en una hoja. */
export function LicenseList({ projects, mit }: { projects: Project[]; mit: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-1 gap-3">
      {projects.map((p) => (
        <Card as="section" key={p.name} title={p.name}>
          <p className="mt-1 text-ui-sm">{p.use}</p>
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center text-ui-xs break-all text-on-tone underline underline-offset-4"
          >
            {p.url.replace("https://", "")}
          </a>
          <Button variant="secondary" fullWidth aria-label={`Ver la licencia de ${p.name}`} onClick={() => setOpen(p.name)}>
            Ver la licencia
          </Button>
          {/* El texto va siempre en el HTML, con la hoja cerrada también: la licencia acompaña a los modelos que se bajan. */}
          <Sheet open={open === p.name} onClose={() => setOpen(null)} title={p.name}>
            <div lang="en" className="grid grid-cols-1 gap-2.5 text-ui-xs text-fg-muted">
              <p>MIT License</p>
              <p>{p.copyright}</p>
              {mit.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </Sheet>
        </Card>
      ))}
    </div>
  );
}
