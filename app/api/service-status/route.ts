import { NextResponse } from "next/server";
import { getPaidServiceRuntimePolicy } from "@/lib/paid-service-policy";

export const dynamic = "force-dynamic";

export async function GET() {
  const { aiAvailable, newCoachCheckoutOpen } = await getPaidServiceRuntimePolicy();
  return NextResponse.json({ aiAvailable, newCoachCheckoutOpen }, {
    headers: { "Cache-Control": "no-store" },
  });
}
