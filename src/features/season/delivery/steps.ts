/** El orden de la entrega: apertura, premios de a uno (tapado y destapado), podio de a uno y final. Puro. */
export type DeliveryStep = { kind: "opening" } | { kind: "award"; index: number; shown: boolean } | { kind: "podium"; up: number } | { kind: "final" };

export function nextStep(s: DeliveryStep, o: { awards: number; podium: number }): DeliveryStep {
  const podium: DeliveryStep = o.podium > 0 ? { kind: "podium", up: 1 } : { kind: "final" };
  switch (s.kind) {
    case "opening":
      return o.awards > 0 ? { kind: "award", index: 0, shown: false } : podium;
    case "award":
      if (!s.shown) return { ...s, shown: true };
      return s.index + 1 < o.awards ? { kind: "award", index: s.index + 1, shown: false } : podium;
    case "podium":
      return s.up < o.podium ? { kind: "podium", up: s.up + 1 } : { kind: "final" };
    case "final":
      return s;
  }
}
