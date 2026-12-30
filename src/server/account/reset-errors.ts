/** Por qué no sirve un link de recuperación. Sin "server-only": la pantalla lo usa para reconocer el motivo. */
export const RESET_ERRORS = {
  invalid: "El link no es válido. Pedí uno nuevo.",
  used: "Este link ya se usó. Si necesitás, pedí uno nuevo.",
  expired: "El link venció (dura 30 minutos). Pedí uno nuevo.",
} as const;
export type ResetLinkProblem = keyof typeof RESET_ERRORS;
