"use client";
// Sección "Festejo post-entreno" del catálogo /dev/ui: la secuencia completa con datos de ejemplo, sin DB.
import { useState } from "react";
import { Button } from "@/src/components/ui";
import { buildCelebrationSteps } from "@/src/features/workout/celebration";
import { Celebration } from "@/src/features/workout/celebration/Celebration";
import type { Celebration as CelebrationData, MiniStanding } from "@/src/features/workout/types";
import type { ScoringEffect } from "@/src/server/scoring/types";
import type { BadgeChange } from "@/src/server/badges/types";

const SCORING: ScoringEffect[] = [
  { seasonId: "s1", seasonName: "Temporada de verano", groupId: "g1", groupName: "Los Bravos", activityPoints: 26, activityReason: null, totalBefore: 288, totalAfter: 334, rankBefore: 3, rankAfter: 1 },
  { seasonId: "s2", seasonName: "Liga del laburo", groupId: "g2", groupName: "Oficina", activityPoints: 26, activityReason: null, totalBefore: 120, totalAfter: 146, rankBefore: 2, rankAfter: 2 },
];

const BADGES: BadgeChange[] = [
  { code: "GYM_RAT", name: "Gym Rat", iconKey: "dumbbell", levelBefore: 1, levelAfter: 2, progressBefore: 49, progressAfter: 50, nextThreshold: 150, floor: 50, maxLevel: 4, unit: { one: "entrenamiento", many: "entrenamientos" } },
  { code: "CORRE_FORREST", name: "Corre Forrest", iconKey: "run", levelBefore: 0, levelAfter: 0, progressBefore: 3, progressAfter: 4, nextThreshold: 5, floor: 0, maxLevel: 4, unit: { one: "entrenamiento", many: "entrenamientos" } },
  { code: "MARATONISTA", name: "Maratonista", iconKey: "clock", levelBefore: 0, levelAfter: 0, progressBefore: 445, progressAfter: 505, nextThreshold: 600, floor: 0, maxLevel: 4, unit: { one: "min", many: "min" } },
];

const row = (userId: string, name: string, rank: number, points: number, weekDays: number): MiniStanding => ({
  userId,
  who: { id: userId, name, initials: name[0], you: userId === "me" },
  hasProfile: true,
  state: "active",
  rank,
  points,
  weekDays,
  weeksMet: [true],
  totalDays: null,
  stats: null,
});

const rival = (id: string, name: string, points: number) => { const { who } = row(id, name, 1, points, 0); return { who, points }; };

const WEEK = {
  done: 3,
  goal: 3,
  countsDays: true,
  counted: true,
  justMet: true,
  perfectStreak: 4,
  today: "2026-12-27",
  days: ["21", "22", "23", "24", "25", "26", "27"].map((d) => ({ date: `2026-12-${d}`, count: ["22", "24", "27"].includes(d) ? 1 : 0 })),
};

const CELEBRATION: CelebrationData = {
  today: true,
  workoutNumber: 42,
  week: WEEK,
  records: [
    { exerciseId: "bench", exerciseName: "Press de banca", weightKg: 85, reps: 5, previousKg: 80 },
    { exerciseId: "squat", exerciseName: "Sentadillas", weightKg: 102.5, reps: 6, previousKg: 100 },
  ],
  standings: [
    // Subió de 3.º a 1.º: pasó a Beto y a Caro.
    { seasonId: "s1", meId: "me", weeklyGoal: 3, rows: [row("me", "Ana", 1, 334, 3), row("beto", "Beto", 2, 310, 2), row("caro", "Caro", 3, 295, 3)], passed: ["Beto", "Caro"], ahead: null, place: null, rivals: [rival("beto", "Beto", 310), rival("caro", "Caro", 295)] },
    { seasonId: "s2", meId: "me", weeklyGoal: 3, rows: [row("lu", "Lucía", 1, 180, 3), row("me", "Ana", 2, 146, 3), row("tomi", "Tomi", 3, 90, 1)], passed: [], ahead: { name: "Lucía", gap: 34, gapBefore: 60 }, place: null, rivals: [rival("lu", "Lucía", 180), rival("tomi", "Tomi", 90)] },
  ],
  points: [
    {
      seasonId: "s1", seasonName: "Temporada de verano", groupId: "g1", groupName: "Los Bravos", total: 26, week: { met: true, points: 20, bonus: 0 }, reason: null, sharedDay: false, dayMinutes: 62, minDailyMinutes: 20,
      rows: [{ label: "El día", points: 10 }, { label: "1 h 2 min", points: 16 }],
    },
    {
      seasonId: "s2", seasonName: "Liga del laburo", groupId: "g2", groupName: "Oficina", total: 26, week: null, reason: null, sharedDay: false, dayMinutes: 62, minDailyMinutes: 20,
      rows: [{ label: "El día", points: 10 }, { label: "1 h 2 min", points: 16 }],
    },
  ],
};
const NO_POINTS: ScoringEffect = { ...SCORING[0], totalAfter: 288, activityPoints: 0, rankAfter: 3 };

/** Un paso de temporada con los puntos tapados. */
const masked = (mode: "chase" | "hidden", passed: string | null) => {
  const me = { ...row("me", "Fede", passed ? 2 : 3, 1441, 3), weeksMet: [true, true, false, true] };
  const other = { ...row("nacho", "Maximiliano", passed ? 1 : 2, 1490, 3), weeksMet: [false, true, true, true] };
  const e: ScoringEffect = { ...SCORING[0], totalBefore: 1395, totalAfter: 1441, rankBefore: passed ? 3 : null, rankAfter: mode === "chase" ? me.rank : 0 };
  const place = { mode, me: mode === "chase" ? me : { ...me, rank: null }, above: mode === "chase" ? { row: other, gap: 49 } : null, passed, totalWeeks: 6 };
  return buildCelebrationSteps([e], [], { ...CELEBRATION, records: [], standings: [{ ...CELEBRATION.standings[0], rows: [], rivals: [], passed: [], place }] });
};

const VARIANTS = {
  "al de arriba": masked("chase", null),
  "al de arriba, pasaste": masked("chase", "Nacho"),
  nadie: masked("hidden", null),
  completo: buildCelebrationSteps(SCORING, [BADGES[0], { ...BADGES[1], levelAfter: 1, progressAfter: 5, nextThreshold: 25 }, BADGES[2]], CELEBRATION),
  "una temporada": buildCelebrationSteps([SCORING[1]], [BADGES[0]], {
    ...CELEBRATION,
    week: { ...WEEK, done: 2, justMet: false, days: WEEK.days.slice(0, 6).concat({ date: "2026-12-27", count: 0 }), today: "2026-12-24" },
    records: CELEBRATION.records.slice(0, 1),
  }),
  "sin temporadas": buildCelebrationSteps([], [], { ...CELEBRATION, workoutNumber: 1, week: null, records: [], standings: [], points: [] }),
  "tope del día": buildCelebrationSteps([NO_POINTS], [], { ...CELEBRATION, week: null, records: [], points: [{ ...CELEBRATION.points[0], total: 0, rows: [], week: null }] }),
  "ya guardado": buildCelebrationSteps([], [], null, true),
};

export function CelebrationSection() {
  const [open, setOpen] = useState<keyof typeof VARIANTS | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(VARIANTS) as (keyof typeof VARIANTS)[]).map((k) => (
        <Button key={k} variant="secondary" size="sm" onClick={() => setOpen(k)}>
          Festejo: {k}
        </Button>
      ))}
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg">
          <Celebration steps={VARIANTS[open]} summary={{ durationMinutes: 62, exercises: 4, sets: 16, volumeKg: 5400 }} title="Piernas" onDone={() => setOpen(null)} />
        </div>
      )}
    </div>
  );
}
