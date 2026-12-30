/** Los dibujos de las insignias por `iconKey`, de 24 px. Toman `currentColor`. Sin dibujo propio, la medalla. */
type Drawing = { d: string; ball?: [number, number, number] };

const DRAWINGS: Record<string, Drawing> = {
  flame: { d: "M5 13l4.5 4.5L19 7" },
  dumbbell: { d: "M4 12h16M7 7v10M17 7v10" },
  bolt: { d: "M13 3 6 13.5h5L10.5 21 18 10h-5.5z" },
  clock: { d: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 1.5" },
  leg: { d: "M10 10l-5 4 3 6M14 10l5 4-3 6", ball: [12, 5.5, 2.8] },
  abs: { d: "M8 6h2M14 6h2M8 12h2M14 12h2M8 18h2M14 18h2" },
  compass: { d: "M12 4v16M5 8l14 8M19 8 5 16" },
  run: { d: "M8 9.5l6-.5-3.5 5 4 2.5-1.5 4M10.5 14 5 17", ball: [16, 5, 2.4] },
  sunrise: { d: "M3 18h18M7 18a5 5 0 0 1 10 0M12 5v3M5 9l1.5 1.5M19 9l-1.5 1.5" },
  medal: { d: "M12 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.5 11 6 3h4l2 5 2-5h4l-2.5 8" },
};

export function BadgeIcon({ iconKey, size = 28, className }: { iconKey: string | null; size?: number; className?: string }) {
  const { d, ball } = DRAWINGS[iconKey ?? ""] ?? DRAWINGS.medal;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={d} />
      {ball ? <circle cx={ball[0]} cy={ball[1]} r={ball[2]} fill="currentColor" stroke="none" /> : null}
    </svg>
  );
}
