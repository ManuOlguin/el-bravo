/** Cómo se llama el link que abre el entrenamiento. */
export const activityLinkLabel = (title: string, own: boolean) => (own ? `Abrir tu ${title}` : `Abrir ${title}`);

export const photoLabel = (name: string, count: number) => (count > 1 ? `Ver las ${count} fotos de ${name}` : `Ver la foto de ${name}`);
