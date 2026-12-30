/**
 * El número o la letra de una serie, en su ficha: tocarla abre la hoja de la serie. Con fondo y sin borde, que es de los
 * campos. El fondo aclara lo que tenga atrás, así se ve en todos los tonos de fila. En px: con la letra grande crece el
 * texto hasta donde entra, no la ficha. Lo que se toca es más grande que lo que se ve.
 */
export function SetChip({ label, name, onClick }: { label: string; /** Lo que lee el lector de pantalla. */ name: string; onClick(): void }) {
  return (
    <button type="button" aria-label={name} aria-haspopup="dialog" onClick={onClick} className="group grid min-h-[48px] w-[44px] place-items-center justify-self-center">
      <span className="grid size-[36px] place-items-center rounded-[12px] bg-fg/16 font-number text-[length:min(var(--text-ui-sm),20px)] group-active:bg-fg/28">{label}</span>
    </button>
  );
}
