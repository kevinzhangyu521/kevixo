// Pilot policy, server-side only. Values are integer millionths of USD.
type Env = Readonly<Record<string, string | undefined>>;
export type AiBudgetConfig = { dailyMicros: number; monthlyMicros: number };
type InputMessage = { role: "system" | "user"; content: string };
export type AiRequestKind = "review" | "follow_up";

const model = "gpt-6-luna";
// Standard Luna: $0.10/1M input, $0.50/1M output. Reserve at the more
// expensive $0.125/1M input cache-write price; no cache savings assumed.
const inputMilliMicros = 125;
const outputMilliMicros = 500;
const framingBytes = 2048;
const reviewMaxBytes = 16_384;
const reviewMaxOutput = 1500;
const followUpMaxBytes = 12_288;
const followUpMaxOutput = 500;

export const maxAiReviewReservationMicros = Math.ceil(
  ((reviewMaxBytes + framingBytes) * inputMilliMicros + reviewMaxOutput * outputMilliMicros) / 1000,
);

export function readAiBudgetConfig(env: Env = process.env): AiBudgetConfig | null {
  if (env.AI_BUDGET_ENABLED !== "true" ||
      env.AI_BUDGET_EMERGENCY_STOP !== "false" ||
      env.OPENAI_MODEL !== model) return null;
  const dailyMicros = readLimit(env.AI_BUDGET_DAILY_MICRODOLLARS, 1_000_000);
  const monthlyMicros = readLimit(env.AI_BUDGET_MONTHLY_MICRODOLLARS, 10_000_000);
  return dailyMicros && monthlyMicros && dailyMicros <= monthlyMicros
    ? { dailyMicros, monthlyMicros }
    : null;
}

function readLimit(value: string | undefined, max: number): number | null {
  if (!value || !/^[1-9]\d{0,7}$/.test(value)) return null;
  const amount = Number(value);
  return amount <= max ? amount : null;
}

export function prepareAiRequest(
  kind: AiRequestKind,
  request: { input: readonly InputMessage[]; text?: Record<string, unknown> },
) {
  const maxBytes = kind === "review" ? reviewMaxBytes : followUpMaxBytes;
  const maxOutput = kind === "review" ? reviewMaxOutput : followUpMaxOutput;
  const payload = {
    model,
    input: request.input,
    ...(request.text ? { text: request.text } : {}),
    max_output_tokens: maxOutput,
    reasoning: { effort: "none" },
    service_tier: "default",
    store: false,
  };
  const body = JSON.stringify(payload);
  // Count the whole payload (including schema, framing and escaped bytes), rather
  // than estimating conversational token ratios. Reserve extra envelope space.
  const bytes = new TextEncoder().encode(body).byteLength;
  if (bytes > maxBytes) return null;
  return { kind, payload, body, reservedMicros: chargeMicros(bytes + framingBytes, maxOutput) };
}

export type PreparedAiRequest = NonNullable<ReturnType<typeof prepareAiRequest>>;

export function chargeMicros(inputTokens: number, outputTokens: number) {
  return Math.ceil((inputTokens * inputMilliMicros + outputTokens * outputMilliMicros) / 1000);
}
