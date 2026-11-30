import { POST } from "../app/api/analyze/route";
import { demoHands } from "../lib/demo-hands";
import { analyzeHandHistory } from "../services/ai";

const unavailableMessage =
  "Poker hand analysis is temporarily unavailable. Please try again later. Your analysis allowance has not been used.";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function setApiKey(value: string | undefined) {
  if (value === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = value;
}

async function testRejectsMissingBlankAndWhitespaceApiKeys() {
  for (const apiKey of [undefined, "", "   "]) {
    setApiKey(apiKey);
    for (const demo of [demoHands[0], demoHands[2]]) {
      const result = await analyzeHandHistory(demo.hand);
      assert(!result.ok, `Expected ${demo.title} to fail without a usable API key.`);
      assert(result.code === "analysis_unavailable", "Expected an unavailable error code.");
      assert(result.error === unavailableMessage, "Expected the safe user-facing error message.");
    }
  }
}

async function testRouteReturnsServiceUnavailableWithoutPersistingAResult() {
  setApiKey(undefined);
  process.env.ANALYSIS_QUOTA_ENABLED = "false";
  const response = await POST(new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ handHistory: demoHands[2].hand }),
  }));
  const body = await response.json() as { error?: string; code?: string };

  assert(response.status === 503, "Expected a missing key to return HTTP 503.");
  assert(body.error === unavailableMessage, "Expected the safe unavailable message from the route.");
  assert(body.code === "analysis_unavailable", "Expected a stable unavailable response code.");
  assert(!response.headers.has("set-cookie"), "Expected no anonymous quota cookie when quota is closed.");
}

async function testNormalAiSuccessPath() {
  setApiKey(" test-api-key ");
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const headers = new Headers(init?.headers);
    assert(headers.get("authorization") === "Bearer test-api-key", "Expected a trimmed server API key.");
    return new Response(JSON.stringify({
      output_text: JSON.stringify({
        keyLesson: "Use the turn card to plan the river.",
        biggestMistake: "The turn size risked too much without a clear target.",
        betterDecision: "Choose a smaller turn barrel or check with a river plan.",
        why: "Sizing should match the hands you want to call or fold.",
        evidence: "The board and action leave several stronger continues.",
        nextTimeChecklist: ["Name the target.", "Choose the size.", "Plan the river."],
        coachNote: "Keep the decision tied to the range, not the result.",
        homework: "Review three turn barrels.",
        leak: "Unclear turn sizing",
        grade: "B",
        confidence: 84,
        difficulty: 3,
        followUpSuggestions: ["Which size is best?"],
      }),
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  try {
    const result = await analyzeHandHistory(demoHands[2].hand);
    assert(result.ok, "Expected a successful AI response to remain successful.");
    assert(result.report.leak === "Unclear turn sizing", "Expected the live AI payload, not demo fallback content.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testNonSuccessAndExceptionPathsRemainUnavailable() {
  setApiKey("test-api-key");
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("unavailable", { status: 503 });
    const nonSuccess = await analyzeHandHistory(demoHands[0].hand);
    assert(!nonSuccess.ok && nonSuccess.error === unavailableMessage, "Expected non-2xx AI responses to fail safely.");

    globalThis.fetch = async () => { throw new Error("network details must stay private"); };
    const exception = await analyzeHandHistory(demoHands[0].hand);
    assert(!exception.ok && exception.error === unavailableMessage, "Expected network exceptions to fail safely.");
    assert(!exception.error.includes("network details"), "Expected internal exception details to stay private.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function run() {
  const originalApiKey = process.env.OPENAI_API_KEY;
  const originalQuotaFlag = process.env.ANALYSIS_QUOTA_ENABLED;
  try {
    await testRejectsMissingBlankAndWhitespaceApiKeys();
    await testRouteReturnsServiceUnavailableWithoutPersistingAResult();
    await testNormalAiSuccessPath();
    await testNonSuccessAndExceptionPathsRemainUnavailable();
    console.log("AI analysis safety tests passed");
  } finally {
    setApiKey(originalApiKey);
    if (originalQuotaFlag === undefined) delete process.env.ANALYSIS_QUOTA_ENABLED;
    else process.env.ANALYSIS_QUOTA_ENABLED = originalQuotaFlag;
  }
}

void run();
