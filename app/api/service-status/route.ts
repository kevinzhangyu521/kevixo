import { NextResponse } from "next/server";
import { getPaidServicePolicy } from "@/lib/paid-service-policy";

export const dynamic = "force-dynamic";

export function GET() {
  const { aiAvailable, newCoachCheckoutOpen } = getPaidServicePolicy();
  return NextResponse.json({ aiAvailable, newCoachCheckoutOpen }, {
    headers: { "Cache-Control": "no-store" },
  });
}
