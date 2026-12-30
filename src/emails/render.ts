/**
 * HTML de los emails (W2-3): un layout simple con estilos inline, sin librería de templates.
 * Los clientes de email no soportan variables CSS: los colores salen de `FIXED_COLORS`.
 */
import { FIXED_COLORS } from "@/src/lib/fixed-colors";

const C = {
  bg: FIXED_COLORS.bg,
  surface: FIXED_COLORS["surface-1"],
  border: FIXED_COLORS.border,
  fg: FIXED_COLORS.fg,
  muted: FIXED_COLORS["fg-muted"],
  primary: FIXED_COLORS.primary,
  onPrimary: FIXED_COLORS["on-primary"],
};

export type RenderedEmail = { subject: string; html: string; text: string };

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** URL absoluta a partir de `APP_URL` (sin barra final) y una ruta interna. */
export function absoluteUrl(appUrl: string, path: string): string {
  return `${appUrl.replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

function layout(opts: { appUrl: string; preheader: string; content: string; footer?: string }): string {
  const settings = absoluteUrl(opts.appUrl, "/settings/notifications");
  const footer =
    opts.footer ??
    `Recibís este email porque tenés una cuenta en El Bravo.
<a href="${escapeHtml(settings)}" style="color:${C.muted};text-decoration:underline;">Dejar de recibir estos emails</a>`;
  return `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>El Bravo</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};font-family:Helvetica,Arial,sans-serif;color:${C.fg};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
<tr><td align="center" style="padding:24px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 4px 16px;font-size:20px;font-weight:800;color:${C.fg};">El <span style="color:${C.primary};">Bravo</span></td></tr>
<tr><td style="background:${C.surface};border:1px solid ${C.border};border-radius:16px;padding:24px;">
${opts.content}
</td></tr>
<tr><td style="padding:16px 4px;font-size:12px;line-height:18px;color:${C.muted};">
${footer}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

function button(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;margin-top:20px;padding:12px 20px;border-radius:12px;background:${C.primary};color:${C.onPrimary};font-weight:700;font-size:14px;text-decoration:none;">${escapeHtml(label)}</a>`;
}

/** Email instantáneo de una notificación ya renderizada (`renderNotification`). */
export function renderNotificationEmail(
  n: { icon: string; title: string; body?: string; href: string },
  appUrl: string
): RenderedEmail {
  const href = absoluteUrl(appUrl, n.href);
  const content = [
    `<p style="margin:0;font-size:32px;line-height:40px;">${escapeHtml(n.icon)}</p>`,
    `<p style="margin:8px 0 0;font-size:18px;line-height:26px;font-weight:700;color:${C.fg};">${escapeHtml(n.title)}</p>`,
    n.body ? `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:${C.muted};">${escapeHtml(n.body)}</p>` : "",
    button(href, "Ver en El Bravo"),
  ].join("\n");
  return {
    subject: `${n.icon} ${n.title}`,
    html: layout({ appUrl, preheader: n.body ?? n.title, content }),
    text: [n.title, n.body, "", `Ver en El Bravo: ${href}`, "", `Dejar de recibir estos emails: ${absoluteUrl(appUrl, "/settings/notifications")}`]
      .filter((l) => l !== undefined)
      .join("\n"),
  };
}

export type DigestData = {
  name: string | null;
  weekLabel: string; // "semana del 26 de octubre"
  workouts: number;
  daysTrained: number;
  /** `rank: null`: el modo de la temporada lo tapa. `above`: quien tenés arriba, solo en "vos y el de arriba". */
  seasons: { seasonName: string; groupName: string; rank: number | null; points: number; members: number; href: string; above: { name: string; gap: number } | null }[];
  news: { icon: string; title: string }[];
};

/** "3.º de 10, 380 puntos, a 110 de Nacho". Lo que el modo tapa, no está. */
export function digestStanding(s: DigestData["seasons"][number]): string {
  return [
    s.rank === null ? null : `${s.rank}.º de ${s.members}`,
    s.points === 1 ? "1 punto" : `${s.points} puntos`,
    s.above ? (s.above.gap ? `a ${s.above.gap} de ${s.above.name}` : `en empate con ${s.above.name}`) : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Resumen semanal: posiciones en temporadas activas, entrenamientos y novedades de la semana. */
export function renderDigestEmail(d: DigestData, appUrl: string): RenderedEmail {
  const hello = d.name ? `¡Hola, ${d.name}!` : "¡Hola!";
  const trained =
    d.workouts === 0
      ? "Esta semana no registraste entrenamientos. ¡La próxima arrancás con todo!"
      : `Registraste ${d.workouts} ${d.workouts === 1 ? "entrenamiento" : "entrenamientos"} en ${d.daysTrained} ${d.daysTrained === 1 ? "día" : "días"}.`;
  const seasons = d.seasons.length
    ? `<p style="margin:20px 0 8px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.muted};">Tus temporadas</p>
${d.seasons
  .map(
    (s) =>
      `<p style="margin:0 0 8px;font-size:14px;line-height:20px;color:${C.fg};"><a href="${escapeHtml(absoluteUrl(appUrl, s.href))}" style="color:${C.fg};text-decoration:none;"><strong>${escapeHtml(s.seasonName)}</strong> <span style="color:${C.muted};">(${escapeHtml(s.groupName)})</span></a><br><span style="color:${C.primary};font-weight:700;">${escapeHtml(digestStanding(s))}</span></p>`
  )
  .join("\n")}`
    : "";
  const news = d.news.length
    ? `<p style="margin:20px 0 8px;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.muted};">Novedades</p>
${d.news.map((n) => `<p style="margin:0 0 6px;font-size:14px;line-height:20px;color:${C.fg};">${escapeHtml(n.icon)} ${escapeHtml(n.title)}</p>`).join("\n")}`
    : "";
  const content = [
    `<p style="margin:0;font-size:18px;line-height:26px;font-weight:700;color:${C.fg};">${escapeHtml(hello)}</p>`,
    `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:${C.muted};">Tu resumen de la ${escapeHtml(d.weekLabel)}.</p>`,
    `<p style="margin:16px 0 0;font-size:15px;line-height:22px;color:${C.fg};">${escapeHtml(trained)}</p>`,
    seasons,
    news,
    button(absoluteUrl(appUrl, "/home"), "Abrir El Bravo"),
  ].join("\n");
  const text = [
    hello,
    `Tu resumen de la ${d.weekLabel}.`,
    trained,
    ...(d.seasons.length ? ["", "Tus temporadas:", ...d.seasons.map((s) => `- ${s.seasonName} (${s.groupName}): ${digestStanding(s)}`)] : []),
    ...(d.news.length ? ["", "Novedades:", ...d.news.map((n) => `- ${n.icon} ${n.title}`)] : []),
    "",
    `Abrir El Bravo: ${absoluteUrl(appUrl, "/home")}`,
    `Dejar de recibir estos emails: ${absoluteUrl(appUrl, "/settings/notifications")}`,
  ].join("\n");
  return { subject: `📬 Tu semana en El Bravo`, html: layout({ appUrl, preheader: trained, content }), text };
}

/** Recuperar contraseña: link de un solo uso que vence en 30 minutos. */
export function renderPasswordResetEmail(resetUrl: string, appUrl: string): RenderedEmail {
  const content = [
    `<p style="margin:0;font-size:18px;line-height:26px;font-weight:700;color:${C.fg};">Recuperar contraseña</p>`,
    `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:${C.muted};">Recibimos un pedido para cambiar la contraseña de tu cuenta. Tocá el botón para elegir una nueva.</p>`,
    button(resetUrl, "Elegir contraseña nueva"),
    `<p style="margin:20px 0 0;font-size:12px;line-height:18px;color:${C.muted};">El link vence en 30 minutos y sirve una sola vez. Al cambiarla, se cierran tus sesiones abiertas.</p>`,
    `<p style="margin:8px 0 0;font-size:11px;line-height:16px;color:${C.muted};word-break:break-all;">O copiá: ${escapeHtml(resetUrl)}</p>`,
  ].join("\n");
  return {
    subject: "Recuperar contraseña — El Bravo",
    html: layout({
      appUrl,
      preheader: "Elegí una contraseña nueva (el link vence en 30 minutos).",
      content,
      footer: "Si no lo pediste vos, ignorá este email: tu contraseña no cambia.",
    }),
    text: [
      "Recibimos un pedido para cambiar la contraseña de tu cuenta en El Bravo.",
      "",
      "Elegí una nueva acá (vence en 30 minutos y sirve una sola vez):",
      resetUrl,
      "",
      "Si no lo pediste vos, ignorá este email: tu contraseña no cambia.",
    ].join("\n"),
  };
}
