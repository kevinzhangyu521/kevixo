import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EquityRangeLab } from "../components/equity-range-lab";
import { demoHands } from "../lib/demo-hands";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const parsed = parsePokerStarsHand(demoHands[0].hand);
assert(parsed.hand, "demo must parse");
const replay = buildReplayLedger(parsed.hand);
const snapshot = replay.snapshots.find((item) => item.street === "river" && item.amountToCall > 0);
assert(snapshot, "river decision must exist");
const html = renderToStaticMarkup(<EquityRangeLab hand={parsed.hand} snapshot={snapshot} />);
assert(html.includes("Equity &amp; Range Lab"), "lab title must render server-readable text");
assert(html.includes("13 by 13 opponent range matrix"), "range matrix must be accessible");
assert((html.match(/aria-pressed=/g) ?? []).length === 169, "all 169 range classes must render");
assert(html.includes("not a solver"), "product boundary must be explicit");
assert(html.includes("1,326"), "range denominator must be defined");
assert(html.includes('translate="no"'), "poker mathematics must be protected from browser translation");
assert(html.includes("Equity Journey") && html.includes("Improvement &amp; Outs"), "remaining Phase 2 analysis panels must be available");
assert(html.includes("Known Opponent Hand"), "known-hand mode must be explicit and separate from range mode");
console.log("equity range UI tests passed");
