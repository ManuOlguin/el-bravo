import type { Quote } from "./quotes";

/** Pie de Inicio: una frase. Las novedades de la app están en Ajustes. */
export function HomeFooter({ quote }: { quote: Quote }) {
  return (
    <footer className="pb-4 text-center text-fg-muted">
      <figure className="mt-3 px-2">
        <blockquote className="text-ui-xs italic">“{quote.quote}”</blockquote>
        <figcaption className="mt-1 text-ui-xs">{quote.author}</figcaption>
      </figure>
    </footer>
  );
}
