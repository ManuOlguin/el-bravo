import { cn, EmptyFigure, toneClass, type EmptyPose, type Tone } from "@/src/components/ui";

export type FigurePose = EmptyPose;
export type FigureProps = {
  pose: FigurePose;
  /** Hace falta fuera de un módulo de color: en `Card` gris o sobre la pantalla. Sin él toma los dos trazos del módulo. */
  tone?: Tone;
  size?: number;
};

/** El muñeco de W0-A con el color a elección. Decorativo. */
export function Figure({ pose, tone, size }: FigureProps) {
  const figure = <EmptyFigure pose={pose} size={size} />;
  // De `tone-*` se usan los dos trazos; el fondo no.
  return tone ? <span className={cn("inline-block", toneClass[tone], "bg-transparent! bg-none!")}>{figure}</span> : figure;
}
