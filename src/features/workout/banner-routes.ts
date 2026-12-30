/** Donde no va el aviso de entrenamiento en curso (roadmap 5.2). En todo lo demás va, con barra o sin ella. */
const HIDDEN = [
  // El propio entrenamiento, con rutina o en blanco. El festejo es una capa que tapa todo.
  /^\/routines\/[^/]+\/live$/,
  /^\/workout\/live$/,
  // La entrega de premios y el PDF.
  /^\/group\/[^/]+\/season\/[^/]+\/(delivery|pdf)$/,
  // Entrar, crear cuenta, recuperar, llegar invitado y borrar la cuenta.
  /^\/(login|register|forgot-password|reset-password)(\/|$)/,
  /^\/groups\/join$/,
  /^\/settings\/delete-account$/,
];

/** `search` es el de la dirección: el resumen recién terminado comparte ruta con el detalle. */
export function hidesLiveBanner(pathname: string, search: string): boolean {
  if (HIDDEN.some((re) => re.test(pathname))) return true;
  return /^\/workout\/[^/]+$/.test(pathname) && new URLSearchParams(search).get("just") === "1";
}
