export const STEPS = [
  "Sentate con el pecho apoyado en el respaldo.",
  "Tirá de las manijas llevando los codos hacia atrás.",
  "Volvé despacio hasta estirar los brazos.",
  "Evitá: despegar el pecho del apoyo.",
];

export const PROMOTE_OK = {
  decision: "promote",
  promote: {
    name: "  Remo en máquina   Hammer ",
    nameEn: "Hammer Strength Row",
    equipment: "machine",
    measureType: "reps",
    tracksWeight: true,
    muscles: [
      { muscleSlug: "espalda", percentage: 70 },
      { muscleSlug: "biceps", percentage: 20 },
      { muscleSlug: "trapecio", percentage: 20 },
    ],
    description: "Remo sentado en máquina de palancas independientes.",
    steps: STEPS,
  },
  aliasOf: null,
  skipReason: null,
};

/** Un músculo inventado y uno repetido: se descartan / suman y se renormaliza. */
export const PROMOTE_MESSY_MUSCLES = {
  ...PROMOTE_OK,
  promote: { ...PROMOTE_OK.promote, muscles: [{ muscleSlug: "dorsales", percentage: 50 }, { muscleSlug: "espalda", percentage: 30 }, { muscleSlug: "espalda", percentage: 20 }] },
};
export const PROMOTE_MANY_STEPS = { ...PROMOTE_OK, promote: { ...PROMOTE_OK.promote, steps: [...STEPS, "Paso extra uno.", "Paso extra dos."] } };
export const PROMOTE_FEW_STEPS = { ...PROMOTE_OK, promote: { ...PROMOTE_OK.promote, steps: STEPS.slice(0, 2) } };
export const PROMOTE_NO_VALID_MUSCLES = { ...PROMOTE_OK, promote: { ...PROMOTE_OK.promote, muscles: [{ muscleSlug: "dorsales", percentage: 100 }] } };
export const PROMOTE_EMOJI_NAME = { ...PROMOTE_OK, promote: { ...PROMOTE_OK.promote, name: "💪💪" } };
export const PROMOTE_WITHOUT_DATA = { decision: "promote", promote: null, aliasOf: null, skipReason: null };
export const ALIAS_OK = { decision: "alias_of", promote: null, aliasOf: "press de banca", skipReason: null };
export const ALIAS_INVENTED = { decision: "alias_of", promote: null, aliasOf: "Press banca con cadenas", skipReason: null };
export const SKIP_OK = { decision: "skip", promote: null, aliasOf: null, skipReason: "  Es el nombre de una rutina, no un ejercicio. " };
export const WRONG_SHAPE = { decision: "promote" };
export const WRONG_DECISION = { decision: "merge", promote: null, aliasOf: null, skipReason: null };
