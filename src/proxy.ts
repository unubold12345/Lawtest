import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { getMaintenance } from "@/lib/settings";

// CORS for the Expo app (native ignores it; Expo web needs it).
// Bearer auth is used for mobile, so a wildcard origin is safe here — no cookies.
const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

// Reachable by everyone during maintenance: the notice itself, sign-in (so admins can log in),
// QPay's server callback (verifies the payment with QPay itself) and the key-protected revenue API.
const MAINTENANCE_OPEN = [
  /^\/maintenance$/,
  /^\/login(\/|$)/,
  /^\/api\/auth\//,
  /^\/api\/otp\//,
  /^\/api\/payments\/qpay\/callback$/,
  /^\/api\/revenue$/,
];

const FLAG_TTL_MS = 10_000;
let flag: { on: boolean; at: number } | null = null;

// Cached per instance so most requests skip the database. Fails open: a DB hiccup
// must not lock everyone out (keeps the last known value when there is one).
async function maintenanceOn(): Promise<boolean> {
  if (flag && Date.now() - flag.at < FLAG_TTL_MS) return flag.on;
  try {
    flag = { on: await getMaintenance(), at: Date.now() };
  } catch (error) {
    console.error("[proxy] maintenance flag unavailable", error);
    flag = { on: flag?.on ?? false, at: Date.now() };
  }
  return flag.on;
}

// Reads the role from the Auth.js session JWT (refreshed from the DB by the jwt callback) — no DB hit.
async function isAdmin(request: NextRequest): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const secureCookie = request.cookies.getAll().some((c) => c.name.startsWith("__Secure-authjs.session-token"));
  try {
    const token = await getToken({ req: request, secret, secureCookie });
    return token?.role === "ADMIN";
  } catch {
    return false;
  }
}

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

  if (!MAINTENANCE_OPEN.some((re) => re.test(path)) && await maintenanceOn() && !await isAdmin(request)) {
    if (isApi) {
      return withCors(NextResponse.json(
        { error: "Шинэчлэлт хийгдэж байна. Түр хүлээгээд дахин оролдоно уу.", maintenance: true },
        { status: 503, headers: { "Retry-After": "300", "Cache-Control": "no-store" } },
      ));
    }
    const response = NextResponse.rewrite(new URL("/maintenance", request.url));
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  return isApi ? withCors(NextResponse.next()) : NextResponse.next();
}

export const config = {
  // Everything except build assets, image optimizer, metadata routes and public files.
  matcher: [
    "/((?!_next/static|_next/image|favicon\.ico|icon|apple-icon|opengraph-image|manifest\.webmanifest|robots\.txt|sitemap\.xml|.*\.(?:png|jpe?g|webp|gif|svg|ico|txt|xml|webmanifest|woff2?)$).*)",
  ],
};
