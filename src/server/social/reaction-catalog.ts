// Catálogo de reacciones. Sin "server-only": lo usa la grilla en el cliente y lo valida el servidor.
// Todo emoji es de Unicode 14 o anterior, sin tonos de piel y con una clave de 16 caracteres como mucho.

/** Selector de variación 16: pide el dibujo de emoji en los caracteres que por defecto se dibujan como texto. */
const t = (base: number) => String.fromCodePoint(base, 0xfe0f);
/** Cara que exhala: dos emojis unidos. Es la única secuencia del catálogo. */
const EXHALING = String.fromCodePoint(0x1f62e, 0x200d, 0x1f4a8);

export type ReactionCategory = {
  id: string;
  /** Nombre de la pestaña, para el lector de pantalla, y del grupo de celdas. */
  label: string;
  /** El emoji que se ve en la pestaña. */
  tab: string;
  emojis: readonly string[];
};

export const REACTION_CATEGORIES: readonly ReactionCategory[] = [
  {
    id: "faces",
    label: "Caras",
    tab: "🙂",
    emojis: ["😀", "😁", "😂", "🤣", "😅", "😊", "😍", "🤩", "😎", "🥳", "😤", "🥵", "🥶", EXHALING, "😱", "🤯", "😴", "🤔", "🫠", "😭", "🤢", "💀", "🤡", "🫡"],
  },
  {
    id: "gestures",
    label: "Gestos",
    tab: "👍",
    emojis: ["👍", "👎", "👏", "🙌", "🫶", "🤝", "👊", "✊", "🤜", "🤛", "💪", "🦵", "🦾", "🙏", "🤙", "🤘", t(0x270c) /* victoria */, "🤞", "👌", "🫵", "👀", "🧠", "🫀", "🦴"],
  },
  {
    id: "sports",
    label: "Deporte",
    tab: "🏃",
    emojis: [
      t(0x1f3cb) /* pesas */, "🏃", "🚴", "🏊", "🧘", "🤸", "🧗", "⚽", "🏀", "🎾", "🏐", "🏉", "🥊", "🥋", t(0x26f9) /* pelota */, "🤾",
      "🏄", t(0x26f7) /* esquí */, "🚣", "🛹", t(0x26f0) /* montaña */, "👟", "🎽", t(0x23f1) /* cronómetro */,
    ],
  },
  {
    id: "food",
    label: "Comida y bebida",
    tab: "🍔",
    emojis: ["🍔", "🍕", "🌭", "🌮", "🥩", "🍗", "🥗", "🍝", "🍳", "🥑", "🍌", "🍎", "🥚", "🧉", "☕", "🥤", "💧", "🍺", "🍻", "🍷", "🥛", "🍫", "🍦", "🍰"],
  },
  {
    id: "symbols",
    label: "Corazones y símbolos",
    tab: "💜",
    emojis: [
      t(0x2764) /* corazón rojo */, "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "💯", "🔥", "⚡", "✨", "⭐", "🌟", "💥",
      "💫", "💦", "🚀", t(0x2600) /* sol */, "🌙", t(0x1f327) /* lluvia */, t(0x2744) /* nieve */, "✅",
    ],
  },
  {
    id: "party",
    label: "Festejo y premios",
    tab: "🏁",
    emojis: ["🏁", "🏆", "🥇", "🥈", "🥉", "🏅", t(0x1f396) /* medalla militar */, "👑", "🎉", "🎊", "🥂", "🍾", "🎯", "📈", "🐐", "🦁", "🐂", "🦍", "🐎", "🐢", "🐌", "🦥", "🤖", "👽"],
  },
];

export const REACTION_CATALOG: readonly string[] = REACTION_CATEGORIES.flatMap((c) => c.emojis);

/** Las claves que ya están en la base desde antes del catálogo. No se cambian nunca. */
const LEGACY_KEYS: Record<string, string> = { "💪": "muscle", "🔥": "fire", "👏": "clap", "😂": "joy", "🫡": "salute" };

/**
 * La clave ASCII con la que se guarda un emoji en `Reaction.emoji`: la de siempre para las cinco primeras y,
 * para el resto, sus puntos de código en hexadecimal ("1f410", "2764-fe0f"). La columna usa
 * `utf8mb4_unicode_ci`, que compara como iguales todos los emojis fuera del plano básico ('💪' = '🔥'):
 * guardar el emoji literal rompería el único (activityId, userId, emoji).
 */
export function reactionKey(emoji: string): string {
  return LEGACY_KEYS[emoji] ?? Array.from(emoji, (c) => c.codePointAt(0)!.toString(16)).join("-");
}

const KEY_OF = new Map(REACTION_CATALOG.map((e) => [e, reactionKey(e)]));
const EMOJI_OF = new Map(REACTION_CATALOG.map((e) => [reactionKey(e), e]));

export const isCatalogEmoji = (v: unknown): v is string => typeof v === "string" && KEY_OF.has(v);
export const catalogKey = (emoji: string): string | null => KEY_OF.get(emoji) ?? null;
export const emojiOfKey = (key: string): string | null => EMOJI_OF.get(key) ?? null;
