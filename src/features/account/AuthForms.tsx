"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Logo } from "@/src/components/shell/Logo";
import { Button, Card, EmptyState, Field, InlineNotice, Input, LinkButton, PageHeader, toast } from "@/src/components/ui";
import { loginAction, registerAction, requestPasswordResetAction, resetPasswordAction } from "@/src/server/actions/account";
import type { ActionResult } from "@/src/server/http/result";
import { emailError, PASSWORD_HINT, PASSWORD_SHORT, RESET_LINK_COPY, resetLinkProblem, validateLogin, validateRegister } from "./auth-validation";
import { focusFirst } from "./focus";
import { PasswordField } from "./PasswordField";

type AuthState = ActionResult<{ next: string }> | null;
type Errors = Record<string, string | undefined>;

const withNext = (path: string, next: string | null) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

function useAuthRedirect(state: AuthState) {
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      // La acción ya escribió la cookie: refresh para que el layout (navbar) lea la sesión nueva.
      router.replace(state.data.next);
      router.refresh();
    }
  }, [state, router]);
}

/**
 * Los errores que se ven: los de acá antes de enviar, o los que contestó el servidor. Escribir en un campo
 * borra el suyo y el general. `ids` son los campos en el orden de la pantalla.
 */
function useFormErrors<T>(state: ActionResult<T> | null, pending: boolean, ids: readonly string[]) {
  const [local, setLocal] = useState<Errors | null>(null);
  const fields: Errors = state && !state.ok ? Object.fromEntries(Object.entries(state.fieldErrors ?? {}).map(([k, v]) => [k, v?.[0]])) : {};
  const shown = pending ? {} : (local ?? fields);
  const general = !pending && !local && state && !state.ok && Object.keys(fields).length === 0 ? state.error : null;

  useEffect(() => {
    if (state && !state.ok) focusFirst(ids, state.fieldErrors ?? {});
    // `ids` es fijo por formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return {
    errors: shown,
    general,
    clear: (k: string) => setLocal({ ...shown, [k]: undefined }),
    /** Para `onSubmit`: con errores no sale nada hacia el servidor. */
    check: (e: React.FormEvent, found: Errors) => {
      if (Object.values(found).some(Boolean)) {
        e.preventDefault();
        setLocal(found);
        focusFirst(ids, found);
      } else setLocal(null);
    },
  };
}

/** Ingresar y crear la cuenta: el logotipo, de qué se trata y el formulario. */
export function AuthScreen({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <p className="mb-3 flex justify-center">
        <Logo size={46} />
      </p>
      <Card tone="green" className="py-5 text-center">
        <h1 className="font-title text-ui-lg text-balance break-words" style={{ fontSize: "min(1.5rem, 11vw)" }}>
          {title}
        </h1>
        {detail ? <p className="mt-2 text-ui-sm text-balance text-on-tone">{detail}</p> : null}
      </Card>
      {children}
    </div>
  );
}

/** Recuperar la contraseña: con flecha, porque se llega desde ingresar o desde Ajustes. */
function RecoveryScreen({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-1 gap-4 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <div>
        <PageHeader title={title} parent="/login" />
        {detail ? <p className="px-1 text-ui-sm text-fg-muted">{detail}</p> : null}
      </div>
      {children}
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="px-1 text-ui-sm font-semibold text-danger-text">
      {message}
    </p>
  );
}

function EmailField({ value, onChange, error }: { value: string; onChange(v: string): void; error?: string }) {
  return (
    <Field label="Email" htmlFor="email" error={error}>
      <Input name="email" type="email" autoComplete="email" inputMode="email" autoCapitalize="none" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

const LOGIN_IDS = ["email", "password"] as const;
const REGISTER_IDS = ["name", "email", "password"] as const;
const FORGOT_IDS = ["email"] as const;
const RESET_IDS = ["newPassword"] as const;

const PITCH = { title: "Entrená y competí con tus amigos", detail: "Cargá lo que hacés, sostené tu racha y sumate a un grupo." };

export function LoginForm({ next, expired }: { next: string | null; expired: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { errors, general, clear, check } = useFormErrors(state, pending, LOGIN_IDS);
  useAuthRedirect(state);

  return (
    <AuthScreen {...PITCH}>
      <form action={formAction} onSubmit={(e) => check(e, validateLogin({ email, password }))} className="grid grid-cols-1 gap-3" noValidate>
        {expired && !state ? <InlineNotice kind="info">Tu sesión se cerró. Entrá de nuevo</InlineNotice> : null}
        {next && <input type="hidden" name="next" value={next} />}
        <EmailField
          value={email}
          onChange={(v) => {
            setEmail(v);
            clear("email");
          }}
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Contraseña"
          autoComplete="current-password"
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear("password");
          }}
          error={errors.password}
        />
        <FormError message={general} />
        <Button type="submit" size="lg" fullWidth className="mt-1" pending={pending || !!state?.ok}>
          Ingresar
        </Button>
      </form>
      <LinkButton variant="secondary" size="lg" fullWidth href={withNext("/register", next)}>
        Crear mi cuenta
      </LinkButton>
      <LinkButton variant="plain" size="sm" href="/forgot-password" className="self-center">
        Olvidé mi contraseña
      </LinkButton>
    </AuthScreen>
  );
}

/** La zona del teléfono, o vacío si el navegador no la da. */
function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

/** Va sin estado: al enviar un formulario con acción, React lo resetea, así que se completa en cada montaje. */
const fillDeviceZone = (el: HTMLInputElement | null) => {
  if (el) el.defaultValue = deviceZone();
};

export function RegisterForm({ next }: { next: string | null }) {
  const [state, formAction, pending] = useActionState(registerAction, null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { errors, general, clear, check } = useFormErrors(state, pending, REGISTER_IDS);
  useAuthRedirect(state);

  return (
    <AuthScreen {...PITCH}>
      <form action={formAction} onSubmit={(e) => check(e, validateRegister({ name, email, password }))} className="grid grid-cols-1 gap-3" noValidate>
        {next && <input type="hidden" name="next" value={next} />}
        <input type="hidden" name="timezone" ref={fillDeviceZone} />
        <Field label="Nombre" htmlFor="name" error={errors.name}>
          <Input
            name="name"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear("name");
            }}
          />
        </Field>
        <EmailField
          value={email}
          onChange={(v) => {
            setEmail(v);
            clear("email");
          }}
          error={errors.email}
        />
        <PasswordField
          id="password"
          label="Contraseña"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear("password");
          }}
          error={errors.password}
        />
        <FormError message={general} />
        <Button type="submit" size="lg" fullWidth className="mt-1" pending={pending || !!state?.ok}>
          Crear mi cuenta
        </Button>
      </form>
      <LinkButton variant="secondary" size="lg" fullWidth href={withNext("/login", next)}>
        Ya tengo cuenta
      </LinkButton>
    </AuthScreen>
  );
}

/** Paso 1: pedir el link de recuperación por email. */
export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, null);
  const [email, setEmail] = useState("");
  const { errors, general, clear, check } = useFormErrors(state, pending, FORGOT_IDS);

  if (state?.ok)
    return (
      <RecoveryScreen title="Recuperar contraseña">
        <div role="status">
          <EmptyState
            tone="green"
            pose="wave"
            as="h2"
            title="Revisá tu mail"
            description={
              <>
                Si hay una cuenta con ese email, te mandamos un link. Mirá también en spam.
                <span className="mt-2 block">Vence en 30 minutos y sirve una sola vez.</span>
              </>
            }
          />
        </div>
        <LinkButton variant="secondary" size="lg" fullWidth href="/login">
          Volver a ingresar
        </LinkButton>
      </RecoveryScreen>
    );

  return (
    <RecoveryScreen title="Recuperar contraseña" detail="Te mandamos un link para elegir una contraseña nueva.">
      <form action={formAction} onSubmit={(e) => check(e, { email: emailError(email) })} className="grid grid-cols-1 gap-3" noValidate>
        <EmailField
          value={email}
          onChange={(v) => {
            setEmail(v);
            clear("email");
          }}
          error={errors.email}
        />
        <FormError message={general} />
        <Button type="submit" size="lg" fullWidth className="mt-1" pending={pending}>
          Mandarme el link
        </Button>
      </form>
      <LinkButton variant="plain" size="sm" href="/login" className="self-center">
        Volver a ingresar
      </LinkButton>
    </RecoveryScreen>
  );
}

/** Paso 2 (desde el link del email): elegir la contraseña nueva. */
export function ResetPasswordForm({ token }: { token: string | null }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, null);
  const [password, setPassword] = useState("");
  const { errors, general, clear, check } = useFormErrors(state, pending, RESET_IDS);
  useAuthRedirect(state);
  useEffect(() => {
    if (state?.ok) toast.success("Listo. Cerramos tus otras sesiones.");
  }, [state]);

  const problem = !token ? "invalid" : state && !state.ok ? resetLinkProblem(state.error) : null;
  if (!token || problem) {
    const copy = RESET_LINK_COPY[problem ?? "invalid"];
    return (
      <RecoveryScreen title="Recuperar contraseña">
        <EmptyState
          pose="search"
          as="h2"
          title={copy.title}
          description={copy.description}
          action={
            <LinkButton size="lg" fullWidth href="/forgot-password">
              Pedir otro link
            </LinkButton>
          }
        />
      </RecoveryScreen>
    );
  }

  return (
    <RecoveryScreen title="Contraseña nueva" detail="Al guardarla se cierran tus otras sesiones.">
      <form
        action={formAction}
        onSubmit={(e) => check(e, { newPassword: password.length < 8 ? PASSWORD_SHORT : undefined })}
        className="grid grid-cols-1 gap-3"
        noValidate
      >
        <input type="hidden" name="token" value={token} />
        <PasswordField
          id="newPassword"
          label="Contraseña nueva"
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear("newPassword");
          }}
          error={errors.newPassword}
        />
        <FormError message={general} />
        <Button type="submit" size="lg" fullWidth className="mt-1" pending={pending || !!state?.ok}>
          Guardar y entrar
        </Button>
      </form>
    </RecoveryScreen>
  );
}
