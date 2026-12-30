/** Una persona como la necesitan las piezas. `you` pinta de lima y hace que la pieza diga "Vos". */
export type Who = { id: string; name: string; initials: string; photoUrl?: string | null; you?: boolean };

export const whoName = (w: Who) => (w.you ? "Vos" : w.name);
