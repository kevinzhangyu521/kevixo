import { demoHands } from "../lib/demo-hands";
import { createDemoReport } from "../lib/demo-reports";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";
import { createFullReviewMarkdown } from "../lib/full-review-export";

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
  assert(markdown.includes("- Hero contribution before decision: $7.25"), "export must use the contribution before the call");
  assert(markdown.includes("- Amount to call: $16.00"), "export must include the call amount");
  assert(markdown.includes("- Pot odds: 33.86%"), "export must include verified pot odds");
  assert(markdown.includes("does not adjust for the later $1.40 rake"), "export must disclose the rake timing assumption");
  assert(markdown.includes("- Final pot before rake: $47.25"), "export must separate final gross pot");
  assert(markdown.includes("- Rake: $1.40"), "export must include known rake");
  assert(markdown.includes("- Actual award: Opponent 5 collected $45.85"), "export must include anonymized award");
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

testExportIncludesFactsAndExcludesPrivateRawInputByDefault();
testRawInputRequiresExplicitChoice();
testDefaultExportAnonymizesHandAndPlayerIdentifiers();
console.log("full review export tests passed");
