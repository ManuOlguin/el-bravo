/** Qué temporada dibuja la página del grupo y cuáles se pueden editar. Puro. */
import type { SeasonSummary } from "@/src/features/season/types";

export type PanelState<P extends SeasonSummary = SeasonSummary> =
  /** `next`: la que viene, debajo de la actual. Sola, es el módulo principal. */
  | { kind: "in-play" | "unpublished"; season: SeasonSummary; next: SeasonSummary | null }
  | { kind: "upcoming"; season: SeasonSummary; next: null }
  | { kind: "published"; season: P; next: null }
  | { kind: "none"; next: null };

export function panelState<P extends SeasonSummary>(current: SeasonSummary | null, upcoming: SeasonSummary | null, published: P | null): PanelState<P> {
  if (current) return { kind: current.status === "active" ? "in-play" : "unpublished", season: current, next: upcoming };
  if (upcoming) return { kind: "upcoming", season: upcoming, next: null };
  if (published) return { kind: "published", season: published, next: null };
  return { kind: "none", next: null };
}

export type EditableSeason = { label: string; season: SeasonSummary };

/** Una terminada la puede corregir el dueño hasta que se cierra; la que está en juego y la próxima, cualquier admin. */
export function editableSeasons(current: SeasonSummary | null, upcoming: SeasonSummary | null, isOwner: boolean): EditableSeason[] {
  const out: EditableSeason[] = [];
  if (current && (current.status === "active" || (current.status === "ended" && isOwner))) out.push({ label: "Editar la temporada", season: current });
  if (upcoming) out.push({ label: current ? "Editar la próxima temporada" : "Editar la temporada", season: upcoming });
  return out;
}
