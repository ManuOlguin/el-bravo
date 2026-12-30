import { Podium, StandingRow } from "@/src/components/game";
import { isBlind } from "./blind";
import { BlindTable } from "./BlindTable";
import { distancePhrase, moduleRows, type Board, type BoardRow } from "./board";

/** La tabla corta del módulo: podio, a cuánto estás, las dos filas que siguen y la tuya. Con los puntos tapados, la de `BlindTable`. */
export function SeasonBoardView({ board, goal, onSelectMe }: { board: Board; goal: number; /** Abre "Tus números". */ onSelectMe(): void }) {
  if (!board.rows.length) return null;
  if (isBlind(board)) return <BlindTable board={board} goal={goal} onSelectMe={onSelectMe} />;
  const { podium, rest, mine } = moduleRows(board);
  const phrase = distancePhrase(board.rows);
  const shown = podium.length + rest.length;
  const row = (r: BoardRow, separated = false) => <StandingRow key={r.userId} row={r} weeklyGoal={goal} separated={separated} href={`/u/${r.userId}`} />;
  return (
    <>
      {podium.length ? (
        <div className="mt-2.5">
          <Podium
            weeklyGoal={goal}
            // El escalón es angosto: va el nombre de pila, que entero se cortaba.
            entries={podium.map((r) => ({ who: { ...r.who, name: r.shortName }, hasProfile: r.hasProfile, rank: r.rank!, points: r.points!, weekDays: r.weekDays, href: `/u/${r.userId}` }))}
          />
        </div>
      ) : null}
      {phrase.length ? <p className="mt-3 text-ui-sm">{phrase.map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}</p> : null}
      {rest.length || mine ? (
        <ol start={podium.length + 1} className="mt-3 grid grid-cols-1 gap-2">
          {rest.map((r) => row(r))}
          {/* El corte avisa que se saltean puestos: si la tuya es la que sigue, no va. */}
          {mine ? row(mine, board.rows.indexOf(mine) > shown) : null}
        </ol>
      ) : null}
    </>
  );
}
