"use client";

import { Avatar, type Who } from "@/src/components/ui";
import { trainedTodayPhrase } from "@/src/features/social/activity-view";
import { firstName } from "./logic";

/** Baja a "Tus amigos". Es un botón y no un enlace a `#`, para no sumar un paso al historial. */
function goToFriends() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById("tus-amigos")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

/** "Flor y Maca ya entrenaron hoy" */
export function TrainedTodayLine({ friends }: { friends: Who[] }) {
  const phrase = trainedTodayPhrase(friends.map((f) => firstName(f.name)));
  if (!phrase) return null;
  return (
    <button type="button" onClick={goToFriends} className="-my-1.5 flex min-h-11 w-full items-center gap-2.5 px-1 text-left text-ui-sm font-semibold">
      <span aria-hidden="true" className="flex shrink-0 gap-1">
        {friends.slice(0, 2).map((f) => (
          <Avatar key={f.id} who={f} size="xs" />
        ))}
      </span>
      <span className="min-w-0">{phrase}</span>
    </button>
  );
}
