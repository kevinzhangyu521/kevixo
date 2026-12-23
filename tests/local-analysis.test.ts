import { readFileSync } from "node:fs";
import { demoHands } from "../lib/demo-hands";
import { createLocalAnalysis } from "../lib/local-analysis";
import { isAiCoachingAvailable } from "../lib/service-availability";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function testLocalAnalysisBuildsARealReplayWithoutAi() {
  const result = createLocalAnalysis(demoHands[2].hand);
  assert(result.ok, "a valid PokerStars hand must create a local analysis");
  assert(result.hand.platform === "PokerStars", "the canonical parser must remain the data source");
  assert(result.replay.snapshots.length > 5, "the deterministic ledger must provide replay snapshots");
  assert(result.summary.finalPot > 0, "the summary must use the action-derived pot");
  assert(result.summary.decisionSnapshotIndex > 0, "local analysis must select a deterministic supported decision");
  assert(!("report" in result), "local analysis must not fabricate a coaching report");
}

function testLocalAnalysisFailsSafelyAndPreservesAnActionableReason() {
  const result = createLocalAnalysis("not a supported hand");
  assert(!result.ok, "unsupported input must fail locally");
  assert(/PokerStars|header|hand/i.test(result.error), "the local error must explain what input is needed");
}

function testLocalModeNeverUsesTheAiEndpointOrAiEvents() {
  const page = readFileSync("app/review/page.tsx", "utf8");
  const helper = readFileSync("lib/local-analysis.ts", "utf8");
  assert(/Analyze Hand — Free/.test(page), "the Review page must expose the local-first action");
  assert(/No AI credits required/.test(page), "the local-first action must explain its zero-credit behavior");
  assert(/handleLocalAnalysis/.test(page), "the Review page must use a separate local handler");
  assert(/flex flex-wrap gap-3/.test(page), "the local and AI actions must wrap safely on narrow mobile screens");
  assert(!/fetch\(|\/api\/analyze|analyze_succeeded|review_completed/.test(helper), "the local analysis module must not call AI or emit AI conversion events");
}

function testSuccessfulLocalAnalysisHasAReplayFocusTarget() {
  const page = readFileSync("app/review/page.tsx", "utf8");
  assert(/if \(!localAnalysis \|\| !target\) return;/.test(page), "do not navigate without a successful local result and mounted target");
  assert(/target\.focus\(\{ preventScroll: true \}\)/.test(page), "keyboard focus must follow the local result");
  assert(/target\.scrollIntoView\(/.test(page), "successful local analysis must bring its replay into view");
}

function testAiSalesAreClosedWhileExistingBillingManagementStaysSeparate() {
  const checkoutRoute = readFileSync("app/api/billing/checkout/route.ts", "utf8");
  const pricing = readFileSync("app/pricing/page.tsx", "utf8");
  const home = readFileSync("app/page.tsx", "utf8");
  const profile = readFileSync("app/profile/page.tsx", "utf8");
  assert(isAiCoachingAvailable() === false, "AI coaching must be explicitly unavailable during zero-cost validation");
  assert(isAiCoachingAvailable(" true ") === true, "AI coaching must be recoverable only through an explicit true configuration");
  assert(/isAiCoachingAvailable/.test(checkoutRoute), "the server checkout route must enforce service availability");
  assert(/AI coaching is (?:currently unavailable|paused)/.test(pricing), "Pricing must not promise immediate unavailable coaching");
  assert(!/Coach is available for \$9\.99\/month/.test(home + profile), "public purchase copy must not claim paused Coach sales are available");
}

testLocalAnalysisBuildsARealReplayWithoutAi();
testLocalAnalysisFailsSafelyAndPreservesAnActionableReason();
testLocalModeNeverUsesTheAiEndpointOrAiEvents();
testSuccessfulLocalAnalysisHasAReplayFocusTarget();
testAiSalesAreClosedWhileExistingBillingManagementStaysSeparate();
console.log("local analysis tests passed");
