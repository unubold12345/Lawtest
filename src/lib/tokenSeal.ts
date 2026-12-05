// AES-256-GCM sealing for a secret kept in the database. The key never goes into the database:
// it is derived from values that live only in the environment.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export function sealKey(...parts: string[]): Buffer {
  return createHash("sha256").update(["lexlab-seal-v1", ...parts].join("\n")).digest();
}

// base64(iv 12 bytes | auth tag 16 bytes | ciphertext)
export function seal(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

// null when the value was sealed with another key or has been altered.
export function unseal(sealed: string, key: Buffer): string | null {
  try {
    const raw = Buffer.from(sealed, "base64");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
