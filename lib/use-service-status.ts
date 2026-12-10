"use client";

import { useEffect, useState } from "react";

const closed = { aiAvailable: false, newCoachCheckoutOpen: false };

export function useServiceStatus() {
  const [status, setStatus] = useState(closed);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/service-status", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) {
          setStatus({
            aiAvailable: data?.aiAvailable === true,
            newCoachCheckoutOpen: data?.newCoachCheckoutOpen === true,
          });
        }
      } catch {
        // Default to closed when fresh availability cannot be verified.
      }
    })();
    return () => controller.abort();
  }, []);

  return status;
}
