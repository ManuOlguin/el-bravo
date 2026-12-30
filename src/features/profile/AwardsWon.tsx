import { Card, Icon } from "@/src/components/ui";
import type { AwardWon } from "./data";

/** Lo que ganó en temporadas con los resultados publicados. Sin premios no se dibuja. */
export function AwardsWon({ awards }: { awards: AwardWon[] }) {
  if (awards.length === 0) return null;
  return (
    <Card as="section" tone={awards.length > 1 ? "blue" : "gray"} title="Ganado en temporadas">
      <ul className="mt-2.5 grid gap-2.5">
        {awards.map((a) => (
          <li key={a.id} className="flex min-h-11 items-center gap-3">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-scrim/30 text-gold">
              <Icon name="trophy" size={22} />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-ui-sm break-words">{a.name}</b>
              <span className="block text-ui-xs text-on-tone">{a.seasonName}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
