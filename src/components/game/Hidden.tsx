import { Scallop } from "@/src/components/ui";
import "./game.css";

/** Donde irían los puntos. */
export function HiddenChip({ label = "Puntos tapados" }: { label?: string }) {
  return (
    <span role="img" aria-label={label} className="game-hidden-chip font-number">
      ?
    </span>
  );
}

/** Donde iría la medalla del puesto. */
export function HiddenMedal({ size = 32, label = "Puesto tapado" }: { size?: number; label?: string }) {
  return (
    <span role="img" aria-label={label} className="game-hidden-medal font-number" style={{ width: size, height: size, fontSize: size * 0.5 }}>
      <Scallop className="absolute inset-0 size-full" />
      <span className="relative">?</span>
    </span>
  );
}
