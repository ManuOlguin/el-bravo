/** Lo que alguien escribió para sus amigos, en la tarjeta de su entrenamiento: entre los datos y las reacciones, hasta tres renglones. Entero, en el entrenamiento. */
export function PublicNoteBubble({ text }: { text: string | null }) {
  return text ? <p className="mb-3 line-clamp-3 rounded-2xl bg-well px-3.5 py-2.5 text-ui-sm break-words">{text}</p> : null;
}

