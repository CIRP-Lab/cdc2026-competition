"use client";

import { FlaskConical, KeyRound, RotateCcw, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { StatusChip } from "@/components/ui/status-chip";
import { usePortal } from "@/providers/portal-provider";
import { demoScenarios, type DemoScenario } from "@/services/portal/contracts";

const scenarioDescriptions: Record<DemoScenario, string> = {
  normal: "Submissions follow the open or closed setting.",
  "deadline-passed": "Teams see that the simulated deadline has passed.",
  "resubmission-unavailable": "A team cannot add a second batch for a task it already submitted.",
  "upload-failure": "The simulated transfer fails and files stay selected.",
  "validation-failure": "The demo rejects valid JSON to rehearse a format-validation error.",
  "validation-pending": "New batches show validation as pending.",
  "evaluation-pending": "New batches show evaluation as pending.",
};

export function DemoAccountDirectory() {
  const { service, session } = usePortal();
  const [message, setMessage] = useState("");
  const resetDialog = useRef<HTMLDialogElement>(null);
  const accounts = service.listProvisionedAccounts();

  return (
    <div className="space-y-10">
      <section aria-labelledby="accounts-heading" className="space-y-4">
        <h2 id="accounts-heading" className="text-xl font-semibold">Provisioned synthetic accounts</h2>
        {message && <Notice tone="success" role="status">{message}</Notice>}
        <div role="region" aria-label="Provisioned accounts table, scrolls horizontally on small screens" tabIndex={0} className="relative overflow-x-auto rounded-card border border-(--line) bg-(--table)">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead>
              <tr className="border-b border-(--line) text-xs tracking-wider text-(--muted) uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">Account</th>
                <th scope="col" className="px-4 py-3 font-semibold">Type</th>
                <th scope="col" className="px-4 py-3 font-semibold">Credential status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Simulated actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--line)">
              {accounts.map((account) => {
                const identity = account.identity;
                const test = identity.role === "team" && identity.teamKind === "test";
                const Icon = identity.role === "organizer" ? ShieldCheck : test ? FlaskConical : Users;
                return (
                  <tr key={identity.id}>
                    <th scope="row" className="px-4 py-3 align-top font-medium text-(--strong)">
                      <span className="flex items-center gap-2"><Icon size={16} aria-hidden="true" className="text-(--accent)" />{identity.displayName}</span>
                      <span className="mt-0.5 block font-mono text-xs font-normal break-all text-(--muted)">{account.loginIdentifier}</span>
                    </th>
                    <td className="px-4 py-3 align-top">
                      {identity.role === "organizer" ? "Organizer" : test ? "Isolated test account (noncompetitive)" : "Competition team"}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StatusChip variant={account.credentialState === "initial" ? "neutral" : "accent"}>{account.credentialState.replaceAll("-", " ")}</StatusChip>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-quiet min-h-11 px-3" onClick={() => {
                          const result = service.simulateOrganizerPasswordReset(identity.id);
                          setMessage(result.ok ? `Simulated password reset for ${identity.displayName}. No credential was generated, shown, or stored.` : result.message);
                        }}>
                          <KeyRound size={16} aria-hidden="true" />
                          Simulate password reset<span className="sr-only"> for {identity.displayName}</span>
                        </button>
                        {test && (
                          <button type="button" className="btn btn-quiet min-h-11 px-3" onClick={() => resetDialog.current?.showModal()}>
                            <RotateCcw size={16} aria-hidden="true" />
                            Reset test account
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="reset-scope-heading" className="grid gap-6 md:grid-cols-2">
        <h2 id="reset-scope-heading" className="sr-only">Reset scope</h2>
        <div className="card p-5">
          <h3 className="font-semibold text-(--strong)">Reset the isolated test account</h3>
          <p className="mt-2 text-sm leading-6 text-(--body)">
            Clears only the Demo Test Account profile, login changes, and test submissions. Competition teams, submission availability, and the selected scenario are kept.
          </p>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-(--strong)">Reset the entire demonstration</h3>
          <p className="mt-2 text-sm leading-6 text-(--body)">
            Clears every account change, profile, and submission, reopens submissions, and signs everyone out. It is a separate control on the{" "}
            <Link href="/admin" className="link">organizer dashboard</Link>.
          </p>
        </div>
      </section>

      <section aria-labelledby="scenario-heading" className="card space-y-3 p-5 sm:p-6">
        <h2 id="scenario-heading" className="text-xl font-semibold">Submission scenario</h2>
        <p className="max-w-2xl text-sm leading-6 text-(--muted)">
          Rehearse how team pages look in each submission state. These controls apply to this tab’s demonstration only.
        </p>
        <div className="max-w-sm space-y-1.5">
          <label htmlFor="scenario" className="field-label">Scenario</label>
          <select id="scenario" className="field" value={session.scenario} onChange={(event) => {
            const scenario = demoScenarios.find((item) => item === event.currentTarget.value);
            if (scenario) service.setScenario(scenario);
          }}>
            {demoScenarios.map((scenario) => <option key={scenario} value={scenario}>{scenario.replaceAll("-", " ")}</option>)}
          </select>
          <p className="hint">{scenarioDescriptions[session.scenario]}</p>
        </div>
        <Link href="/admin/submissions" className="link inline-flex min-h-11 items-center">Open submission management</Link>
      </section>

      <dialog ref={resetDialog} aria-labelledby="test-reset-heading"
        onClick={(event) => { if (event.target === event.currentTarget) resetDialog.current?.close(); }}
        className="tone-navy m-auto w-[min(28rem,calc(100%-1rem))] rounded-card border border-(--line) bg-(--page) p-0 text-(--body) backdrop:bg-(--overlay)">
        <div className="p-6">
          <h2 id="test-reset-heading" className="text-lg font-semibold">Reset synthetic test account?</h2>
          <p className="my-3 text-sm leading-6">This clears the test profile, account changes, and test submissions. Competition teams are not affected.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" autoFocus className="btn btn-quiet" onClick={() => resetDialog.current?.close()}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              service.resetTestAccount();
              resetDialog.current?.close();
              setMessage("Test account reset.");
            }}>Confirm test-account reset</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
