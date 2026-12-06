import { demoHands } from "../lib/demo-hands";
import { createDemoReport } from "../lib/demo-reports";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";
import { createFullReviewMarkdown } from "../lib/full-review-export";
import { createScenario, acceptScenarioResult } from "../lib/poker-lab/what-if";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

function testExportIncludesFactsAndExcludesPrivateRawInputByDefault() {
  const parsed = parsePokerStarsHand(demoHands[0].hand);
  const report = createDemoReport(demoHands[0].id);
  assert(parsed.hand && report, "fixture must be valid");
  const markdown = createFullReviewMarkdown({ hand: parsed.hand, replay: buildReplayLedger(parsed.hand), report, source: "demo" });
  assert(markdown.includes("# Kevixo Poker Hand Review"), "export must have a clear title");
  assert(markdown.includes("## Action Timeline"), "export must include actions");
  assert(markdown.includes("## Mathematical Facts"), "export must include deterministic facts");
  assert(markdown.includes(report.keyLesson), "export must include coaching content");
  assert(markdown.includes("pre-generated sample"), "demo export must be disclosed");
  assert(!markdown.includes("PokerStars Hand #"), "raw hand history must be opt-in");
  assert(!markdown.includes("@"), "export must not contain email data");
  assert(markdown.includes("- Hero cards: A\u2660 Q\u2660"), "export must include known hero cards");
  assert(markdown.includes("- Blinds: $0.25 / $0.50"), "export must include blinds");
  assert(markdown.includes("- Decision point: River \u2014 Hero faces Call $16.00"), "export must identify the selected decision");
  assert(markdown.includes("- Pot before Hero's decision: $31.25"), "export must use the decision-before pot");
  assert(markdown.includes("- Hero contribution before decision: $7.50"), "export must use the contribution before the call");
  assert(markdown.includes("- Amount to call: $16.00"), "export must include the call amount");
  assert(markdown.includes("- Pot odds: 33.86%"), "export must include verified pot odds");
  assert(markdown.includes("does not adjust for the later $1.40 rake"), "export must disclose the rake timing assumption");
  assert(markdown.includes("- Final pot before rake: $47.25"), "export must separate final gross pot");
  assert(markdown.includes("- Rake: $1.40"), "export must include known rake");
  assert(markdown.includes("- Actual award: Opponent 4 collected $45.85"), "export must include anonymized award");
  assert(!markdown.includes("Unallocated pot"), "known rake must not be shown as an unexplained remainder");
}

function testRawInputRequiresExplicitChoice() {
  const parsed = parsePokerStarsHand(demoHands[1].hand);
  const report = createDemoReport(demoHands[1].id);
  assert(parsed.hand && report, "fixture must be valid");
  const markdown = createFullReviewMarkdown({ hand: parsed.hand, replay: buildReplayLedger(parsed.hand), report, source: "demo", includeRawHand: true });
  assert(markdown.includes("PokerStars Hand #"), "explicit choice must include raw input");
}

function testDefaultExportAnonymizesHandAndPlayerIdentifiers() {
  const privateHand = demoHands[0].hand.replaceAll("Nova", "Alice Realname").replaceAll("Villain", "bob@example.com");
  const parsed = parsePokerStarsHand(privateHand);
  const report = createDemoReport(demoHands[0].id);
  assert(parsed.hand && report, "private fixture must be valid");
  const markdown = createFullReviewMarkdown({ hand: parsed.hand, replay: buildReplayLedger(parsed.hand), report, source: "user_hand" });
  assert(!markdown.includes("Alice Realname"), "default export must hide player names");
  assert(!markdown.includes("bob@example.com"), "default export must hide email-like player names");
  assert(!markdown.includes(parsed.hand.id), "default export must hide hand identifiers");
  assert(markdown.includes("Opponent 1"), "default export must retain anonymous action attribution");
}

function testMathematicalAnalysisRequiresExplicitValidSnapshot() {
  const parsed = parsePokerStarsHand(demoHands[0].hand);
  const report = createDemoReport(demoHands[0].id);
  assert(parsed.hand && report, "fixture must be valid");
  const result = { win: .6, tie: .1, lose: .3, equity: .65, samples: 1000, exact: false, method: "Monte Carlo" as const, estimatedMargin: .03 };
  const markdown = createFullReviewMarkdown({ hand: parsed.hand, replay: buildReplayLedger(parsed.hand), report, source: "demo", selectedSnapshotIndex: 14, mathAnalysis: { key: "fixture", snapshotIndex: 14, mode: "range", assumption: "Equally weighted selected opponent combinations", selectedClasses: ["AA", "KK"], current: result, effectiveCombos: 10, blockedCombos: 2, seed: 42, journey: [{ street: "River", board: parsed.hand.board.flop, effectiveCombos: 10, blockedCombos: 2, result }] } });
  assert(markdown.includes("## User-selected Mathematical Analysis"), "opt-in export must include the math section");
  assert(markdown.includes("- Seed: 42") && markdown.includes("- Equity: 65.00%"), "export must retain reproducibility fields");
  assert(markdown.includes("post-session study results"), "export must retain the product boundary");
}

function testWhatIfExportIsOptInAndAnonymous() {
  const parsed = parsePokerStarsHand(demoHands[0].hand); const report = createDemoReport(demoHands[0].id);
  assert(parsed.hand && report, "fixture must be valid"); const replay = buildReplayLedger(parsed.hand);
  const scenario = createScenario({ id: "export", name: "Wider calling range", snapshotIndex: 14, street: "river", board: replay.snapshots[14].board, selectedClasses: ["AA", "KK"] });
  const result = { key: scenario.taskKey, snapshotIndex: 14, mode: "range" as const, assumption: "Equal weight", selectedClasses: ["AA", "KK"], current: { win: .5, tie: .1, lose: .4, equity: .55, samples: 1000, exact: false, method: "Monte Carlo" as const, estimatedMargin: .03 }, effectiveCombos: 10, blockedCombos: 2, seed: 1, journey: [] };
  const completed = acceptScenarioResult(scenario, result); assert(completed, "fixture result must attach");
  const defaultMarkdown = createFullReviewMarkdown({ hand: parsed.hand, replay, report, source: "demo" });
  assert(!defaultMarkdown.includes("What-If Scenarios"), "what-if export must be off by default");
  const included = createFullReviewMarkdown({ hand: parsed.hand, replay, report, source: "demo", whatIfScenarios: [completed] });
  assert(included.includes("## User-selected What-If Scenarios") && included.includes("range uncertainty excluded"), "opt-in export must include assumptions and limits");
  assert(!included.includes(parsed.hand.id) && !included.includes("PokerStars Hand #"), "what-if export must remain anonymous");
}

testExportIncludesFactsAndExcludesPrivateRawInputByDefault();
testRawInputRequiresExplicitChoice();
testDefaultExportAnonymizesHandAndPlayerIdentifiers();
testMathematicalAnalysisRequiresExplicitValidSnapshot();
testWhatIfExportIsOptInAndAnonymous();
console.log("full review export tests passed");
