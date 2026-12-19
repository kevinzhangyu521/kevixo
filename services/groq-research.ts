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

type Usage = { input?: number; completion?: number; total?: number };
type Rejection = "no_key"|"request_size"|"budget_error"|"budget_denied"|"rate_limit"|"provider_http"|"network"|"timeout"|"protocol"|"truncated"|"refusal"|"invalid_json"|"gate_finalize";
type ProviderResult =
  | { ok: true; value: unknown; elapsedMs: number; usage?: Usage; finish: Extract<GateDecision, {allowed:true}>["finish"] }
  | { ok: false; error: "busy" | "unavailable"; reason: Rejection; elapsedMs?: number; usage?: Usage };

export async function queryGroqResearch(
  transport: ResearchTransport, name: string, schema: object, messages: {role: "system" | "user"; content: string}[],
): Promise<ProviderResult> {
  const key = transport.apiKey.trim();
  if (!key) return {ok: false, error: "unavailable",reason:"no_key"};
  const outputLimit = 1400;
  const payload = JSON.stringify({
    model: groqResearchModel, reasoning_effort: "low", max_completion_tokens: outputLimit, temperature: 0,
    messages, response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
  });
  // Byte-based, deliberately conservative admission envelope. It is a local
  // reservation, not an instrument-reported token count or a quota promise.
  const reserve = Buffer.byteLength(payload, "utf8") + outputLimit + 256;
  if (reserve > 6200) return {ok:false,error:"unavailable",reason:"request_size"};
  let slot: GateDecision;
  try { slot = await transport.admit(reserve); } catch { return {ok:false,error:"unavailable",reason:"budget_error"}; }
  if (!slot.allowed) return {ok:false,error:"busy",reason:"budget_denied"};
  const started=performance.now();
  const elapsed=()=>Math.round(performance.now()-started);
  const fail=async (status:"invalid"|"rate_limited"|"provider_failure",reason:Rejection,delay?:number,usage?:Usage):Promise<ProviderResult>=>{
    const elapsedMs=elapsed();
    try { await slot.finish(status,delay); }
    catch { return {ok:false,error:"unavailable",reason:"gate_finalize",elapsedMs,usage}; }
    return {ok:false,error:status==="rate_limited"?"busy":"unavailable",reason,elapsedMs,usage};
  };
  try {
    const r = await (transport.fetcher ?? fetch)(endpoint, {
      method:"POST", headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
      body:payload, redirect:"error", signal:AbortSignal.timeout(12_000),
    });
    if(r.status===429){
      const after=r.headers.get("retry-after");
      const seconds=after && /^\d+$/.test(after) ? Number(after) : after ? (Date.parse(after)-Date.now())/1000 : NaN;
      return fail("rate_limited","rate_limit",Number.isFinite(seconds)?Math.max(60,Math.min(86400,Math.ceil(seconds))):900);
    }
    if(!r.ok) return fail("provider_failure","provider_http");
    const raw=await r.text();
    if(raw.length>100_000) return fail("invalid","protocol");
    let j;
    try {j=JSON.parse(raw);} catch {return fail("invalid","protocol");}
    const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:undefined;
    const u=j?.usage;
    const usage=u ? {input:count(u.prompt_tokens),completion:count(u.completion_tokens),total:count(u.total_tokens)} : undefined;
    const choice=j?.choices?.[0];
    if(choice?.message?.refusal) return fail("invalid","refusal",undefined,usage);
    if(choice?.finish_reason==="length") return fail("invalid","truncated",undefined,usage);
    if(choice?.finish_reason!=="stop"||typeof choice.message?.content!=="string") return fail("invalid","protocol",undefined,usage);
    let value:unknown;
    try {value=JSON.parse(choice.message.content);} catch {return fail("invalid","invalid_json",undefined,usage);}
    return {ok:true,value,elapsedMs:elapsed(),usage,finish:slot.finish};
  } catch(error) {
    return fail("provider_failure",error instanceof Error && ["TimeoutError","AbortError"].includes(error.name)?"timeout":"network");
  }
}
