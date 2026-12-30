"use client";

import { useState } from "react";
import { DETAIL_FIT, ReactionPills, ROW_FIT, SUGGESTED_REACTIONS } from "@/src/components/game";
import { cn, toast } from "@/src/components/ui";
import { orOffline } from "@/src/features/group/offline";
import { toggleReactionAction } from "@/src/server/actions/social";
import type { ActionResult } from "@/src/server/http/result";
import { keepOrder, toggleInSummary, type ReactionEmoji, type ReactionSummary } from "@/src/server/social/reaction-types";
import { ReactionSheet, type ReactionSheetView } from "./ReactionSheet";
import { recentReactions } from "./recent-reactions";

type ToggleFn = (activityId: string, emoji: ReactionEmoji) => Promise<ActionResult<{ summary: ReactionSummary }>>;

/**
 * Reacciones de un entrenamiento. Tocar una ficha alterna la tuya (optimista; si falla, se revierte con un toast).
 * "+" abre la grilla. Mantener apretada una ficha, "+N" o "Ver quién reaccionó" abren quién puso cada una.
 */
export function ReactionBar({
  activityId,
  initial,
  viewer,
  own = false,
  all = false,
  action = toggleReactionAction,
  onChange,
  className,
}: {
  activityId: string;
  initial: ReactionSummary;
  viewer: { id: string; name: string | null };
  /** El entrenamiento es tuyo: no se sugieren reacciones. */
  own?: boolean;
  /** El detalle de un entrenamiento: todas las que entren en dos renglones, y "Ver quién reaccionó" a la vista. */
  all?: boolean;
  /** Para demos: reemplaza la Server Action. */
  action?: ToggleFn;
  /** Avisa lo que quedó guardado, para quien muestra las mismas reacciones en dos lugares. */
  onChange?: (summary: ReactionSummary) => void;
  className?: string;
}) {
  const [summary, setSummary] = useState(initial);
  // Sin useTransition/useOptimistic a propósito, como en `FollowButton`: React junta la transición con las del router. Hasta
  // que contestaba el servidor, el atrás del teléfono cambiaba la dirección y la pantalla seguía siendo la del entrenamiento.
  const [sending, setSending] = useState<ReactionEmoji[]>([]);
  const optimistic = sending.reduce((cur, emoji) => toggleInSummary(cur, emoji, viewer), summary);
  const [view, setView] = useState<ReactionSheetView | null>(null);
  const reactions = optimistic.map((s) => ({ emoji: s.emoji, count: s.count }));
  const mine = optimistic.filter((s) => s.mine).map((s) => s.emoji);

  function toggle(emoji: ReactionEmoji) {
    const adding = !mine.includes(emoji);
    setView(null);
    void send(emoji, adding);
  }

  async function send(emoji: ReactionEmoji, adding: boolean) {
    setSending((all) => [...all, emoji]);
    const r = await orOffline(action(activityId, emoji));
    // Sale una sola: la misma ficha pudo tocarse dos veces.
    setSending((all) => all.filter((_, i) => i !== all.indexOf(emoji)));
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    if (adding) recentReactions.push([emoji]);
    // El servidor ordena por cantidad: en pantalla nada cambia de lugar hasta volver a entrar.
    const next = keepOrder(summary, r.data.summary);
    setSummary(next);
    onChange?.(next);
  }

  return (
    <div className={cn("grid grid-cols-1", className)}>
      <ReactionPills
        reactions={reactions}
        mine={mine}
        suggested={own ? [] : SUGGESTED_REACTIONS}
        fit={all ? DETAIL_FIT : ROW_FIT}
        whoVisible={all}
        onToggle={toggle}
        onPick={() => setView({ kind: "pick" })}
        onWho={(emoji) => setView({ kind: "who", emoji: emoji ?? null })}
      />
      <ReactionSheet view={view} onView={setView} onClose={() => setView(null)} summary={optimistic} viewer={viewer} onToggle={toggle} />
    </div>
  );
}
