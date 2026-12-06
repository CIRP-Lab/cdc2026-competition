"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { usePortal } from "@/providers/portal-provider";
import { demoScenarios, type DemoLoginOutcome, type PortalService, type TeamProfileInput } from "@/services/portal/contracts";
import type { TeamProfile } from "@/types/portal";

const field = "min-h-11 w-full rounded-control border border-(--line) bg-navy px-3 py-2 text-cloud";

export function DemoLogin() {
  const { service, session } = usePortal();
  const router = useRouter();
  const identities = service.listLoginOptions();
  const [selected, setSelected] = useState("");
  const [outcome, setOutcome] = useState<DemoLoginOutcome>("success");
  const [error, setError] = useState("");

  return (
    <form className="card max-w-xl space-y-4 p-5" onSubmit={(event) => {
      event.preventDefault();
      const result = service.simulateLogin(selected, outcome);
      if (!result.ok) setError(result.message);
      else router.push(result.value.role === "organizer" ? "/admin" : "/dashboard");
    }}>
      <p className="text-sm text-(--muted)">This preview uses a scripted sign-in result. It has no password field.</p>
      {session.sessionState === "expired" && <p role="status">The demo session expired.</p>}
      <label className="block space-y-1">
        <span>Provisioned demo login</span>
        <select className={field} value={selected} required onChange={(event) => setSelected(event.currentTarget.value)}>
          <option value="">Select a synthetic account</option>
          {identities.map(({ loginIdentifier, displayName }) => (
            <option key={loginIdentifier} value={loginIdentifier}>{displayName} ({loginIdentifier})</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span>Sign-in scenario</span>
        <select className={field} value={outcome} onChange={(event) => setOutcome(event.currentTarget.value as DemoLoginOutcome)}>
          <option value="success">Successful sign-in</option>
          <option value="failure">Invalid sign-in</option>
          <option value="expired">Expired session</option>
        </select>
      </label>
      {error && <p role="alert" className="text-(--error)">{error}</p>}
      <button type="submit" className="btn btn-primary">Simulate sign-in</button>
    </form>
  );
}

function ProfileEditor({ service, profile }: { service: PortalService; profile: TeamProfile }) {
  const [draft, setDraft] = useState<TeamProfileInput>(profile);
  const [message, setMessage] = useState("");
  const nextKey = useRef(0);
  const [memberKeys, setMemberKeys] = useState(() => profile.members.map(({ id }) => id));

  return (
    <form className="card space-y-4 p-5" aria-labelledby="profile-heading" onSubmit={(event) => {
      event.preventDefault();
      const result = service.updateTeamProfile(draft);
      if (result.ok) {
        setDraft(result.value);
        setMemberKeys(result.value.members.map(({ id }) => id));
      }
      setMessage(result.ok ? "Synthetic team profile saved." : result.message);
    }}>
      <h2 id="profile-heading" className="text-xl font-semibold">Team profile</h2>
      <p>Use fictional names and biography text in this preview.</p>
      <label className="block space-y-1">
        <span>Team name</span>
        <input required className={field} value={draft.displayName} onChange={(event) => setDraft({ ...draft, displayName: event.currentTarget.value })} />
      </label>
      <fieldset className="space-y-2">
        <legend>Group members</legend>
        {draft.members.map((member, index) => (
          <div key={memberKeys[index]} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Member {index + 1} name</span>
              <input required className={field} value={member.name} onChange={(event) => {
                const name = event.currentTarget.value;
                setDraft({ ...draft, members: draft.members.map((item, position) => position === index ? { ...item, name } : item) });
              }} />
            </label>
            <button type="button" className="btn btn-quiet" aria-label={`Remove member ${index + 1}`} onClick={() => {
              setDraft({ ...draft, members: draft.members.filter((_, position) => position !== index) });
              setMemberKeys(memberKeys.filter((_, position) => position !== index));
            }}>Remove</button>
          </div>
        ))}
        <button type="button" className="btn btn-quiet" onClick={() => {
          const key = `new-${++nextKey.current}`;
          setDraft({ ...draft, members: [...draft.members, { name: "" }] });
          setMemberKeys([...memberKeys, key]);
        }}>Add member</button>
      </fieldset>
      <label className="block space-y-1">
        <span>Short biography (optional)</span>
        <textarea className={field} rows={3} value={draft.biography} onChange={(event) => setDraft({ ...draft, biography: event.currentTarget.value })} />
      </label>
      <button className="btn btn-primary" type="submit">Save team profile</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}

export function DemoAccountSettings() {
  const { service } = usePortal();
  const router = useRouter();
  const account = service.readAccount();
  const [identifier, setIdentifier] = useState(account.loginIdentifier);
  const [message, setMessage] = useState("");

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section aria-labelledby="account-heading" className="card space-y-5 p-5">
        <h2 id="account-heading" className="text-xl font-semibold">{account.identity.displayName}</h2>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const result = service.changeLoginIdentifier(identifier);
          if (result.ok) setIdentifier(result.value.loginIdentifier);
          setMessage(result.ok ? "Demo login identifier saved." : result.message);
        }}>
          <label className="block space-y-1">
            <span>Synthetic login identifier</span>
            <input required autoComplete="off" className={field} value={identifier} onChange={(event) => setIdentifier(event.currentTarget.value)} />
          </label>
          <p className="text-sm text-(--muted)">Use a demo-prefixed identifier, such as demo-practice.</p>
          <button type="submit" className="btn btn-primary">Save login identifier</button>
        </form>
        <p>Simulated credential status: {account.credentialState.replaceAll("-", " ")}.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => {
            const result = service.simulateCredentialChange("success");
            setMessage(result.ok ? "Simulated password change complete." : result.message);
          }}>Simulate password change</button>
          <button type="button" className="btn btn-quiet" onClick={() => {
            const result = service.simulateCredentialChange("failure");
            if (!result.ok) setMessage(result.message);
          }}>Simulate password change failure</button>
          <button type="button" className="btn btn-quiet" onClick={() => {
            service.expireSession();
            router.replace("/login");
          }}>Simulate session expiry</button>
          <button type="button" className="btn btn-quiet" onClick={() => {
            service.clearIdentity();
            router.replace("/login");
          }}>Sign out of the demo</button>
        </div>
        {message && <p role="status">{message}</p>}
      </section>
      {account.identity.role === "team" && <ProfileEditor service={service} profile={service.readTeamProfile()} />}
    </div>
  );
}

export function DemoAccountDirectory() {
  const { service, session } = usePortal();
  const [message, setMessage] = useState("");
  const resetDialog = useRef<HTMLDialogElement>(null);

  return (
    <div className="space-y-6">
      <div className="card space-y-3 p-5">
        <label className="block max-w-sm space-y-1">
          <span>Submission scenario</span>
          <select className={field} value={session.scenario} onChange={(event) => {
            const scenario = demoScenarios.find((item) => item === event.currentTarget.value);
            if (scenario) service.setScenario(scenario);
          }}>
            {demoScenarios.map((scenario) => <option key={scenario} value={scenario}>{scenario.replaceAll("-", " ")}</option>)}
          </select>
        </label>
        <p className="text-sm text-(--muted)">These controls apply to this tab’s demo only.</p>
        <Link href="/admin/submissions" className="link">Open submission management</Link>
      </div>
      {message && <p role="status">{message}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {service.listProvisionedAccounts().map((account) => {
          const identity = account.identity;
          const test = identity.role === "team" && identity.teamKind === "test";
          return (
            <li key={identity.id} className="card space-y-2 p-5">
              <h2 className="text-lg font-semibold">{identity.displayName}</h2>
              <p className="break-words">{account.loginIdentifier} · {test ? "Noncompetitive test account" : identity.role}</p>
              <p className="text-sm text-(--muted)">Credential status: {account.credentialState.replaceAll("-", " ")}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-quiet" onClick={() => {
                  const result = service.simulateOrganizerPasswordReset(identity.id);
                  setMessage(result.ok ? `Simulated password reset for ${identity.displayName}.` : result.message);
                }}>Simulate password reset</button>
                {test && <button type="button" className="btn btn-quiet" onClick={() => resetDialog.current?.showModal()}>Reset test account</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <dialog ref={resetDialog} aria-labelledby="test-reset-heading" className="tone-navy card m-auto max-w-sm p-5 backdrop:bg-(--overlay)">
        <h2 id="test-reset-heading" className="text-lg font-semibold">Reset synthetic test account?</h2>
        <p className="my-3">This clears the test profile, account changes, and test submissions.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" autoFocus className="btn btn-quiet" onClick={() => resetDialog.current?.close()}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => {
            service.resetTestAccount();
            resetDialog.current?.close();
            setMessage("Test account reset.");
          }}>Confirm test-account reset</button>
        </div>
      </dialog>
    </div>
  );
}
