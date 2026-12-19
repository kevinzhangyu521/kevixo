import type { AnalyzeResult } from "@/services/ai";

type Data=Record<string,unknown>;
type Reply={code:string;[key:string]:unknown};
type Dependencies={
 enabled:()=>boolean;
 user:(r:Request)=>Promise<string|null>;
 admin:(r:Request)=>Promise<boolean>;
 rpc:(op:string,who:string,args:Data)=>Promise<Reply>;
 makeReport:(hand:string,usage:(tokens:number)=>void,subject:string)=>Promise<AnalyzeResult>;
};
export const pilotMessages:Record<string,[number,string]>={
 ok:[200,"Ready."],
 unavailable:[404,"The private AI pilot is not available."],
 unauthenticated:[401,"Sign in with your existing Kevixo account to continue."],
 not_invited:[403,"This verified account is not invited to the private pilot."],
 forbidden:[403,"You do not have access to manage this pilot."],
 not_started:[409,"The pilot has not started."],
 paused:[503,"The pilot is paused. Local Analysis is still available."],
 expired:[410,"The 14-day pilot has ended. Local Analysis is still available."],
 revoked:[403,"Your pilot access has ended."],
 consent_required:[403,"Read and accept the data notice before requesting a report."],
 weekly_used:[429,"You have already received your one successful report for this pilot week. Local Analysis is still available."],
 in_progress:[409,"A request is already in progress. Wait before trying again."],
 busy:[429,"Shared AI capacity is temporarily full. You have not used your weekly report."],
 report_failed:[503,"A verified report could not be delivered. You have not used your weekly report. Try Local Analysis or retry later."],
 close_failed:[503,"Report delivery could not be verified. Check your pilot status before retrying."],
 unsupported:[422,"This hand is unsupported for the pilot. No report was used. Try a complete supported PokerStars Hold’em hand or use Local Analysis."],
 bad_request:[400,"Check your input and try again."],
 too_large:[413,"Your hand history exceeds the pilot size limit."],
 full:[409,"All 20 invitation seats have been allocated."],
 ineligible:[422,"Use the account ID of a verified, active Kevixo user."],
 already_invited:[409,"This account already has a seat. Revoked seats cannot be reused."],
 already_started:[409,"The pilot was already started. Its clock cannot be reset."],
 already_sent:[409,"Feedback for this report was already recorded."],
 not_found:[404,"That invitation or report is not available to this account."],
 discarded:[403,"Access expired or changed before the report could be delivered. The report was not shown."],
};
export function pilotConfigured(env:Record<string,string|undefined>=process.env){
 const ref=env.KEVIXO_PILOT_ISOLATED_PROJECT_REF?.trim();
 return env.VERCEL_ENV!=="production" && env.KEVIXO_PILOT_ENABLED==="true" &&
   env.KEVIXO_GROQ_FREE_CONFIRMED==="true" && env.ANALYSIS_QUOTA_ENABLED==="true" &&
   !!env.KEVIXO_GROQ_FREE_TEST_KEY?.trim() && !!env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() &&
   !!env.SUPABASE_SERVICE_ROLE_KEY?.trim() && !!ref && /^[a-z0-9]{20}$/.test(ref) &&
   env.NEXT_PUBLIC_SUPABASE_URL?.trim()===`https://${ref}.supabase.co`;
}
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const plain=(v:unknown):v is Data=>!!v&&typeof v==="object"&&!Array.isArray(v);
const allowed=(body:Data,keys:string[])=>Object.keys(body).every(k=>keys.includes(k));
const adminActions=["start","invite","revoke","pause","stats"];
const errors=(r:Reply)=>{
 const [status,message]=pilotMessages[r.code]??pilotMessages.report_failed;
 return Response.json({...r,message},{status,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
};
async function boundedBody(r:Request):Promise<string|null>{
 if(Number(r.headers.get("content-length"))>20000)return null;
 const reader=r.body?.getReader();
 if(!reader)return "";
 const decoder=new TextDecoder();
 let result="", len=0;
 try{
   for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     len+=value.byteLength;
     if(len>20000){await reader.cancel();return null;}
     result+=decoder.decode(value,{stream:true});
   }
   return result+decoder.decode();
 }finally{reader.releaseLock();}
}
export function createPilotHandler(d:Dependencies){
 return async function pilot(r:Request):Promise<Response>{
   if(!d.enabled())return errors({code:"unavailable"});
   try{
     const who=await d.user(r);
     if(!who)return errors({code:"unauthenticated"});
     let body:Data;
     if(r.method==="GET")body={action:new URL(r.url).searchParams.get("view")==="admin"?"stats":"get"};
     else if(r.method==="POST"){
       const raw=await boundedBody(r);
       if(raw===null)return errors({code:"too_large"});
       let value:unknown;
       try{value=JSON.parse(raw);}catch{return errors({code:"bad_request"});}
       if(!plain(value))return errors({code:"bad_request"});
       body=value;
     }else return errors({code:"bad_request"});
     const action=body.action;
     if(typeof action!=="string")return errors({code:"bad_request"});
     if(adminActions.includes(action)){
       if(!await d.admin(r))return errors({code:"forbidden"});
       const target=body.target;
       if(action==="invite"||action==="revoke"){
         if(!uuid(target)||!allowed(body,["action","target"]))return errors({code:"bad_request"});
       }else if(!allowed(body,["action"]))return errors({code:"bad_request"});
       return errors(await d.rpc(action,who,{target}));
     }
     if(action==="get"&&r.method==="GET") return errors(await d.rpc("get",who,{}));
     if(action==="consent"&&allowed(body,["action","accept"])&&body.accept===true)
       return errors(await d.rpc("consent",who,{version:"pilot-v1"}));
     if(action==="feedback"&&allowed(body,["action","request","useful","willingness","issue"])&&uuid(body.request)&&
        typeof body.useful==="number"&&Number.isInteger(body.useful)&&body.useful>=1&&body.useful<=5&&
        ["yes","no","unsure"].includes(String(body.willingness))&&["none","accuracy","strategy","clarity","delay"].includes(String(body.issue))){
       const {request,useful,willingness,issue}=body;
       return errors(await d.rpc("feedback",who,{request,useful,willingness,issue}));
     }
     if(action!=="analyze"||!allowed(body,["action","hand"])||typeof body.hand!=="string"||!body.hand.trim())return errors({code:"bad_request"});
     if(Buffer.byteLength(body.hand,"utf8")>16000)return errors({code:"too_large"});
     const request=crypto.randomUUID();
     const slot=await d.rpc("reserve",who,{request});
     if(slot.code!=="ok")return errors(slot);
     let tokens:number|undefined;
     let result:AnalyzeResult|undefined;
     try{result=await d.makeReport(body.hand,n=>{if(Number.isSafeInteger(n)&&n>=0&&n<=8000)tokens=n;},who);}
     catch{/* No raw input or provider content in diagnostic logs. */}
     let final:Reply;
     try{final=await d.rpc("finish",who,{request,success:result?.ok===true,tokens});}
     catch{return errors({code:"close_failed"});}
     if(final.code==="discarded")return errors({code:"discarded"});
     if(result?.ok&&final.code==="delivered")return errors({code:"ok",request,report:result.report});
     if(final.code!=="released")return errors({code:"close_failed"});
     return errors({code:result?.ok===false&&result.code==="ai_capacity_reached"?"busy":
       result?.ok===false&&result.code==="invalid_input"?"unsupported":"report_failed"});
   } catch {return errors({code:"report_failed"});}
 };
}
