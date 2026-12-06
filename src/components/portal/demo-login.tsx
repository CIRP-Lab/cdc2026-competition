"use client";

import { ArrowLeft, Loader2, LogIn, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Notice } from "@/components/ui/notice";
import { competition } from "@/content/competition";
import { usePortal } from "@/providers/portal-provider";
import type { DemoLoginOutcome } from "@/services/portal/contracts";

/** Non-secret placeholder text for the simulated password field. It is never read, stored, or sent. */
const demoPasswordText = "demo-password";

const outcomes: readonly { value: DemoLoginOutcome; label: string }[] = [
  { value: "success", label: "Successful sign-in" },
  { value: "failure", label: "Invalid account or password" },
  { value: "expired", label: "Expired session" },
];

/**
 * Local rehearsal of the production sign-in page: identifier, password, error and loading states.
 * Authentication is simulated by the shared mock service. The password field exists to exercise the design only.
 */
export function DemoLogin() {
  const { service, session } = usePortal();
  const router = useRouter();
  const accounts = service.listLoginOptions();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [outcome, setOutcome] = useState<DemoLoginOutcome>("success");
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const errors = {
      identifier: identifier.trim() ? undefined : "Enter your account identifier.",
      password: password ? undefined : "Enter your password.",
    };
    setFieldErrors(errors);
    setFormError("");
    if (errors.identifier || errors.password) {
      (errors.identifier ? identifierRef : passwordRef).current?.focus();
      return;
    }

    setBusy(true);
    // A short pause lets the loading state be seen. The password is discarded before the service is called.
    timer.current = setTimeout(() => {
      setPassword("");
      const result = service.simulateLogin(identifier.trim(), outcome);
      setBusy(false);
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      router.push(result.value.role === "organizer" ? "/admin" : "/dashboard");
    }, 600);
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-14">
      <section aria-labelledby="signin-heading" className="card p-6 sm:p-8 lg:col-span-6">
        <p className="eyebrow">Simulated authentication</p>
        <h2 id="signin-heading" className="mt-2 text-2xl font-semibold">Sign in to the competition portal</h2>
        <p className="mt-2 text-[15px] leading-7 text-(--body)">
          Use the account details provided by the organizers. This local demonstration accepts only the synthetic accounts listed on the right.
        </p>

        {session.sessionState === "expired" && !formError && (
          <Notice tone="warning" role="status" className="mt-5">The demo session expired. Sign in again to continue.</Notice>
        )}
        {formError && <Notice tone="error" role="alert" className="mt-5">{formError}</Notice>}

        <form noValidate onSubmit={submit} className="mt-6 space-y-5" aria-busy={busy}>
          <div className="space-y-1.5">
            <label htmlFor="login-identifier" className="field-label">Account identifier</label>
            <input
              id="login-identifier"
              ref={identifierRef}
              className="field"
              list="demo-accounts"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              disabled={busy}
              aria-invalid={fieldErrors.identifier ? true : undefined}
              aria-describedby={fieldErrors.identifier ? "login-identifier-error" : "login-identifier-hint"}
              onChange={(event) => setIdentifier(event.currentTarget.value)}
            />
            <datalist id="demo-accounts">
              {accounts.map(({ loginIdentifier, displayName }) => <option key={loginIdentifier} value={loginIdentifier}>{displayName}</option>)}
            </datalist>
            {fieldErrors.identifier
              ? <p id="login-identifier-error" className="text-sm text-(--error)">{fieldErrors.identifier}</p>
              : <p id="login-identifier-hint" className="hint">For example, demo-team-01.</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="field-label">Password</label>
            <input
              id="login-password"
              ref={passwordRef}
              type="password"
              className="field"
              autoComplete="off"
              value={password}
              disabled={busy}
              aria-invalid={fieldErrors.password ? true : undefined}
              aria-describedby={fieldErrors.password ? "login-password-error" : "login-password-hint"}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
            {fieldErrors.password
              ? <p id="login-password-error" className="text-sm text-(--error)">{fieldErrors.password}</p>
              : <p id="login-password-hint" className="hint">Do not enter a real password. This field is a simulation. Its value is discarded.</p>}
          </div>

          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? <Loader2 size={16} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <LogIn size={16} aria-hidden="true" />}
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="mt-6 space-y-3 border-t border-(--line) pt-5 text-sm leading-6 text-(--body)">
          <p>
            <strong className="font-semibold text-(--strong)">Need access or lost your credentials?</strong>{" "}
            Accounts are provisioned by the organizers. Email{" "}
            <a className="link wrap-anywhere" href={`mailto:${competition.contact}`}>{competition.contact}</a>{" "}
            for help.
          </p>
          <Link href="/" className="link inline-flex min-h-11 items-center gap-2">
            <ArrowLeft size={16} aria-hidden="true" />
            Return to the public site
          </Link>
        </div>
      </section>

      <aside aria-labelledby="demo-controls-heading" className="space-y-6 border-t border-dashed border-(--line) pt-8 lg:col-span-6 lg:border-t-0 lg:pt-0">
        <div>
          <p className="eyebrow">Demonstration only</p>
          <h2 id="demo-controls-heading" className="mt-2 text-xl font-semibold">Demonstration controls</h2>
          <p className="mt-2 text-[15px] leading-7 text-(--body)">
            These controls stand in for the real authentication service. They are not part of the production sign-in page.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="login-outcome" className="field-label">Sign-in result</label>
          <select id="login-outcome" className="field" value={outcome} onChange={(event) => setOutcome(event.currentTarget.value as DemoLoginOutcome)}>
            {outcomes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <p className="hint">Choose how the simulated service responds, then press Sign in.</p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-(--strong)">Fill a synthetic account</h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {accounts.map(({ loginIdentifier, displayName }) => (
              <li key={loginIdentifier}>
                <button
                  type="button"
                  className="btn btn-quiet h-auto min-h-11 w-full flex-col items-start gap-0 py-2 text-left"
                  disabled={busy}
                  onClick={() => {
                    setIdentifier(loginIdentifier);
                    setPassword(demoPasswordText);
                    setFieldErrors({});
                    setFormError("");
                  }}
                >
                  <span className="text-sm">{displayName}</span>
                  <span className="font-mono text-xs font-normal text-(--muted)">{loginIdentifier}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint mt-3">Filling an account also enters the non-secret text “{demoPasswordText}”.</p>
        </div>

        <p className="flex items-start gap-2 text-sm text-(--muted)">
          <Mail size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          There is no registration page. Production accounts are created by the organizers.
        </p>
      </aside>
    </div>
  );
}
