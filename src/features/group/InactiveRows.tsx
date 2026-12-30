import { StandingRow } from "@/src/components/game";
import type { BoardRow } from "@/src/features/season/board";

export type InactiveProps = { restorable?: string[]; onRestore?(row: BoardRow): void; annullable?: string[]; onPick?(userId: string): void };

/**
 * Al final de la tabla: quienes se fueron, con sus puntos, y los descalificados, sin puntos. No ocupan puesto.
 * Los de `restorable` se tocan para devolverles los puntos y los de `annullable`, para ver sus números y anularlos; los demás abren su perfil.
 */
export function InactiveRows({ rows, restorable = [], onRestore, annullable = [], onPick }: InactiveProps & { rows: BoardRow[] }) {
  if (!rows.length) return null;
  // La marca no se parte: si no entra al lado de "Devolverle los puntos", eso baja de renglón.
  return (
    <ul aria-label="Ya no compiten" className="mt-3 grid grid-cols-1 gap-2 border-t border-fg/20 pt-3 [&_.game-standing>:last-child]:shrink [&_.game-standing>:last-child]:text-right [&_span:has(>.game-tag)]:min-w-fit">
      {rows.map((row) => {
        const action =
          onRestore && row.hasProfile && restorable.includes(row.userId)
            ? { onSelect: () => onRestore(row), caption: "Devolverle los puntos" }
            : onPick && annullable.includes(row.userId)
              ? { onSelect: () => onPick(row.userId) }
              : { href: row.hasProfile ? `/u/${row.userId}` : undefined };
        return <StandingRow key={row.userId} row={row} weeklyGoal={0} hideWeek {...action} />;
      })}
    </ul>
  );
}
