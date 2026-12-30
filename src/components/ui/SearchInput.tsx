"use client";
import { useRef } from "react";
import { IconButton } from "./Button";
import { cn } from "./cn";
import { Icon } from "./Icon";
import { Input } from "./form";

export function SearchInput({
  label,
  placeholder,
  value,
  onChange,
  autoFocus,
  className,
}: {
  /** Qué se busca, para el lector de pantalla. El `placeholder` no lo reemplaza. */
  label: string;
  placeholder?: string;
  value: string;
  onChange(value: string): void;
  autoFocus?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    // El botón se va con el texto: sin esto se pierde el foco y en el teléfono se cierra el teclado.
    input.current?.focus();
  };
  return (
    <div className={cn("relative", className)}>
      <Icon name="search" size={22} className="pointer-events-none absolute top-1/2 left-[14px] -translate-y-1/2 text-fg-muted" />
      <Input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(e) => onChange(e.target.value)}
        className="pr-[56px] pl-[48px] [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <IconButton label="Borrar la búsqueda" onClick={clear} className="absolute top-1/2 right-1 h-[48px] w-[48px] min-h-[44px] min-w-[44px] -translate-y-1/2">
          <Icon name="close" size={20} />
        </IconButton>
      ) : null}
    </div>
  );
}
