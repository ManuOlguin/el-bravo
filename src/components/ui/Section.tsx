/** Título grande con sus módulos debajo. Los márgenes de la pantalla los pone el armazón, no la sección. */
export function Section({
  title,
  action,
  className,
  children,
}: {
  title: string;
  /** Un link o botón a la altura del título ("Ver todas"). */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className={className}>
      <div className="flex min-h-12 items-center justify-between gap-2 px-1">
        <h2 className="min-w-0 font-title text-ui-lg break-words">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
