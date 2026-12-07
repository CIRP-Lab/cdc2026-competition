import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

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
