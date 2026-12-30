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
  "calendar-check": { d: "M5 7h14v13H5zM5 11h14M9 4v4M15 4v4M9.5 15.5l2 2 3.5-4" },
  star: { d: "M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z" },
  hourglass: { d: "M7 4h10M7 20h10M8 4c0 4 8 5 8 8s-8 4-8 8M16 4c0 4-8 5-8 8s8 4 8 8" },
  back: { d: "M4.5 6h15l-3.5 13H8zM12 6v13M8 10.5l4 2 4-2" },
  arm: { d: "M5 18v-5l5-2 2-6 3 1-1.5 5c3 0 5 2.5 5 7z" },
  chest: { d: "M4 8c1 7 6 7 8 3 2 4 7 4 8-3M12 5v6" },
  shoulders: { d: "M3 16c0-5 4-8 9-8s9 3 9 8M8 13v6M16 13v6" },
  weight: { d: "M9.5 8a2.5 2.5 0 1 1 5 0M7 8h10l2.5 12h-15z" },
  grid: { d: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z" },
  bike: { d: "M6 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM18 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM6 16.5l4-9h4l4 9M9 5h3" },
  swim: { d: "M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0M7 11l5-4 4 4", ball: [17.5, 6, 2.2] },
  mountain: { d: "M3 19l6-11 4 6 2.5-3.5L21 19z" },
  yoga: { d: "M12 9v5M5 19c3-3 11-3 14 0M6 12l6 2 6-2", ball: [12, 5.5, 2.4] },
  ball: { d: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9l3 2.2-1.2 3.6h-3.6L9 11.2z" },
  moon: { d: "M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z" },
  sun: { d: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" },
  flag: { d: "M6 21V4M6 5h12l-2.5 4 2.5 4H6" },
  heart: { d: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" },
  burst: { d: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" },
  camera: { d: "M4 8h4l1.5-2h5L16 8h4v11H4zM12 11a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z" },
  copy: { d: "M9 9h10v11H9zM5 15V4h10" },
  ticket: { d: "M4 8h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM10 8v10" },
  podium: { d: "M9 20V8h6v12M3 20v-7h6M15 20v-9h6v9M2 20h20" },
  crown: { d: "M4 18h16M4.5 18 3 8l5 4 4-7 4 7 5-4-1.5 10" },
  trophy: { d: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5c0 3 1 4 3 4M16 6h3c0 3-1 4-3 4M12 13v4M8 20h8" },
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
