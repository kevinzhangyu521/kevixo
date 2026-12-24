"use client";
import {useState} from "react";
import Link from "next/link";
import {getAuthHeaders} from "@/lib/auth-client";
import type {CoachingReport} from "@/services/ai";

type Seat={userId:string;revokedAt:string|null;consented:boolean};
type Payload={
 code:string;message:string;week?:number;nextBoundary?:string;endsAt?:string;startsAt?:string;
 feedbackRequest?:string;request?:string;report?:CoachingReport;
 invited?:number;active?:number;consented?:number;participants?:number;attempts?:number;success?:number;failed?:number;pending?:number;
 measuredAttempts?:number;tokens?:number;feedback?:number;meanUsefulness?:number|null;paused?:boolean;
 willingness?:{yes:number;no:number;unsure:number};issues?:Record<string,number>;seats?:Seat[];
};
const button="rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 disabled:opacity-50";
const box="space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5";
const input="w-full rounded-lg border border-slate-600 bg-slate-950 p-3 text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300";
const time=(v?:string)=>v?new Date(v).toLocaleString("en-GB",{timeZone:"UTC"})+" UTC":"Not started";
export function PilotConsole(){
 const [status,setStatus]=useState<Payload>();
 const [stats,setStats]=useState<Payload>();
 const [report,setReport]=useState<CoachingReport>();
 const [request,setRequest]=useState("");
 const [hand,setHand]=useState("");
 const [agree,setAgree]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [target,setTarget]=useState("");
 const [useful,setUseful]=useState("");
 const [willingness,setWillingness]=useState("");
 const [issue,setIssue]=useState("none");
 async function send(body?:object,admin=false):Promise<Payload>{
   const headers=await getAuthHeaders();
   const r=await fetch(`/api/pilot${admin?"?view=admin":""}`,{
     cache:"no-store",headers:{...headers,...(body?{"Content-Type":"application/json"}:{})},
     method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
   });
   return await r.json() as Payload;
 }
 async function run(operation:()=>Promise<void>){
   if(busy)return;
   setBusy(true);setMessage("");
   try{await operation();}
   catch{setMessage("The pilot could not be reached. Check access status before you retry.");}
   finally{setBusy(false);}
 }
 async function refresh(){
   const r=await send();
   setStatus(r);setMessage(r.message);
   if(r.feedbackRequest)setRequest(r.feedbackRequest);
   else setRequest("");
   if(["revoked","expired","paused","not_invited","unauthenticated","unavailable"].includes(r.code)){
     setReport(undefined);setHand("");
   }
 }
 const canAnalyze=status?.code==="ok"&&hand.trim().length>0;
 const closed=(stats?.success??0)+(stats?.failed??0);
 const deliveryRate=closed ? `${((stats?.success??0)*100/closed).toFixed(1)}%` : "—";
 return <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 text-slate-100">
   <header className="space-y-2">
     <h1 className="text-3xl font-bold">Private AI Practice Pilot</h1>
     <p>Invite only. One successful report per pilot week for two weeks. No charge or payment details. Unused reports do not roll over.</p>
     <p className="text-sm text-slate-300">This tool is for reviewing completed hands. Suggestions depend on assumptions and are not solver outputs, guarantees, or live-play advice. Use only hands you are authorized to share.</p>
     <div className="flex flex-wrap gap-4 text-sm"><Link href="/login" className="underline">Sign in</Link><Link href="/signup" className="underline">Create a Kevixo account</Link><Link href="/review" className="underline">Use Local Analysis</Link></div>
   </header>
   <section className={box} aria-label="Pilot access">
     <button className={button} disabled={busy} onClick={()=>void run(refresh)}>Check pilot access</button>
     {status?.week && <p>Week {status.week} of 2 · Next boundary: {time(status.nextBoundary)} · Ends: {time(status.endsAt)}</p>}
     <p role="status" aria-live="polite">{busy?"Working…":message}</p>
   </section>
   {status?.code==="consent_required"&&<section className={box}>
     <h2 className="text-xl font-semibold">Before submitting a hand</h2>
     <p>Kevixo processes the original text on its server to extract decision facts. Groq receives only the structure needed for analysis: Hero cards, public board, position, actions with seat aliases, and bet amounts or odds. No raw history, player names, table names, original hand ID, account email, hidden opponent cards, or future play are sent.</p>
     <p>The pilot stores your seat, agreement time, report status, token counts when available, and optional survey answers. It does not save the raw hand or a copy of the report. Groq’s handling is governed by its <a href="https://console.groq.com/docs/your-data" className="underline">data policy</a>; do not assume zero retention. Read the <Link href="/privacy" className="underline">Kevixo privacy policy</Link>.</p>
     <label className="flex gap-3"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>I have permission to use the hand, and I agree to the processing described above.</label>
     <button className={button} disabled={!agree||busy} onClick={()=>void run(async()=>{const r=await send({action:"consent",accept:true});if(r.code==="ok")await refresh();else setMessage(r.message);})}>Accept and continue</button>
   </section>}
   {status?.code==="ok"&&<section className={box}>
     <label htmlFor="pilot-hand" className="block font-semibold">Completed PokerStars Hold’em hand history</label>
     <textarea id="pilot-hand" rows={8} className={input} value={hand} maxLength={16000} spellCheck={false} onChange={e=>setHand(e.target.value)} />
     <button className={button} disabled={!canAnalyze||busy} onClick={()=>void run(async()=>{
       setReport(undefined);
       const r=await send({action:"analyze",hand});
       if(r.report&&r.request){setReport(r.report);setHand("");await refresh();setRequest(r.request);setMessage("Report ready. This week’s successful report has been used.");}
       else {await refresh();setMessage(r.message);}
     })}>Request free pilot report</button>
     {!hand.trim()&&<p className="text-sm text-slate-300">Paste a completed hand to continue.</p>}
   </section>}
   {report&&<section className={box}>
     <h2 className="text-xl font-semibold">Your pilot report</h2>
     <p>{report.evidence}</p><p>{report.why}</p>
     <h3 className="font-semibold">Practice checklist</h3><ul className="list-disc pl-6">{report.nextTimeChecklist.map(v=><li key={v}>{v}</li>)}</ul>
     <p>Reports are not saved by the pilot. Keep this tab open if you want to refer back to the report.</p>
   </section>}
   {request&&<section className={box}>
     <h2 className="text-xl font-semibold">Optional pilot feedback</h2>
     <label className="block">How useful was this report?
       <select className={input} value={useful} onChange={e=>setUseful(e.target.value)}><option value="">Choose 1–5</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}</option>)}</select>
     </label>
     <label className="block">Would you consider a limited plan at $9.99/month? This is a survey and will not charge you.
       <select className={input} value={willingness} onChange={e=>setWillingness(e.target.value)}><option value="">Choose an answer</option><option value="yes">Yes</option><option value="unsure">Unsure</option><option value="no">No</option></select>
     </label>
     <label className="block">What should we improve?
       <select className={input} value={issue} onChange={e=>setIssue(e.target.value)}><option value="none">No issue</option><option value="accuracy">Accuracy</option><option value="strategy">Strategy relevance</option><option value="clarity">Clarity</option><option value="delay">Wait time</option></select>
     </label>
     <button className={button} disabled={!useful||!willingness||busy} onClick={()=>void run(async()=>{
       const r=await send({action:"feedback",request,useful:Number(useful),willingness,issue});
       if(r.code==="ok"||r.code==="already_sent"){setRequest("");setMessage("Thanks. Your feedback is recorded.");}else setMessage(r.message);
     })}>Send pilot feedback</button>
   </section>}
   <details className={box}>
     <summary className="cursor-pointer font-semibold">Pilot administration</summary>
     <button className={button} disabled={busy} onClick={()=>void run(async()=>{const r=await send(undefined,true);setStats(r.code==="ok"?r:undefined);setMessage(r.message);})}>Load admin controls</button>
     {stats&&<>
       <p>Starts: {time(stats.startsAt)} · Ends: {time(stats.endsAt)} {stats.paused?"· Paused":""}</p>
       <p>Seats: {stats.invited}/20 · Active: {stats.active} · Accepted notice: {stats.consented} · Participants who requested a report: {stats.participants}</p>
       <p>Requests: {stats.attempts} · Delivered: {stats.success} · Failed or discarded: {stats.failed} · Pending: {stats.pending} · Delivery rate: {deliveryRate}</p>
       <p>Measured model use: {stats.tokens} tokens across {stats.measuredAttempts} requests · Feedback: {stats.feedback} · Mean usefulness: {stats.meanUsefulness??"—"}</p>
       <p>Willing to pay: yes {stats.willingness?.yes??0}, unsure {stats.willingness?.unsure??0}, no {stats.willingness?.no??0}</p>
       <p>Issues: {Object.entries(stats.issues??{}).map(([k,v])=>`${k}: ${v}`).join(" · ")||"None recorded"}</p>
       <label className="block">Verified account ID from Admin Users<input className={input} value={target} onChange={e=>setTarget(e.target.value.trim())}/></label>
       <div className="flex flex-wrap gap-3">
         {!stats.startsAt&&<button className={button} disabled={busy} onClick={()=>void manage("start")}>Start 14-day window</button>}
         <button className={button} disabled={busy||!target||!stats.startsAt||!!stats.paused} onClick={()=>void manage("invite")}>Grant seat (no email)</button>
         <button className={button} disabled={busy||!target} onClick={()=>void manage("revoke")}>Revoke seat</button>
         {stats.startsAt&&!stats.paused&&<button className={button} disabled={busy} onClick={()=>void manage("pause")}>Pause pilot</button>}
       </div>
       <ul className="space-y-1 break-all text-sm">{stats.seats?.map(s=><li key={s.userId}>{s.userId} · {s.revokedAt?"Revoked":s.consented?"Notice accepted":"Seat granted"}</li>)}</ul>
       <p role="status" aria-live="polite">{busy?"Working…":message}</p>
     </>}
   </details>
 </main>;
 function manage(action:string){
   const prompts:Record<string,string>={start:"Start the one-time 14-day clock now?",pause:"Pause reporting for everyone? This cannot be undone in this console.",revoke:"Revoke this user's seat? It will not free up a new invitation."};
   if(prompts[action]&&!window.confirm(prompts[action]))return;
   return run(async()=>{
     const r=await send({action,...(["invite","revoke"].includes(action)?{target}:{})});
     setMessage(r.code==="ok"?action==="invite"?"Pilot seat granted. No email was sent.":"Change saved.":r.message);
     const updated=await send(undefined,true);
     if(updated.code==="ok")setStats(updated);
   });
 }
}
