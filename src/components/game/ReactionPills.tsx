"use client";

import { useEffect, useRef } from "react";
import { cn, Icon } from "@/src/components/ui";
import type { ReactionEmoji } from "@/src/server/social/reaction-types";
import { ignoreRelease, longPress } from "./long-press";
import { reactionLabel, reactionPills, type ReactionCount, type ReactionFit, type ReactionPill } from "./reactions";
import "./game.css";

/** Una ficha. Tocarla alterna la tuya; mantenerla apretada, o su menú contextual, abre quién reaccionó con ese emoji. */
function Pill({ p, onToggle, onWho }: { p: ReactionPill; onToggle: (emoji: ReactionEmoji) => void; onWho?: (emoji: ReactionEmoji) => void }) {
  const press = useRef<ReturnType<typeof longPress> | null>(null);
  // Al desmontarse con el dedo apoyado no queda un temporizador vivo.
  useEffect(() => () => press.current?.cancel(), []);
  const cancel = () => press.current?.cancel();
  const hold = onWho
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          if (e.button !== 0) return;
          cancel();
          press.current = longPress(() => {
            ignoreRelease(window);
            onWho(p.emoji);
          });
          press.current.down(e.clientX, e.clientY);
        },
        onPointerMove: (e: React.PointerEvent) => press.current?.move(e.clientX, e.clientY),
        onPointerUp: cancel,
        onPointerLeave: cancel,
        onPointerCancel: cancel,
        onContextMenu: (e: React.MouseEvent) => {
          e.preventDefault();
          // En Android el menú contextual llega después de nuestro toque largo: ya se abrió.
          if (press.current?.held()) return;
          cancel();
          onWho(p.emoji);
        },
      }
    : {};
  return (
    <button
      type="button"
      className="game-rx"
      aria-pressed={p.pressed}
      aria-label={reactionLabel(p)}
      data-narrow-hidden={p.narrowHidden || undefined}
      onClick={() => onToggle(p.emoji)}
      {...hold}
    >
      <span className="game-rx-face text-ui-sm">
        <span aria-hidden>{p.emoji}</span>
        {p.count ? <b>{p.count}</b> : null}
      </span>
    </button>
  );
}

export type ReactionPillsProps = {
  /** En el orden en que se muestran: la más usada primero. */
  reactions: ReactionCount[];
  /** Las que puse yo. */
  mine: ReactionEmoji[];
  /** `SUGGESTED_REACTIONS`, o `[]` en lo tuyo. */
  suggested: ReactionEmoji[];
  /** `ROW_FIT` en una lista, `DETAIL_FIT` en el detalle. */
  fit: ReactionFit;
  /** "Ver quién reaccionó" a la vista (el detalle). Si no, aparece solo al recibir el foco. */
  whoVisible?: boolean;
  onToggle: (emoji: ReactionEmoji) => void;
  /** "+": abre la grilla. */
  onPick: () => void;
  /** Abre quién reaccionó. Con un emoji, filtrado por ese. */
  onWho: (emoji?: ReactionEmoji) => void;
};

/** La fila de reacciones: fichas planas, "+N" si no entran todas y "+" para elegir. Una sugerida es la misma ficha, sin número. */
export function ReactionPills({ reactions, mine, suggested, fit, whoVisible = false, onToggle, onPick, onWho }: ReactionPillsProps) {
  const { pills, more, moreNarrow } = reactionPills({ reactions, mine, suggested, fit });
  const any = reactions.some((r) => r.count > 0);
  return (
    <div role="group" aria-label="Reacciones" className="game-rx-row">
      {pills.map((p) => (
        <Pill key={p.emoji} p={p} onToggle={onToggle} onWho={p.count ? onWho : undefined} />
      ))}
      {moreNarrow > 0 ? (
        <button type="button" className="game-rx" data-more data-narrow-only={more === 0 || undefined} aria-label="Ver las demás reacciones" aria-haspopup="dialog" onClick={() => onWho()}>
          <span className="game-rx-face text-ui-sm">
            <b className="max-[359px]:hidden">+{more}</b>
            <b className="min-[360px]:hidden">+{moreNarrow}</b>
          </span>
        </button>
      ) : null}
      <button type="button" className="game-rx" data-more aria-label="Elegir una reacción" aria-haspopup="dialog" onClick={onPick}>
        <span className="game-rx-face">
          <Icon name="plus" size={18} />
        </span>
      </button>
      {any ? (
        <button
          type="button"
          onClick={() => onWho()}
          className={cn(
            "items-center rounded-xl text-left text-ui-sm font-semibold underline decoration-fg-muted underline-offset-4",
            // En las listas no ocupa lugar: aparece con el foco, para el teclado y el lector de pantalla.
            whoVisible ? "inline-flex min-h-11 basis-full px-2" : "sr-only focus-visible:not-sr-only focus-visible:inline-flex focus-visible:min-h-11 focus-visible:px-2"
          )}
        >
          Ver quién reaccionó
        </button>
      ) : null}
    </div>
  );
}

/** Un grupo de celdas de la grilla: un botón de 44 px por emoji. La que ya pusiste va apretada. */
export function ReactionCells({ label, emojis, mine, onToggle }: { label: string; emojis: readonly ReactionEmoji[]; mine: ReadonlySet<ReactionEmoji>; onToggle: (emoji: ReactionEmoji) => void }) {
  return (
    <div role="group" aria-label={label} className="game-rx-grid">
      {emojis.map((emoji) => (
        <button key={emoji} type="button" className="game-rx-cell" aria-pressed={mine.has(emoji)} aria-label={`Reaccionar con ${emoji}`} onClick={() => onToggle(emoji)}>
          <span aria-hidden>{emoji}</span>
        </button>
      ))}
    </div>
  );
}
