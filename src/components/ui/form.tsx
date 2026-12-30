"use client";
import { createContext, forwardRef, useContext, useId, useState } from "react";
import { cn } from "./cn";
import { IconButton } from "./Button";
import { Icon } from "./Icon";

/* ------------------------------------------------------------------ */
/* Field: etiqueta + control + ayuda/error.                            */
/* Los controles dentro de un Field toman `id`, `aria-invalid` y        */
/* `aria-describedby` del contexto si no se los pasan explícitamente.   */
/* ------------------------------------------------------------------ */

type FieldCtx = { id: string; invalid: boolean; describedBy?: string };
const FieldContext = createContext<FieldCtx | null>(null);

function useFieldProps(props: { id?: string; invalid?: boolean; "aria-describedby"?: string }) {
  const ctx = useContext(FieldContext);
  const invalid = props.invalid ?? ctx?.invalid ?? false;
  return {
    id: props.id ?? ctx?.id,
    "aria-invalid": invalid || undefined,
    "aria-describedby": props["aria-describedby"] ?? ctx?.describedBy,
  };
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: React.ReactNode;
  htmlFor: string;
  error?: string | null;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const errorId = `${htmlFor}-error`;
  const hintId = `${htmlFor}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <FieldContext.Provider value={{ id: htmlFor, invalid: !!error, describedBy }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={htmlFor} className="text-ui-sm font-semibold">
          {label}
        </label>
        {children}
        {hint && !error && (
          <p id={hintId} className="text-ui-xs text-on-tone">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-ui-xs text-danger-text">
            {error}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Input / Textarea / Select                                           */
/* Lo que se escribe va en hueco, más oscuro que el fondo.              */
/* `text-field` mide 15 px, y 16 en iOS para que no haga zoom.          */
/* ------------------------------------------------------------------ */

const control =
  "w-full min-h-14 rounded-key bg-well text-field text-fg scheme-dark " +
  "focus:outline-3 focus:outline-offset-0 focus:outline-fg " +
  "aria-invalid:shadow-[inset_0_0_0_2.5px_var(--color-danger)] disabled:cursor-not-allowed disabled:opacity-60";

type InvalidProp = { invalid?: boolean };

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & InvalidProp>(function Input(
  { className, invalid, id, ...rest },
  ref
) {
  const field = useFieldProps({ id, invalid, "aria-describedby": rest["aria-describedby"] });
  return <input ref={ref} {...rest} {...field} className={cn(control, "px-[18px]", className)} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & InvalidProp>(function Textarea(
  { className, invalid, id, rows = 3, ...rest },
  ref
) {
  const field = useFieldProps({ id, invalid, "aria-describedby": rest["aria-describedby"] });
  return <textarea ref={ref} rows={rows} {...rest} {...field} className={cn(control, "block resize-none px-[18px] py-3.5", className)} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & InvalidProp>(function Select(
  { className, invalid, id, children, ...rest },
  ref
) {
  const field = useFieldProps({ id, invalid, "aria-describedby": rest["aria-describedby"] });
  return (
    <div className="relative">
      <select ref={ref} {...rest} {...field} className={cn(control, "appearance-none pr-[44px] pl-[18px]", className)}>
        {children}
      </select>
      <Icon name="chevron-down" size={18} className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-fg-muted" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* NumberInput: el campo vacío es `null` (no 0); se clampa en onBlur.   */
/* Acepta coma o punto decimal y muestra coma (es-AR). Al enfocarlo      */
/* queda todo seleccionado: lo que escribís reemplaza, no se suma.       */
/* Con `stepper` lleva menos y más a los costados.                       */
/* ------------------------------------------------------------------ */

function formatNumber(v: number | null) {
  return v === null ? "" : String(v).replace(".", ",");
}

function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "" || t === "-" || t === "." || t === "-.") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Un paso para arriba o para abajo, dentro de los límites. Vacío cuenta como 0. */
export function stepNumber(
  value: number | null,
  direction: 1 | -1,
  { min, max, step = 1 }: { min?: number; max?: number; step?: number } = {}
): number {
  const decimals = (String(step).split(".")[1] ?? "").length;
  let next = Number(((value ?? 0) + direction * step).toFixed(decimals));
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  return next;
}

/** En px: con la letra grande crece el número, no el botón. */
const sideButton = "h-[48px] w-[48px] min-h-[44px] min-w-[44px]";

const NUMBER_PATTERN = /^-?\d*([.,]\d*)?$/;

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  id,
  name,
  placeholder,
  disabled,
  invalid,
  stepper,
  className,
  "aria-label": ariaLabel,
}: {
  value: number | null;
  onChange(v: number | null): void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: React.ReactNode;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Suma los botones de menos y más. El texto es lo que se cuenta: los botones dicen "Duración: menos". */
  stepper?: string;
  className?: string;
  "aria-label"?: string;
}) {
  const field = useFieldProps({ id, invalid });
  const [draft, setDraft] = useState(() => formatNumber(value));
  const [prevValue, setPrevValue] = useState(value);

  // Si el valor cambia desde afuera, sincronizar el texto (sin pisar lo que se está tipeando).
  if (value !== prevValue) {
    setPrevValue(value);
    if (parseNumber(draft) !== value) setDraft(formatNumber(value));
  }

  const clamp = (n: number) => {
    let r = n;
    if (min !== undefined) r = Math.max(min, r);
    if (max !== undefined) r = Math.min(max, r);
    return r;
  };

  const move = (direction: 1 | -1) => {
    const next = stepNumber(value, direction, { min, max, step });
    setDraft(formatNumber(next));
    setPrevValue(next);
    onChange(next);
  };

  const input = (
    <input
      {...field}
      name={name}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      disabled={disabled}
      // Suelto, sin etiqueta que lo nombre, se llama como lo que cuentan los botones.
      aria-label={ariaLabel ?? (field.id ? undefined : stepper)}
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const text = e.target.value;
        if (!NUMBER_PATTERN.test(text)) return;
        setDraft(text);
        const parsed = parseNumber(text);
        setPrevValue(parsed);
        onChange(parsed);
      }}
      onBlur={() => {
        const parsed = parseNumber(draft);
        if (parsed === null) {
          setDraft("");
          return;
        }
        let next = clamp(parsed);
        // Con `stepper`, el paso es de los botones: a mano se puede escribir 47 aunque sumen de a 5.
        if (!stepper && step !== undefined && step > 0) {
          // Evita errores de punto flotante (0.1 + 0.2) al redondear al paso.
          const decimals = (String(step).split(".")[1] ?? "").length;
          next = Number((Math.round(next / step) * step).toFixed(decimals));
          next = clamp(next);
        }
        setDraft(formatNumber(next));
        if (next !== parsed) {
          setPrevValue(next);
          onChange(next);
        }
      }}
      className={
        stepper
          ? "min-h-12 min-w-12 max-w-[5em] bg-transparent text-center font-number text-ui-lg outline-none field-sizing-content disabled:cursor-not-allowed"
          : cn(control, "px-[16px] tabular-nums", suffix ? "pr-14" : undefined)
      }
    />
  );

  if (stepper) {
    return (
      <div
        className={cn(
          "flex min-h-14 items-center rounded-key bg-well px-1 focus-within:outline-3 focus-within:outline-fg",
          field["aria-invalid"] && "shadow-[inset_0_0_0_2.5px_var(--color-danger)]",
          disabled && "opacity-60",
          className
        )}
      >
        <IconButton label={`${stepper}: menos`} icon="minus" className={sideButton} disabled={disabled} onClick={() => move(-1)} />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-center gap-x-1">
          {input}
          {suffix ? <span className="text-ui-sm text-fg-muted">{suffix}</span> : null}
        </span>
        <IconButton label={`${stepper}: más`} icon="plus" className={sideButton} disabled={disabled} onClick={() => move(1)} />
      </div>
    );
  }

  return (
    <div className={cn("relative", className)}>
      {input}
      {suffix && <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ui-sm text-fg-muted">{suffix}</span>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Slider                                                              */
/* ------------------------------------------------------------------ */

export function Slider({
  value,
  onChange,
  min,
  max,
  step,
  format,
  id,
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  value: number;
  onChange(v: number): void;
  min: number;
  max: number;
  step: number;
  format?(v: number): string;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const field = useFieldProps({ id });
  const text = format ? format(value) : String(value);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <input
        id={field.id}
        aria-describedby={field["aria-describedby"]}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-valuetext={text}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
      <output htmlFor={field.id} className="w-14 shrink-0 text-right text-ui-sm font-semibold tabular-nums">
        {text}
      </output>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Switch                                                              */
/* ------------------------------------------------------------------ */

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  className,
}: {
  checked: boolean;
  onChange(checked: boolean): void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    // Si no entran en un renglón (tres columnas, letra grande), el interruptor baja: nunca tapa la etiqueta.
    <div className={cn("flex min-h-14 flex-wrap items-center gap-x-3.5", className)}>
      <div className="max-w-full min-w-min flex-1 break-words">
        <label htmlFor={id} className="flex min-h-11 flex-col justify-center text-ui-sm font-semibold">
          {label}
          {description && <span className="text-ui-xs font-normal text-on-tone">{description}</span>}
        </label>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="grid min-h-11 shrink-0 place-items-center rounded-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={cn(
            "relative flex h-9 w-15 items-center rounded-full transition-colors duration-150",
            checked ? "bg-primary pl-2 text-on-primary" : "bg-well shadow-[inset_0_0_0_2px_var(--color-outline)]"
          )}
        >
          {checked ? <Icon name="check" size={16} /> : null}
          <span
            className={cn(
              "absolute left-1.25 h-6.5 w-6.5 rounded-full transition-transform duration-150",
              checked ? "translate-x-6 bg-on-primary" : "bg-fg-muted"
            )}
          />
        </span>
      </button>
    </div>
  );
}
