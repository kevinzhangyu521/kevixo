import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  chargeMicros, maxAiReviewReservationMicros, readAiBudgetConfig,
  type AiBudgetConfig, type PreparedAiRequest,
} from "./ai-budget-policy";

export type AiBudgetStore = {
  reserve(input: AiBudgetConfig & { subject: string; amountMicros: number; kind: PreparedAiRequest["kind"] }): Promise<string | null>;
  finish(id: string, measuredMicros: number): Promise<boolean>;
};

type AiProviderPayload = {
  output_text?: string;
  output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  status?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
  service_tier?: string;
};

export function budgetSubject(namespace: "account" | "guest", identity: string): string {
  return createHash("sha256").update(`kevixo-ai-budget:${namespace}:${identity}`).digest("hex");
}

export async function runBudgetedAiRequest(
  request: PreparedAiRequest,
  options: {
    config: AiBudgetConfig;
    subject: string;
    store: AiBudgetStore;
    invoke: (body: string, signal: AbortSignal) => Promise<AiProviderPayload>;
  },
): Promise<AiProviderPayload> {
  if (!/^[a-f0-9]{64}$/.test(options.subject)) throw new Error("Missing spend subject.");
  const id = await options.store.reserve({
    ...options.config, subject: options.subject, amountMicros: request.reservedMicros, kind: request.kind,
  });
  if (!id) throw new Error("AI budget or concurrency allowance unavailable.");
  // Never retry a potentially billable invocation. An abort, malformed response,
  // or missing usage leaves the full estimate in the ledger.
  const result = await options.invoke(request.body, AbortSignal.timeout(20_000));
  if (!result || typeof result !== "object") throw new Error("Missing AI response.");
  const input = result.usage?.input_tokens;
  const output = result.usage?.output_tokens;
  if (typeof input !== "number" || !Number.isInteger(input) || input <= 0 || input > 2_000_000 ||
      typeof output !== "number" || !Number.isInteger(output) || output < 0 || output > 200_000) {
    throw new Error("Missing or invalid AI usage.");
  }
  // A future unexpected tier is not allowed to silently exceed reserved pricing.
  const charge = result.service_tier && result.service_tier !== "default"
    ? request.reservedMicros + 1
    : chargeMicros(input, output);
  if (!(await options.store.finish(id, charge)) || charge > request.reservedMicros) {
    throw new Error("AI budget reconciliation failed.");
  }
  return result;
}

function createAiBudgetClient() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!raw || !key) throw new Error("Missing AI budget storage configuration.");
  const url = new URL(raw);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") ||
      url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Invalid AI budget storage configuration.");
  }
  return createClient(url.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function createAiBudgetStore(): AiBudgetStore {
  const client = createAiBudgetClient();
  return {
    async reserve(input) {
      const id = randomUUID();
      const { error, data } = await client.rpc("kevixo_ai_budget_reserve", {
        p_id: id, p_subject: input.subject, p_kind: input.kind, p_amount_micros: input.amountMicros,
        p_daily_limit_micros: input.dailyMicros, p_monthly_limit_micros: input.monthlyMicros,
      }).abortSignal(AbortSignal.timeout(3000));
      if (error) throw new Error("AI budget storage unavailable.");
      return data === true ? id : null;
    },
    async finish(id, measuredMicros) {
      const { error, data } = await client.rpc("kevixo_ai_budget_finish", {
        p_id: id, p_measured_micros: measuredMicros,
      }).abortSignal(AbortSignal.timeout(3000));
      if (error) throw new Error("AI budget settlement unavailable.");
      return data === true;
    },
  };
}

/** Fail closed for UI readiness and property-gate any new purchase. */
export async function isAiBudgetRuntimeReady(): Promise<boolean> {
  const config = readAiBudgetConfig();
  if (!config) return false;
  try {
    const { error, data } = await createAiBudgetClient().rpc("kevixo_ai_budget_ready", {
      p_required_micros: maxAiReviewReservationMicros,
      p_daily_limit_micros: config.dailyMicros, p_monthly_limit_micros: config.monthlyMicros,
    }).abortSignal(AbortSignal.timeout(3000));
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function requestPaidAi(request: PreparedAiRequest, subject: string) {
  const config = readAiBudgetConfig();
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!config || !key ||
      process.env.AI_COACHING_SERVER_ENABLED !== "true" ||
      process.env.NEXT_PUBLIC_AI_COACHING_ENABLED !== "true") {
    throw new Error("AI spend gate is closed.");
  }
  return runBudgetedAiRequest(request, {
    config, subject, store: createAiBudgetStore(),
    async invoke(body, signal) {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST", body, signal,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        cache: "no-store", redirect: "error",
      });
      if (!response.ok) throw new Error("Provider did not return a usable result.");
      return response.json() as Promise<AiProviderPayload>;
    },
  });
}
