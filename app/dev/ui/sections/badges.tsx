// Sección "Insignias" del catálogo /dev/ui. Datos de ejemplo, sin DB.
import { Medal } from "@/src/components/ui";
import { BadgeGrid, BadgeRing } from "@/src/features/badges";
import type { UserBadgeView } from "@/src/server/badges/types";

const TZ = "America/Argentina/Buenos_Aires";

function sample(code: string, name: string, description: string, iconKey: string, progress: number, thresholds: number[]): UserBadgeView {
  const level = thresholds.filter((t) => t <= progress).length;
  const at = level ? new Date("2026-12-10T21:00:00Z") : null;
  return {
    code, name, description, iconKey, level, progress, maxLevel: thresholds.length, nextThreshold: thresholds[level] ?? null, achievedAt: at,
    levels: thresholds.map((threshold, i) => ({ level: i + 1, threshold, achievedAt: i < level ? at : null })),
  };
}

const SAMPLES = [
  sample("IMPARABLE", "Imparable", "Tu mejor racha de semanas cumpliendo tu objetivo.", "bolt", 26, [4, 8, 16, 26]),
  sample("EL_PERSISTENTE", "El Persistente", "Entrenamientos registrados en total.", "flame", 240, [10, 50, 150, 300]),
  sample("LUNES_SIN_EXCUSAS", "Lunes sin Excusas", "Lunes en los que entrenaste.", "flag", 18, [4, 12, 30, 60]),
  sample("LA_GRUA", "La Grúa", "Kilos levantados en total (repeticiones por peso).", "weight", 92000, [10000, 100000, 500000, 2000000]),
  sample("TODOTERRENO", "Todoterreno", "Tipos de actividad distintos que probaste.", "compass", 2, [3, 5, 8, 12]),
  sample("EL_TIBURON", "El Tiburón", "Veces que fuiste a nadar.", "swim", 0, [5, 25, 75, 150]),
];

export function BadgesSection() {
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-bold uppercase tracking-wide text-fg-subtle">Insignias</h2>
      <BadgeGrid badges={SAMPLES} own tz={TZ} />
      <p className="text-ui-sm text-fg-muted">Rango de una insignia y puesto de una temporada</p>
      <div className="flex flex-wrap gap-3">
        <BadgeRing iconKey="bolt" level={3} progress={0.3} />
        <BadgeRing iconKey="bolt" level={2} progress={0.6} />
        <BadgeRing iconKey="bolt" level={1} progress={0.85} />
        {[1, 2, 3].map((rank) => (
          <Medal key={rank} rank={rank} size={64} />
        ))}
      </div>
    </section>
  );
}
