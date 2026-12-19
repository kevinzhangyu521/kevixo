import { buildDecisionEvidence, canonicalObservation, type DecisionEvidence } from "@/services/ai-evidence";
import { decisionLens, factEcho, selectStrategy, strategyMenu } from "@/services/ai-strategy";
import { queryGroqResearch, type ResearchTransport } from "@/services/groq-research";

export type CoachingReport = {
  reviewId: string;
  keyLesson: string;
  biggestMistake: string;
  betterDecision: string;
  why: string;
  evidence: string;
  nextTimeChecklist: string[];
  coachNote: string;
  homework: string;
  leak: string;
  grade: string;
  confidence: number;
  difficulty: number;
  followUpSuggestions: string[];
};

export type AnalyzeResult =
  | { ok: true; report: CoachingReport }
  | {
      ok: false;
      error: string;
      code: "invalid_input" | "analysis_unavailable" | "ai_capacity_reached";
    };

export type FollowUpResult =
  | { ok: true; answer: string }
  | { ok: false; error: string; capacity?: boolean };

export const demoReportPreview = {
  keyLesson:
    "Do not bluff-catch rivers on hand strength alone. Count villain's believable bluffs before you put in the call.",
  biggestMistake:
    "You called the large river bet without proving villain had enough missed draws or worse value hands.",
  betterDecision:
    "Check river, face the polar bet, and fold unless you can name enough natural bluffs.",
  why:
    "By the river, villain's range is weighted toward strong value. Your hand beats some pairs, but it does not perform well against the hands that choose this size.",
  evidence:
    "Villain called flop and turn, then used a large river sizing after the board did not complete many obvious missed draws.",
  nextTimeChecklist: [
    "Name villain's value hands before calling.",
    "List at least three natural bluffs.",
    "Fold if the bluff list is too short.",
  ],
  coachNote:
    "You were not far off. The discipline is pausing before the river call and making villain show enough bluffs on paper first.",
  homework:
    "Take 5 minutes to review three river calls and write the value hands and bluff hands before seeing the result.",
  leak: "River overcalling",
  grade: "B-",
  followUpSuggestions: [
    "What bluffs can villain have here?",
    "How do I know when to fold top pair?",
    "What should I practice next?",
  ],
} satisfies Omit<CoachingReport, "reviewId" | "confidence" | "difficulty">;

export const analysisUnavailableMessage =
  "Poker hand analysis is temporarily unavailable. Please try again later. Your analysis allowance has not been used.";
export const capacityMessage =
  "AI practice capacity is temporarily full. Use free Local Analysis or try later. Your analysis allowance has not been used.";

const system = "Post-session Holdem coach. Choose the most relevant conditional study focus and drill from eligible options. Echo facts exactly. No invented equity, ranges or solver results.";
export const researchQuestions = [
  "What is the pot-odds threshold?",
  "How should I think about the range here?",
  "What should I practice next?",
] as const;

type Metrics = { elapsedMs:number; focusId?:string; practiceId?:string; usage?:{input?:number;completion?:number;total?:number}; rejection?:string };
type ReportContext = {transport:ResearchTransport; onMetrics?:(m:Metrics)=>void};

async function requestStrategy(e:DecisionEvidence, context:ReportContext, subject:string){
  const menu=strategyMenu(e);
  const ids=menu.map(x=>x.id);
  const schema={type:"object",additionalProperties:false,required:["fact","focus","practice"],properties:{
    fact:{type:"string",enum:[factEcho(e)]},
    focus:{type:"string",enum:ids},practice:{type:"string",enum:ids},
  }};
  const response=await queryGroqResearch(context.transport,"kevixo_verified_strategy_v4",schema,[
    {role:"system",content:system},
    {role:"user",content:JSON.stringify({task:subject,check:factEcho(e),hole:e.heroCards,board:e.board,lens:decisionLens(e),recent:e.actions.slice(-4).map(x=>[x.actor,x.kind,x.amountMinor]),choices:menu.map(x=>[x.id,x.when])})},
  ]);
  if(!response.ok){
    context.onMetrics?.({elapsedMs:response.elapsedMs??0,usage:response.usage,rejection:response.reason});
    return {ok:false,busy:response.error==="busy"} as const;
  }
  const selected=selectStrategy(response.value,e);
  try {await response.finish(selected.ok?"ok":"invalid");}
  catch {
    context.onMetrics?.({elapsedMs:response.elapsedMs,usage:response.usage,rejection:"gate_finalize"});
    return {ok:false,busy:false} as const;
  }
  context.onMetrics?.({elapsedMs:response.elapsedMs,usage:response.usage,...(selected.ok?{focusId:selected.focus.id,practiceId:selected.practice.id}:{rejection:selected.reason})});
  return selected.ok ? selected : {ok:false,busy:false} as const;
}

export async function analyzeHandHistory(handHistory:string,context?:ReportContext):Promise<AnalyzeResult>{
  const e=buildDecisionEvidence(handHistory);
  if(!e) return {ok:false,code:"invalid_input",error:"This research candidate needs a complete supported PokerStars NLHE decision. Free Local Analysis remains available."};
  if(!context) return {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
  const r=await requestStrategy(e,context,"Choose one focus and one exercise for a study report.");
  if(!r.ok) return r.busy ? {ok:false,code:"ai_capacity_reached",error:capacityMessage} : {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
  const f=r.focus;
  return {ok:true, report:{
    reviewId:crypto.randomUUID(),
    keyLesson:`Study focus: ${f.when}, ${f.alternative}.`,
    biggestMistake:"No mistake is established without a defensible opponent range.",
    betterDecision:`${f.when}, ${f.alternative}.`,
    why:`Strategy inference for ${e.position} on the ${e.street}, holding ${e.heroCards.join(" ")}: ${f.when}, ${f.alternative}. Opponent range and optimal action remain unknown.`,
    evidence:canonicalObservation(e),
    nextTimeChecklist:[
      `Verify the ${e.street} decision and ${e.position} position in Replay Lab.`,
      e.potOddsPercent===null ? "No call was required; compare betting and checking." : `Use ${e.potOddsPercent}% as the break-even price, not as hand equity.`,
      r.practice.practice,
    ],
    coachNote:"This is a conditional study suggestion, not a solver result or a grade of the decision.",
    homework:r.practice.practice,
    leak:"Not established", grade:"N/A", confidence:0, difficulty:0,
    followUpSuggestions:e.potOddsPercent===null ? [...researchQuestions.slice(1)] : [...researchQuestions],
  }};
}

export async function answerFollowUpQuestion({handHistory,question,context}:{
  handHistory:string;question:string;
  /** Compatibility only: never trust prior model or client content as facts. */
  report?:CoachingReport;context?:ReportContext;
}):Promise<FollowUpResult>{
  if(!researchQuestions.some(q=>q===question) || !context) return {ok:false,error:"Follow-up is unavailable for this question during the research phase."};
  const e=buildDecisionEvidence(handHistory);
  if(!e) return {ok:false,error:"The saved review lacks a supported decision."};
  if(question===researchQuestions[0]) return {ok:true, answer:e.potOddsPercent===null ?
    `No call price at this ${e.street} decision from ${e.position}; no break-even calling threshold applies.` :
    `Verified at the ${e.street} decision: ${e.callMinor} ÷ (${e.potMinor} + ${e.callMinor}) = ${e.potOddsPercent}%. This is the break-even threshold, not actual equity.`};
  const r=await requestStrategy(e,context,question);
  if(!r.ok) return {ok:false,error:r.busy?capacityMessage:analysisUnavailableMessage,capacity:r.busy};
  return {ok:true,answer:question===researchQuestions[1] ?
    `Strategy inference for this ${e.street} decision from ${e.position}: ${r.focus.when}, ${r.focus.alternative}. Verify with an explicit range in Equity Lab.` :
    `Practice the ${e.street} decision from ${e.position}: ${r.practice.practice}`};
}
