"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import type { ComponentProps } from "react";
import { memberHref } from "@/lib/memberLink";

// A link guests cannot follow: until the visitor is signed in it leads to the login page,
// which sends them on to `href` afterwards. For pages that are static and cannot check the
// session on the server.
export default function MemberLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { status } = useSession();
  return <Link {...props} href={memberHref(href, status)} />;
}
