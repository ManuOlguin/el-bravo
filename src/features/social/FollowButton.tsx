"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, toast, type ButtonSize } from "@/src/components/ui";
import { followAction, unfollowAction } from "@/src/server/actions/social";

/** "Seguir" / "Siguiendo". Optimista; si falla, revierte y muestra el error. Dejar de seguir no pregunta: se deshace. */
export function FollowButton({
  userId,
  userName,
  isFollowing,
  size = "md",
  fullWidth,
  inList,
}: {
  userId: string;
  userName?: string | null;
  isFollowing: boolean;
  /** Se conserva en la firma: la pasan las listas de W2-1. "Se siguen" lo dice el perfil. */
  followsMe?: boolean;
  size?: ButtonSize;
  fullWidth?: boolean;
  /** En una lista hay muchos botones iguales: el nombre accesible dice a quién y ninguno va en lima. */
  inList?: boolean;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(isFollowing);
  const [pending, setPending] = useState(false);

  // Sin useTransition/useOptimistic a propósito: React entrelaza las transiciones async con la del
  // router que aplica el árbol revalidado por la acción, y en perfiles con grupos en común ese
  // render quedaba suspendido, así que el botón no salía nunca de "Cargando…" (lo encontró el E2E social).
  async function change(follow: boolean) {
    setFollowing(follow); // optimista
    setPending(true);
    try {
      const r = follow ? await followAction(userId) : await unfollowAction(userId);
      if (!r.ok) {
        setFollowing(!follow);
        toast.error(r.error);
        return;
      }
      if (!follow)
        toast.success(userName ? `Dejaste de seguir a ${userName}` : "Dejaste de seguir a esta persona", {
          action: { label: "Deshacer", onClick: () => void change(true) },
        });
      router.refresh(); // contadores del perfil (fuera de cualquier transición propia)
    } catch {
      setFollowing(!follow);
      toast.error("No pudimos conectarnos. Probá de nuevo.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      variant={following || inList ? "secondary" : "primary"}
      size={size}
      fullWidth={fullWidth}
      icon={following ? "check" : undefined}
      pending={pending}
      onClick={() => change(!following)}
      aria-label={inList && userName ? `${following ? "Siguiendo" : "Seguir"} a ${userName}` : undefined}
    >
      {following ? "Siguiendo" : "Seguir"}
    </Button>
  );
}
