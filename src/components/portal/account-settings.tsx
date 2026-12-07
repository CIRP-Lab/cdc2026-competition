"use client";

import { KeyRound, LogOut, Plus, Save, Trash2, Undo2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { usePortal } from "@/providers/portal-provider";
import type { CredentialOutcome, PortalService } from "@/services/portal/contracts";
import type { TeamProfile } from "@/types/portal";

interface DraftMember { key: string; id?: string; name: string }
interface Draft { displayName: string; biography: string; members: DraftMember[] }

function toDraft(profile: TeamProfile): Draft {
  return {
    displayName: profile.displayName,
    biography: profile.biography,
    members: profile.members.map(({ id, name }) => ({ key: id, id, name })),
  };
}

const signature = (draft: Draft) =>
  JSON.stringify([draft.displayName, draft.biography, draft.members.map(({ id, name }) => [id ?? null, name])]);

function TeamInformation({ service, profile }: { service: PortalService; profile: TeamProfile }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(profile));
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pendingHref, setPendingHref] = useState<string>();
  const nextKey = useRef(0);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const dirty = signature(draft) !== signature(toDraft(profile));

  // Unsaved changes: warn on reload or tab close, and on in-app link navigation.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    const intercept = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const url = new URL(anchor.href);
      if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(url.pathname + url.search + url.hash);
      leaveDialog.current?.showModal();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", intercept, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", intercept, true);
    };
  }, [dirty]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = service.updateTeamProfile({
      displayName: draft.displayName,
      biography: draft.biography,
      members: draft.members.map(({ id, name }) => ({ id, name })),
    });
    if (result.ok) {
      setDraft(toDraft(result.value));
      setMessage({ tone: "success", text: "Synthetic team profile saved." });
    } else {
      setMessage({ tone: "error", text: result.message });
    }
  }

  return (
    <section aria-labelledby="profile-heading" className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="profile-heading" className="text-xl font-semibold">Team profile</h2>
        <StatusChip>Private by default</StatusChip>
      </div>
      <p className="mt-2 text-[15px] leading-7 text-(--body)">
        Team information is separate from your login details. Use fictional names in this demonstration, and add only what you want to share.
      </p>

      <form noValidate onSubmit={save} className="mt-6 space-y-6">
        <div className="space-y-1.5">
          <label htmlFor="team-name" className="field-label">Team name</label>
          <input id="team-name" className="field" required value={draft.displayName}
            onChange={(event) => setDraft({ ...draft, displayName: event.currentTarget.value })} />
        </div>

        <fieldset className="space-y-3">
          <legend className="field-label">Group members</legend>
          <p className="hint">Names only. Add, edit, or remove members as the team changes.</p>
          {draft.members.length === 0 && <p className="text-sm text-(--muted)">No members added yet.</p>}
          <ul className="space-y-2">
            {draft.members.map((member, index) => (
              <li key={member.key} className="flex items-center gap-2">
                <span aria-hidden="true" className="w-6 shrink-0 text-center text-sm text-(--muted) tabular-nums">{index + 1}</span>
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Member {index + 1} name</span>
                  <input className="field" required value={member.name}
                    onChange={(event) => {
                      const name = event.currentTarget.value;
                      setDraft({ ...draft, members: draft.members.map((item) => item.key === member.key ? { ...item, name } : item) });
                    }} />
                </label>
                <button type="button" className="btn btn-quiet size-11 shrink-0 px-0" aria-label={`Remove member ${index + 1}`}
                  onClick={() => setDraft({ ...draft, members: draft.members.filter((item) => item.key !== member.key) })}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-quiet" onClick={() =>
            setDraft({ ...draft, members: [...draft.members, { key: `new-${++nextKey.current}`, name: "" }] })}>
            <Plus size={16} aria-hidden="true" />
            Add member
          </button>
        </fieldset>

        <div className="space-y-1.5">
          <label htmlFor="team-bio" className="field-label">Short biography <span className="font-normal text-(--muted)">(optional)</span></label>
          <textarea id="team-bio" className="field" rows={3} value={draft.biography}
            onChange={(event) => setDraft({ ...draft, biography: event.currentTarget.value })} />
        </div>

        {dirty && (
          <Notice tone="warning">
            <strong className="font-semibold text-(--strong)">You have unsaved changes.</strong> Save them or discard them before you leave this page.
          </Notice>
        )}

        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" type="submit" disabled={!dirty}>
            <Save size={16} aria-hidden="true" />
            Save team profile
          </button>
          <button className="btn btn-quiet" type="button" disabled={!dirty} onClick={() => { setDraft(toDraft(profile)); setMessage(null); }}>
            <Undo2 size={16} aria-hidden="true" />
            Discard changes
          </button>
        </div>
        {message && <Notice tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>{message.text}</Notice>}
      </form>

      <dialog ref={leaveDialog} aria-labelledby="leave-heading" onClose={() => setPendingHref(undefined)}
        className="tone-navy m-auto w-[min(28rem,calc(100%-1rem))] rounded-card border border-(--line) bg-(--page) p-0 text-(--body) backdrop:bg-(--overlay)">
        <div className="p-6">
          <h2 id="leave-heading" className="text-lg font-semibold">Leave without saving?</h2>
          <p className="mt-2 text-sm leading-6">Your team profile edits have not been saved. Leaving this page discards them.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" autoFocus className="btn btn-primary" onClick={() => leaveDialog.current?.close()}>Keep editing</button>
            <button type="button" className="btn btn-quiet" onClick={() => {
              const href = pendingHref;
              leaveDialog.current?.close();
              if (href) router.push(href);
            }}>Discard changes and leave</button>
          </div>
        </div>
      </dialog>
    </section>
  );
}

function LoginInformation({ service }: { service: PortalService }) {
  const account = service.readAccount();
  const [identifier, setIdentifier] = useState(account.loginIdentifier);
  const [idMessage, setIdMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [outcome, setOutcome] = useState<CredentialOutcome>("success");
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [credMessage, setCredMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  function saveIdentifier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = service.changeLoginIdentifier(identifier);
    if (result.ok) setIdentifier(result.value.loginIdentifier);
    setIdMessage(result.ok ? { tone: "success", text: "Demo login identifier saved." } : { tone: "error", text: result.message });
  }

  function changeCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Only presence and confirmation are checked. No password rules are assumed for production.
    const found = {
      current: current ? undefined : "Enter your current password.",
      next: next ? undefined : "Enter a new password.",
      confirm: !confirm ? "Confirm the new password." : confirm !== next ? "The confirmation does not match the new password." : undefined,
    };
    setErrors(found);
    setCredMessage(null);
    // The typed values never reach the service. The selected scenario decides the simulated outcome.
    setCurrent("");
    setNext("");
    setConfirm("");
    if (found.current || found.next || found.confirm) {
      const field = found.current ? "current-password" : found.next ? "new-password" : "confirm-password";
      event.currentTarget.querySelector<HTMLInputElement>(`#${field}`)?.focus();
      return;
    }

    const result = service.simulateCredentialChange(outcome);
    setCredMessage(result.ok
      ? { tone: "success", text: "Simulated password change complete. No password was stored or sent." }
      : { tone: "error", text: result.message });
  }

  return (
    <section aria-labelledby="login-info-heading" className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="login-info-heading" className="text-xl font-semibold">Login information</h2>
        <StatusChip variant="pending">{account.identity.role === "organizer" ? "Simulated organizer" : "Simulated team"} account</StatusChip>
      </div>
      <p className="mt-2 text-sm leading-6 text-(--muted)">{account.identity.displayName}. Your login is separate from the team profile.</p>

      <form noValidate onSubmit={saveIdentifier} className="mt-6 space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="login-id" className="field-label">Synthetic login identifier</label>
          <input id="login-id" className="field" required autoComplete="off" value={identifier}
            onChange={(event) => setIdentifier(event.currentTarget.value)} aria-describedby="login-id-hint" />
          <p id="login-id-hint" className="hint">Use a demo-prefixed identifier, such as demo-practice.</p>
        </div>
        <button type="submit" className="btn btn-quiet">Save login identifier</button>
        {idMessage && <Notice tone={idMessage.tone} role={idMessage.tone === "error" ? "alert" : "status"}>{idMessage.text}</Notice>}
      </form>

      <div className="mt-8 border-t border-(--line) pt-6">
        <h3 className="flex items-center gap-2 text-base font-semibold"><KeyRound size={18} aria-hidden="true" className="text-(--accent)" />Change password</h3>
        <p className="mt-1 text-sm text-(--muted)">Simulated credential status: {account.credentialState.replaceAll("-", " ")}.</p>
        <form noValidate onSubmit={changeCredential} className="mt-4 space-y-4">
          {([
            ["current-password", "Current password", current, setCurrent, errors.current],
            ["new-password", "New password", next, setNext, errors.next],
            ["confirm-password", "Confirm new password", confirm, setConfirm, errors.confirm],
          ] as const).map(([id, label, value, setValue, error]) => (
            <div key={id} className="space-y-1.5">
              <label htmlFor={id} className="field-label">{label}</label>
              <input id={id} type="password" className="field" required autoComplete="off" value={value}
                aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
                onChange={(event) => setValue(event.currentTarget.value)} />
              {error && <p id={`${id}-error`} className="text-sm text-(--error)">{error}</p>}
            </div>
          ))}
          <div className="space-y-1.5">
            <label htmlFor="credential-outcome" className="field-label">Simulated result</label>
            <select id="credential-outcome" className="field" value={outcome} onChange={(event) => setOutcome(event.currentTarget.value as CredentialOutcome)}>
              <option value="success">Password change succeeds</option>
              <option value="failure">Password change fails</option>
            </select>
            <p className="hint">Use invented text. All password fields clear after each attempt.</p>
          </div>
          <button type="submit" className="btn btn-primary">Change password</button>
          {credMessage && <Notice tone={credMessage.tone} role={credMessage.tone === "error" ? "alert" : "status"}>{credMessage.text}</Notice>}
        </form>
      </div>
    </section>
  );
}

function SessionPanel({ service }: { service: PortalService }) {
  const router = useRouter();
  return (
    <section aria-labelledby="session-heading" className="card p-5 sm:p-7">
      <h2 id="session-heading" className="text-xl font-semibold">Session</h2>
      <p className="mt-2 text-sm leading-6 text-(--muted)">Signing out ends the simulated session. Demo records stay in this tab until you refresh.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => { service.clearIdentity(); router.replace("/login"); }}>
          <LogOut size={16} aria-hidden="true" />
          Sign out
        </button>
      </div>
      <details className="mt-6 border-t border-dashed border-(--line) pt-4">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-(--strong)">Demonstration controls</summary>
        <p className="hint">Not part of the production account page.</p>
        <button type="button" className="btn btn-quiet mt-3" onClick={() => { service.expireSession(); router.replace("/login"); }}>
          <UserRound size={16} aria-hidden="true" />
          Simulate session expiry
        </button>
      </details>
    </section>
  );
}

export function DemoAccountSettings() {
  const { service } = usePortal();
  const account = service.readAccount();
  const team = account.identity.role === "team";

  return (
    <div className="grid items-start gap-8 lg:grid-cols-12">
      {team && <div className="lg:col-span-7"><TeamInformation service={service} profile={service.readTeamProfile()} /></div>}
      <div className={`space-y-8 ${team ? "lg:col-span-5" : "lg:col-span-7"}`}>
        <LoginInformation service={service} />
        <SessionPanel service={service} />
      </div>
    </div>
  );
}
