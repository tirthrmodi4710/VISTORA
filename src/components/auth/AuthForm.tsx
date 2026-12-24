"use client";

import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { FormState, login, register } from "@/lib/auth";

type FieldProps = React.InputHTMLAttributes<HTMLInputElement> & { label: string };

/** An input whose label floats up once it is in use. */
function Field({ label, type, ...props }: FieldProps) {
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  return (
    <div className="relative">
      <label className="block">
        <input
          {...props}
          type={secret && shown ? "text" : type}
          required
          placeholder=" "
          className="peer w-full rounded-2xl border border-white/10 bg-white/5 px-4 pb-2.5 pt-6 text-sm outline-none transition duration-300 focus:border-gold focus:bg-white/10 focus:shadow-[0_0_0_4px] focus:shadow-gold/10"
        />
        <span className="pointer-events-none absolute left-4 top-2 text-xs text-gold transition-all duration-300 peer-placeholder-shown:top-4 peer-placeholder-shown:text-sm peer-placeholder-shown:text-cream/50 peer-focus:top-2 peer-focus:text-xs peer-focus:text-gold">
          {label}
        </span>
      </label>
      {secret && (
        <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-cream/50 hover:text-gold">
          {shown ? "Hide" : "Show"}
        </button>
      )}
    </div>
  );
}

export function AuthForm({ mode, next }: { mode: "login" | "register"; next: string }) {
  const signup = mode === "register";
  const [state, action, pending] = useActionState<FormState, FormData>(signup ? register : login, { error: "" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // An error is hidden once the visitor starts correcting the form.
  const [dismissed, setDismissed] = useState<FormState>();
  // Signed in: go on, replacing this page so Back does not return to the form.
  useEffect(() => {
    if (state.to) window.location.replace(state.to);
  }, [state]);
  const busy = pending || !!state.to;
  const other = `/${signup ? "login" : "register"}${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`;

  return (
    <main className="grid min-h-svh lg:grid-cols-[1.25fr_1fr]">
      {/* The banner is shown whole, never cropped. */}
      <section className="relative flex items-center justify-center overflow-hidden bg-[#04020d]">
        <div className="auth-glow absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-royal/25 blur-3xl" />
        <div className="auth-glow absolute -right-24 bottom-1/4 h-96 w-96 rounded-full bg-gold/15 blur-3xl [animation-delay:-4s]" />
        <Image
          src="/brand/vistora-banner.png"
          alt="VISTORA: Your World of Experiences"
          width={1672}
          height={941}
          priority
          sizes="(min-width: 1024px) 56vw, 100vw"
          className="auth-rise relative h-auto w-full [mask-image:linear-gradient(to_bottom,transparent,black_14%,black_86%,transparent)]"
        />
      </section>

      <section className="relative flex items-center justify-center px-4 py-10">
        {/* Submitting by hand keeps the typed values after an error. */}
        <form
          action={action}
          onChange={() => setDismissed(state)}
          onSubmit={(e) => {
            e.preventDefault();
            setDismissed(undefined);
            const data = new FormData(e.currentTarget);
            startTransition(() => action(data));
          }}
          className="auth-rise w-full max-w-md space-y-4 rounded-3xl border border-white/10 bg-panel/70 p-6 shadow-2xl shadow-royal/20 backdrop-blur-xl [animation-delay:150ms] sm:p-8"
        >
          <div className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-[0.35em] text-gold">{signup ? "Join VISTORA" : "Welcome back"}</p>
            <h1 className="mt-2 text-3xl font-bold">{signup ? "Create your account" : "Sign in"}</h1>
            <p className="mt-2 text-sm text-cream/60">{signup ? "Choose your seat and see the view before you book." : "Your best seat is waiting."}</p>
          </div>
          <input type="hidden" name="next" value={next} />
          {signup ? (
            <>
              <Field label="Name" name="name" maxLength={60} autoComplete="name" defaultValue={state.values?.name} />
              <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} />
              <Field label="Mobile number" name="mobile" type="tel" inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" maxLength={10} autoComplete="tel-national" defaultValue={state.values?.mobile} />
              <Field label="Password (8 characters or more)" name="password" type="password" minLength={8} maxLength={100} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
              <Field label="Confirm password" name="confirm" type="password" maxLength={100} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
              {confirm && (
                <p className={`text-xs ${confirm === password ? "text-emerald-300" : "text-red-300"}`}>{confirm === password ? "✓ Passwords match" : "Passwords do not match yet"}</p>
              )}
            </>
          ) : (
            <>
              <Field label="Email or mobile number" name="identifier" autoComplete="username" defaultValue={state.values?.identifier} />
              <Field label="Password" name="password" type="password" autoComplete="current-password" />
            </>
          )}
          {state.error && state !== dismissed && <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{state.error}</p>}
          <button disabled={busy} className="w-full rounded-full bg-gradient-to-r from-gold-light to-gold py-3.5 font-semibold text-ink shadow-lg shadow-gold/20 transition duration-300 hover:-translate-y-0.5 hover:shadow-gold/40 disabled:opacity-60">
            {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
          <p className="text-center text-sm text-cream/60">
            {signup ? "Already have an account? " : "New to VISTORA? "}
            <Link href={other} className="font-semibold text-gold hover:underline">{signup ? "Sign in" : "Create account"}</Link>
          </p>
          <p className="text-center text-xs text-cream/40">
            <Link href="/" className="hover:text-cream">← Back to movies</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
