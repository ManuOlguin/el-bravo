import { cn } from "@/src/components/ui";
import { coverClass, coverFor, type CoverFigure } from "./cover";
import type { RoutineRef } from "./types";
import "./game.css";

type Stroke = { d: string; width: number; bright?: boolean };

/** Las ocho figuras suavizadas que eligió Manu. La de piernas es la zancada. */
const FIGURES: Record<CoverFigure, { strokes: Stroke[]; ball: [number, number, number] }> = {
  legs: {
    strokes: [
      { d: "M96 118C80 140 58 160 30 172", width: 36 },
      { d: "M104 66c0 16-2 32-2 50 20 2 44 8 48 28 3 16 0 32-2 46", width: 38, bright: true },
    ],
    ball: [108, 30, 25],
  },
  push: {
    strokes: [
      { d: "M28 192c20-22 42-50 60-66 9-8 19-7 28 2 22 22 42 44 60 58", width: 36 },
      { d: "M22 142c22-24 46-54 66-70 9-7 19-6 28 3 24 24 44 44 62 54", width: 36, bright: true },
    ],
    ball: [106, 26, 25],
  },
  pull: {
    strokes: [
      { d: "M22 26c-2 42-6 96 30 126 32 26 86 24 112-12 16-22 16-58 14-88", width: 34 },
      { d: "M66 30c-1 28-5 62 12 82 15 18 44 17 55-3 8-14 6-38 5-54", width: 34, bright: true },
    ],
    ball: [103, 50, 17],
  },
  arms: {
    strokes: [
      { d: "M97 188c0-18 3-34 4-52", width: 46 },
      { d: "M101 130c-30 2-62-6-68-34-4-18-1-36 3-52", width: 38, bright: true },
      { d: "M101 130c28 2 60-8 64-34 2-14 0-26-5-38", width: 38, bright: true },
    ],
    ball: [103, 60, 27],
  },
  core: {
    strokes: [
      { d: "M150 46A75 75 0 1 0 172 82", width: 32 },
      { d: "M60 102c2 26 22 44 46 42 20-2 34-18 36-38", width: 30, bright: true },
    ],
    ball: [97, 82, 20],
  },
  full: {
    strokes: [
      { d: "M44 186c16-24 36-52 52-66 8-7 17-5 24 4 14 18 28 40 38 58", width: 38 },
      { d: "M22 46c22 24 50 50 74 64 9 5 17 3 25-4 20-16 38-32 56-44", width: 38, bright: true },
    ],
    ball: [104, 42, 27],
  },
  cardio: {
    strokes: [
      { d: "M28 182c10-24 36-42 52-70", width: 34 },
      { d: "M82 182c18-34 58-66 78-110", width: 34 },
      { d: "M134 182c10-20 30-36 42-60", width: 34, bright: true },
    ],
    ball: [82, 48, 28],
  },
  wave: {
    strokes: [
      { d: "M22 172c20-44 52-50 76-12 22 34 58 36 82-2", width: 34 },
      { d: "M20 118c20-46 52-52 76-14 22 36 58 38 82 0", width: 34, bright: true },
    ],
    ball: [144, 42, 25],
  },
};

/** Solo el dibujo. El fondo y los colores los pone un ancestro con `coverClass`. */
export function CoverArt({ figure }: { figure: CoverFigure }) {
  const { strokes, ball } = FIGURES[figure];
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="game-cover-art size-full" strokeLinecap="round" strokeLinejoin="round">
      {strokes.map((s) => (
        <path key={s.d} d={s.d} strokeWidth={s.width} stroke={s.bright ? "var(--cover-vivid)" : "var(--cover-mid)"} />
      ))}
      <circle cx={ball[0]} cy={ball[1]} r={ball[2]} />
    </svg>
  );
}

/** Portada cuadrada, para filas y listas. */
export function RoutineCover({ routine, size = 56 }: { routine: RoutineRef; size?: number }) {
  const { color, figure } = coverFor(routine);
  return (
    <span aria-hidden className={cn("game-cover-thumb", coverClass[color])} style={{ width: size, height: size }}>
      <CoverArt figure={figure} />
    </span>
  );
}
