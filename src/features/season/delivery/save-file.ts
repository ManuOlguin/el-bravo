/** Baja el archivo y, si el teléfono puede, deja el archivo listo para compartir en un segundo toque. */
export async function saveFile({ url, fileName }: { url: string; fileName: string }): Promise<{ file: File; canShare: boolean }> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "No se pudo descargar. Probá de nuevo.");
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: blob.type });
  const href = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
  return { file, canShare: typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }) };
}
