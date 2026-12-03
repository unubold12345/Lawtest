import { NextResponse } from "next/server";
import { configuredKeys, keyAllowed, requestKey } from "@/lib/apiKeys";
import { getFinanceSummary } from "@/lib/finance";

export const dynamic = "force-dynamic";

// Read-only revenue API for the Project Revenue desktop client.
// REVENUE_API_KEY may be a comma-separated list to allow key rotation.
export async function GET(req: Request) {
  const keys = configuredKeys(process.env.REVENUE_API_KEY);
  if (keys.length === 0) {
    return NextResponse.json(
      { error: "REVENUE_API_KEY is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const provided = requestKey(req);
  if (!keyAllowed(provided, keys)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const summary = await getFinanceSummary();
  return NextResponse.json(summary, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
