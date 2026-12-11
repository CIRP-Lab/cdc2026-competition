import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const format = "scrypt-v1";
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, options);
  return [format, salt.toString("hex"), hash.toString("hex")].join(":");
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }): Promise<boolean> {
  const [version, salt, digest, extra] = hash.split(":");
  if (version !== format || extra !== undefined || !/^[a-f0-9]{32}$/.test(salt ?? "") || !/^[a-f0-9]{64}$/.test(digest ?? "")) return false;
  const actual = scryptSync(password, Buffer.from(salt, "hex"), 32, options);
  return timingSafeEqual(actual, Buffer.from(digest, "hex"));
}

export function temporaryPassword(): string {
  return randomBytes(24).toString("base64url");
}

export function credentialEmail(identifier: string): string {
  // Better Auth uses the email/password primitive. These are internal, undeliverable aliases.
  return `${identifier}@accounts.cdc.invalid`;
}


export const accessKeyPattern = /^[A-Za-z0-9_-]{32}$/;

function accessKeyDigest(key: string, salt: string) {
  return createHash("sha256").update("cdc-access-key-v1:").update(salt).update(":").update(key).digest();
}

async function hashAccessKey(key: string) {
  if (!accessKeyPattern.test(key)) throw new Error("Invalid managed access key");
  const salt = randomBytes(16).toString("hex");
  return `access-key-v1:${salt}:${accessKeyDigest(key, salt).toString("hex")}`;
}

async function verifyAccessKey({ hash, password }: { hash: string; password: string }) {
  const [version, salt, digest, extra] = hash.split(":");
  return version === "access-key-v1" && extra === undefined && accessKeyPattern.test(password)
    && /^[a-f0-9]{32}$/.test(salt ?? "") && /^[a-f0-9]{64}$/.test(digest ?? "")
    && timingSafeEqual(accessKeyDigest(password, salt), Buffer.from(digest, "hex"));
}

export function credentialCodec(managed: boolean) {
  return managed ? { hash: hashAccessKey, verify: verifyAccessKey } : { hash: hashPassword, verify: verifyPassword };
}

function signAccessKey(secret: string, owner: readonly [string, number], key: string, expiry: number) {
  return createHmac("sha256", secret).update(JSON.stringify(["cdc-rotation-v1", ...owner, key, expiry])).digest();
}

export function issueAccessKey(secret: string, owner: readonly [string, number]) {
  const key = temporaryPassword();
  const expiry = Date.now() + 600_000;
  return { key, proof: `${expiry}.${signAccessKey(secret, owner, key, expiry).toString("hex")}` };
}

export function validAccessKeyOffer(secret: string, owner: readonly [string, number], key: string, proof: string) {
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(proof);
  return !!match && Number(match[1]) > Date.now() &&
    timingSafeEqual(signAccessKey(secret, owner, key, Number(match[1])), Buffer.from(match[2], "hex"));
}
