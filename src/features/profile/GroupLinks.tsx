import { Card, ListRow } from "@/src/components/ui";
import { count } from "./labels";

/** Los grupos que no salieron más arriba con su temporada. Sin grupos no se dibuja. */
export function GroupLinks({ title, groups }: { title: string; groups: { id: string; name: string; members: number }[] }) {
  if (groups.length === 0) return null;
  return (
    <Card as="section" title={title} className="[&_h2]:text-pink">
      <ul className="mt-1.5 grid gap-1">
        {groups.map((g) => (
          <ListRow key={g.id} className="px-0" href={`/group/${g.id}`} title={g.name} detail={count(g.members, "miembro", "miembros")} />
        ))}
      </ul>
    </Card>
  );
}
