"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Button, Skeleton } from "@/src/components/ui";
import type { ExerciseModel3D } from "../types";

const Exercise3D = dynamic(() => import("./Exercise3D"), { ssr: false, loading: () => <Skeleton className="h-80 w-full rounded-card" /> });

/** "Ver en 3D": recién al tocarlo se bajan el reproductor y el modelo. */
export function Exercise3DButton({ model, name }: { model: ExerciseModel3D; name: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <Exercise3D model={model} name={name} />;
  return (
    <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
      Ver en 3D
    </Button>
  );
}
