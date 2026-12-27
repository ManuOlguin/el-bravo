import type { Metadata } from "next";
import { Card, PageHeader } from "@/src/components/ui";

export const metadata: Metadata = { title: "Licencias" };

const PROJECTS = [
  {
    name: "TalktoFit 3D",
    use: "Animaciones, cuerpos y reproductor de los ejercicios en 3D.",
    url: "https://github.com/cihataykas/talktofit-3d-exercises",
    copyright: "Copyright (c) 2026 Mustafa Cihat Aykaş",
  },
  {
    name: "gym3d",
    use: "Máquinas y bancos de los ejercicios en 3D.",
    url: "https://github.com/devteamdrew/gym3d",
    copyright: "Copyright (c) 2026 devteamdrew",
  },
  {
    name: "three.js",
    use: "Gráficos 3D en el navegador.",
    url: "https://github.com/mrdoob/three.js",
    copyright: "Copyright © 2010-2026 three.js authors",
  },
];

/** Texto de la licencia MIT, igual en los tres proyectos salvo la línea de copyright. */
const MIT = [
  "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the \"Software\"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:",
  "The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
  "THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.",
];

/** Pública: las licencias tienen que acompañar los modelos 3D que se descargan. */
export default function LicensesPage() {
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Licencias" subtitle="Proyectos de código abierto que usa El Bravo" back="/settings" />
      <div className="space-y-4">
        {PROJECTS.map((p) => (
          <Card as="section" key={p.name} className="space-y-3">
            <div>
              <h2 className="font-bold">{p.name}</h2>
              <p className="text-sm text-fg-muted">{p.use}</p>
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold break-all text-primary hover:underline">
                {p.url.replace("https://", "")}
              </a>
            </div>
            <div lang="en" className="space-y-2 text-xs text-fg-subtle">
              <p>MIT License</p>
              <p>{p.copyright}</p>
              {MIT.map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
