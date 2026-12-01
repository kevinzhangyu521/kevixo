import { GA_MEASUREMENT_ID } from "@/lib/analytics";

type PurchaseMeasurement = {
  clientId: string;
  currency: string;
  internalTraffic: boolean;
  sessionId?: string;
  transactionId: string;
  value: number;
};

export function buildPurchaseMeasurementPayload(purchase: PurchaseMeasurement) {
  return {
    client_id: purchase.clientId,
    events: [{
      name: "purchase",
      params: {
        currency: purchase.currency,
        engagement_time_msec: 1,
        items: [{
          item_id: "kevixo_coach_monthly",
          item_name: "Kevixo Coach",
          price: purchase.value,
          quantity: 1,
        }],
        ...(purchase.sessionId ? { session_id: purchase.sessionId } : {}),
        ...(purchase.internalTraffic ? { traffic_type: "internal" } : {}),
        transaction_id: purchase.transactionId,
        value: purchase.value,
      },
    }],
  };
}

export async function sendPurchaseMeasurement(purchase: PurchaseMeasurement) {
  const apiSecret = process.env.GA4_API_SECRET?.trim();
  if (!apiSecret) {
    return false;
  }

  const endpoint = new URL("https://www.google-analytics.com/mp/collect");
  endpoint.searchParams.set("measurement_id", GA_MEASUREMENT_ID);
  endpoint.searchParams.set("api_secret", apiSecret);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildPurchaseMeasurementPayload(purchase)),
    signal: AbortSignal.timeout(5_000),
  });

  if (!response.ok) {
    throw new Error(`GA4 purchase measurement failed with HTTP ${response.status}.`);
  }

  return true;
}
