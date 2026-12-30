import { Avatar, Card } from "@/src/components/ui";
import type { PublicGroupPreview } from "@/src/server/groups/public-preview";

function timeLeft({ name, daysLeft }: { name: string; daysLeft: number }) {
  if (daysLeft <= 0) return `Hoy termina ${name}`;
  return daysLeft === 1 ? `Queda 1 día de ${name}` : `Quedan ${daysLeft} días de ${name}`;
}

/** A qué grupo te invitaron: tres caras sin nombre, el lema, cuántos son y cuánto queda. */
export function InvitePreview({ title, preview, headingLevel }: { title: string; preview: PublicGroupPreview; headingLevel: 1 | 2 }) {
  const Title = headingLevel === 1 ? "h1" : "h2";
  return (
    <Card tone="pink" className="text-center">
      {/* Quiénes son no se dice sin cuenta: para un lector de pantalla, estas caras no aportan nada. */}
      <div aria-hidden="true" className="mb-3 flex flex-wrap justify-center gap-2">
        {preview.faces.map((f, i) => (
          <Avatar key={i} size="lg" who={{ id: `face-${i}`, name: "", initials: f.initials, photoUrl: f.photoUrl }} />
        ))}
      </div>
      <Title className="font-title text-ui-lg text-balance wrap-anywhere" style={{ fontSize: "min(1.5rem, 11vw)" }}>
        {title}
      </Title>
      {preview.description ? <p className="mx-auto mt-1.5 line-clamp-4 max-w-60 text-ui-sm text-balance wrap-anywhere">{preview.description}</p> : null}
      <div className="mt-2 text-ui-sm text-on-tone">
        <p>{preview.memberCount === 1 ? "1 miembro" : `${preview.memberCount} miembros`}</p>
        {preview.season ? <p className="wrap-anywhere">{timeLeft(preview.season)}</p> : null}
      </div>
    </Card>
  );
}
