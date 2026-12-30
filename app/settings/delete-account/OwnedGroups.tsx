import { Card, LinkButton } from "@/src/components/ui";
import type { BlockingGroup } from "@/src/server/account/delete/info";

const TEXT = {
  owner: { title: "Sos dueño de", body: "Antes de borrar tu cuenta, pasale el grupo a otra persona. Después volvé acá." },
  "last-admin": { title: "Sos el único admin de", body: "Antes de borrar tu cuenta, nombrá a otro admin. Después volvé acá." },
};

/** Mientras seas dueño de un grupo con gente, no hay formulario: primero se pasa el grupo. */
export function OwnedGroups({ groups }: { groups: BlockingGroup[] }) {
  return (
    <div className="grid grid-cols-1 gap-3">
      {groups.map((g, i) => (
        <Card key={g.id} title={`${TEXT[g.why].title} ${g.name}`}>
          <p className="mt-1.5 text-ui-sm text-on-tone">{TEXT[g.why].body}</p>
          <LinkButton href={`/group/${g.id}`} variant={i === 0 ? "primary" : "secondary"} size="lg" fullWidth className="mt-3.5 py-2 wrap-anywhere">
            Ir a {g.name}
          </LinkButton>
        </Card>
      ))}
    </div>
  );
}
