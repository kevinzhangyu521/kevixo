import assert from "node:assert/strict";
import { POST } from "../app/api/analyze/route";
import { analyzeHandHistory, answerFollowUpQuestion } from "../services/ai";
import { demoHands } from "../lib/demo-hands";

async function run() {
const sample = demoHands[0].hand.replace(/Table '[^']+'/i, "Table 'Private-Evidence-Only'");
const response = await answerFollowUpQuestion({handHistory:sample,question:"Why is the call expensive?",report:{} as Parameters<typeof answerFollowUpQuestion>[0]["report"]});
assert.equal(response.ok,false,"No provider must never fabricate a fixed follow-up answer.");
const forged = await POST(new Request("http://localhost/api/analyze",{method:"POST",body:JSON.stringify({handHistory:sample,report:{},question:"question"})}));
assert.equal(forged.status,400,"Client-supplied hand and report are not an authorized follow-up.");
const original=globalThis.fetch;
process.env.OPENAI_API_KEY="fixture-only";
globalThis.fetch=async()=>new Response(JSON.stringify({output_text:"{}"}));
try {
 const blocked=await analyzeHandHistory(sample);
 assert.equal(blocked.ok,false,"A partial result must never be filled with generic coaching defaults.");
} finally {globalThis.fetch=original;delete process.env.OPENAI_API_KEY;}
console.log("Phase 1 safety expectations passed.");

}
void run();
