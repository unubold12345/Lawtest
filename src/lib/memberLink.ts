// Where a members-only link points. Signed-in visitors get the page itself; everyone else,
// including a visitor whose session is still loading, gets the login page, which returns to
// the page after sign-in (/login?next=...). The static HTML therefore carries the login link.
export type SessionStatus = "authenticated" | "unauthenticated" | "loading";

export function memberHref(href: string, status: SessionStatus): string {
  return status === "authenticated" ? href : `/login?next=${encodeURIComponent(href)}`;
}

// Sections only signed-in visitors may open. The proxy sends everyone else to the login page,
// so a typed or bookmarked address is covered as well as the links. No server imports here:
// the proxy loads this module.
const MEMBERS_ONLY = [/^\/exams\/lawyer\/2026(\/|$)/];

export function isMembersOnlyPath(pathname: string): boolean {
  return MEMBERS_ONLY.some((re) => re.test(pathname));
}

// The `next` value for the login page: the address the guest asked for, query string included,
// without Next.js's internal `_rsc` parameter.
export function returnPath(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  params.delete("_rsc");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
