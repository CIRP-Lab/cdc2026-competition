"use client";

import { KeyRound, Loader2, LogIn } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { authRequest, AuthRequestError } from "@/services/auth/client";
import {
  maximumPasswordLength, minimumPasswordLength, type AccountResponse, type LoginRequest, type PasswordChangeRequest,
  type PortalAccount,
} from "@/services/auth/contracts";
import { AccessKeySettings } from "./access-key-settings";
import { AuthenticatedAccounts } from "./authenticated-accounts";
import { competition } from "@/content/competition";
import { AuthenticatedSubmissions } from "./authenticated-submissions";
import { DatasetPanel } from "./dataset-panel";
import { ResultsPanel } from "./results-panel";
import { OrganizerDatasetsPanel } from "./organizer-datasets";
import { OrganizerDashboard } from "./organizer-overview";
import { OrganizerSubmissions } from "./organizer-submissions";
import { PortalHeader } from "./portal-header";
import { SignInSupport } from "./sign-in-support";
import { TeamProfileEditor } from "./team-profile-editor";
import type { TeamProfile } from "@/services/profile/contracts";

type Session =
  | { state: "loading" }
  | { state: "signed-out"; message?: string }
  | { state: "active"; account: PortalAccount }
  | { state: "unavailable"; message: string };

function SignIn({ busy, hosted, submit }: { busy: boolean; hosted: boolean; submit: (values: LoginRequest) => Promise<void> }) {
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = event.currentTarget.elements.namedItem("password") as HTMLInputElement;
    password.value = "";
    void submit({ identifier: String(fields.get("identifier")), password: String(fields.get("password")) });
  }
  return (
    <section aria-labelledby="signin-heading" className="card max-w-xl p-6 sm:p-8">
      <h2 id="signin-heading" className="text-2xl font-semibold">Sign in to the competition portal</h2>
      <form onSubmit={handle} className="mt-6 space-y-5" aria-busy={busy}>
        <div className="space-y-1.5">
          <label htmlFor="login-identifier" className="field-label">Account identifier</label>
          <input id="login-identifier" name="identifier" className="field" autoComplete="username" autoCapitalize="none"
            maxLength={32} spellCheck={false} required disabled={busy} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="login-password" className="field-label">{hosted ? "Access key" : "Password"}</label>
          <input id="login-password" name="password" className="field" type="password" autoComplete="current-password"
            maxLength={maximumPasswordLength} required disabled={busy} />
        </div>
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>
          {busy ? <Loader2 size={16} aria-hidden="true" className="animate-spin" /> : <LogIn size={16} aria-hidden="true" />}
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <SignInSupport />
    </section>
  );
}

function CredentialSettings({ required, busy, submit }: {
  required: boolean; busy: boolean; submit: (values: PasswordChangeRequest) => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get("currentPassword"));
    const newPassword = String(fields.get("newPassword"));
    event.currentTarget.reset();
    if (newPassword !== fields.get("confirmPassword")) {
      setMessage("The two new passwords must match.");
      return;
    }
    setMessage("");
    void submit({ currentPassword, newPassword });
  }
  return (
    <section aria-labelledby="password-heading" className="card max-w-xl space-y-5 p-6 sm:p-8">
      <h2 id="password-heading" className="flex items-center gap-2 text-xl font-semibold">
        <KeyRound size={18} aria-hidden="true" /> Change password
      </h2>
      {required && <Notice tone="warning">Change your temporary password to access the portal.</Notice>}
      {message && <Notice tone="error" role="alert">{message}</Notice>}
      <form onSubmit={handle} className="space-y-5" aria-busy={busy}>
        {[
          ["currentPassword", "Current password", "current-password"],
          ["newPassword", "New password", "new-password"],
          ["confirmPassword", "Confirm new password", "new-password"],
        ].map(([name, label, autocomplete]) => (
          <div key={name} className="space-y-1.5">
            <label htmlFor={name} className="field-label">{label}</label>
            <input id={name} name={name} autoComplete={autocomplete} type="password" className="field"
              minLength={name === "currentPassword" ? undefined : minimumPasswordLength} maxLength={maximumPasswordLength}
              required disabled={busy} />
          </div>
        ))}
        <p className="hint">Use at least {minimumPasswordLength} characters.</p>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Change password"}</button>
      </form>
    </section>
  );
}

const destination = (account: PortalAccount) => account.role === "organizer" ? "/admin" : "/dashboard";
const needsProfile = (account: PortalAccount) => account.role === "team" && !account.onboardingComplete;
const landing = (account: PortalAccount) => account.mustChangePassword || needsProfile(account) ? "/account" : destination(account);

export function AuthenticatedPortal({ hosted }: { hosted: boolean }) {
  const path = usePathname().replace(/\/$/, "") || "/";
  const router = useRouter();
  const [session, setSession] = useState<Session>({ state: "loading" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error: boolean }>();

  const onError = useCallback((error: unknown) => {
    if (!(error instanceof AuthRequestError)) return;
    if (error.code === "AUTHENTICATION_REQUIRED" || error.code === "SESSION_EXPIRED") {
      setSession({ state: "signed-out", message: error.code === "SESSION_EXPIRED" ? error.message : "Session expired. Sign in again." });
    } else {
      setNotice({ message: error.message, error: true });
    }
  }, []);

  const onSubmissionSessionError = useCallback((error: unknown) => {
    if (error instanceof AuthRequestError && ["SESSION_EXPIRED", "AUTHENTICATION_REQUIRED"].includes(error.code)) {
      onError(error);
      return true;
    }
    return false;
  }, [onError]);

  useEffect(() => {
    const controller = new AbortController();
    authRequest<AccountResponse>("/api/auth/session", { signal: controller.signal })
      .then(({ account }) => setSession({ state: "active", account }))
      .catch((error: AuthRequestError) => {
        if (controller.signal.aborted) return;
        if (error.code === "AUTHENTICATION_REQUIRED" || error.code === "SESSION_EXPIRED") {
          setSession((current) => ({ state: "signed-out",
            message: error.code === "SESSION_EXPIRED" ? error.message : current.state === "signed-out" ? current.message : undefined }));
        } else {
          setSession({ state: "unavailable", message: error.message });
        }
      });
    return () => controller.abort();
  }, [path]);

  useEffect(() => {
    if (session.state === "signed-out" && path !== "/login") router.replace("/login");
    if (session.state !== "active") return;
    const { account } = session;
    if (account.mustChangePassword && path !== "/account") router.replace("/account");
    else if (path === "/login" || path === "/portal") router.replace(landing(account));
  }, [path, router, session]);

  async function login(values: LoginRequest) {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const { account } = await authRequest<AccountResponse>("/api/auth/login", { method: "POST", body: values });
      setSession({ state: "active", account });
    } catch (error) { onError(error); }
    finally { setBusy(false); }
  }

  async function changePassword(values: PasswordChangeRequest) {
    if (busy) return false;
    setBusy(true);
    setNotice(undefined);
    try {
      const { account } = await authRequest<AccountResponse>("/api/auth/change-password", { method: "POST", body: values });
      setSession({ state: "active", account });
      setNotice({ message: hosted ? "Access key activated." : "Password changed.", error: false });
      if (session.state === "active" && session.account.mustChangePassword && path !== landing(account)) {
        router.replace(landing(account));
      }
      return true;
    } catch (error) { onError(error); return false; }
    finally { setBusy(false); }
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    setNotice(undefined);
    try {
      await authRequest("/api/auth/logout", { method: "POST" });
      setSession({ state: "signed-out" });
    } catch (error) { onError(error); }
    finally { setBusy(false); }
  }

  const profileSaved = useCallback((profile: TeamProfile) => setSession((current) =>
    current.state === "active" && current.account.team?.id === profile.id
      ? { state: "active", account: { ...current.account, displayName: profile.displayName, onboardingComplete: profile.onboardingComplete } }
      : current), []);

  const account = session.state === "active" ? session.account : null;
  const admin = path === "/admin" || path === "/admin/accounts" || path === "/admin/submissions";
  const settings = path === "/account" || account?.mustChangePassword;
  const links = !account || account.mustChangePassword ? [] : [
    { url: destination(account), label: "Dashboard" },
    ...(account?.role === "organizer" ? [{ url: "/admin/accounts", label: "Account management" }] : []),
    { url: account.role === "organizer" ? "/admin/submissions" : "/submit", label: "Submissions" },
    { url: "/account", label: "Account settings" },
  ];
  const submissionPage = path === "/submit" || path === "/admin/submissions";

  return (
    <div className="tone-navy min-h-[70svh]">
      {process.env.CDC_RESOLVED_HOSTED !== "true" && !hosted && <div className="border-b border-(--line) bg-(--surface-strong)">
        <p className="container-page py-3 text-sm">Local backend preview. Use only provisioned synthetic accounts.</p>
      </div>}
      <div className="container-page space-y-6 py-10">
        {account && (
          <nav aria-label="Portal navigation" className="flex flex-wrap items-center gap-2">
            {links.map(({ url, label }) => <Link key={url} href={url} aria-current={path === url ? "page" : undefined}
              className="btn btn-quiet">{label}</Link>)}
            <Link href="/" className="btn btn-quiet">Public site</Link>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void logout()}>Sign out</button>
          </nav>
        )}
        {notice && <Notice tone={notice.error ? "error" : "success"} role={notice.error ? "alert" : "status"}>{notice.message}</Notice>}
        {session.state === "loading" && <p role="status">Restoring session…</p>}
        {session.state === "unavailable" && <Notice tone="error" role="alert">{session.message}</Notice>}
        {session.state === "signed-out" && path === "/login" && (
          <>
            <PortalHeader title="Sign in" description={hosted ? "Sign in with your account identifier and access key." : "Use the account identifier and password provided by the organizers."} />
            {session.message && <Notice tone="warning" role="status">{session.message}</Notice>}
            <SignIn busy={busy} hosted={hosted} submit={login} />
          </>
        )}
        {hosted && account?.role !== "organizer" && (
          <p className="text-sm">Check Submissions for current availability. For access or download help, contact <a className="underline" href={`mailto:${competition.contact}`}>{competition.contact}</a>. Never send an access key by email.</p>
        )}
        {account && settings && (
          <>
            <PortalHeader title={account.mustChangePassword || !needsProfile(account) ? "Account settings" : "Team onboarding"}
              description={`Signed in as ${account.displayName}.`} />
            <p className="text-sm text-(--body)">Login identifier <span className="font-mono font-medium">{account.identifier}</span></p>
            {!account.mustChangePassword && account.role === "team" && (
              <>
                <TeamProfileEditor key={account.id} onSaved={profileSaved} onSessionError={onError} />
                {needsProfile(account) && <DatasetPanel key={`${account.id}-onboarding`} isTest={account.team?.eligibility === "test"} onSessionError={onSubmissionSessionError} />}
              </>
            )}
            {hosted ? <AccessKeySettings required={account.mustChangePassword} busy={busy} onError={onError} submit={changePassword} />
              : <CredentialSettings required={account.mustChangePassword} busy={busy} submit={async (values) => { await changePassword(values); }} />}
          </>
        )}
        {account && !settings && admin && account.role !== "organizer" && <Notice tone="error" role="alert">Organizer access is required.</Notice>}
        {account && !settings && admin && account.role === "organizer" && !submissionPage && (
          <>
            <PortalHeader title={path === "/admin/accounts" ? "Account management" : "Organizer dashboard"}
              description={`Signed in as ${account.displayName}.`} />
            {path === "/admin/accounts" ? <AuthenticatedAccounts self={account.id} onError={onError} managedKeys={hosted} />
              : <>
                {hosted && <p>Check the four competition accounts and support requests. Verify the inventory and both release times with a second reviewer before approval. Suspend downloads if anything changes.</p>}
                <ResultsPanel />
                <OrganizerDatasetsPanel onSessionError={onSubmissionSessionError} />
                <OrganizerDashboard onSessionError={onSubmissionSessionError} />
              </>}
          </>
        )}
        {account && !settings && account.role === "team" && (path === "/dashboard" || path === "/submit") && (
          <>
            <PortalHeader title={path === "/submit" ? "Submissions" : "Team dashboard"} description={`Signed in as ${account.displayName}.`}
              actions={account.team?.eligibility === "test" ? <StatusChip>Noncompetitive test team</StatusChip> : undefined} />
            {path === "/dashboard" && (
              <>
                {needsProfile(account) && <Link href="/account" className="btn btn-quiet">Complete your team profile</Link>}
                <DatasetPanel key={account.id} isTest={account.team?.eligibility === "test"} onSessionError={onSubmissionSessionError} />
              </>
            )}
            {path === "/submit" ? <AuthenticatedSubmissions key={account.id} onSessionError={onSubmissionSessionError} />
              : <Link href="/submit" className={hosted ? "btn btn-quiet" : "btn btn-primary"}>Upload files or review receipts</Link>}
          </>
        )}
        {account && !settings && path === "/admin/submissions" && account.role === "organizer" && (
          <>
            <PortalHeader title="Submissions" description="Review finalized batches and retrieve private submission files." />
            <Suspense fallback={<p role="status">Loading organizer submissions…</p>}>
              <OrganizerSubmissions key={account.id} onSessionError={onSubmissionSessionError} />
            </Suspense>
          </>
        )}
        {account && !settings && path === "/submit" && account.role !== "team" && <Notice tone="error" role="alert">Team access is required.</Notice>}
      </div>
    </div>
  );
}
