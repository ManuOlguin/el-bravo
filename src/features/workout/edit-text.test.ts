import { expect, it } from "vitest";
import { editedText } from "./edit-text";

const season = (seasonName: string, totalBefore: number, totalAfter: number, rankAfter = 2) => ({ seasonName, totalBefore, totalAfter, rankAfter });

it("dice el total de cada temporada que cambió", () => {
  expect(editedText([])).toBe("Cambios guardados. Tus puntos no cambian.");
  expect(editedText([season("Verano", 43, 43)])).toBe("Cambios guardados. Tus puntos no cambian.");
  expect(editedText([season("Verano", 43, 23)])).toBe("Cambios guardados. Tus puntos en Verano: 43 → 23.");
  // Sin total a la vista, solo lo que cambió.
  expect(editedText([season("Verano", 0, 5, 0)])).toBe("Cambios guardados. Tus puntos en Verano: +5.");
  expect(editedText([season("Verano", 5, 0, 0)])).toBe("Cambios guardados. Tus puntos en Verano: −5.");
  expect(editedText([season("Verano", 43, 23), season("Otoño", 8, 8), season("Invierno", 10, 5)])).toBe(
    "Cambios guardados. Tus puntos en Verano: 43 → 23. En Invierno: 10 → 5."
  );
});
