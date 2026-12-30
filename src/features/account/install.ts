/** Cómo se instala la app en cada teléfono. Puro. */
export type InstallPhone = "android" | "iphone";

/** `canPrompt`: el navegador ofreció instalar en esta pantalla, así que hay botón. */
export function installSteps(phone: InstallPhone, canPrompt: boolean): string[] {
  if (phone === "iphone")
    return ["Abrí El Bravo en Safari.", "Tocá Compartir, el cuadrado con la flecha.", "Elegí “Agregar a inicio”.", "Abrila desde el ícono nuevo y activá las notificaciones."];
  return canPrompt
    ? ["Tocá “Instalar” acá abajo.", "Confirmá en el cartel del teléfono.", "Abrila desde el ícono nuevo."]
    : ["Abrí el menú del navegador.", "Tocá “Instalar app”.", "Abrila desde el ícono nuevo."];
}
