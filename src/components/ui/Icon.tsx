/**
 * El único juego de íconos. Línea gruesa de 24 px que hereda el color; los de actividad (`sport-*`) son dibujos
 * de 48 con una bola, que se pinta con `--icon-ball` si está definida. Un ícono solo siempre lleva nombre en su botón.
 */
type Glyph = {
  d: string;
  /** Lado del viewBox. Por defecto, 24. */
  box?: 48;
  stroke?: number;
  /** Relleno además de trazo. */
  solid?: boolean;
  /** Bolas: [x, y, radio]. */
  balls?: [number, number, number][];
};

const glyphs = {
  // Navegación
  home: { d: "M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" },
  groups: {
    d: "M9 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM2.5 20c.3-3.7 2.9-5.7 6.5-5.7s6.2 2 6.5 5.7M16.5 4.7a3.4 3.4 0 0 1 0 6.3M18.3 14.8c1.9.7 3 2.4 3.2 5.2",
  },
  plus: { d: "M12 5v14M5 12h14" },
  stats: { d: "M5 20v-7M12 20V4M19 20V9.5" },
  profile: { d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.5-4 3.3-6 7.5-6s7 2 7.5 6" },
  bell: { d: "M6 10.5a6 6 0 0 1 12 0c0 4.5 2 6 2 6.5H4c0-.5 2-2 2-6.5zM10 20.3c.5.5 1.2.7 2 .7s1.5-.2 2-.7" },
  "bell-off": { d: "M6 10.5a6 6 0 0 1 12 0c0 4.5 2 6 2 6.5H4c0-.5 2-2 2-6.5zM10 20.3c.5.5 1.2.7 2 .7s1.5-.2 2-.7M3.5 3.5l17 17" },
  settings: {
    d: "M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9M15.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  },
  // El engranaje de la cabecera: ocho dientes y el agujero, en un solo trazo.
  gear: {
    d: "M9.90 5.22L10.41 2.74L13.59 2.74L14.10 5.22L15.31 5.72L17.43 4.32L19.68 6.57L18.28 8.69L18.78 9.90L21.26 10.41L21.26 13.59L18.78 14.10L18.28 15.31L19.68 17.43L17.43 19.68L15.31 18.28L14.10 18.78L13.59 21.26L10.41 21.26L9.90 18.78L8.69 18.28L6.57 19.68L4.32 17.43L5.72 15.31L5.22 14.10L2.74 13.59L2.74 10.41L5.22 9.90L5.72 8.69L4.32 6.57L6.57 4.32L8.69 5.72zM12 14.9a2.9 2.9 0 1 0 0-5.8 2.9 2.9 0 0 0 0 5.8z",
  },
  search: { d: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20.5 20.5" },
  // Flechas
  "chevron-right": { d: "M9 5.5l6.5 6.5L9 18.5" },
  "chevron-left": { d: "M15 5.5L8.5 12l6.5 6.5" },
  "chevron-down": { d: "M5.5 9l6.5 6.5L18.5 9" },
  "chevron-up": { d: "M5.5 15L12 8.5l6.5 6.5" },
  "arrow-up": { d: "M12 19V6M6 11.5L12 5.5l6 6" },
  "arrow-down": { d: "M12 5v13M6 12.5l6 6 6-6" },
  // Acciones
  check: { d: "M5 12.8l4.5 4.4L19 7.5" },
  minus: { d: "M6 12h12" },
  close: { d: "M6 6l12 12M18 6L6 18" },
  more: { d: "M5.5 12h0M12 12h0M18.5 12h0", stroke: 4 },
  // La manija de una fila que se arrastra.
  grip: { d: "M5 7.5h14M5 12h14M5 16.5h14" },
  pencil: { d: "M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z" },
  share: { d: "M12 15V4M7.5 8L12 3.5 16.5 8M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13" },
  trash: { d: "M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" },
  swap: { d: "M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" },
  retry: { d: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" },
  play: { d: "M8 5.8v12.4L18.3 12z", stroke: 3, solid: true },
  // Dos barras de punta redonda y un cuadrado de esquinas redondas: del mismo peso que `play`.
  pause: { d: "M8.5 5.5v13M15.5 5.5v13", stroke: 4.5 },
  stop: { d: "M7 7h10v10H7z", stroke: 3, solid: true },
  // Cosas
  clock: { d: "M12 20.5a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8.5v4.2l2.7 1.8M9.5 2h5" },
  history: { d: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7.5V12l3 2" },
  calendar: {
    d: "M5.5 6h13A1.5 1.5 0 0 1 20 7.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6zM4 10.5h16M8 3.5V6M16 3.5V6",
  },
  camera: {
    d: "M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
  },
  image: {
    d: "M5.5 4.5h13A1.5 1.5 0 0 1 20 6v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5zM4.5 17l5-5 4 4 2.5-2.5 3.5 3.5M15.5 8.5h0",
  },
  file: { d: "M6.5 3.5H14L18.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5zM13.5 4v4.5H18M9 13h6M9 16.5h4" },
  // Dos eslabones: ejercicios unidos.
  link: { d: "M10 14.2a4.4 4.4 0 0 0 6.3 0l3.2-3.2a4.4 4.4 0 0 0-6.3-6.3l-1.2 1.2M14 9.8a4.4 4.4 0 0 0-6.3 0L4.5 13a4.4 4.4 0 0 0 6.3 6.3l1.2-1.2" },
  clip: { d: "M19 11.5l-7.5 7.5a4.5 4.5 0 0 1-6.4-6.4l8-8a3 3 0 0 1 4.3 4.3l-7.8 7.8a1.5 1.5 0 0 1-2.2-2.2l7-7" },
  lock: {
    d: "M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5zM8 10.5V7.5a4 4 0 0 1 8 0v3",
  },
  eye: {
    d: "M2.5 12c2.2-4.3 5.4-6.5 9.5-6.5s7.3 2.2 9.5 6.5c-2.2 4.3-5.4 6.5-9.5 6.5S4.7 16.3 2.5 12zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z",
  },
  alert: { d: "M12 4.5L21 19.5H3zM12 10v4M12 16.8h0" },
  flame: { d: "M12 3c1 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2.9-3.7 2.2-4.9.2 1.7 1 2.7 2.1 2.7C10.3 8.3 11 5.5 12 3z" },
  trophy: { d: "M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4c0 3.3 1.2 5 3.8 5.3M16.5 5.5H20c0 3.3-1.2 5-3.8 5.3M12 14v4M8 20h8" },
  sparkle: { d: "M12 4l1.9 6.1L20 12l-6.1 1.9L12 20l-1.9-6.1L4 12l6.1-1.9z" },
  // Actividades
  "sport-strength": { box: 48, d: "M9 24h30M13 13v22M35 13v22" },
  "sport-running": { box: 48, d: "M29 19 21 29l8 5-3 9M21 29l-9 6M15 20l14-1 7 7", balls: [[33, 9, 5]] },
  "sport-football": { box: 48, d: "M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34z", balls: [[24, 24, 6]] },
  "sport-cycling": {
    box: 48,
    d: "M11 27a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM37 27a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM16 31l8-13 8 9M24 18h8",
    balls: [[30, 8, 5]],
  },
  "sport-yoga": { box: 48, d: "M24 19v12M8 28l16-8 16 8M9 40c7-8 23-8 30 0", balls: [[24, 9, 5]] },
  "sport-swimming": { box: 48, d: "M5 38c6-6 13-6 19 0s13 6 19 0M10 27l13-9 9 9", balls: [[38, 17, 5]] },
  "sport-walking": { box: 48, d: "M23 18v13l-7 12M23 31l9 12M23 19l9 8", balls: [[25, 8, 5]] },
  "sport-rowing": { box: 48, d: "M6 41h36M12 31l12-3 6-11M24 28l12 6M19 19l11-2", balls: [[33, 8, 5]] },
  "sport-generic": { box: 48, d: "M24 9v30M11 16.5l26 15M37 16.5l-26 15" },
  "sport-other": {
    box: 48,
    d: "",
    balls: [
      [10, 24, 5],
      [24, 24, 5],
      [38, 24, 5],
    ],
  },
} satisfies Record<string, Glyph>;

export type IconName = keyof typeof glyphs;
export const iconNames = Object.keys(glyphs) as IconName[];

export function Icon({
  name,
  size = 24,
  filled = false,
  className,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
  className?: string;
}) {
  const g: Glyph = glyphs[name];
  const box = g.box ?? 24;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${box} ${box}`}
      aria-hidden="true"
      className={className}
      fill={filled || g.solid ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={g.stroke ?? (box === 48 ? 6 : 2.4)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {g.d ? <path d={g.d} /> : null}
      {g.balls?.map(([cx, cy, r]) => (
        <circle key={cx} cx={cx} cy={cy} r={r} fill="var(--icon-ball, currentColor)" stroke="none" />
      ))}
    </svg>
  );
}
