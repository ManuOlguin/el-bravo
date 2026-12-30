import { StandingRow } from "@/src/components/game";
import { blindRows } from "./blind";
import type { Board, BoardRow } from "./board";

/**
 * La tabla con los puntos tapados: tu lugar arriba, con quien tenés adelante si el modo lo muestra, y los demás por orden
 * alfabético con sus semanas. Tu fila abre tus números; las demás, el perfil.
 */
export function BlindTable({ board, goal, onSelectMe }: { board: Board; goal: number; onSelectMe(): void }) {
  const { above, me, others } = blindRows(board);
  const shared = (r: BoardRow) => ({ row: r, weeklyGoal: goal, marks: r.weeks.map((w) => w.state) });
  const profile = (r: BoardRow) => (r.hasProfile ? `/u/${r.userId}` : undefined);
  return (
    <>
      {me ? (
        <ol aria-label="Tu lugar" className="mt-3 grid grid-cols-1 gap-2">
          {above ? <StandingRow {...shared(above)} gap={board.above!.gap} linked href={profile(above)} /> : null}
          <StandingRow {...shared(me)} onSelect={onSelectMe} />
        </ol>
      ) : null}
      {others.length ? (
        <ul aria-label="Los demás, por orden alfabético" className="mt-3 grid grid-cols-1 gap-2">
          {others.map((r) => (
            <StandingRow key={r.userId} {...shared(r)} href={profile(r)} />
          ))}
        </ul>
      ) : null}
    </>
  );
}
