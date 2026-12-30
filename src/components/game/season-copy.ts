export type SeasonUpcoming = {
  state: "upcoming";
  season: string;
  /** Cuántos días faltan. 0: empieza hoy. */
  days: number;
  /** Debajo de la cuenta: el grupo en Inicio, las fechas en el grupo. */
  detail: string;
  /** Abre el grupo desde toda la tarjeta. */
  href?: string;
  /** Debajo de otra temporada: la misma cuenta en un renglón. La pantalla lleva un solo número gigante. */
  small?: boolean;
};
export type SeasonPending =
  | { state: "unpublished"; group: string; season: string; /** Abre el grupo desde toda la tarjeta. */ href?: string; /** Solo para quien es admin. */ publishHref?: string }
  | { state: "published"; season: string; /** "10 personas, 4 semanas" */ detail: string; href: string }
  | { state: "none"; group: string; /** Abre el grupo desde toda la tarjeta. */ href?: string; /** Solo para quien es admin. */ createHref?: string };

export type SeasonCopy = { title: string; text: string; action: { href: string; label: string; primary: boolean } | null };

/** Título, texto y botón de los tres estados sin carrera ni fecha. */
export function seasonCopy(s: SeasonPending): SeasonCopy {
  switch (s.state) {
    case "unpublished":
      return {
        title: s.season,
        text: `Terminó. Faltan los resultados de ${s.group}.`,
        action: s.publishHref ? { href: s.publishHref, label: "Publicar los resultados", primary: true } : null,
      };
    case "published":
      return { title: `${s.season} ya tiene podio`, text: s.detail, action: { href: s.href, label: "Ver la entrega de premios", primary: true } };
    case "none":
      return {
        title: s.group,
        text: "Ahora no hay ninguna temporada en juego.",
        action: s.createHref ? { href: s.createHref, label: "Crear una temporada", primary: false } : null,
      };
  }
}

/** "12" y "días para Verano 27": se leen de corrido. */
export function countdownCopy(season: string, days: number): { big: string; text: string } {
  if (days <= 0) return { big: "Hoy", text: `empieza ${season}` };
  return { big: String(days), text: `${days === 1 ? "día" : "días"} para ${season}` };
}

/** Por qué no competís: se anularon tus puntos, te fuiste, o el recálculo todavía no te sumó. */
export type Outside = "disqualified" | "left" | "pending";

/** En juego, para quien no compite. */
export function outsideCopy({ season, group, why }: { season: string; group: string; why: Outside }): { title: string; text: string } {
  switch (why) {
    case "disqualified":
      return { title: "No competís en esta temporada", text: `Anularon tus puntos en ${season}, con ${group}.` };
    case "left":
      return { title: "Te fuiste de la temporada", text: `${season}, con ${group}.` };
    case "pending":
      return { title: "Todavía no competís", text: `Vas a entrar a ${season} sin hacer nada, con lo que ya entrenaste.` };
  }
}
