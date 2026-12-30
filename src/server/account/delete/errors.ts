/** No se puede borrar la cuenta todavía. `userMessage` se muestra tal cual. */
export class DeleteAccountError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
    this.name = "DeleteAccountError";
  }
}
