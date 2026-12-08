// Where a members-only link points. Signed-in visitors get the page itself; everyone else,
// including a visitor whose session is still loading, gets the login page, which returns to
// the page after sign-in (/login?next=...). The static HTML therefore carries the login link.
export type SessionStatus = "authenticated" | "unauthenticated" | "loading";

export function memberHref(href: string, status: SessionStatus): string {
  return status === "authenticated" ? href : `/login?next=${encodeURIComponent(href)}`;
}
