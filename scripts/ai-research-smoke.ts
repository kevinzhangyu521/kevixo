import { appendFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { demoHands } from "../lib/demo-hands";
import { analyzeHandHistory, answerFollowUpQuestion, researchQuestions } from "../services/ai";
import { buildDecisionEvidence } from "../services/ai-evidence";
import type { ResearchTransport } from "../services/groq-research";

async function run() {
  if (!process.argv.includes("--free-project-confirmed") || process.env.KEVIXO_GROQ_FREE_CONFIRMED!=="true" || !process.env.KEVIXO_GROQ_FREE_TEST_KEY?.trim()) {
    console.log("NOT RUN: verify an isolated Groq Free organization and provision its test key locally first.");
    process.exitCode=2;
    return;
  }
  const output=resolve("ai-research-results");
  mkdirSync(output,{recursive:true});
  const out=resolve(output,`synthetic-${new Date().toISOString().replace(/:/g,"-")}.jsonl`);
  const log=(record:object)=>appendFileSync(out,JSON.stringify(record)+"\n",{mode:0o600});
  const attempts:{at:number;tokens:number}[]=[];
  let incident=false;
  const transport:ResearchTransport={
    apiKey:process.env.KEVIXO_GROQ_FREE_TEST_KEY,
    admit:async tokens=>{
      if(incident || attempts.length>=5) return {allowed:false};
      const now=Date.now();
      const recent=attempts.filter(a=>a.at>now-60_500);
      if(tokens+recent.reduce((total,a)=>total+a.tokens,0)>6400 && recent.length) {
        await sleep(Math.max(0,recent[0].at+60_750-now));
      }
      if(attempts.filter(a=>a.at>Date.now()-60_500).reduce((sum,a)=>sum+a.tokens,0)+tokens>6400) return {allowed:false};
      attempts.push({at:Date.now(),tokens});
      return {allowed:true,finish:async status=>{
        if(status==="provider_failure"||status==="rate_limited") incident=true;
        log({gate:"finish",status});
      }};
    },
  };
  const synthetic=(id:string)=>demoHands.find(h=>h.id===id)!.hand.replace(/Table '[^']+'/,"Table 'Kevixo Synthetic Research Only'");
  const cases=[
    {id:"river-bluff-catch",mode:"report",tag:"baseline"},
    {id:"three-bet-pot",mode:"report",tag:"turn"},
    {id:"thin-value",mode:"report",tag:"no-call"},
    {id:"river-bluff-catch",mode:"report",tag:"repeat"},
    {id:"river-bluff-catch",mode:"follow-up",tag:"follow-up"},
  ] as const;
  log({suite:"synthetic research",provider:"Groq",model:"openai/gpt-oss-20b",attemptLimit:5});
  for(const row of cases) {
    if(incident)break;
    const hand=synthetic(row.id);
    const e=buildDecisionEvidence(hand);
    if(!e)throw new Error("Synthetic case has no usable evidence.");
    const started=performance.now();
    const metrics:object[]=[];
    const context={transport,onMetrics:(m:object)=>metrics.push(m)};
    const result=row.mode==="report" ? await analyzeHandHistory(hand,context)
      : await answerFollowUpQuestion({handHistory:hand,question:researchQuestions[0],context});
    log({
      ...row,
      facts:{street:e.street,board:e.board,callMinor:e.callMinor,potMinor:e.potMinor,potOddsPercent:e.potOddsPercent,actualAction:e.actualAction},
      wallMs:Math.round(performance.now()-started), metrics, ok:result.ok,
      result,
    });
    console.log(`${row.tag}: ${result.ok?"schema valid; human accuracy review pending":"unavailable"}`);
  }
  console.log(`Report: ${out}; sent attempts: ${attempts.length}. Do not treat schema success as accuracy or an SLA.`);
  if(incident) process.exitCode=3;
}
void run();
