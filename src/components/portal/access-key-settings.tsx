"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { authRequest } from "@/services/auth/client";
import type { AccessKeyOffer, PasswordChangeRequest } from "@/services/auth/contracts";

export function AccessKeySettings({ required, busy, onError, submit }: {
  required: boolean;
  busy: boolean;
  onError(error: unknown): void;
  submit(values: PasswordChangeRequest & { proof: string }): Promise<boolean>;
}) {
  const [offer, setOffer] = useState<AccessKeyOffer>();
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  async function generate() {
    setGenerating(true);
    setCopied(false);
    try { setOffer(await authRequest<AccessKeyOffer>("/api/auth/access-key", { method: "POST" })); }
    catch (error) { onError(error); }
    finally { setGenerating(false); }
  }
  return (
    <section aria-labelledby="access-key-heading" className="card max-w-xl space-y-4 p-6 sm:p-8">
      <h2 id="access-key-heading" className="flex items-center gap-2 text-xl font-semibold"><KeyRound size={18} aria-hidden="true" /> Replace access key</h2>
      {required && <Notice tone="warning">Replace your temporary access key to use the portal.</Notice>}
      {!offer ? <button type="button" className="btn btn-primary" disabled={busy || generating} onClick={() => void generate()}>
        {generating ? "Generating…" : "Generate access key"}</button> : (
        <form className="space-y-4" onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const currentPassword = String(new FormData(form).get("currentKey"));
          form.reset();
          if (await submit({ currentPassword, newPassword: offer.key, proof: offer.proof })) setOffer(undefined);
        }}>
          <p>Save this new key in your password manager. It expires in 10 minutes if you leave it inactive.</p>
          <output aria-label="New access key" className="block rounded-control border border-(--line) p-3 font-mono wrap-anywhere">{offer.key}</output>
          <button type="button" className="btn btn-quiet" onClick={() => {
            void navigator.clipboard?.writeText(offer.key).then(() => setCopied(true), () => setCopied(false));
          }}>Copy new key</button>
          {copied && <p role="status" className="hint">Key copied. Your current key still applies until you select Activate saved key and see confirmation.</p>}
          <label htmlFor="current-access-key" className="field-label">Current access key</label>
          <input id="current-access-key" name="currentKey" type="password" className="field" autoComplete="current-password"
            required minLength={32} maxLength={32} disabled={busy} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Activating…" : "Activate saved key"}</button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setOffer(undefined)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
