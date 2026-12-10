import { POST } from "../app/api/analyze/route";
import { demoHands } from "../lib/demo-hands";
import { analyzeHandHistory, answerFollowUpQuestion, demoReportPreview } from "../services/ai";
import { readFileSync } from "node:fs";
import { createAnonymousAnalysisIdentity } from "../lib/anonymous-analysis-identity";
import { budgetSubject } from "../lib/ai-budget";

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
  const userHand = demoHands[2].hand.replace("Kevixo Gamma", "Kevixo Gamma User");
  const response = await POST(new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ handHistory: userHand }),
  }));
  const body = await response.json() as { error?: string; code?: string };

  assert(response.status === 503, "Expected a missing key to return HTTP 503.");
  assert(body.error === unavailableMessage, "Expected the safe unavailable message from the route.");
  assert(body.code === "analysis_unavailable", "Expected a stable unavailable response code.");
  assert(!response.headers.has("set-cookie"), "Expected no anonymous quota cookie when quota is closed.");
}

const verifiedSubject = "a".repeat(64);

function configureBudgetedAiFixture() {
  const input = {
    OPENAI_API_KEY: " test-api-key ",
    OPENAI_MODEL: "gpt-6-luna",
    AI_COACHING_SERVER_ENABLED: "true",
    NEXT_PUBLIC_AI_COACHING_ENABLED: "true",
    AI_BUDGET_ENABLED: "true",
    ANALYSIS_QUOTA_ENABLED: "true",
    ANALYSIS_ANONYMOUS_COOKIE_SECRET: "test-only-long-cookie-secret-disconnected",
    AI_BUDGET_EMERGENCY_STOP: "false",
    AI_BUDGET_DAILY_MICRODOLLARS: "1000000",
    AI_BUDGET_MONTHLY_MICRODOLLARS: "10000000",
    NEXT_PUBLIC_SUPABASE_URL: "https://fixture.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "offline-fixture-role-key",
  };
  const original = Object.fromEntries(Object.keys(input).map((key) => [key, process.env[key]]));
  Object.assign(process.env, input);
  return () => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

async function testNormalAiSuccessPath() {
  const restoreEnv = configureBudgetedAiFixture();
  const operations: string[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "https://fixture.supabase.co/rest/v1/rpc/kevixo_ai_budget_reserve") {
      operations.push("reserve");
      assert(JSON.parse(String(init?.body)).p_subject === verifiedSubject, "Expected only verified budget subject.");
      return Response.json(true);
    }
    if (url === "https://fixture.supabase.co/rest/v1/rpc/kevixo_ai_budget_finish") {
      operations.push("finish");
      return Response.json(true);
    }
    assert(url === "https://api.openai.com/v1/responses", "Unexpected fixture request");
    operations.push("provider");
    const request = JSON.parse(String(init?.body));
    assert(request.model === "gpt-6-luna" && request.service_tier === "default", "Expected allowlisted standard model");
    assert(request.max_output_tokens === 1500 && request.store === false, "Expected bounded, non-stored review");
    const headers = new Headers(init?.headers);
    assert(headers.get("authorization") === "Bearer test-api-key", "Expected a trimmed server API key.");
    return new Response(JSON.stringify({
      usage: { input_tokens: 3000, output_tokens: 700 },
      service_tier: "default",
      status: "completed",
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
    const result = await analyzeHandHistory(demoHands[2].hand, verifiedSubject);
    assert(result.ok, "Expected a successful AI response to remain successful.");
    assert(operations.join(",") === "reserve,provider,finish", "Expected only one provider call after admission.");
    assert(result.report.leak === "Unclear turn sizing", "Expected the live AI payload, not demo fallback content.");
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
}

async function testNonSuccessAndExceptionPathsRemainUnavailable() {
  const restoreEnv = configureBudgetedAiFixture();
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  const permit = "https://fixture.supabase.co/rest/v1/rpc/kevixo_ai_budget_reserve";
  const live = "https://api.openai.com/v1/responses";
  try {
    globalThis.fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url === permit) return Response.json(true);
      if (url === live) return new Response("unavailable", { status: 503 });
      throw new Error("Unexpected fixture request");
    };
    const nonSuccess = await analyzeHandHistory(demoHands[0].hand, verifiedSubject);
    assert(!nonSuccess.ok && nonSuccess.error === unavailableMessage, "Expected non-2xx AI responses to fail safely.");

    globalThis.fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url === permit) return Response.json(true);
      throw new Error("network details must stay private");
    };
    const exception = await analyzeHandHistory(demoHands[0].hand, verifiedSubject);
    assert(!exception.ok && exception.error === unavailableMessage, "Expected network exceptions to fail safely.");
    assert(!exception.error.includes("network details"), "Expected internal exception details to stay private.");
    assert(calls.join(",") === [permit, live, permit, live].join(","), "Ambiguous usage must not settle or retry.");
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
}

async function testFollowUpBudgetAndInputLimit() {
  const restoreEnv = configureBudgetedAiFixture();
  const originalFetch = globalThis.fetch;
  const handHistory = demoHands[0].hand;
  const report = { ...demoReportPreview, reviewId: "sample", confidence: 80, difficulty: 3 };
  let calls = 0;
  try {
    globalThis.fetch = async (input, init) => {
      calls++;
      const url = String(input);
      if (url.startsWith("https://fixture.supabase.co/rest/v1/rpc/kevixo_ai_budget_")) return Response.json(true);
      assert(url === "https://api.openai.com/v1/responses", "Unexpected fixture request");
      const request = JSON.parse(String(init?.body));
      assert(request.max_output_tokens === 500, "Expected the lower follow-up token cap.");
      return Response.json({ output_text: "Fold.", usage: { input_tokens: 2000, output_tokens: 300 } });
    };
    const oversized = await answerFollowUpQuestion({ handHistory, report, question: "🎴".repeat(6000), subject: verifiedSubject });
    assert(!oversized.ok && calls === 0, "Oversized prompts must be rejected before entering budget or provider queue.");
    const result = await answerFollowUpQuestion({ handHistory, report, question: "How can I practice this?", subject: verifiedSubject });
    assert(result.ok && Number(calls) === 3, "Normal follow-up should reserve, invoke once and settle.");
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
}

async function testFollowUpRequiresVerifiedIdentityAndBoundsPostedBody() {
  const restoreEnv = configureBudgetedAiFixture();
  const originalFetch = globalThis.fetch;
  const guest = createAnonymousAnalysisIdentity({
    cookieHeader: null, secret: process.env.ANALYSIS_ANONYMOUS_COOKIE_SECRET,
  });
  const report = { ...demoReportPreview, reviewId: "sample", confidence: 80, difficulty: 3 };
  const requestOf = (request: object, cookie?: string) => new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: cookie ? { cookie } : undefined,
    body: JSON.stringify(request),
  });
  const request = { handHistory: demoHands[0].hand, report, question: "How can I practice this?", visitorId: "not-authority" };
  let calls = 0;
  try {
    globalThis.fetch = async (input, init) => {
      calls++;
      const url = String(input);
      if (url.endsWith("/kevixo_ai_budget_reserve")) {
        assert(JSON.parse(String(init?.body)).p_subject === budgetSubject("guest", guest.subjectHash), "Expected signed cookie scope.");
        return Response.json(true);
      }
      if (url.endsWith("/kevixo_ai_budget_finish")) return Response.json(true);
      assert(url === "https://api.openai.com/v1/responses", "Unexpected fixture request");
      return Response.json({ output_text: "Fold.", usage: { input_tokens: 1000, output_tokens: 300 } });
    };
    assert((await POST(requestOf({ ...request, question: "x".repeat(32769) }))).status === 400, "Oversized body fails early.");
    assert((await POST(requestOf(request))).status === 401, "An arbitrary report does not grant a spend identity.");
    assert(calls === 0, "Neither rejected request may reach budget or provider.");
    assert((await POST(requestOf(request, guest.setCookie))).status === 200, "Verified anonymous user may follow up.");
    assert(Number(calls) === 3, "Verified follow-up reserves, calls and settles only once.");
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnv();
  }
}

async function testDemoContinuesWhenAuthLookupFails() {
  setApiKey("test-api-key");
  process.env.ANALYSIS_QUOTA_ENABLED = "true";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-valid-supabase-url";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  const originalFetch = globalThis.fetch;
  let externalCalls = 0;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("A fixed demo report must not call an external service.");
  };

  try {
    const response = await POST(new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: {
        authorization: "Bearer session-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ handHistory: demoHands[0].hand }),
    }));
    assert(response.status === 200, "Expected a built-in demo not to depend on the auth service.");
    assert(externalCalls === 0, "Expected a built-in demo not to call OpenAI or Supabase after auth failure.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function testOnlyInvalidInputUsesHandCompletionAssistant() {
  const reviewPage = readFileSync(new URL("../app/review/page.tsx", import.meta.url), "utf8");
  assert(
    /analysisErrorCode === "invalid_input"[\s\S]{0,120}<HandCompletionAssistant/.test(reviewPage),
    "Expected only invalid-input responses to render the hand-completion assistant.",
  );
}

async function run() {
  const originalApiKey = process.env.OPENAI_API_KEY;
  const originalQuotaFlag = process.env.ANALYSIS_QUOTA_ENABLED;
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalSupabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    await testRejectsMissingBlankAndWhitespaceApiKeys();
    await testRouteReturnsServiceUnavailableWithoutPersistingAResult();
    await testNormalAiSuccessPath();
    await testNonSuccessAndExceptionPathsRemainUnavailable();
    await testFollowUpBudgetAndInputLimit();
    await testFollowUpRequiresVerifiedIdentityAndBoundsPostedBody();
    await testDemoContinuesWhenAuthLookupFails();
    testOnlyInvalidInputUsesHandCompletionAssistant();
    console.log("AI analysis safety tests passed");
  } finally {
    setApiKey(originalApiKey);
    if (originalQuotaFlag === undefined) delete process.env.ANALYSIS_QUOTA_ENABLED;
    else process.env.ANALYSIS_QUOTA_ENABLED = originalQuotaFlag;
    if (originalSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    if (originalSupabaseAnonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseAnonKey;
  }
}

void run();
