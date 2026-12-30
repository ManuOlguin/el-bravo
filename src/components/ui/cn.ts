import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge resuelve conflictos (p. ej. `p-4` de base + `p-0` del consumidor:
// gana el último). Se le enseñan los tokens propios de `app/globals.css`.
// Sin registrar los tamaños, `text-ui-sm` se toma por un color y `text-fg-muted` lo borra.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["card", "key", "sheet"],
      shadow: ["card"],
      animate: ["sheet-in", "modal-in", "beat", "turn"],
      spacing: ["edge"],
    },
    classGroups: {
      "font-size": [{ text: ["ui-xs", "ui-sm", "ui-md", "ui-lg", "ui-xl", "field"] }],
      "font-weight": [{ font: ["title", "number"] }],
    },
  },
});

export function cn(...c: Array<string | false | null | undefined>) {
  return twMerge(c.filter(Boolean).join(" "));
}
