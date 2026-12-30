"use client";
import { Button, toast } from "@/src/components/ui";

const TEXT = "Entrená conmigo en El Bravo.";

/** Comparte la dirección de la app con lo que tenga el teléfono; si no puede, la copia. */
export function InviteFriendButton() {
  const invite = async () => {
    const url = window.location.origin;
    try {
      if (typeof navigator.share === "function") return await navigator.share({ title: "El Bravo", text: TEXT, url });
      await navigator.clipboard.writeText(`${TEXT} ${url}`);
      toast.success("Link copiado.");
    } catch (e) {
      // Cerrar la hoja de compartir no es un error.
      if ((e as { name?: string } | null)?.name !== "AbortError") toast.error("No pudimos compartir el link.");
    }
  };
  return (
    <Button variant="secondary" fullWidth onClick={() => void invite()}>
      Invitar a un amigo
    </Button>
  );
}
