/** El muñeco de los estados vacíos: una bola y trazos gordos. Toma los dos trazos (`--figure-*`) del módulo donde está. */
export type EmptyPose = "wave" | "podium" | "lift" | "search" | "clock" | "chart" | "sit" | "fall" | "jump";

const poses: Record<EmptyPose, { back: string; front: string; ball: [number, number] }> = {
  wave: { back: "M80 184v-60", front: "M80 116 38 148M80 116l48-50", ball: [76, 60] },
  podium: { back: "M80 148v-32", front: "M80 110 36 66M80 110l44-44", ball: [80, 50] },
  lift: { back: "M80 178v-58", front: "M80 118 34 92V44M80 118l46-26V44", ball: [80, 70] },
  search: { back: "M62 178v-60", front: "M62 112l42-14M62 112l-30 26", ball: [62, 62] },
  clock: { back: "M54 184v-62", front: "M54 116l36-10M54 116l-26 28", ball: [54, 62] },
  chart: { back: "M48 184v-62", front: "M48 116l40-18M48 116l-22 30", ball: [48, 62] },
  sit: { back: "M126 172H60v-52", front: "M60 116l38 28M60 116 34 150", ball: [58, 64] },
  fall: { back: "M30 166h62", front: "M94 162l18-38M94 162 70 126", ball: [128, 158] },
  jump: { back: "M80 126 50 182M80 126l30 56", front: "M80 114 38 74M80 114l42-40", ball: [80, 54] },
};

export function EmptyFigure({ pose, size = 112, className }: { pose: EmptyPose; size?: number; className?: string }) {
  const { back, front, ball } = poses[pose];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 200"
      aria-hidden="true"
      className={className}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="26"
    >
      <path d={back} stroke="var(--figure-back)" />
      <path d={front} stroke="var(--figure-front)" />
      <circle cx={ball[0]} cy={ball[1]} r="23" fill="var(--color-primary)" />
      {pose === "search" ? <circle cx="122" cy="84" r="20" stroke="var(--color-cream)" strokeWidth="11" /> : null}
      {pose === "podium" ? <path d="M30 180h100" stroke="var(--color-cream)" strokeWidth="28" /> : null}
      {pose === "lift" ? <path d="M20 26h120" stroke="var(--color-cream)" strokeWidth="18" /> : null}
      {pose === "clock" ? (
        <>
          <circle cx="116" cy="92" r="26" stroke="var(--color-cream)" strokeWidth="11" />
          <path d="M116 78v14l10 8" stroke="var(--color-cream)" strokeWidth="8" />
        </>
      ) : null}
      {pose === "chart" ? <path d="M104 186v-34M138 186v-78" stroke="var(--color-cream)" strokeWidth="24" /> : null}
      {pose === "fall" ? <path d="M18 96l96-22" stroke="var(--color-cream)" strokeWidth="16" /> : null}
    </svg>
  );
}
