import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { competition } from "@/content/competition";

export function SignInSupport() {
  return (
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
  );
}
