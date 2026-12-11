"use client";

import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { authRequest } from "@/services/auth/client";
import type { AccountListResponse, AccountResponse, PortalAccount, TemporaryPasswordResponse } from "@/services/auth/contracts";
import type { TeamListResponse, TeamProfile, TeamProfileResponse, TeamSummary, TestAccountResetResponse } from "@/services/profile/contracts";

interface AccountAction { account: PortalAccount; kind: "status" | "reset-password" | "inspect" | "reset-profile" }

const actionTitle = {
  status: "Change account status?",
  "reset-password": "Reset password?",
  inspect: "Private team profile",
  "reset-profile": "Reset the test team profile?",
};

const accountGroups = [
  { label: "Competition teams", include: (account: PortalAccount) => account.team?.eligibility === "competition" },
  { label: "Noncompetitive test team", include: (account: PortalAccount) => account.team?.eligibility === "test" },
  { label: "Organizers", include: (account: PortalAccount) => account.role === "organizer" },
];

function ProfileInspection({ profile }: { profile: TeamProfile }) {
  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{profile.displayName}</p>
      <StatusChip>{profile.onboardingComplete ? "Profile complete" : "Profile incomplete"}</StatusChip>
      {profile.biography && <p className="wrap-anywhere whitespace-pre-wrap">{profile.biography}</p>}
      {profile.members.length > 0 && (
        <ul aria-label="Team members" className="space-y-2">
          {profile.members.map((member) => (
            <li key={member.id} className="rounded-control border border-(--line) p-2 wrap-anywhere">
              <span className="font-medium">{member.name}</span>
              <span className="block text-sm text-(--body)">{member.affiliations.join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {profile.photo && profile.photoUploadMaxBytes && (
        // The private image must use the organizer's browser session.
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="Private team photograph" src={`/api/admin/teams/${profile.id}/photo`}
          className="max-h-48 max-w-full rounded-control border border-(--line) object-contain" />
      )}
    </div>
  );
}

export function AuthenticatedAccounts({ self, onError, managedKeys }: { self: string; onError: (error: unknown) => void; managedKeys: boolean }) {
  const [accounts, setAccounts] = useState<PortalAccount[]>();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [action, setAction] = useState<AccountAction>();
  const [inspection, setInspection] = useState<TeamProfile>();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      authRequest<AccountListResponse>("/api/admin/accounts", { signal: controller.signal }),
      authRequest<TeamListResponse>("/api/admin/teams", { signal: controller.signal }),
    ]).then(([{ accounts }, { teams }]) => { setAccounts(accounts); setTeams(teams); })
      .catch((error) => { if (!controller.signal.aborted) onError(error); });
    return () => controller.abort();
  }, [onError]);

  async function open(account: PortalAccount, kind: AccountAction["kind"]) {
    setAction({ account, kind });
    setNotice("");
    dialog.current?.showModal();
    if (kind !== "inspect" || !account.team) return;
    setBusy(true);
    try {
      const { profile } = await authRequest<TeamProfileResponse>(`/api/admin/teams/${account.team.id}`);
      setInspection(profile);
    } catch (error) {
      dialog.current?.close();
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!action || busy) return;
    setBusy(true);
    const { kind, account } = action;
    const api = `/api/admin/accounts/${account.id}/${kind}`;
    try {
      if (kind === "status") {
        const result = await authRequest<AccountResponse>(api, { method: "PATCH", body: { active: !account.active } });
        setAccounts((items) => items?.map((item) => item.id === result.account.id ? result.account : item));
        dialog.current?.close();
      } else if (kind === "reset-password") {
        const { temporaryPassword } = await authRequest<TemporaryPasswordResponse>(api, { method: "POST" });
        if (dialog.current?.open) setPassword(temporaryPassword);
        setAccounts((items) => items?.map((item) => item.id === account.id ? { ...item, mustChangePassword: true } : item));
      } else if (kind === "reset-profile") {
        const { profile, cleanupPending } = await authRequest<TestAccountResetResponse>("/api/admin/test-account/reset", { method: "POST" });
        setTeams((items) => items.map((team) => team.id === profile.id ? {
          ...team, displayName: profile.displayName, onboardingComplete: profile.onboardingComplete,
          memberCount: profile.members.length, affiliations: [],
        } : team));
        setAccounts((items) => items?.map((item) => item.team?.id === profile.id
          ? { ...item, displayName: profile.displayName, onboardingComplete: profile.onboardingComplete }
          : item));
        setNotice(cleanupPending === 0 ? "The noncompetitive test profile and submissions were reset."
          : "The test records were cleared. Private storage cleanup is pending. Retry the reset to check cleanup again.");
        dialog.current?.close();
      }
    } catch (error) {
      dialog.current?.close();
      onError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="accounts-heading" className="card space-y-5 p-5 sm:p-7">
      <h2 id="accounts-heading" className="text-xl font-semibold">Provisioned accounts</h2>
      {notice && <Notice tone={notice.includes("cleanup is pending") ? "warning" : "success"} role="status">{notice}</Notice>}
      {!accounts ? <p role="status">Loading accounts…</p> : (
        <div role="region" aria-label="Provisioned accounts table" tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead><tr className="border-b border-(--line)">
              <th scope="col" className="py-3">Account</th><th scope="col">Profile</th><th scope="col">Access</th>
              <th scope="col">{managedKeys ? "Access key" : "Password"}</th><th scope="col">Actions</th>
            </tr></thead>
            {accountGroups.map(({ label, include }) => (
              <tbody key={label} className="divide-y divide-(--line)">
                <tr><th scope="rowgroup" colSpan={5} className="py-2 text-sm text-(--muted)">{label}</th></tr>
                {accounts.filter(include).map((account) => {
                  const team = teams.find(({ id }) => account.team?.id === id);
                  return (
                    <tr key={account.id}>
                      <th scope="row" className="max-w-40 py-3 pr-4 font-medium wrap-anywhere">
                        {account.displayName}
                        <span className="block font-mono text-xs text-(--muted)">{account.identifier}</span>
                      </th>
                      <td className="max-w-52 pr-4 wrap-anywhere">
                        {team && (
                          <>
                            <StatusChip>{team.onboardingComplete ? "Complete" : "Incomplete"}</StatusChip>
                            <span className="block">{team.memberCount} {team.memberCount === 1 ? "member" : "members"}</span>
                            <span className="block text-xs text-(--muted)">{team.affiliations.join(", ")}</span>
                          </>
                        )}
                      </td>
                      <td className="pr-4"><StatusChip>{account.active ? "Active" : "Inactive"}</StatusChip></td>
                      <td className="pr-4">{account.mustChangePassword ? "Change required" : "Current"}</td>
                      <td>
                        {account.id !== self && <div className="flex flex-wrap gap-2">
                          {team && <button type="button" className="btn btn-quiet" onClick={() => void open(account, "inspect")}>View profile</button>}
                          <button type="button" className="btn btn-quiet" onClick={() => void open(account, "status")}>{account.active ? "Deactivate" : "Activate"}</button>
                          <button type="button" className="btn btn-quiet" onClick={() => void open(account, "reset-password")}>
                            {managedKeys ? "Reset access key" : "Reset password"}<span className="sr-only"> for {account.displayName}</span>
                          </button>
                          {team?.eligibility === "test" &&
                            <button type="button" className="btn btn-quiet" onClick={() => void open(account, "reset-profile")}>Reset test profile</button>}
                        </div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <dialog ref={dialog} aria-labelledby="management-action-heading"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => { setAction(undefined); setInspection(undefined); setPassword(""); }}
        className="tone-navy m-auto max-h-[90svh] w-[min(36rem,calc(100%-2rem))] overflow-y-auto rounded-card border border-(--line) p-6 backdrop:bg-(--overlay)">
        <div className="space-y-4">
          <h2 id="management-action-heading" className="text-xl font-semibold">
            {password ? (managedKeys ? "Temporary access key" : "Temporary password")
              : action?.kind === "reset-password" && managedKeys ? "Reset access key?" : action ? actionTitle[action.kind] : ""}
          </h2>
          {password ? (
            <>
              <p role="status" className="text-sm">Share this {managedKeys ? "access key" : "password"} securely with {action?.account.displayName}. It is shown here once.</p>
              <output className="block wrap-anywhere rounded-control border border-(--line) p-3 font-mono">{password}</output>
            </>
          ) : action?.kind === "inspect" ? (
            inspection ? <ProfileInspection profile={inspection} /> : <p role="status">Loading the private profile…</p>
          ) : action?.kind === "reset-profile" ? (
            <Notice tone="warning">This clears the test team name, member list, biography, photo, and submissions. The team will restart onboarding.</Notice>
          ) : <Notice tone="warning">{action?.account.displayName} will be signed out when access changes.</Notice>}
          <div className="flex flex-wrap gap-2">
            <button autoFocus type="button" className="btn btn-quiet" disabled={busy} onClick={() => dialog.current?.close()}>
              {password ? "Done" : action?.kind === "inspect" ? "Close" : "Cancel"}
            </button>
            {!password && action?.kind !== "inspect" && <button type="button" className="btn btn-primary" disabled={busy}
              onClick={() => void confirm()}>{busy ? "Saving…" : "Confirm"}</button>}
          </div>
        </div>
      </dialog>
    </section>
  );
}
