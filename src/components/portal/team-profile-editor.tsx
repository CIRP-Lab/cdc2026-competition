"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Notice } from "@/components/ui/notice";
import { AuthRequestError, authRequest } from "@/services/auth/client";
import {
  profileLimits, type TeamProfile, type TeamProfileInput, type TeamProfileResponse,
} from "@/services/profile/contracts";

type DraftMember = TeamProfileInput["members"][number] & { key: string };
type Draft = Omit<TeamProfileInput, "members"> & { members: DraftMember[] };
type PhotoChange = { kind: "upload"; file: File; url: string; mediaType: string; extension: string } | { kind: "remove" };
type Message = { text: string; error: boolean; conflict?: boolean };

const emptyMember = (): DraftMember => ({ key: crypto.randomUUID(), name: "", affiliations: [""] });
const draftFor = (profile: TeamProfile): Draft => ({
  revision: profile.revision,
  displayName: profile.onboardingComplete ? profile.displayName : "",
  biography: profile.biography,
  members: profile.members.map((member) => ({ ...member, key: member.id })),
});
const draftSignature = (draft: Draft) => JSON.stringify(draft);
const affiliationValue = (member: DraftMember, index: number, value: string) =>
  member.affiliations.map((previous, i) => i === index ? value : previous);

function report(error: unknown, sessionError: (error: unknown) => void): Message {
  if (error instanceof AuthRequestError) {
    if (error.code === "SESSION_EXPIRED" || error.code === "AUTHENTICATION_REQUIRED") sessionError(error);
    return { text: error.message, error: true, conflict: error.code === "PROFILE_CONFLICT" };
  }
  return { text: "The profile could not be saved. Try again.", error: true };
}

export function TeamProfileEditor({ onSaved, onSessionError }: {
  onSaved: (profile: TeamProfile) => void;
  onSessionError: (error: unknown) => void;
}) {
  const [profile, setProfile] = useState<TeamProfile>();
  const [draft, setDraft] = useState<Draft>();
  const [original, setOriginal] = useState("");
  const [photo, setPhoto] = useState<PhotoChange>();
  const [busy, setBusy] = useState<"saving" | "photo">();
  const [message, setMessage] = useState<Message>();
  const [load, setLoad] = useState(0);
  const upload = photo?.kind === "upload" ? photo : undefined;
  const previewUrl = upload?.url;
  const textChanged = !!draft && draftSignature(draft) !== original;
  const dirty = textChanged || !!photo;
  const selectedImage = previewUrl ?? (profile?.photo && photo?.kind !== "remove" ? "/api/team/photo" : undefined);

  useEffect(() => {
    const abort = new AbortController();
    authRequest<TeamProfileResponse>("/api/team/profile", { signal: abort.signal }).then(({ profile }) => {
      const next = draftFor(profile);
      if (!next.members.length) next.members = [emptyMember()];
      setProfile(profile);
      setDraft(next);
      setOriginal(draftSignature(next));
    }).catch((error) => { if (!abort.signal.aborted) setMessage(report(error, onSessionError)); });
    return () => abort.abort();
  }, [load, onSessionError]);

  useEffect(() => {
    if (previewUrl) return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function reload() {
    setDraft(undefined);
    setProfile(undefined);
    setMessage(undefined);
    setPhoto(undefined);
    setLoad((value) => value + 1);
  }

  function selectPhoto(file: File | undefined) {
    if (!file || !profile?.photoUploadMaxBytes) return;
    const extension = file.name.split(".").at(-1)?.toLowerCase();
    const mediaType = extension === "png" ? "image/png" : extension === "jpeg" || extension === "jpg" ? "image/jpeg" : null;
    if (!extension || !mediaType || file.type && file.type !== mediaType) {
      setMessage({ text: "Choose a JPEG or PNG with a matching filename extension.", error: true });
      return;
    }
    if (file.size > profile.photoUploadMaxBytes) {
      setMessage({ text: "The photo exceeds the local upload size limit.", error: true });
      return;
    }
    setPhoto({ kind: "upload", file, url: URL.createObjectURL(file), mediaType, extension });
    setMessage(undefined);
  }

  function updateMember(index: number, update: Partial<DraftMember>) {
    setDraft((current) => current && ({ ...current, members: current.members.map((member, i) =>
      i === index ? { ...member, ...update } : member) }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !profile || busy) return;
    setBusy("saving");
    setMessage(undefined);
    let textSaved = false;
    try {
      if (textChanged || !profile.onboardingComplete) {
        const { profile: saved } = await authRequest<TeamProfileResponse>("/api/team/profile", {
          method: "PUT", body: { ...draft, members: draft.members.map(({ id, name, affiliations }) => ({ id, name, affiliations })) },
        });
        setProfile(saved);
        const next = draftFor(saved);
        setDraft(next);
        setOriginal(draftSignature(next));
        onSaved(saved);
        textSaved = true;
      }
      if (photo) {
        setBusy("photo");
        const { profile: saved } = await authRequest<TeamProfileResponse>("/api/team/photo", photo.kind === "upload"
          ? { method: "PUT", photo }
          : { method: "DELETE" });
        setProfile(saved);
        setPhoto(undefined);
        onSaved(saved);
      }
      setMessage({ text: "Team profile saved.", error: false });
    } catch (error) {
      const failure = report(error, onSessionError);
      setMessage({ ...failure, text: textSaved ? `Team details were saved. Photo change failed. ${failure.text}` : failure.text });
    } finally {
      setBusy(undefined);
    }
  }

  if (!profile || !draft) return message
    ? <Notice tone="error" role="alert">{message.text} <button type="button" className="link" onClick={reload}>Retry</button></Notice>
    : <p role="status">Loading team profile…</p>;

  return (
    <section className="card max-w-3xl space-y-4 p-5 sm:p-8" aria-labelledby="team-profile-heading">
      <h2 id="team-profile-heading" className="text-xl font-semibold">Team profile</h2>
      <p className="text-sm text-(--body)">Your team and the organizers can see this information.</p>
      {!profile.onboardingComplete && <Notice>Enter your team name, members, and affiliations to finish setup. You can skip the biography and photo.</Notice>}
      {message && <Notice tone={message.error ? "error" : "success"} role={message.error ? "alert" : "status"}>
        {message.text}{message.conflict && <> <button type="button" className="link" onClick={reload}>Reload saved profile</button></>}
      </Notice>}

      <form className="space-y-5" onSubmit={(event) => void save(event)} aria-busy={!!busy}>
        <fieldset className="min-w-0 space-y-5" disabled={!!busy}>
          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="field-label">Team name</label>
            <input id="profile-name" className="field" required maxLength={profileLimits.teamName} value={draft.displayName}
              onChange={(event) => setDraft({ ...draft, displayName: event.currentTarget.value })} />
          </div>
          <fieldset className="min-w-0 space-y-3">
            <legend className="field-label">Team members</legend>
            {draft.members.map((member, index) => (
              <fieldset key={member.key} className="min-w-0 space-y-3 rounded-control border border-(--line) p-3 sm:p-4">
                <legend className="px-1 text-sm font-semibold">Member {index + 1}</legend>
                <div className="space-y-1.5">
                  <label htmlFor={`member-name-${member.key}`} className="field-label">Member {index + 1} name</label>
                  <input id={`member-name-${member.key}`} className="field" value={member.name} required maxLength={profileLimits.memberName}
                    onChange={(event) => updateMember(index, { name: event.currentTarget.value })} />
                </div>
                {member.affiliations.map((affiliation, i) => (
                  <div key={i} className="space-y-1.5">
                    <label htmlFor={`affiliation-${member.key}-${i}`} className="field-label">Member {index + 1} affiliation {i + 1}</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input id={`affiliation-${member.key}-${i}`} className="field min-w-0 flex-1" value={affiliation}
                        required maxLength={profileLimits.affiliation}
                        onChange={(event) => updateMember(index, { affiliations: affiliationValue(member, i, event.currentTarget.value) })} />
                      {member.affiliations.length > 1 && <button className="btn btn-quiet" type="button" onClick={() =>
                        updateMember(index, { affiliations: member.affiliations.filter((_, affiliate) => i !== affiliate) })}>Remove affiliation {i + 1}</button>}
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-quiet" type="button" disabled={member.affiliations.length >= profileLimits.affiliationsPerMember}
                    onClick={() => updateMember(index, { affiliations: [...member.affiliations, ""] })}>Add affiliation</button>
                  <button className="btn btn-quiet" type="button" disabled={draft.members.length === 1}
                    onClick={() => setDraft({ ...draft, members: draft.members.filter((entry) => entry.key !== member.key) })}>
                    <Trash2 size={16} aria-hidden="true" /> Remove member {index + 1}
                  </button>
                </div>
              </fieldset>
            ))}
            <button className="btn btn-quiet" type="button" disabled={draft.members.length >= profileLimits.members}
              onClick={() => setDraft({ ...draft, members: [...draft.members, emptyMember()] })}>
              <Plus size={16} aria-hidden="true" /> Add member
            </button>
          </fieldset>
          <div className="space-y-1.5">
            <label htmlFor="profile-biography" className="field-label">Short biography (optional)</label>
            <textarea id="profile-biography" className="field" rows={3} maxLength={profileLimits.biography} value={draft.biography}
              onChange={(event) => setDraft({ ...draft, biography: event.currentTarget.value })} />
          </div>
          {profile.photoUploadMaxBytes && (
            <div className="space-y-3">
              <label htmlFor="profile-photo" className="field-label">Team photograph (optional)</label>
              <p className="hint" id="photo-help">A photo is welcome if you have permission to share it with the organizers.
                JPEG or PNG up to {Number((profile.photoUploadMaxBytes / 1024 ** 2).toFixed(2))} MiB, 2400 px per side and 3 megapixels.</p>
              <input id="profile-photo" className="field" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                aria-describedby="photo-help" onChange={(event) => {
                  selectPhoto(event.currentTarget.files?.[0]);
                  event.currentTarget.value = "";
                }} />
              {selectedImage && (
                // The private image must be fetched by the browser using its authenticated session.
                // eslint-disable-next-line @next/next/no-img-element
                <img key={previewUrl ?? profile.photo?.updatedAt} alt="Team photograph preview" src={selectedImage}
                  className="max-h-48 max-w-full rounded-control border border-(--line) object-contain" />
              )}
              {upload && <p className="text-sm" role="status">Photo selected.</p>}
              {photo?.kind === "remove" && <p className="text-sm" role="status">Photo marked for removal.</p>}
              <div className="flex flex-wrap gap-2">
                {photo && <button className="btn btn-quiet" type="button" onClick={() => setPhoto(undefined)}>Cancel photo change</button>}
                {profile.photo && !photo && <button className="btn btn-quiet" type="button" onClick={() => setPhoto({ kind: "remove" })}>Remove photo</button>}
              </div>
            </div>
          )}
        </fieldset>
        {dirty && <p className="text-sm text-(--muted)">Unsaved profile changes.</p>}
        {busy === "photo" && <p role="status">{photo?.kind === "remove" ? "Removing photo…" : "Uploading photo…"}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary" disabled={!!busy || profile.onboardingComplete && !dirty}>
            <Save size={16} aria-hidden="true" /> {busy ? "Saving…" : "Save team profile"}
          </button>
          {profile.onboardingComplete && !busy && !dirty && <Link className="btn btn-quiet" href="/dashboard">Continue to dashboard</Link>}
        </div>
      </form>
    </section>
  );
}
