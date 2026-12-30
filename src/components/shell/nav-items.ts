import type { IconName } from "@/src/components/ui/Icon";

/** Las cuatro pestañas. "Entrenar" es una acción: nunca queda marcada. */
export type Section = "home" | "groups" | "stats" | "profile";

export type NavItem = {
  id: Section | "train";
  label: string;
  /** En el celular "Entrenar" no navega (abre una hoja, o va al entrenamiento en curso): esto es a dónde lleva su link en computadora. */
  href: string;
  icon: IconName;
  primary?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { id: "home", label: "Inicio", href: "/home", icon: "home" },
  { id: "groups", label: "Grupos", href: "/groups", icon: "groups" },
  { id: "train", label: "Entrenar", href: "/routines", icon: "play", primary: true },
  { id: "stats", label: "Stats", href: "/stats", icon: "stats" },
  { id: "profile", label: "Perfil", href: "/profile", icon: "profile" },
];

/** Atrás desde una de las otras tres pestañas lleva a Inicio; desde Inicio, sale de la app. */
export const HOME = "/home";
export const TABS = NAV_ITEMS.filter((i) => !i.primary && i.href !== HOME).map((i) => i.href);

/** Rutas donde no se muestra el shell (pantallas de auth). */
export const SHELL_HIDDEN_PATHS = ["/login", "/register", "/forgot-password", "/reset-password"];

export const isShellHidden = (pathname: string | null) =>
  !!pathname && SHELL_HIDDEN_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Las cuatro pantallas de la barra: sin flecha, con `TopBar`. */
export const isRoot = (pathname: string | null) => NAV_ITEMS.some((i) => !i.primary && i.href === pathname);

type Route = {
  /** La pestaña que se marca. */
  section: Section;
  /**
   * `false` en las pantallas de tarea (cargar, editar, confirmar): no llevan barra ni menú. Abajo
   * quedan su botón de guardar y el aviso de entrenamiento en curso. Se sale con la flecha, que sabe preguntar.
   */
  bar: boolean;
  /** Se abre desde varios lados: queda la pestaña desde la que se entró, y `section` vale si se llegó por un link. */
  inherit?: true;
};

/**
 * Toda página de `app/`, escrita como su carpeta. `nav-items.test.ts` falla si falta una.
 * También están las que crean las olas 2 y 3 (`00-roadmap.md`, 6.3).
 */
export const ROUTES: Record<string, Route> = {
  "/home": { section: "home", bar: true },
  "/notifications": { section: "home", bar: true, inherit: true },

  "/groups": { section: "groups", bar: true },
  "/groups/join": { section: "groups", bar: false },
  "/groups/new": { section: "groups", bar: false },
  "/group/[id]": { section: "groups", bar: true },
  "/group/[id]/settings": { section: "groups", bar: false },
  "/group/[id]/season/new": { section: "groups", bar: false },
  "/group/[id]/season/[seasonId]": { section: "groups", bar: true },
  "/group/[id]/season/[seasonId]/edit": { section: "groups", bar: false },
  "/group/[id]/season/[seasonId]/delivery": { section: "groups", bar: false },
  "/group/[id]/season/[seasonId]/pdf": { section: "groups", bar: false },

  "/stats": { section: "stats", bar: true },

  "/profile": { section: "profile", bar: true },
  "/profile/badges": { section: "profile", bar: true },
  // Ajustes se abre con el engranaje desde las cuatro pestañas: como Notificaciones, queda la de donde venís.
  "/settings": { section: "profile", bar: true, inherit: true },
  "/settings/notifications": { section: "profile", bar: true, inherit: true },
  "/settings/profile": { section: "profile", bar: false, inherit: true },
  "/settings/password": { section: "profile", bar: false, inherit: true },
  "/settings/delete-account": { section: "profile", bar: false, inherit: true },
  "/licenses": { section: "profile", bar: true, inherit: true },
  "/help": { section: "profile", bar: true, inherit: true },
  "/help/how": { section: "profile", bar: true, inherit: true },
  "/help/report": { section: "profile", bar: false, inherit: true },
  "/admin/ejercicios": { section: "profile", bar: true, inherit: true },
  "/admin/reports": { section: "profile", bar: true, inherit: true },

  "/routines": { section: "home", bar: true, inherit: true },
  "/routines/new": { section: "home", bar: false, inherit: true },
  "/routines/import": { section: "home", bar: false, inherit: true },
  "/routines/people": { section: "home", bar: true, inherit: true },
  "/routines/[id]": { section: "home", bar: true, inherit: true },
  "/routines/[id]/edit": { section: "home", bar: false, inherit: true },
  "/routines/[id]/live": { section: "home", bar: false, inherit: true },

  "/workout/new": { section: "home", bar: false, inherit: true },
  "/workout/live": { section: "home", bar: false, inherit: true },
  "/workout/[id]": { section: "home", bar: true, inherit: true },
  "/workout/[id]/edit": { section: "home", bar: false, inherit: true },

  "/u": { section: "home", bar: true, inherit: true },
  "/u/[id]": { section: "home", bar: true, inherit: true },
  "/u/[id]/badges": { section: "home", bar: true, inherit: true },
  "/u/[id]/followers": { section: "home", bar: true, inherit: true },
  "/u/[id]/following": { section: "home", bar: true, inherit: true },
};

const PATTERNS = Object.entries(ROUTES)
  .filter(([path]) => path.includes("["))
  .map(([path, route]) => ({ re: new RegExp(`^${path.replace(/\[\w+\]/g, "[^/]+")}$`), route }));

/** Las rutas fijas ganan: `/routines/new` no es el detalle de una rutina "new". */
const routeFor = (pathname: string | null): Route | undefined =>
  pathname ? (ROUTES[pathname] ?? PATTERNS.find((p) => p.re.test(pathname))?.route) : undefined;

const isSection = (v: string | null): v is Section => v === "home" || v === "groups" || v === "stats" || v === "profile";

/** La pestaña que se marca. `from` es la que estaba marcada en la pantalla desde la que se entró. */
export function sectionFor(pathname: string | null, from: string | null): Section | null {
  const route = routeFor(pathname);
  if (!route) return null;
  return route.inherit && isSection(from) ? from : route.section;
}

/** Una dirección que no existe lleva barra: es la forma de salir de ahí. */
export const hasBar = (pathname: string | null) => !isShellHidden(pathname) && (routeFor(pathname)?.bar ?? true);
