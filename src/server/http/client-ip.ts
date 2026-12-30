/**
 * IP del cliente para limitar intentos. Primero los headers que pone la plataforma; si no, la ÚLTIMA
 * entrada de `x-forwarded-for`: la primera la escribe el cliente y permitiría saltear el límite.
 */
export function clientIpFrom(h: { get(name: string): string | null }): string {
  const platform = h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim();
  if (platform) return platform;
  const hops = h.get("x-forwarded-for")?.split(",").map((x) => x.trim()).filter(Boolean) ?? [];
  return hops.at(-1) || "local";
}
