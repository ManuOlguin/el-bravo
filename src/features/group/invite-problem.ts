/** Por qué una invitación no sirve. Los mensajes de la izquierda son los de `src/server/groups/membership.ts`. */
type Problem = { title: string; text: string };

const PROBLEMS: Record<string, Problem> = {
  "La invitación no es válida o ya venció.": { title: "La invitación no es válida o ya venció", text: "Pedile una nueva a quien te invitó." },
  "Esta invitación no es para vos.": { title: "Esta invitación no es para vos", text: "Se mandó a otra cuenta. Si querés entrar, pedí el código del grupo." },
  "El grupo ya no existe.": { title: "El grupo ya no existe", text: "Lo borraron después de mandarte la invitación." },
  "La invitación ya no es válida: pedile una nueva a un admin del grupo.": { title: "La invitación ya no es válida", text: "Quien la mandó ya no puede invitar a este grupo. Pedile una nueva a un admin." },
  "Te sacaron del grupo después de esta invitación: pedile una nueva a un admin.": { title: "Te sacaron del grupo después de esta invitación", text: "Pedile una nueva a un admin." },
  "El código no es válido o ya venció.": { title: "El código no es válido o ya venció", text: "Pedile uno nuevo a quien te invitó." },
  "Un admin te sacó de este grupo. Pedile que te invite de nuevo.": { title: "Un admin te sacó de este grupo", text: "Pedile que te invite de nuevo." },
};

/** Null si el error no es de la invitación (sin red, algo salió mal): ese se puede reintentar. */
export const knownInviteProblem = (error: string): Problem | null => PROBLEMS[error] ?? null;

export function inviteProblem(error: string): Problem {
  return knownInviteProblem(error) ?? { title: error.replace(/\.$/, ""), text: "Pedile una nueva a quien te invitó." };
}
