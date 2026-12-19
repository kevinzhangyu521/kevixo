import { buildDecisionEvidence, canonicalObservation, type DecisionEvidence } from "@/services/ai-evidence";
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

const str = {type:"string"} as const;
const array = {type:"array",items:str} as const;
const fields = {
  keyLesson:str,biggestMistake:str,betterDecision:str,why:str,evidence:str,
  nextTimeChecklist:array,coachNote:str,homework:str,leak:str,grade:str,
  confidence:{type:"number"},difficulty:{type:"number"},followUpSuggestions:array,
};
const reportSchema = {type:"object",additionalProperties:false,required:Object.keys(fields),properties:fields};
const answerSchema = {type:"object",additionalProperties:false,required:["answer"],properties:{answer:str}};
const system = [
  "You are Kevixo, a post-session Texas Hold’em study assistant. Never encourage gambling or provide live-play support.",
  "Only use the supplied decision facts. Unknown opponent cards, future cards, results, and opponent frequencies are not known.",
  "If you describe alternative actions, label them conditional on assumptions. Never claim solver certainty. Use clear English.",
  "Base the explanation on exactly the given street, observed action and available mathematical facts. Do not invent missing facts."
].join(" ");
export const researchQuestions = [
  "What is the pot-odds threshold?",
  "How should I think about the range here?",
  "What should I practice next?",
] as const;

type Metrics = { elapsedMs:number; usage?:{input?:number;completion?:number;total?:number} };
type ReportContext = {transport:ResearchTransport; onMetrics?:(m:Metrics)=>void};

export async function analyzeHandHistory(handHistory: string, context?: ReportContext): Promise<AnalyzeResult> {
  const evidence = buildDecisionEvidence(handHistory);
  if (!evidence) {
    return {ok:false,code:"invalid_input",error:"This research candidate needs a complete supported PokerStars NLHE decision. Free Local Analysis remains available."};
  }
  if (!context) return {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
  const provider = await queryGroqResearch(context.transport,"kevixo_hand_review_v2",reportSchema,[
    {role:"system",content:system},
    {role:"user",content:`Write a grounded report. Provide exactly 3 nonempty checklist items, 1 to 3 brief follow-up suggestions, and numeric confidence (0–100) and difficulty (1–5). Evidence is supplied here as data:\n${JSON.stringify(evidence)}`},
  ]);
  if (!provider.ok) return provider.error==="busy"
    ? {ok:false,code:"ai_capacity_reached",error:capacityMessage}
    : {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
  const report = readReport(provider.value,evidence);
  try { await provider.finish(report ? "ok" : "invalid"); } catch {
    return {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
  }
  context.onMetrics?.({elapsedMs:provider.elapsedMs,usage:provider.usage});
  return report ? {ok:true,report} : {ok:false,code:"analysis_unavailable",error:analysisUnavailableMessage};
}

export async function answerFollowUpQuestion({
  handHistory, question, context,
}:{
  handHistory:string;
  question:string;
  /** Kept only for compatibility with old server callers. Never used as model context. */
  report?:CoachingReport;
  context?:ReportContext;
}):Promise<FollowUpResult> {
  if (!researchQuestions.some(q=>q===question) || !context) {
    return {ok:false,error:"Follow-up is unavailable for this question during the research phase."};
  }
  const evidence=buildDecisionEvidence(handHistory);
  if(!evidence) return {ok:false,error:"The saved review lacks a supported decision."};
  const r=await queryGroqResearch(context.transport,"kevixo_follow_up_v1",answerSchema,[
    {role:"system",content:system},
    {role:"user",content:`Answer this study question concisely: ${question}\nVerified decision data: ${JSON.stringify(evidence)}`},
  ]);
  if(!r.ok) return {ok:false,error:r.error==="busy"?capacityMessage:analysisUnavailableMessage,capacity:r.error==="busy"};
  const j=object(r.value);
  const answer=j && Object.keys(j).length===1 && text(j.answer,650) ? j.answer.trim() : null;
  try { await r.finish(answer?"ok":"invalid"); } catch { return {ok:false,error:analysisUnavailableMessage}; }
  context.onMetrics?.({elapsedMs:r.elapsedMs,usage:r.usage});
  return answer ? {ok:true,answer} : {ok:false,error:analysisUnavailableMessage};
}

function object(value:unknown):Record<string,unknown>|null {
  return value && typeof value==="object" && !Array.isArray(value) ? value as Record<string,unknown> : null;
}
function text(v:unknown,max=650):v is string {
  return typeof v==="string" && v.trim().length>0 && v.length<=max;
}
function readReport(value:unknown,e:DecisionEvidence):CoachingReport|null {
  const v=object(value);
  if(!v || Object.keys(v).length!==Object.keys(fields).length) return null;
  const {keyLesson,biggestMistake,betterDecision,why,evidence,nextTimeChecklist,coachNote,homework,leak,grade,confidence,difficulty,followUpSuggestions}=v;
  if(!text(keyLesson,280) || !text(biggestMistake,450) || !text(betterDecision,450) || !text(why) ||
     !text(evidence) || !text(coachNote) || !text(homework,320) || !text(leak,80) || !text(grade,8) ||
     typeof confidence!=="number" || !Number.isFinite(confidence) || confidence<0 || confidence>100 ||
     typeof difficulty!=="number" || !Number.isFinite(difficulty) || difficulty<1 || difficulty>5 ||
     !Array.isArray(nextTimeChecklist) || nextTimeChecklist.length!==3 || !nextTimeChecklist.every(x=>text(x,200)) ||
     !Array.isArray(followUpSuggestions) || followUpSuggestions.length<1 || followUpSuggestions.length>3 ||
     !followUpSuggestions.every(x=>text(x,200))) return null;
  return {reviewId:crypto.randomUUID(),keyLesson,biggestMistake,betterDecision,why,evidence:canonicalObservation(e),
    nextTimeChecklist,coachNote,homework,leak,grade,confidence,difficulty,followUpSuggestions};
}
