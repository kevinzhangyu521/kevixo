import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getPaddleCheckoutConfiguration } from "@/lib/paddle-admin";
import { resolveCoachCheckoutTransaction, type CheckoutAttempt } from "@/lib/coach-checkout-attempt";
import type { AnalyticsContext } from "@/lib/analytics-context";

const table = "coach_checkout_attempts";
const transactionIdPattern = /^txn_[a-z0-9]{26}$/;
const subscriptionIdPattern = /^sub_[a-z0-9]{26}$/;

export async function prepareTrackedCoachCheckout(
  user: { id: string; email?: string },
  analytics: AnalyticsContext,
) {
  const config = getPaddleCheckoutConfiguration(user, analytics);
  const apiKey = process.env.PADDLE_API_KEY?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!apiKey || !supabaseUrl || !serviceRoleKey) throw new Error("Checkout is not configured.");
  const url = new URL(supabaseUrl);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) throw new Error("Invalid database configuration.");
  const db = createClient(url.origin, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const result = await resolveCoachCheckoutTransaction({
    async claim() {
      const attemptId = randomUUID();
      const { error } = await db.from(table).insert({ user_id: user.id, attempt_id: attemptId });
      if (!error) return { attempt: { attemptId, transactionId: null }, created: true };
      if (error.code !== "23505") throw error;
      const live = await db.from(table).select("attempt_id,paddle_transaction_id").eq("user_id", user.id).maybeSingle();
      if (live.error || !live.data) throw new Error("Unable to confirm the existing attempt.");
      return { attempt: { attemptId: live.data.attempt_id, transactionId: live.data.paddle_transaction_id }, created: false };
    },
    async createTransaction(attempt) {
      return readTransaction(attempt, "/transactions", {
        method: "POST",
        body: JSON.stringify({
          collection_mode: "automatic",
          items: [{ price_id: config.priceId, quantity: 1 }],
          custom_data: { ...config.customData, kevixo_checkout_attempt_id: attempt.attemptId },
        }),
      });
    },
    async persistTransaction(attempt, id) {
      if (!transactionIdPattern.test(id)) throw new Error("Invalid provider transaction ID.");
      const updated = await db.from(table).update({ paddle_transaction_id: id })
        .eq("user_id", user.id).eq("attempt_id", attempt.attemptId)
        .or(`paddle_transaction_id.is.null,paddle_transaction_id.eq.${id}`).select("attempt_id");
      if (updated.error || updated.data?.length !== 1) throw new Error("Unable to persist provider transaction.");
    },
    getTransaction(id, attempt) {
      if (!transactionIdPattern.test(id)) throw new Error("Invalid provider transaction ID.");
      return readTransaction(attempt, "/transactions/" + id, { method: "GET" });
    },
    async hasSyncedTerminalSubscription(id) {
      if (!subscriptionIdPattern.test(id)) return false;
      const synced = await db.from("subscriptions").select("status")
        .eq("provider", "paddle").eq("user_id", user.id).eq("paddle_subscription_id", id).maybeSingle();
      if (synced.error) throw synced.error;
      return synced.data?.status === "canceled" || synced.data?.status === "expired";
    },
    async release(attempt) {
      if (!attempt.transactionId) throw new Error("Cannot release an unknown transaction.");
      const { error } = await db.from(table).delete().eq("user_id", user.id)
        .eq("attempt_id", attempt.attemptId).eq("paddle_transaction_id", attempt.transactionId);
      if (error) throw error;
    },
  });

  return result.kind === "open"
    ? { kind: "open" as const, checkout: { clientToken: config.clientToken, transactionId: result.id } }
    : result;

  async function readTransaction(attempt: CheckoutAttempt, path: string, options: RequestInit) {
    const response = await fetch("https://api.paddle.com" + path, {
      ...options,
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Paddle transaction could not be confirmed.");
    const { data } = await response.json();
    if (!data || typeof data.id !== "string" || !transactionIdPattern.test(data.id) ||
        typeof data.status !== "string" || data.custom_data?.kevixo_checkout_attempt_id !== attempt.attemptId ||
        data.custom_data?.kevixo_user_id !== user.id) {
      throw new Error("Unexpected Paddle transaction.");
    }
    return { id: data.id, status: data.status, subscriptionId: typeof data.subscription_id === "string" ? data.subscription_id : null };
  }
}
