import type { CSSProperties, ReactNode } from "react";
import { Icon, type Who } from "@/src/components/ui";
import { duelView, type DuelInput, type DuelLine } from "./duel-view";
import { Face, hasFace } from "./Face";
import "./game.css";

export type { DuelRival } from "./duel-view";

/**
 * `me`: tus puntos. `before`: los de antes, para el festejo.
 * `hideNumbers`: modo "Al de arriba"; de los demás, solo la diferencia con quien tenés adelante.
 * `rivals`, en cualquier orden: el inmediato de adelante, quienes empatan con vos y el inmediato de atrás.
 * Si falta alguno de esos, la pieza dice algo que no es cierto ("Le llevás a…" sin ir primero).
 */
export type DuelProps = DuelInput;

const You = ({ size }: { size: number }) => (
  <span aria-hidden className="game-duel-token face-you" style={{ width: size, height: size }}>
    Vos
  </span>
);

const Token = ({ who, size }: { who: Who; size: number }) =>
  hasFace(who) ? (
    <Face who={who} size={size} />
  ) : (
    <span aria-hidden className="game-duel-token game-duel-nobody" style={{ width: size, height: size }}>
      <Icon name="profile" size={Math.round(size * 0.5)} />
    </span>
  );

const Equal = () => (
  <b aria-hidden className="game-duel-equal font-number">
    =
  </b>
);

const Line = ({ line, className }: { line: DuelLine; className: string }) => (
  <p className={`game-duel-line ${className}`}>
    {line.before ? <span>{line.before}</span> : null}
    {line.name ? <span className="game-duel-name">{line.name}</span> : null}
    {line.after ? <span>{line.after}</span> : null}
  </p>
);

/** Con `from`, la cifra cuenta hasta `gap` solo con CSS; el texto real es siempre el final. */
const Gap = ({ gap, from }: { gap: number; from: number | null }) => (
  <>
    {from === null || from === gap ? (
      gap
    ) : (
      <>
        <span aria-hidden className="game-duel-count" style={{ "--from": from, "--to": gap } as CSSProperties} />
        <span className="sr-only">{gap}</span>
      </>
    )}
    <span className="sr-only">{gap === 1 ? " punto" : " puntos"}</span>
  </>
);

/** Vos contra quien tenés adelante, con la diferencia en el medio. Va sobre un módulo azul. */
export function Duel(props: DuelProps) {
  const view = duelView(props);
  if (!view) return null;

  if (view.kind === "tie") {
    const half = Math.ceil(view.who.length / 2);
    const row: (Who | null)[] = [...view.who.slice(0, half), null, ...view.who.slice(half)];
    return (
      <div className="game-duel" data-moves={view.motion ?? undefined}>
        <div className="game-duel-fan" data-start={view.start || undefined}>
          {row.map((who, i) => (
            <span key={who?.id ?? "vos"} style={{ "--i": i - (row.length - 1) / 2 } as CSSProperties}>
              {who ? <Token who={who} size={52} /> : <You size={52} />}
            </span>
          ))}
          {view.start || !view.who.length ? null : <Equal />}
        </div>
        {view.start ? (
          <p aria-hidden className="game-duel-start text-ui-xs">
            Largada
          </p>
        ) : null}
        <Line line={view.title} className="game-duel-title font-title" />
        {view.note ? <p className="game-duel-note text-ui-sm">{view.note}</p> : null}
      </div>
    );
  }

  const { rival, leading, tied, headline, gap, from, row, motion } = view;
  const you: ReactNode = (
    <span className="game-duel-side">
      <You size={tied.length ? 48 : 56} />
      {tied.map((who) => (
        <Token key={who.id} who={who} size={48} />
      ))}
      {tied.length ? <Equal /> : null}
    </span>
  );
  const other: ReactNode = (
    <span className="game-duel-side">
      <Token who={rival} size={56} />
    </span>
  );
  return (
    <div className="game-duel" data-moves={motion ?? undefined}>
      <div className="game-duel-versus" data-tied={tied.length || undefined} style={{ "--digits": String(Math.max(gap, from ?? 0)).length } as CSSProperties}>
        {leading ? other : you}
        <Line line={headline} className="text-ui-xs font-bold" />
        <div className="game-duel-gap">
          <p className="font-number">
            <Gap gap={gap} from={from} />
          </p>
          <span aria-hidden className="game-duel-arrows">
            <Icon name="chevron-right" size={16} />
            <Icon name="chevron-right" size={16} />
            <Icon name="chevron-right" size={16} />
          </span>
        </div>
        {leading ? you : other}
      </div>
      {row ? (
        <div className="game-duel-row">
          {row.who ? <Token who={row.who} size={26} /> : null}
          <Line line={row.line} className="text-ui-sm" />
        </div>
      ) : null}
    </div>
  );
}
