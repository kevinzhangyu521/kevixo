"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The frozen guest homepage keeps its original styling. Member home opts in separately. */
export function StudioThemeBoundary({children}: {children: ReactNode}) {
  const path=usePathname();
  return !path || path==="/" ? children : <div className="kv-studio">{children}</div>;
}
