import "./game.css";

/** La llama de la racha, de dos colores. `off`: la racha se cortó. Toma `--flame` del módulo (`tone-met`). */
export function Flame({ size = 32, off }: { size?: number; off?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <path className="game-flame" data-off={off || undefined} d="M25 3c2 8 15 13 15 26a16 16 0 0 1-32 0c0-7 4-11 7-15 1 3 2 5 4 6 2-5 1-11 6-17z" />
      {off ? null : <path fill="var(--color-cream)" d="M24.5 23c1 5 7 7 7 13a7.5 7.5 0 0 1-15 0c0-5 5-7 8-13z" />}
    </svg>
  );
}
