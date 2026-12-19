"use client";

import Link from "next/link";
import { useServiceStatus } from "@/lib/use-service-status";

export function AiServiceNotice() {
  const { aiAvailable } = useServiceStatus();
  if (aiAvailable) return null;

  return (
    <p className="mt-4 rounded-lg border border-slate-700 px-3 py-2 text-sm leading-6 text-slate-200">
      Live AI coaching is paused. Sections about coaching describe how the service works when available.
      <Link className="ml-1 text-primary underline" href="/review">Try free Local Analysis.</Link>
    </p>
  );
}
