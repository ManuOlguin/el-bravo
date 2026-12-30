import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameCatalog } from "./GameCatalog";

export const metadata: Metadata = { title: "Piezas del juego" };

// Muestra viva de src/components/game. Solo existe en desarrollo.
export default function DevGamePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <GameCatalog />;
}
