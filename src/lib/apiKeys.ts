// Shared check for key-protected server APIs (revenue, Lacerta payments feed).
// A key env var may hold a comma-separated list to allow rotation.
import { createHash, timingSafeEqual } from "node:crypto";

export function configuredKeys(envValue: string | undefined): string[] {
  return (envValue || "")
    .split(",")
    .map((key) => key.trim())
    .filter(Boolean);
}

export function requestKey(req: Request): string {
  const bearer = /^Bearer\s+(.+)$/i.exec((req.headers.get("authorization") || "").trim())?.[1];
  return (req.headers.get("x-api-key") || bearer || "").trim();
}

function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

export function keyAllowed(provided: string, keys: string[]): boolean {
  return !!provided && keys.some((key) => safeEqual(provided, key));
}
