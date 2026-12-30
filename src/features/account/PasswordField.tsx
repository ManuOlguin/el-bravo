"use client";

import { useState } from "react";
import { Field, Input } from "@/src/components/ui";

/** Un campo de contraseña con botón para ver lo escrito. El nombre del botón no dice "contraseña": los labels siguen siendo únicos. */
export function PasswordField({
  id,
  label,
  autoComplete,
  hint,
  error,
  value,
  onChange,
}: {
  id: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <div className="relative">
        <Input
          name={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pr-[min(5.75rem,40%)]"
        />
        <button
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
          className="absolute top-1/2 right-1 min-h-11 min-w-[min(4.75rem,36%)] -translate-y-1/2 rounded-key px-2 text-ui-sm font-semibold focus-visible:ring-2 focus-visible:ring-fg focus-visible:outline-none"
        >
          {visible ? "Ocultar" : "Ver"}
        </button>
      </div>
    </Field>
  );
}
