import assert from "node:assert/strict";
import { createPilotHandler, pilotConfigured } from "../services/ai-pilot";
const alice="00000000-0000-4000-8000-000000000001";
const admin="00000000-0000-4000-8000-000000000002";
const outsider="00000000-0000-4000-8000-000000000003";
let enabled=false, apiCalls=0, state="ok", final="delivered", fail=false;
const operations:string[]=[];
const h=createPilotHandler({
 enabled:()=>enabled,
 user:async r=>r.headers.get("Authorization")?.split(" ")[1]??null,
 admin:async r=>r.headers.get("Authorization")===`Bearer ${admin}`,
 rpc:async (op,who,args)=>{
   operations.push(op);
   assert(who!==outsider || op==="get");
   if(op==="get")return {code:who===outsider?"not_invited":"ok"};
   if(op==="reserve")return {code:state};
   if(op==="finish"){assert.equal(args.tokens,600);return {code:final};}
   return {code:"ok"};
 },
 makeReport:async (_hand,m)=>{
   apiCalls++;m(600);
   return fail ? {ok:false,code:"analysis_unavailable",error:"not public"} :
      {ok:true,report:{reviewId:"verified"} as never};
 },
});
const get=(who?:string,admin=false)=>h(new Request(`http://localhost/api/pilot${admin?"?view=admin":""}`,{headers:who?{Authorization:`Bearer ${who}`}:{}}));
const post=(who:string,body:object)=>h(new Request("http://localhost/api/pilot",{method:"POST",headers:{Authorization:`Bearer ${who}`},body:JSON.stringify(body)}));
async function verify(){
 const env={KEVIXO_PILOT_ENABLED:"true",KEVIXO_GROQ_FREE_CONFIRMED:"true",ANALYSIS_QUOTA_ENABLED:"true",
   KEVIXO_GROQ_FREE_TEST_KEY:"stub",NEXT_PUBLIC_SUPABASE_ANON_KEY:"stub",SUPABASE_SERVICE_ROLE_KEY:"stub",
   KEVIXO_PILOT_ISOLATED_PROJECT_REF:"pilotpreviewfixture0",NEXT_PUBLIC_SUPABASE_URL:"https://pilotpreviewfixture0.supabase.co"};
 assert(pilotConfigured(env));
 assert(!pilotConfigured({...env,VERCEL_ENV:"production"}));
 assert(!pilotConfigured({...env,NEXT_PUBLIC_SUPABASE_URL:"https://differentreference00.supabase.co"}));
 assert(!pilotConfigured({...env,KEVIXO_GROQ_FREE_CONFIRMED:"false"}));
 assert.equal((await get(alice)).status,404);enabled=true;
 assert.equal((await get()).status,401);
 assert.equal((await get(outsider)).status,403);
 assert.equal((await get(alice,true)).status,403);
 assert.equal((await post(alice,{action:"invite",target:outsider})).status,403);
 assert.equal((await post(admin,{action:"invite",target:outsider})).status,200);
 assert.equal((await post(alice,{action:"analyze",hand:"a".repeat(21000)})).status,413);
 assert.equal((await post(alice,{action:"analyze",hand:"sample",consent:true,userId:admin})).status,400);
 state="weekly_used";
 assert.equal((await post(alice,{action:"analyze",hand:"sample"})).status,429);assert.equal(apiCalls,0);
 state="consent_required";
 assert.equal((await post(alice,{action:"analyze",hand:"sample"})).status,403);assert.equal(apiCalls,0);
 state="ok";final="released";fail=true;
 const dropped=await post(alice,{action:"analyze",hand:"sample"});
 assert.equal(dropped.status,503);assert(!("report" in await dropped.json()));
 fail=false;final="discarded";
 const revoked=await post(alice,{action:"analyze",hand:"sample"});
 assert.equal(revoked.status,403);assert(!("report" in await revoked.json()));
 final="delivered";
 const delivered=await post(alice,{action:"analyze",hand:"sample"});
 assert.equal(delivered.status,200);assert.equal(delivered.headers.get("cache-control"),"no-store");
 assert("report" in await delivered.json());assert.equal(apiCalls,3);
 assert.equal((await post(alice,{action:"feedback",request:outsider,useful:NaN,willingness:"yes",issue:"accuracy"})).status,400);
 console.log("Pilot API: default-off, sign-in, invitation/admin, server consent, budget blocks, refunds, mid-request revoke, report filtering and feedback validation PASS.");
}
void verify();
