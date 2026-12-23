import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { POST } from "../app/api/analyze/route";
import { demoHands, legacyDemoHands } from "../lib/demo-hands";
import { createDemoReport, hasDemoReport } from "../lib/demo-reports";
import type { CoachingReport } from "../services/ai";

type DemoResponse = {
  ok?: boolean;
  report?: CoachingReport;
  analysisSource?: "demo" | "user_hand";
  error?: string;
};

function demoRequest(handHistory: string, extra: Record<string, unknown> = {}) {
  return new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ handHistory, ...extra }),
  });
}

function assertCompleteReport(report: CoachingReport | undefined, demoId: string) {
  assert(report, `Expected ${demoId} to return a report.`);
  for (const field of [
    "reviewId",
    "keyLesson",
    "biggestMistake",
    "betterDecision",
    "why",
    "evidence",
    "coachNote",
    "homework",
    "leak",
    "grade",
  ] as const) {
    assert.equal(typeof report[field], "string", `Expected ${demoId}.${field} to be a string.`);
    assert(report[field].length > 0, `Expected ${demoId}.${field} not to be empty.`);
  }
  assert(report.reviewId.startsWith(`demo-${demoId}`), `Expected ${demoId} to use a demo review ID.`);
  assert(report.nextTimeChecklist.length > 0, `Expected ${demoId} to include a checklist.`);
  assert(report.followUpSuggestions.length > 0, `Expected ${demoId} to include follow-up suggestions.`);
  assert(Number.isFinite(report.confidence), `Expected ${demoId} confidence to be numeric.`);
  assert(Number.isFinite(report.difficulty), `Expected ${demoId} difficulty to be numeric.`);
}

async function testEveryBuiltInDemoReturnsACompleteZeroCostReport() {
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("A built-in demo must not call an external service.");
  };

  try {
    for (const demo of demoHands) {
      const response = await POST(demoRequest(demo.hand));
      const body = await response.json() as DemoResponse;
      assert.equal(response.status, 200, `Expected ${demo.id} to succeed.`);
      assert.equal(body.ok, true);
      assert.equal(body.analysisSource, "demo");
      assertCompleteReport(body.report, demo.id);
    }
    assert.equal(externalCalls, 0, "Expected all built-in demos to avoid OpenAI and Supabase.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testRepeatedAndConcurrentDemoRequestsNeverCallOpenAi() {
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("Demo replay reached an external service.");
  };

  try {
    const repeated = [];
    for (let index = 0; index < 100; index += 1) {
      repeated.push(await POST(demoRequest(demoHands[0].hand)));
    }
    assert(repeated.every((response) => response.status === 200), "Expected 100 demo replays to use static reports.");

    const concurrent = await Promise.all(
      Array.from({ length: 25 }, () => POST(demoRequest(demoHands[1].hand))),
    );
    assert(concurrent.every((response) => response.status === 200), "Expected concurrent demos to use static reports.");
    assert.equal(externalCalls, 0, "Expected zero external calls across repeated and concurrent demos.");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testExactLegacyDemoTextsRemainZeroCostSamples() {
  let externalCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("A registered historical demo must not call an external service.");
  };
  try {
    for (const demo of legacyDemoHands) {
      const response = await POST(demoRequest(demo.hand));
      const body = await response.json() as DemoResponse;
      assert.equal(response.status, 200, `Expected legacy ${demo.id} to remain recognized.`);
      assert.equal(body.analysisSource, "demo");
      assertCompleteReport(body.report, demo.id);
    }
    assert.equal(externalCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function testModifiedOrClientClaimedDemoCannotBypassRealHandProtection() {
  const originalQuota = process.env.ANALYSIS_QUOTA_ENABLED;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalFetch = globalThis.fetch;
  let externalCalls = 0;
  process.env.ANALYSIS_QUOTA_ENABLED = "true";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-valid-supabase-url";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  globalThis.fetch = async () => {
    externalCalls += 1;
    throw new Error("A protected real-hand request should fail before external analysis.");
  };

  try {
    const changedHand = demoHands[0].hand.replace("Hero calls $16.00", "Hero folds");
    const response = await POST(new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: {
        authorization: "Bearer unavailable-auth-session",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        handHistory: changedHand,
        demo: true,
        source: "demo",
        review_type: "demo",
      }),
    }));
    assert.equal(response.status, 503, "Expected a modified demo to retain real-hand auth protection.");
    assert.equal(externalCalls, 0, "Expected the protected request not to reach OpenAI.");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalQuota === undefined) delete process.env.ANALYSIS_QUOTA_ENABLED;
    else process.env.ANALYSIS_QUOTA_ENABLED = originalQuota;
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalAnonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnonKey;
  }
}

function testReviewUiLabelsSamplesAndKeepsErrorClassification() {
  const source = readFileSync(new URL("../app/review/page.tsx", import.meta.url), "utf8");
  assert.match(source, /Sample Analysis/);
  assert.match(source, /This is a pre-generated example, not a new AI report\. AI coaching is paused; submit a completed hand for free Local Analysis instead\./);
  assert.match(source, /analysisErrorCode === "invalid_input"[\s\S]{0,120}<HandCompletionAssistant/);
  assert.match(source, /<AnalysisUnavailable message=\{error\}/);
  assert.match(source, /const completedSource = payload\.analysisSource \?\? analysisSource/);
  assert.match(source, /trackReviewCompleted\(payload\.report, completedSource\)/);
  assert.match(source, /analysis_source: completedSource/);
  assert.match(source, /setIsReportPersisted\(Boolean\(payload\.reviewPersisted\)\)/);
  assert.match(source, /isAccountConnected && isReportPersisted/);
  assert.doesNotMatch(source, /<CardTitle>Confidence<\/CardTitle>/, "Expected AI confidence not to be presented as a calibrated probability.");

  const catchBlock = source.slice(source.indexOf("} catch (caughtError) {"), source.indexOf("} finally {"));
  assert.doesNotMatch(catchBlock, /setHandHistory/, "Expected service errors to preserve the submitted hand.");
}

function testAnonymousDemoCannotCreateOwnedServerHistory() {
  const route = readFileSync(new URL("../app/api/analyze/route.ts", import.meta.url), "utf8");
  assert.match(route, /if \(!isDemo \|\| userId\) \{[\s\S]*await insertHandReview/);
  assert.match(route, /analysisSource: isDemo \? "demo" : "user_hand"/);
  assert.match(route, /reviewPersisted = true/);
  assert.match(route, /reviewPersisted \}/);
  assert.match(route, /const demo = findDemoHand\(normalizedHandHistory\)/);
}

function testEveryReportMatchesItsHandAndMissingReportsFailClosed() {
  const expectedEvidence: Record<string, string> = {
    "river-bluff-catch": "river",
    "missed-cbet": "ace-high",
    "turn-barrel": "large turn",
    "thin-value": "KJ",
    "three-bet-pot": "pocket kings",
  };

  for (const demo of demoHands) {
    assert.equal(hasDemoReport(demo.id), true, `Expected ${demo.id} to have a fixed report.`);
    const report = createDemoReport(demo.id);
    assertCompleteReport(report, demo.id);
    assert(
      JSON.stringify(report).toLowerCase().includes(expectedEvidence[demo.id].toLowerCase()),
      `Expected ${demo.id} report content to reference evidence from its matching hand.`,
    );
  }

  assert.equal(createDemoReport("missing-demo", {}), undefined, "Expected a missing report to fail closed.");
}

async function run() {
  const originalQuota = process.env.ANALYSIS_QUOTA_ENABLED;
  const originalApiKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  process.env.ANALYSIS_QUOTA_ENABLED = "true";
  try {
    await testEveryBuiltInDemoReturnsACompleteZeroCostReport();
    await testRepeatedAndConcurrentDemoRequestsNeverCallOpenAi();
    await testExactLegacyDemoTextsRemainZeroCostSamples();
    await testModifiedOrClientClaimedDemoCannotBypassRealHandProtection();
    testEveryReportMatchesItsHandAndMissingReportsFailClosed();
    testReviewUiLabelsSamplesAndKeepsErrorClassification();
    testAnonymousDemoCannotCreateOwnedServerHistory();
    console.log("zero-cost demo analysis tests passed");
  } finally {
    if (originalQuota === undefined) delete process.env.ANALYSIS_QUOTA_ENABLED;
    else process.env.ANALYSIS_QUOTA_ENABLED = originalQuota;
    if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalApiKey;
  }
}

void run();
