import assert from "node:assert/strict";
import { POST } from "../app/api/analyze/route";
import { demoHands } from "../lib/demo-hands";
import { analyzeHandHistory, answerFollowUpQuestion, researchQuestions } from "../services/ai";
import { factEcho } from "../services/ai-strategy";
import { buildDecisionEvidence } from "../services/ai-evidence";
import type { ResearchTransport } from "../services/groq-research";
import { readFileSync } from "node:fs";

const sample=demoHands[0].hand.replace(/Table '[^']+'/, "Table 'private-name-not-for-provider'");
const facts=buildDecisionEvidence(sample)!;
const approved=()=>({fact:factEcho(facts),focus:"value_heavy",practice:"price_sensitivity"});
const make=(value:unknown,finish_reason="stop")=>new Response(JSON.stringify({
 choices:[{finish_reason,message:{content:typeof value==="string"?value:JSON.stringify(value)}}],
 usage:{prompt_tokens:600,completion_tokens:350,total_tokens:950},
}));
const post=(body:unknown,token?:string)=>POST(new Request("http://localhost/api/analyze",{
 method:"POST",headers:token?{authorization:`Bearer ${token}`}:{},body:JSON.stringify(body)
}));
async function run(){
 const setup = {...process.env};
 try{
  process.env.OPENAI_API_KEY="never-used";
  delete process.env.KEVIXO_AI_RESEARCH_ENABLED;
  const closed=await post({handHistory:sample});
  assert.equal(closed.status,503);assert.equal((await closed.json()).code,"analysis_unavailable");
  assert.equal((await post({handHistory:sample,report:{},question:researchQuestions[0]})).status,400);
  assert.equal((await post({handHistory:11})).status,400);
  assert.equal((await post({handHistory:"x".repeat(24001)})).status,413);
  assert.equal((await post({handHistory:demoHands[0].hand})).status,200);
  assert.equal((await answerFollowUpQuestion({handHistory:sample,question:researchQuestions[0]})).ok,false);

  let calls=0;const outcomes:string[]=[];
  let finishFault=false;
  let now:Response=make(approved());
  const tr:ResearchTransport={
    apiKey:" isolated-fixture ",
    admit:async tokens=>{
      assert(tokens>1400 && tokens<=6200);
      return {allowed:true,finish:async(outcome)=>{outcomes.push(outcome);if(finishFault)throw Error("DB unavailable");}};
    },
    fetcher:async (url,init)=>{
      calls++;
      assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
      assert.equal(new Headers(init?.headers).get("authorization"),"Bearer isolated-fixture");
      const body=JSON.parse(String(init?.body));
      assert.equal(body.model,"openai/gpt-oss-20b");
      assert.equal(body.response_format.json_schema.strict,true);
      assert.equal(body.max_completion_tokens,1400);
      for(const forbidden of ["private-name-not-for-provider","PokerStars Hand","RiverFox","showdown"])assert(!String(init?.body).includes(forbidden));
      return now;
    },
  };
  const facts=buildDecisionEvidence(sample);assert(facts);assert.equal(facts.street,"river");assert.equal(facts.potOddsPercent,33.86);
  let used:number|undefined;
  const good=await analyzeHandHistory(sample,{transport:tr,onMetrics:m=>{used=m.usage?.total;}});
  assert(good.ok);assert.equal(used,950);
  assert.match(good.report.evidence,/33\.86%/);assert.doesNotMatch(good.report.evidence,/model-supplied/);
  assert.match(good.report.why,/Strategy inference/);
  assert.equal(good.report.grade,"N/A");
  for(const bad of [{},{...approved(),line:"GTO solver says always fold"}, {...approved(),practice:"unknown"},{...approved(),fact:"not the verified facts"},{...approved(),extra:"invalid"},"{broken"]){
    now=make(bad);const failed=await analyzeHandHistory(sample,{transport:tr});assert.equal(failed.ok,false);assert(!("report" in failed));
    assert.equal(outcomes.at(-1),"invalid");
  }
  let rejected="";
  now=make({...approved(),fact:"turn|fake GTO"});
  await analyzeHandHistory(sample,{transport:tr,onMetrics:m=>{rejected=m.rejection??"";}});
  assert.equal(rejected,"contradiction");
  now=make(approved(),"length");
  assert.equal((await analyzeHandHistory(sample,{transport:tr,onMetrics:m=>{rejected=m.rejection??"";}})).ok,false);
  assert.equal(rejected,"truncated");
  now=Response.json({choices:[{finish_reason:"stop",message:{refusal:"Synthetic refusal",content:JSON.stringify(approved())}}]});
  assert.equal((await analyzeHandHistory(sample,{transport:tr})).ok,false);
  assert.equal(outcomes.at(-1),"invalid");
  assert.equal((await analyzeHandHistory(sample,{transport:{...tr,fetcher:async (_url,init)=>{
    assert(init?.signal instanceof AbortSignal); throw new DOMException("Synthetic timeout","TimeoutError");
  }}})).ok,false);
  assert.equal(outcomes.at(-1),"provider_failure");
  now=new Response("provider limit",{status:429,headers:{"Retry-After":"120"}});
  const limited=await analyzeHandHistory(sample,{transport:tr});assert(!limited.ok);assert.equal(limited.code,"ai_capacity_reached");
  assert.equal(outcomes.at(-1),"rate_limited");
  now=new Response("provider error",{status:503});assert.equal((await analyzeHandHistory(sample,{transport:tr})).ok,false);
  assert.equal(outcomes.at(-1),"provider_failure");
  const saved=calls;
  const denied=await analyzeHandHistory(sample,{transport:{...tr,admit:async()=>({allowed:false})}});
  assert(!denied.ok);assert.equal(denied.code,"ai_capacity_reached");assert.equal(calls,saved);
  finishFault=true;now=make(approved());assert.equal((await analyzeHandHistory(sample,{transport:tr})).ok,false);finishFault=false;
  const beforeMath=calls;
  const answer=await answerFollowUpQuestion({handHistory:sample,question:researchQuestions[0],context:{transport:tr}});
  assert(answer.ok);assert.match(answer.answer,/33.86%/);assert.equal(calls,beforeMath,"math follow-up must not use the model");
  now=make(approved());
  const contextual=await answerFollowUpQuestion({handHistory:sample,question:researchQuestions[1],context:{transport:tr}});
  assert(contextual.ok);assert.match(contextual.answer,/Strategy inference/);
  const n=calls;assert.equal((await answerFollowUpQuestion({handHistory:sample,question:"Send my raw file",context:{transport:tr}})).ok,false);assert.equal(calls,n);

  process.env.KEVIXO_AI_RESEARCH_ENABLED="true";process.env.KEVIXO_GROQ_FREE_CONFIRMED="true";
  process.env.NEXT_PUBLIC_SUPABASE_URL="https://example-fixture.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY="fake-anon";process.env.SUPABASE_SERVICE_ROLE_KEY="fake-role";
  const reviewId="ec5a81e2-0477-4b3d-90bd-9963b6485a18";
  const originalFetch=globalThis.fetch;
  let coach=false;let dbReads=0;
  try {
    globalThis.fetch=async (input)=>{
      const url=new URL(String(input));const path=url.pathname;
      if(path==="/auth/v1/user")return Response.json({id:"50520ef3-8b30-4ee7-aac5-7c3e8b958ccf"});
      if(path==="/rest/v1/subscriptions")return Response.json(coach?[{provider:"paddle",status:"active"}]:[]);
      if(path==="/rest/v1/hand_reviews"){
        assert.equal(url.searchParams.get("user_id"),"eq.50520ef3-8b30-4ee7-aac5-7c3e8b958ccf");
        assert.equal(url.searchParams.get("review_id"),`eq.${reviewId}`);
        dbReads++;return Response.json([]);
      }
      throw Error("unexpected test endpoint: "+path);
    };
    assert.equal((await post({reviewId,question:researchQuestions[0]})).status,401);
    assert.equal((await post({reviewId,question:researchQuestions[0]},"fixture")).status,403);
    assert.equal(dbReads,0,"Non-Coach requests must not query review contents.");
    coach=true;
    assert.equal((await post({reviewId,question:researchQuestions[0]},"fixture")).status,404);
    assert.equal(dbReads,1,"Coach lookup stays ownership-scoped.");
  } finally{globalThis.fetch=originalFetch;}
  const reviewPage=readFileSync(new URL("../app/review/page.tsx",import.meta.url),"utf8");
  assert.match(reviewPage,/analysisErrorCode === "invalid_input"[\s\S]{0,120}<HandCompletionAssistant/);
  console.log("AI safety: fixed/malformed outputs, privacy, no paid fallback, admission, HTTP refusal and owner checks passed.");
 } finally {
  for(const k of Object.keys(process.env))if(!(k in setup))delete process.env[k];
  Object.assign(process.env,setup);
 }
}
void run();
