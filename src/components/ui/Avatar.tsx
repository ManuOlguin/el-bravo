import Link from "next/link";
import { cn } from "./cn";
import { pickIndex } from "./pick";
import { whoName, type Who } from "./who";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const sizes: Record<AvatarSize, string> = {
  xs: "h-6 w-6 text-ui-xs",
  sm: "h-9 w-9 text-ui-xs",
  md: "h-11 w-11 text-ui-sm",
  lg: "h-14 w-14 text-ui-md",
  xl: "h-20 w-20 text-ui-lg",
};

const faces = ["face-1", "face-2", "face-3", "face-4", "face-5"] as const;

type Props = {
  size?: AvatarSize;
  href?: string;
  className?: string;
} & ({ who: Who; name?: undefined; src?: undefined } | { who?: undefined; name: string | null | undefined; src?: string | null });

/** La cara de una persona: su foto o sus iniciales sobre un tono fijo. Con `who.you`, en lima. `name` y `src` son la forma vieja. */
export function Avatar({ who, name, src, size = "md", href, className }: Props) {
  const label = who ? whoName(who) : name?.trim() || "Usuario";
  const initials = who ? who.initials : label.charAt(0).toUpperCase();
  const photo = who ? who.photoUrl : src;
  const face = who?.you ? "face-you" : `text-fg ${faces[pickIndex(who?.id ?? label, "b1719", faces.length)]}`;

  const inner = (
    <span
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-[36%] font-bold",
        face,
        sizes[size],
        !href && className
      )}
      aria-hidden={href ? true : undefined}
      title={href ? undefined : label}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatares de URLs externas (R2), sin optimizador
        <img src={photo} alt={href ? "" : label} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );

  if (!href) return inner;

  return (
    <Link
      href={href}
      aria-label={label}
      className={cn("inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[36%]", className)}
    >
      {inner}
    </Link>
  );
}
