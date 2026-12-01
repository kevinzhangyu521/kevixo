"use client";

import { useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";

export function InternalTrafficControl() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [message, setMessage] = useState("Checking this browser...");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/admin/analytics/internal-traffic", {
          headers: await getAuthHeaders(),
        });
        const payload = (await response.json()) as { enabled?: boolean; error?: string };
        if (!response.ok || typeof payload.enabled !== "boolean") {
          throw new Error(payload.error ?? "Status could not be loaded.");
        }
        if (active) {
          setEnabled(payload.enabled);
          setMessage(payload.enabled ? "This browser is marked as internal traffic." : "This browser is counted as external traffic.");
        }
      } catch (error) {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Status could not be loaded.");
        }
      }
    })();
    return () => { active = false; };
  }, []);

  async function updateStatus(nextEnabled: boolean) {
    setSaving(true);
    try {
      const response = await fetch("/api/admin/analytics/internal-traffic", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await getAuthHeaders()) },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const payload = (await response.json()) as { enabled?: boolean; error?: string };
      if (!response.ok || payload.enabled !== nextEnabled) {
        throw new Error(payload.error ?? "Test mode could not be updated.");
      }
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Test mode could not be updated.");
      setSaving(false);
    }
  }

  return (
    <Card className="border-primary/25 bg-primary/5 p-5 md:p-6">
      <CardTitle>Internal analytics test browser</CardTitle>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        Mark only this browser as internal in GA4 and Clarity. This does not grant access or change product behavior.
      </p>
      <p className="mt-3 text-sm font-medium text-slate-200" role="status">{message}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button disabled={saving || enabled === true} onClick={() => void updateStatus(true)}>
          Enable test mode
        </Button>
        <Button disabled={saving || enabled === false} onClick={() => void updateStatus(false)} variant="secondary">
          Disable test mode
        </Button>
      </div>
    </Card>
  );
}
