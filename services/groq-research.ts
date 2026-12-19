export const groqResearchModel = "openai/gpt-oss-20b";
const endpoint = "https://api.groq.com/openai/v1/chat/completions";

export type GateDecision = { allowed: false } | {
  allowed: true;
  finish: (status: "ok" | "invalid" | "rate_limited" | "provider_failure", retrySeconds?: number) => Promise<void>;
};

export type ResearchTransport = {
  apiKey: string;
  admit: (tokens: number) => Promise<GateDecision>;
  fetcher?: typeof fetch;
};

type ProviderResult =
  | { ok: true; value: unknown; elapsedMs: number; usage?: { input?: number; completion?: number; total?: number }; finish: Extract<GateDecision, {allowed:true}>["finish"] }
  | { ok: false; error: "busy" | "unavailable" };

export async function queryGroqResearch(
  transport: ResearchTransport, name: string, schema: object, messages: {role: "system" | "user"; content: string}[],
): Promise<ProviderResult> {
  const key = transport.apiKey.trim();
  if (!key) return {ok: false, error: "unavailable"};
  const outputLimit = 1400;
  const payload = JSON.stringify({
    model: groqResearchModel, reasoning_effort: "low", max_completion_tokens: outputLimit, temperature: 0,
    messages, response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
  });
  // Byte-based, deliberately conservative admission envelope. It is a local
  // reservation, not an instrument-reported token count or a quota promise.
  const reserve = Buffer.byteLength(payload, "utf8") + outputLimit + 256;
  if (reserve > 6200) return {ok:false,error:"unavailable"};
  let slot: GateDecision;
  try { slot = await transport.admit(reserve); } catch { return {ok:false,error:"unavailable"}; }
  if (!slot.allowed) return {ok:false,error:"busy"};
  const readySlot = slot;
  const fail = async (status: "invalid"|"rate_limited"|"provider_failure", delay?: number): Promise<ProviderResult> => {
    try { await readySlot.finish(status,delay); } catch { return {ok:false,error:"unavailable"}; }
    return {ok:false,error:status==="rate_limited" ? "busy" : "unavailable"};
  };
  const started = performance.now();
  try {
    const r = await (transport.fetcher ?? fetch)(endpoint, {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type":"application/json" },
      body: payload, redirect: "error", signal: AbortSignal.timeout(12_000),
    });
    if (r.status === 429) {
      const after = r.headers.get("retry-after");
      const seconds = after && /^\d+$/.test(after) ? Number(after) : after ? (Date.parse(after)-Date.now())/1000 : NaN;
      return fail("rate_limited", Number.isFinite(seconds) ? Math.max(60, Math.min(86400,Math.ceil(seconds))) : 900);
    }
    if (!r.ok) return fail("provider_failure");
    const raw = await r.text();
    if (raw.length > 100_000) return fail("invalid");
    const j = JSON.parse(raw);
    const choice = j?.choices?.[0];
    if (choice?.finish_reason !== "stop" || choice.message?.refusal || typeof choice.message?.content !== "string") return fail("invalid");
    let value: unknown;
    try { value = JSON.parse(choice.message.content); } catch { return fail("invalid"); }
    const usage = j.usage;
    const tokenCount = (v:unknown)=>typeof v==="number" && Number.isSafeInteger(v) && v>=0 ? v : undefined;
    return {ok:true,value,elapsedMs:Math.round(performance.now()-started),usage:usage ? {input:tokenCount(usage.prompt_tokens),completion:tokenCount(usage.completion_tokens),total:tokenCount(usage.total_tokens)} : undefined,finish:readySlot.finish};
  } catch { return fail("provider_failure"); }
}
