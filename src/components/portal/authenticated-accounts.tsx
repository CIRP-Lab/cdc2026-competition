"use client";

import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { authRequest } from "@/services/auth/client";
import type { AccountListResponse, AccountResponse, PortalAccount, TemporaryPasswordResponse } from "@/services/auth/contracts";

interface AccountAction { account: PortalAccount; kind: "status" | "reset-password" }

export function AuthenticatedAccounts({ self, onError }: { self: string; onError: (error: unknown) => void }) {
  const [accounts, setAccounts] = useState<PortalAccount[]>();
  const [action, setAction] = useState<AccountAction>();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    authRequest<AccountListResponse>("/api/admin/accounts", { signal: controller.signal })
      .then(({ accounts }) => setAccounts(accounts))
      .catch((error) => { if (!controller.signal.aborted) onError(error); });
    return () => controller.abort();
  }, [onError]);

  async function confirm() {
    if (!action || busy) return;
    setBusy(true);
    const api = `/api/admin/accounts/${action.account.id}/${action.kind}`;
    try {
      if (action.kind === "status") {
        const { account } = await authRequest<AccountResponse>(api, {
          method: "PATCH", body: { active: !action.account.active },
        });
        setAccounts((current) => current?.map((item) => item.id === account.id ? account : item));
        dialog.current?.close();
      } else {
        const { temporaryPassword } = await authRequest<TemporaryPasswordResponse>(api, { method: "POST" });
        if (dialog.current?.open) setPassword(temporaryPassword);
        setAccounts((current) => current?.map((item) => item.id === action.account.id ? { ...item, mustChangePassword: true } : item));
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
      {!accounts ? <p role="status">Loading accounts…</p> : (
        <div role="region" aria-label="Provisioned accounts table" tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead><tr className="border-b border-(--line)">
              <th scope="col" className="py-3">Account</th><th scope="col">Access</th>
              <th scope="col">Password</th><th scope="col">Actions</th>
            </tr></thead>
            <tbody className="divide-y divide-(--line)">
              {accounts.map((account) => (
                <tr key={account.id}>
                  <th scope="row" className="py-3 font-medium">
                    {account.displayName}
                    <span className="block font-mono text-xs text-(--muted)">{account.identifier}</span>
                  </th>
                  <td className="pr-4">
                    <StatusChip>{account.active ? "Active" : "Inactive"}</StatusChip>
                    <span className="block text-xs text-(--muted)">{account.team?.eligibility === "test" ? "Noncompetitive" : account.role}</span>
                  </td>
                  <td className="pr-4">{account.mustChangePassword ? "Change required" : "Current"}</td>
                  <td>
                    {account.id !== self && <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-quiet" onClick={() => {
                        setAction({ account, kind: "status" });
                        dialog.current?.showModal();
                      }}>{account.active ? "Deactivate" : "Activate"}</button>
                      <button type="button" className="btn btn-quiet" onClick={() => {
                        setAction({ account, kind: "reset-password" });
                        dialog.current?.showModal();
                      }}>Reset password<span className="sr-only"> for {account.displayName}</span></button>
                    </div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dialog ref={dialog} aria-labelledby="management-action-heading"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => { setAction(undefined); setPassword(""); }}
        className="tone-navy m-auto w-[min(32rem,calc(100%-2rem))] rounded-card border border-(--line) p-6 backdrop:bg-(--overlay)">
        <div className="space-y-4">
          <h2 id="management-action-heading" className="text-xl font-semibold">
            {password ? "Temporary password" : action?.kind === "status" ? "Change account status?" : "Reset password?"}
          </h2>
          {password ? (
            <>
              <p role="status" className="text-sm">Share this password securely with {action?.account.displayName}. It is shown here once.</p>
              <output className="block wrap-anywhere rounded-control border border-(--line) p-3 font-mono">{password}</output>
            </>
          ) : <Notice tone="warning">{action?.account.displayName} will be signed out when access changes.</Notice>}
          <div className="flex flex-wrap gap-2">
            <button autoFocus type="button" className="btn btn-quiet" disabled={busy} onClick={() => dialog.current?.close()}>{password ? "Done" : "Cancel"}</button>
            {!password && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void confirm()}>{busy ? "Saving…" : "Confirm"}</button>}
          </div>
        </div>
      </dialog>
    </section>
  );
}
