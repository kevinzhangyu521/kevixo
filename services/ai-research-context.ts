import { createClient } from "@supabase/supabase-js";
import { createAnalysisInputFingerprint } from "@/lib/analysis-quota";
import type { ResearchTransport } from "@/services/groq-research";

const sha = /^[0-9a-f]{64}$/;
export function canRunResearchHand(normalized: string, env = process.env) {
  if (env.KEVIXO_AI_RESEARCH_ENABLED !== "true" || env.KEVIXO_GROQ_FREE_CONFIRMED !== "true" ||
      env.ANALYSIS_QUOTA_ENABLED !== "true" || !env.KEVIXO_GROQ_FREE_TEST_KEY?.trim() ||
      !env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return false;
  // Research allows explicit, pre-reviewed synthetic fixtures only. No raw
  // production histories may be submitted even on the candidate server.
  return (env.KEVIXO_AI_SYNTHETIC_HAND_SHA256 ?? "").split(",").map(s=>s.trim())
    .filter(s=>sha.test(s)).includes(createAnalysisInputFingerprint(normalized));
}

export function researchTransport(subject: string): ResearchTransport {
  const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
  });
  return {
    apiKey:process.env.KEVIXO_GROQ_FREE_TEST_KEY ?? "",
    admit:async tokens=>{
      const id=crypto.randomUUID();
      const answer=await db.rpc("kevixo_research_ai_admit",{
        p_request:id,p_subject:createAnalysisInputFingerprint(subject),p_tokens:tokens,
      }).abortSignal(AbortSignal.timeout(2600));
      if(answer.error || typeof answer.data!=="boolean") throw new Error("Research admission unavailable.");
      if(!answer.data) return {allowed:false};
      return {allowed:true,finish:async(status,retrySeconds)=>{
        const close=await db.rpc("kevixo_research_ai_finish",{
          p_request:id,p_outcome:status,p_retry_seconds:retrySeconds ?? 0,
        }).abortSignal(AbortSignal.timeout(2600));
        if(close.error || close.data!==true) throw new Error("Research admission receipt unavailable.");
      }};
    },
  };
}
