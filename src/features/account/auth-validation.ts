/** Lo que se puede avisar sin ir al servidor. El servidor vuelve a validar todo. Puro. */
import { RESET_ERRORS, type ResetLinkProblem } from "@/src/server/account/reset-errors";

export type FieldErrors = Partial<Record<"name" | "email" | "password", string>>;

export const PASSWORD_HINT = "8 caracteres o más.";
export const PASSWORD_SHORT = "Tiene que tener 8 caracteres o más.";

export function emailError(email: string): string | undefined {
  const e = email.trim();
  if (!e) return "Poné tu email.";
  return /^\S+@\S+\.\S+$/.test(e) ? undefined : "Revisá el email.";
}

function clean(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v));
}

export function validateLogin(v: { email: string; password: string }): FieldErrors {
  return clean({ email: emailError(v.email), password: v.password ? undefined : "Poné tu contraseña." });
}

export function validateRegister(v: { name: string; email: string; password: string }): FieldErrors {
  return clean({
    name: v.name.trim() ? undefined : "Poné cómo te llamás.",
    email: emailError(v.email),
    password: !v.password ? "Poné tu contraseña." : v.password.length < 8 ? PASSWORD_SHORT : undefined,
  });
}

export function validatePasswordChange(v: { current: string; next: string }): { current?: string; next?: string } {
  return {
    ...(v.current ? {} : { current: "Escribí la que usás ahora." }),
    ...(v.next.length < 8 ? { next: PASSWORD_SHORT } : v.next === v.current ? { next: "Tiene que ser distinta de la actual." } : {}),
  };
}

export const RESET_LINK_COPY: Record<ResetLinkProblem, { title: string; description: string }> = {
  expired: { title: "El link venció", description: "Dura 30 minutos." },
  used: { title: "Este link ya se usó", description: "Sirve una sola vez." },
  invalid: { title: "El link no es válido", description: "Puede que haya llegado cortado." },
};

/** `resetPasswordAction` devuelve el motivo como texto. `null`: falló otra cosa y el link sigue sirviendo. */
export function resetLinkProblem(error: string): ResetLinkProblem | null {
  return (Object.keys(RESET_ERRORS) as ResetLinkProblem[]).find((k) => RESET_ERRORS[k] === error) ?? null;
}
