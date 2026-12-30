"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { Button, Skeleton } from "@/src/components/ui";
import type { ExerciseModel3D } from "../types";

const Exercise3D = dynamic(() => import("./Exercise3D"), { ssr: false, loading: () => <Skeleton className="h-80 w-full" /> });

/** La foto y, en su lugar, el modelo: recién al tocar "Ver en 3D" se bajan el reproductor y el modelo. */
export function Exercise3DButton({ model, name, photo }: { model: ExerciseModel3D; name: string; photo: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {open ? <Exercise3D model={model} name={name} /> : photo}
      <Button variant="secondary" fullWidth onClick={() => setOpen((v) => !v)}>
        {open ? "Ver la foto" : "Ver en 3D"}
      </Button>
    </>
  );
}
