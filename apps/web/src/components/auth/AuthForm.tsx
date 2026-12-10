"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";
import { fetchCurrentUser, submitAuth, type AuthMode } from "@/lib/auth";

type Field = "email" | "password" | "confirm";
type FieldErrors = Partial<Record<Field, string>>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const copy = {
  login: {
    eyebrow: "Welcome back",
    title: "Log in to DocChat",
    subtitle: "Pick up right where you left off.",
    submit: "Log in",
    submitting: "Logging in…",
    switchText: "New here?",
    switchLink: "Create an account",
    switchHref: "/signup",
  },
  signup: {
    eyebrow: "Get started free",
    title: "Create your account",
    subtitle: "Start asking questions about your PDFs in seconds.",
    submit: "Create account",
    submitting: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
} as const;

function validate(mode: AuthMode, email: string, password: string, confirm: string): FieldErrors {
  const errors: FieldErrors = {};
  const trimmed = email.trim();

  if (!trimmed) errors.email = "Enter your email";
  else if (!EMAIL_PATTERN.test(trimmed) || trimmed.length > 255) errors.email = "Enter a valid email address";

  if (!password) errors.password = "Enter your password";
  else if (mode === "signup" && password.length < 8) errors.password = "Use at least 8 characters";
  else if (password.length > 72) errors.password = "Use 72 characters or fewer";

  if (mode === "signup" && !errors.password && confirm !== password) {
    errors.confirm = "Passwords don't match";
  }
  return errors;
}

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;

  const levels = [
    { label: "Too short", color: "bg-rose-400", glow: "shadow-rose-400/60", text: "text-rose-300" },
    { label: "Weak", color: "bg-orange-400", glow: "shadow-orange-400/60", text: "text-orange-300" },
    { label: "Fair", color: "bg-amber-300", glow: "shadow-amber-300/60", text: "text-amber-200" },
    { label: "Good", color: "bg-lime-300", glow: "shadow-lime-300/60", text: "text-lime-200" },
    { label: "Strong", color: "bg-emerald-300", glow: "shadow-emerald-300/60", text: "text-emerald-200" },
  ] as const;
  return { score, ...levels[score]! };
}

function inputClass(hasError: boolean) {
  return [
    "peer block w-full rounded-xl border bg-white/[0.04] py-3 pl-11 pr-4 text-sm text-slate-100 outline-none transition duration-200",
    "placeholder:text-slate-500 hover:bg-white/[0.06] focus:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-60",
    hasError
      ? "border-rose-400/60 focus:border-rose-400 focus:ring-4 focus:ring-rose-400/15"
      : "border-white/10 focus:border-cyan-300/70 focus:ring-4 focus:ring-cyan-300/15",
  ].join(" ");
}

const iconClass =
  "pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-slate-500 transition-colors peer-focus:text-cyan-300";

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={iconClass} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={iconClass} aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={iconClass} aria-hidden="true">
      <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z" strokeLinejoin="round" />
      <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
      <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex animate-fade-up items-center gap-1.5 text-xs font-medium text-rose-300 [animation-duration:300ms]">
      <svg viewBox="0 0 20 20" fill="currentColor" className="size-3.5 shrink-0" aria-hidden="true">
        <path fillRule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
      </svg>
      {message}
    </p>
  );
}

const labelClass = "mb-2 block text-[13px] font-medium text-slate-300";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const text = copy[mode];

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [errorCount, setErrorCount] = useState(0); // replays the shake on every new error
  const [submitting, setSubmitting] = useState(false);

 
  useEffect(() => {
    let cancelled = false;
    fetchCurrentUser().then((user) => {
      if (user && !cancelled) router.replace("/dashboard");
    });
    return () => {
      cancelled = true;
    };
  }, [router]);

  function clearError(field: Field) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError(null);
  }

  function focusFirstError(found: FieldErrors) {
    const first = (["email", "password", "confirm"] as const).find((f) => found[f]);
    if (first) document.getElementById(first)?.focus();
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const found = validate(mode, email, password, confirm);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      focusFirstError(found);
      return;
    }

    setSubmitting(true);
    const result = await submitAuth(mode, { email: email.trim(), password });

    if (result.ok) {
      router.replace("/dashboard"); 
      return;
    }

    setSubmitting(false);
    setFormError(result.message);
    setErrorCount((n) => n + 1);
    if (result.fields) {
      setErrors(result.fields);
      focusFirstError(result.fields);
    }
  }

  const strength = passwordStrength(password);

  return (
    <div>
      <p className="animate-fade-up text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300 [animation-delay:150ms]">
        {text.eyebrow}
      </p>
      <h1 className="mt-2 animate-fade-up text-[28px] font-semibold leading-tight tracking-tight text-white [animation-delay:200ms]">
        {text.title}
      </h1>
      <p className="mt-2 animate-fade-up text-sm text-slate-400 [animation-delay:250ms]">{text.subtitle}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {formError && (
          <div
            key={errorCount}
            role="alert"
            className="flex animate-shake items-start gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="mt-0.5 size-4 shrink-0 text-rose-300" aria-hidden="true">
              <path fillRule="evenodd" d="M8.5 2.9a1.7 1.7 0 0 1 3 0l6.3 11.4A1.7 1.7 0 0 1 16.3 17H3.7a1.7 1.7 0 0 1-1.5-2.7L8.5 2.9ZM10 7a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 7Zm0 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clipRule="evenodd" />
            </svg>
            <span>{formError}</span>
          </div>
        )}

        <div className="animate-fade-up [animation-delay:300ms]">
          <label htmlFor="email" className={labelClass}>
            Email
          </label>
          <div className="relative">
            <input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError("email");
              }}
              disabled={submitting}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              className={inputClass(!!errors.email)}
            />
            <MailIcon />
          </div>
          <FieldError id="email-error" message={errors.email} />
        </div>

        <div className="animate-fade-up [animation-delay:360ms]">
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            {mode === "signup" && <span className="text-xs text-slate-500">8–72 characters</span>}
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder={mode === "signup" ? "Create a password" : "Your password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearError("password");
              }}
              disabled={submitting}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : mode === "signup" ? "password-strength" : undefined}
              className={`${inputClass(!!errors.password)} pr-12`}
            />
            <LockIcon />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-slate-500 transition hover:text-slate-200 focus-visible:text-cyan-300 focus-visible:outline-none"
            >
              <EyeIcon open={showPassword} />
            </button>
          </div>
          <FieldError id="password-error" message={errors.password} />

          {mode === "signup" && password && !errors.password && (
            <div id="password-strength" className="mt-3" aria-live="polite">
              <div className="flex gap-1.5">
                {[1, 2, 3, 4].map((step) => (
                  <span key={step} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <span
                      className={`block h-full origin-left rounded-full shadow-[0_0_10px] transition-transform duration-500 ease-out ${strength.color} ${strength.glow} ${
                        strength.score >= step ? "scale-x-100" : "scale-x-0"
                      }`}
                    />
                  </span>
                ))}
              </div>
              <p className={`mt-1.5 text-xs font-medium transition-colors ${strength.text}`}>{strength.label}</p>
            </div>
          )}
        </div>

        {mode === "signup" && (
          <div className="animate-fade-up [animation-delay:420ms]">
            <label htmlFor="confirm" className={labelClass}>
              Confirm password
            </label>
            <div className="relative">
              <input
                id="confirm"
                name="confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Type it again"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  clearError("confirm");
                }}
                disabled={submitting}
                aria-invalid={!!errors.confirm}
                aria-describedby={errors.confirm ? "confirm-error" : undefined}
                className={inputClass(!!errors.confirm)}
              />
              <ShieldIcon />
              {confirm && confirm === password && (
                <span className="absolute right-4 top-1/2 grid size-5 -translate-y-1/2 animate-pop place-items-center rounded-full bg-emerald-400/20 text-emerald-300">
                  <svg viewBox="0 0 20 20" fill="currentColor" className="size-3.5" aria-label="Passwords match">
                    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
                  </svg>
                </span>
              )}
            </div>
            <FieldError id="confirm-error" message={errors.confirm} />
          </div>
        )}

        <div className="animate-fade-up pt-1 [animation-delay:480ms]">
          <button
            type="submit"
            disabled={submitting}
            className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 px-4 py-3 text-sm font-semibold text-slate-950 shadow-[0_8px_30px_-6px_rgb(56_189_248/0.55)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_40px_-6px_rgb(56_189_248/0.7)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-300/40 active:translate-y-0 disabled:cursor-wait disabled:opacity-80 disabled:hover:translate-y-0"
          >
            {/* light sweep on hover */}
            <span className="absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent transition-transform duration-700 group-hover:translate-x-[300%]" />
            {submitting ? (
              <svg viewBox="0 0 24 24" fill="none" className="relative size-4 animate-spin" aria-hidden="true">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
            ) : null}
            <span className="relative">{submitting ? text.submitting : text.submit}</span>
            {!submitting && (
              <svg viewBox="0 0 20 20" fill="currentColor" className="relative size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true">
                <path fillRule="evenodd" d="M3 10a.75.75 0 0 1 .75-.75h10.6l-3.9-3.7a.75.75 0 1 1 1.04-1.08l5.25 5a.75.75 0 0 1 0 1.08l-5.25 5a.75.75 0 1 1-1.04-1.08l3.9-3.72H3.75A.75.75 0 0 1 3 10Z" clipRule="evenodd" />
              </svg>
            )}
          </button>
        </div>
      </form>

      <div className="mt-8 flex animate-fade-up items-center gap-3 text-xs text-slate-500 [animation-delay:540ms]">
        <span className="h-px flex-1 bg-white/10" />
        <span>
          {text.switchText}{" "}
          <Link href={text.switchHref} className="font-semibold text-cyan-300 transition hover:text-cyan-200">
            {text.switchLink}
          </Link>
        </span>
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}
