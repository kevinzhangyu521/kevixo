import { appendFileSync, openSync, closeSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { demoHands } from "../lib/demo-hands";
import { analyzeHandHistory, answerFollowUpQuestion, researchQuestions } from "../services/ai";
import { buildDecisionEvidence, canonicalObservation } from "../services/ai-evidence";
import type { ResearchTransport } from "../services/groq-research";

async function run(){
  const key=process.env.KEVIXO_GROQ_FREE_TEST_KEY?.trim();
  delete process.env.KEVIXO_GROQ_FREE_TEST_KEY;
  if(!process.argv.includes("--free-project-confirmed")||process.env.KEVIXO_GROQ_FREE_CONFIRMED!=="true"||!key||!/^gsk_[A-Za-z0-9_-]{16,}$/.test(key)){
    console.log("Not started: confirm isolated Free and enter a valid local Groq key.");
    process.exitCode=2;return;
  }
  const out="Kevixo-Phase3-Live-Receipt.jsonl";
  // Fail closed on a second launch in this folder, even after interruption.
  try {closeSync(openSync(out,"wx",0o600));}
  catch {console.log("Not started: this folder already has a receipt. Do not rerun.");process.exitCode=2;return;}
  const log=(row:object)=>appendFileSync(out,JSON.stringify(row)+"\n");
  const rows=Array.from({length:4},(_,batch)=>demoHands.map((d,index)=>({
    id:d.id,batch:batch+1,
    // 16 reports, 4 conditional follow-ups; same reports repeat across batches.
    question:batch===3 && index!==0?researchQuestions[index%2===0?2:1]:undefined,
    hand:d.hand.replace(/Table '[^']+'/,"Table 'Kevixo Synthetic Research Only'"),
  }))).flat();
  const prior:{at:number;tokens:number}[]=[];
  let stop=false;
  let failures=0;
  let attempts=0;
  const transport:ResearchTransport={
    apiKey:key,
    admit:async tokens=>{
      if(stop||attempts>=20||tokens>6400)return {allowed:false};
      for(;;){
        const now=Date.now();
        const window=prior.filter(r=>r.at>now-60_500);
        if(window.length<8&&window.reduce((n,r)=>n+r.tokens,0)+tokens<=6400) break;
        await sleep(Math.max(1,window[0].at+60_750-now));
      }
      attempts++;
      prior.push({at:Date.now(),tokens});
      return {allowed:true,finish:async status=>{
        failures=status==="ok"?0:failures+1;
        if(status==="rate_limited"||status==="provider_failure"||failures>=3)stop=true;
        log({type:"gate",status,tokens,attempt:attempts});
      }};
    },
  };
  log({type:"start",model:"openai/gpt-oss-20b",max:20,at:new Date().toISOString()});
  for(const r of rows){
    if(stop)break;
    const e=buildDecisionEvidence(r.hand);
    if(!e){log({type:"local_invalid",id:r.id});break;}
    const metrics:object[]=[];
    const context={transport,onMetrics:(m:object)=>metrics.push(m)};
    const result=r.question ? await answerFollowUpQuestion({handHistory:r.hand,question:r.question,context})
      : await analyzeHandHistory(r.hand,context);
    const safeResult=result.ok ? "report" in result ?
      {lesson:result.report.keyLesson,why:result.report.why,homework:result.report.homework,shape:Object.keys(result.report).sort()} :
      {answer:result.answer} : {};
    log({type:"case",id:r.id,batch:r.batch,question:r.question??null,metrics,ok:result.ok,observation:canonicalObservation(e),...safeResult});
    console.log(`Batch ${r.batch}/4 · ${r.id}: ${result.ok?"passed local validation":"rejected"} (${attempts}/20)`);
    if(!result.ok&&metrics.length===0){stop=true;break;}
  }
  log({type:"end",attempts,stop,at:new Date().toISOString()});
  console.log(`Done: ${attempts}/20. Receipt: ${out}`);
}
void run().catch(()=>{console.log("Stopped after an internal error. Do not retry this run.");process.exitCode=3;});
