import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { getMaintenance } from "@/lib/settings";
import { readSharedMaintenance, resolveMaintenance, writeSharedMaintenance } from "@/lib/maintenanceCache";
import { isMembersOnlyPath, returnPath } from "@/lib/memberLink";

// CORS for the Expo app (native ignores it; Expo web needs it).
// Bearer auth is used for mobile, so a wildcard origin is safe here — no cookies.
const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

// Reachable by everyone during maintenance: sign-in (admins reach it from /admin),
// QPay's server callback (verifies the payment with QPay itself), and the key-protected
// revenue API and the Lacerta payments and users feeds.
const MAINTENANCE_OPEN = [
  /^\/login(\/|$)/,
  /^\/api\/auth\//,
  /^\/api\/otp\//,
  /^\/api\/payments\/qpay\/callback$/,
  /^\/api\/revenue$/,
  /^\/api\/lacerta\/(payments|users)$/,
];

const FLAG_TTL_MS = 10_000;
let flag: { on: boolean; at: number } | null = null;

// Cached per instance, then read from the shared copy in the Runtime Cache; Postgres is asked
// only when that copy is missing, so ordinary traffic never touches the database here.
// Fails open: a DB hiccup must not lock everyone out (keeps the last known value when there is one).
async function maintenanceOn(): Promise<boolean> {
  if (flag && Date.now() - flag.at < FLAG_TTL_MS) return flag.on;
  try {
    const on = await resolveMaintenance({ readShared: readSharedMaintenance, writeShared: writeSharedMaintenance, readDatabase: getMaintenance });
    flag = { on, at: Date.now() };
  } catch (error) {
    console.error("[proxy] maintenance flag unavailable", error);
    flag = { on: flag?.on ?? false, at: Date.now() };
  }
  return flag.on;
}

// Reads the Auth.js session JWT (role is refreshed from the DB by the jwt callback) — no DB hit.
async function sessionRole(request: NextRequest): Promise<string | null> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const secureCookie = request.cookies.getAll().some((c) => c.name.startsWith("__Secure-authjs.session-token"));
  try {
    const token = await getToken({ req: request, secret, secureCookie });
    return token ? String(token.role || "USER") : null;
  } catch {
    return null;
  }
}

// Standalone page: no site header, links or scripts — only the notice.
const MAINTENANCE_HTML = `<!doctype html>
<html lang="mn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Шинэчлэлт хийгдэж байна</title>
<style>
html, body { height: 100%; margin: 0; }
body { display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box;
  background: #ffffff; color: #18181b; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
h1 { margin: 0; text-align: center; font-size: clamp(1.5rem, 5vw, 2.25rem); font-weight: 800; letter-spacing: -0.01em; }
@media (prefers-color-scheme: dark) { body { background: #0a0a0f; color: #f4f4f5; } }
</style>
</head>
<body><h1>Шинэчлэлт хийгдэж байна</h1></body>
</html>`;

const MAINTENANCE_HEADERS = { "Retry-After": "300", "Cache-Control": "no-store" };

function withCors(response: NextResponse) {
  for (const [key, value] of Object.entries(CORS_HEADERS)) response.headers.set(key, value);
  return response;
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/");
  if (isApi && request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!MAINTENANCE_OPEN.some((re) => re.test(path)) && await maintenanceOn()) {
    const role = await sessionRole(request);
    // Admins use everything. Logged-out visitors may open /admin, the admins' way in to sign in.
    const allowed = role === "ADMIN" || (role === null && path === "/admin");
    if (!allowed) {
      if (isApi) {
        return withCors(NextResponse.json({ error: "Шинэчлэлт хийгдэж байна", maintenance: true }, { status: 503, headers: MAINTENANCE_HEADERS }));
      }
      return new NextResponse(MAINTENANCE_HTML, { status: 503, headers: { ...MAINTENANCE_HEADERS, "Content-Type": "text/html; charset=utf-8" } });
    }
  }

  // Members-only pages: a signed-out visitor goes to the login page and comes back afterwards.
  // The session is read from the cookie's JWT, so this costs no database query.
  if (!isApi && isMembersOnlyPath(path) && (await sessionRole(request)) === null) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(returnPath(path, request.nextUrl.search))}`;
    return NextResponse.redirect(login, { headers: { "Cache-Control": "no-store" } });
  }

  return isApi ? withCors(NextResponse.next()) : NextResponse.next();
}

export const config = {
  // Everything except build assets, image optimizer, metadata routes and public files.
  matcher: [
    "/((?!_next/static|_next/image|favicon\.ico|icon|apple-icon|opengraph-image|manifest\.webmanifest|robots\.txt|sitemap\.xml|.*\.(?:png|jpe?g|webp|gif|svg|ico|txt|xml|webmanifest|woff2?)$).*)",
  ],
};
