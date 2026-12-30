import { z } from "zod";

/** Sin "server-only": lo usan la acción y el formulario. */
export const DELETE_WORD = "BORRAR";

export const isDeleteWord = (value: string) => value.trim().toUpperCase() === DELETE_WORD;

export const deleteAccountSchema = z.object({
  password: z.string({ error: "Ingresá tu contraseña." }).min(1, { error: "Ingresá tu contraseña." }),
  confirmation: z.string({ error: `Escribí ${DELETE_WORD}.` }).refine(isDeleteWord, { error: `Escribí ${DELETE_WORD}.` }),
});

/** Marca por cinco minutos que en este navegador se acaba de borrar una cuenta: la pantalla final no tiene sesión. */
export const DELETED_COOKIE = "elbravo_account_deleted";
export const DELETED_COOKIE_PATH = "/settings/delete-account";
