"use client";

import { ArrowRight, Check, LogIn, Minus, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { selectorCopy } from "@/content/portal-copy";
import { usePortal } from "@/providers/portal-provider";
import type { DemoIdentity } from "@/types/portal";

function IdentityCard({ identity, active, onChoose }: { identity: DemoIdentity; active: boolean; onChoose: () => void }) {
  const organizer = identity.role === "organizer";
  const test = identity.role === "team" && identity.teamKind === "test";
  const Icon = organizer ? ShieldCheck : Users;
  return (
    <button
      type="button"
      aria-current={active ? "true" : undefined}
      onClick={onChoose}
      className={`card group flex min-h-16 w-full items-center gap-3 p-4 text-left transition-colors hover:border-(--accent) ${
        active ? "border-(--accent) bg-(--surface-strong)" : ""
      }`}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-(--surface-strong) text-(--accent)">
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-(--strong)">{identity.displayName}</span>{" "}
        <span className="block text-sm text-(--muted)">
          {organizer ? "Simulated organizer · opens organizer dashboard" : test ? "Noncompetitive test account · opens team dashboard" : "Simulated team · opens team dashboard"}
        </span>
      </span>
      <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-(--muted) transition-transform group-hover:translate-x-0.5 group-hover:text-(--accent)" />
    </button>
  );
}

export function DemoIdentitySelector() {
  const router = useRouter();
  const { service, session } = usePortal();
  const identities = service.listDemoIdentities();
  const organizers = identities.filter(({ role }) => role === "organizer");
  const teams = identities.filter(({ role }) => role === "team");
  const active = session.identity;

  function choose(identityId: string) {
    const selected = service.selectIdentity(identityId);
    if (selected) router.push(selected.role === "team" ? "/dashboard" : "/admin");
  }

  return (
    <div className="grid gap-12 lg:grid-cols-12 lg:gap-14">
      <section aria-labelledby="identity-heading" className="lg:order-2 lg:col-span-7">
        <div className="card mb-10 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="font-semibold text-(--strong)">Rehearse the production sign-in page</p>
            <p className="mt-1 text-sm leading-6 text-(--muted)">Account identifier and password fields, error states, and recovery guidance, with simulated authentication.</p>
          </div>
          <Link href="/login" className="btn btn-primary">
            <LogIn size={16} aria-hidden="true" />
            Open the sign-in page
          </Link>
        </div>
        <p className="eyebrow">Developer shortcut</p>
        <h2 id="identity-heading" className="mt-2 text-xl font-semibold">{selectorCopy.identityHeading}</h2>
        <p className="mt-2 text-[15px] leading-7 text-(--body)">{selectorCopy.identityNote}</p>
        <p className="mt-4 text-sm font-medium text-(--strong)">Active identity: {active?.displayName ?? "Public attendee"}</p>

        <h3 className="eyebrow mt-8">{selectorCopy.organizerGroup}</h3>
        <ul className="mt-3 space-y-3">
          {organizers.map((identity) => (
            <li key={identity.id}>
              <IdentityCard identity={identity} active={active?.id === identity.id} onChoose={() => choose(identity.id)} />
            </li>
          ))}
        </ul>

        <h3 className="eyebrow mt-8">{selectorCopy.teamGroup}</h3>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {teams.map((identity) => (
            <li key={identity.id}>
              <IdentityCard identity={identity} active={active?.id === identity.id} onChoose={() => choose(identity.id)} />
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-(--line) pt-6">
          {active && (
            <>
              <Link href={active.role === "team" ? "/dashboard" : "/admin"} className="btn btn-primary">
                Continue as {active.displayName}
              </Link>
              <button type="button" className="btn btn-quiet" onClick={() => service.clearIdentity()}>
                Continue as a public attendee
              </button>
            </>
          )}
          <Link href="/" className="btn btn-quiet">Return to the public site</Link>
        </div>
      </section>

      <section aria-labelledby="workflow-heading" className="lg:col-span-5">
        <h2 id="workflow-heading" className="text-xl font-semibold">{selectorCopy.workflowHeading}</h2>
        <ol className="mt-5 space-y-4">
          {selectorCopy.steps.map(({ title, body }, index) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-(--accent) text-sm font-semibold text-(--accent) tabular-nums">
                {index + 1}
              </span>
              <span>
                <span className="block font-medium text-(--strong)">{title}</span>
                <span className="mt-0.5 block text-sm leading-6 text-(--muted)">{body}</span>
              </span>
            </li>
          ))}
        </ol>

        <div className="card mt-8 grid gap-6 p-5 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <h3 className="text-sm font-semibold text-(--strong)">The demo</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-(--body)">
              {selectorCopy.does.map((item) => (
                <li key={item} className="flex gap-2"><Check size={16} aria-hidden="true" className="mt-1 shrink-0 text-(--accent)" />{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-(--strong)">The demo does not</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-(--body)">
              {selectorCopy.doesNot.map((item) => (
                <li key={item} className="flex gap-2"><Minus size={16} aria-hidden="true" className="mt-1 shrink-0 text-(--muted)" />{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
