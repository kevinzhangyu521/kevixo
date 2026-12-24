import {createClient} from "@supabase/supabase-js";
import {getUserFromRequest} from "@/lib/supabase-auth";
import {authorizeAdminUser} from "@/lib/admin-users";
import {analyzeHandHistory} from "@/services/ai";
import {researchTransport} from "@/services/ai-research-context";
import {createPilotHandler,pilotConfigured} from "@/services/ai-pilot";

export const runtime="nodejs";
const handler=createPilotHandler({
 enabled:()=>pilotConfigured(),
 user:async request=>(await getUserFromRequest(request))?.id??null,
 admin:async request=>(await authorizeAdminUser(request)).ok,
 rpc:async (action,who,args)=>{
   const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,
     {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const result=await db.rpc("kevixo_pilot",{p_action:action,p_actor:who,p:args}).abortSignal(AbortSignal.timeout(3000));
   if(result.error||!result.data||typeof result.data.code!=="string")throw Error("Pilot storage unavailable.");
   return result.data;
 },
 makeReport:(hand,onUsage,user)=>analyzeHandHistory(hand,{transport:researchTransport(user),
   onMetrics:m=>{if(typeof m.usage?.total==="number")onUsage(m.usage.total);}}),
});
export const GET=handler;
export const POST=handler;
