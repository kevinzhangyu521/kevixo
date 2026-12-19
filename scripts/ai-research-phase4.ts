import { appendFileSync, openSync, closeSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { blindCases } from "../tests/fixtures/ai-phase4-holdout";
import { scoreAdvice, scoreFacts } from "../tests/fixtures/ai-phase4-score";
import { analyzeHandHistory, answerFollowUpQuestion, researchQuestions } from "../services/ai";
import { buildDecisionEvidence, canonicalObservation } from "../services/ai-evidence";
import type { ResearchTransport } from "../services/groq-research";
type Metric={elapsedMs:number;focusId?:string;practiceId?:string;usage?:{input?:number;completion?:number;total?:number};rejection?:string};

async function run(){
 const key=process.env.KEVIXO_GROQ_FREE_TEST_KEY?.trim();
 delete process.env.KEVIXO_GROQ_FREE_TEST_KEY;
 if(!process.argv.includes("--free-project-confirmed") || process.env.KEVIXO_GROQ_FREE_CONFIRMED!=="true" ||
    !key || !/^gsk_[A-Za-z0-9_-]{16,}$/.test(key)){
   console.log("Not started: local Groq Free confirmation and key required.");process.exitCode=2;return;
 }
 const out="Kevixo-Phase4-Live-Receipt.jsonl";
 try {closeSync(openSync(out,"wx",0o600));}
 catch {console.log("A receipt exists. No requests sent by this launch.");process.exitCode=2;return;}
 const log=(row:object)=>appendFileSync(out,JSON.stringify(row)+"\n");
 let stop:string|null=null, attempts=0, fails=0, remaining:number|null=null, tokenCap=6400;
 let minuteRemaining:number|null=null, tokenObserved=0, reservedDay=0;
 const previous:{at:number;reserved:number}[]=[];
 const initialScores=new Map<string,boolean>();
 const transport:ResearchTransport={
   apiKey:key,
   fetcher:async(input,init)=>{
     const res=await fetch(input,init);
     const read=(name:string)=>{const v=res.headers.get(name);return v&&/^\d+$/.test(v)?Number(v):null;};
     remaining=read("x-ratelimit-remaining-requests");
     const limit=read("x-ratelimit-limit-tokens");
     minuteRemaining=read("x-ratelimit-remaining-tokens");
     tokenObserved=Date.now();
     if(limit!==null)tokenCap=Math.min(6400,Math.floor(limit*0.8));
     log({type:"limit",attempt:attempts,remainingRequests:remaining,minuteRemaining,tokenCap,http:res.status});
     if(res.ok&&(remaining===null||minuteRemaining===null||limit===null)) stop="missing_quota_headers";
     if(remaining!==null&&remaining<=2)stop="daily_request_safety_margin";
     return res;
   },
   admit:async reserved=>{
     if(stop||attempts>=50)return {allowed:false};
     if(reserved>tokenCap||reservedDay+reserved>160000){stop="reservation_safety_cap";return {allowed:false};}
     for(;;){
       const now=Date.now();
       const last=previous.filter(r=>r.at>now-60_500);
       const tokenSafe=minuteRemaining===null||reserved<=minuteRemaining||now>tokenObserved+60_750;
       if(tokenSafe && last.length<8 && last.reduce((sum,r)=>sum+r.reserved,0)+reserved<=tokenCap)break;
       await sleep(Math.max(1,(!tokenSafe?tokenObserved:last[0].at)+60_750-now));
     }
     attempts++;
     reservedDay+=reserved;
     previous.push({at:Date.now(),reserved});
     return {allowed:true,finish:async status=>{
       fails=status==="ok"?0:fails+1;
       if(status==="rate_limited"||status==="provider_failure"||fails>=3)stop=status;
       log({type:"gate",attempt:attempts,status,reserved});
     }};
   },
 };
 const repeats=[0,5,10,15,20,25,30,35];
 const plan=[
   ...blindCases.map((test,index)=>({test,kind:"original",batch:1+Math.floor(index/10)})),
   ...repeats.map(i=>({test:blindCases[i],kind:"repeat",batch:5})),
   ...[0,25].map(i=>({test:blindCases[i],kind:"follow-up",batch:5})),
 ];
 log({type:"start",provider:"Groq Free",model:"openai/gpt-oss-20b",at:new Date().toISOString(),cap:50});
 for(const {test,kind,batch} of plan){
   if(stop)break;
   const evidence=buildDecisionEvidence(test.hand);
   if(!evidence||!scoreFacts(evidence,test.expected)){
     log({type:"case",id:test.id,kind,batch,facts:false,valid:false});stop="local_fact_mismatch";break;
   }
   const metrics:Metric[]=[];
   const context={transport,onMetrics:(m:Metric)=>metrics.push(m)};
   const follow=kind==="follow-up";
   const result=follow?await answerFollowUpQuestion({handHistory:test.hand,question:researchQuestions[1],context}):
     await analyzeHandHistory(test.hand,context);
   const report=result.ok&&"report" in result ? result.report : null;
   const answer=result.ok&&"answer" in result ? result.answer : "";
   const m=metrics[0]??{elapsedMs:0};
   const grading=report?scoreAdvice(test.expected,m,report.why,report.homework):
     answer?{relevance:scoreAdvice(test.expected,m,answer,"Compare alternatives.").relevance,
       reasoning:/\bif\b/i.test(answer)&&/Equity Lab/.test(answer),training:/Equity Lab/.test(answer)}:null;
   const dimensions=!!grading&&Object.values(grading).every(Boolean);
   const consistent=kind==="repeat"?initialScores.get(test.id)===true&&dimensions:null;
   if(kind==="original")initialScores.set(test.id,dimensions);
   log({type:"case",id:test.id,kind,batch,facts:true,valid:result.ok,quality:dimensions&&consistent!==false,consistent,
     grading,metrics,observation:canonicalObservation(evidence),reason:report?.why??answer,exercise:report?.homework??"",
     reportFields:report?Object.keys(report).sort():undefined});
   console.log(`Batch ${batch}/5 ${test.id} ${kind}: ${result.ok?"accepted":"rejected"} (${attempts}/50)`);
 }
 log({type:"end",at:new Date().toISOString(),attempts,reservedDay,stop});
 console.log(`Done: ${attempts}/50. Receipt: ${out}`);
}
void run().catch(()=>{console.error("Test stopped on a local error. Do not retry the same session.");process.exitCode=3;});
