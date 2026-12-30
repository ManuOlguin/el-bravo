import { Icon } from "@/src/components/ui";
import { categoryIcon } from "./category-icons";

/** El dibujo de una actividad. Lo usan también Inicio, Grupo y Perfil. */
export function CategoryIcon({ slug, size = 36 }: { slug: string | null | undefined; size?: number }) {
  return <Icon name={categoryIcon(slug)} size={size} className="[--icon-ball:var(--color-primary)]" />;
}
