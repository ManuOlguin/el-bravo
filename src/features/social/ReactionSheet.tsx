"use client";

import Link from "next/link";
import { useState } from "react";
import { ReactionCells } from "@/src/components/game";
import { Avatar, Button, InlineNotice, Sheet, Tabs } from "@/src/components/ui";
import { personName, toWho } from "@/src/lib/person";
import { REACTION_CATEGORIES } from "@/src/server/social/reaction-catalog";
import { MAX_DISTINCT_REACTIONS, REACTION_EMOJIS, type ReactionEmoji, type ReactionSummary } from "@/src/server/social/reaction-types";
import { recentReactions } from "./recent-reactions";
import { whoFilters, whoRows } from "./reaction-who";

export type ReactionSheetView = { kind: "pick" } | { kind: "who"; emoji: ReactionEmoji | null };

type Viewer = { id: string; name: string | null };

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid grid-cols-1 gap-1">
    <h3 className="text-ui-xs font-bold text-fg-muted">{title}</h3>
    {children}
  </section>
);

/** La grilla para elegir. En el tope de emojis distintos, solo las que ya están. */
function Pick({ summary, onToggle, onWho }: { summary: ReactionSummary; onToggle: (emoji: ReactionEmoji) => void; onWho: () => void }) {
  // Se leen al abrir: esto se monta solo con la hoja abierta, ya en el navegador.
  const [recent] = useState(() => recentReactions.get());
  const [tab, setTab] = useState(REACTION_CATEGORIES[0].id);
  const mine = new Set(summary.filter((s) => s.mine).map((s) => s.emoji));
  const category = REACTION_CATEGORIES.find((c) => c.id === tab) ?? REACTION_CATEGORIES[0];
  const who = summary.length ? (
    <Button variant="plain" size="sm" onClick={onWho}>
      Ver quién reaccionó
    </Button>
  ) : null;

  if (summary.length >= MAX_DISTINCT_REACTIONS) {
    return (
      <div className="grid grid-cols-1 gap-3">
        <InlineNotice>Ya hay {MAX_DISTINCT_REACTIONS} reacciones distintas. Sumate a una de estas.</InlineNotice>
        <ReactionCells label="Las que ya están" emojis={summary.map((s) => s.emoji)} mine={mine} onToggle={onToggle} />
        {who}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      {recent.length ? (
        <Part title="Recientes">
          <ReactionCells label="Recientes" emojis={recent} mine={mine} onToggle={onToggle} />
        </Part>
      ) : null}
      <Part title="De siempre">
        <ReactionCells label="De siempre" emojis={REACTION_EMOJIS} mine={mine} onToggle={onToggle} />
      </Part>
      <Tabs
        aria-label="Categorías"
        value={tab}
        onChange={setTab}
        tabs={REACTION_CATEGORIES.map((c) => ({
          id: c.id,
          label: (
            <>
              <span aria-hidden>{c.tab}</span>
              <span className="sr-only">{c.label}</span>
            </>
          ),
        }))}
      />
      <Part title={category.label}>
        <ReactionCells label={category.label} emojis={category.emojis} mine={mine} onToggle={onToggle} />
      </Part>
      {who}
    </div>
  );
}

/** Quién reaccionó: un filtro por emoji y una fila por persona, que abre su perfil. */
function Who({ summary, viewer, emoji, onFilter }: { summary: ReactionSummary; viewer: Viewer; emoji: ReactionEmoji | null; onFilter: (emoji: ReactionEmoji | null) => void }) {
  // Si el emoji del filtro ya no está (alguien lo sacó), se ven todas.
  const active = summary.some((s) => s.emoji === emoji) ? emoji : null;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div role="group" aria-label="Filtrar por reacción" className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5">
        {whoFilters(summary).map((f) => (
          <button
            key={f.emoji ?? "all"}
            type="button"
            className="game-rx-chip text-ui-sm"
            aria-pressed={f.emoji === active}
            aria-label={`${f.emoji ?? "Todas"}, ${f.count}`}
            onClick={() => onFilter(f.emoji)}
          >
            {f.emoji ? <span aria-hidden>{f.emoji}</span> : "Todas"}
            <span className="tabular-nums">{f.count}</span>
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {whoRows(summary, viewer.id, active).map((r) => (
          <li key={r.user.id}>
            {/* `Modal` cierra la hoja antes de navegar (`useSheetLinks`). */}
            <Link href={r.you ? "/profile" : `/u/${r.user.id}`} className="flex min-h-13 flex-wrap items-center gap-x-3 rounded-key active:bg-fg/10">
              <span aria-hidden>
                <Avatar who={toWho(r.user, viewer.id)} size="sm" />
              </span>
              {/* Con muchas reacciones, o la letra grande, las suyas bajan de renglón: el nombre no se aprieta. */}
              <span className="min-w-[min(6.5rem,60%)] flex-1 text-ui-sm font-semibold break-words">{r.you ? "Vos" : personName(r.user)}</span>
              <span className="ml-auto max-w-full text-right text-ui-md">{r.emojis.join(" ")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * La hoja de las reacciones, con dos vistas: elegir un emoji ("+") y ver quién reaccionó (mantener apretada una
 * ficha, "+N" o el botón). Es una sola hoja: pasar de una vista a la otra no suma entradas al historial.
 */
export function ReactionSheet({
  view,
  onView,
  onClose,
  summary,
  viewer,
  onToggle,
}: {
  /** `null`: cerrada. */
  view: ReactionSheetView | null;
  onView: (view: ReactionSheetView) => void;
  onClose: () => void;
  summary: ReactionSummary;
  viewer: Viewer;
  onToggle: (emoji: ReactionEmoji) => void;
}) {
  return (
    <Sheet open={view !== null} onClose={onClose} title={view?.kind === "who" ? "Reacciones" : "Reaccionar"}>
      {view?.kind === "pick" ? <Pick summary={summary} onToggle={onToggle} onWho={() => onView({ kind: "who", emoji: null })} /> : null}
      {view?.kind === "who" ? <Who summary={summary} viewer={viewer} emoji={view.emoji} onFilter={(emoji) => onView({ kind: "who", emoji })} /> : null}
    </Sheet>
  );
}
