import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WhatIfLab } from "../components/what-if-lab";
import { demoHands } from "../lib/demo-hands";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const parsed = parsePokerStarsHand(demoHands[0].hand); assert(parsed.hand, "demo must parse");
const replay = buildReplayLedger(parsed.hand);
const html = renderToStaticMarkup(<WhatIfLab hand={parsed.hand} snapshot={replay.snapshots[8]} />);
assert(html.includes("What-If Lab"), "workbench must be present");
assert(html.includes("Scenario 1") && html.includes("Scenario 2") && html.includes("Scenario 3"), "three scenarios must be available");
assert(html.includes("Original recorded hand") && html.includes("Read-only"), "facts must be distinguished");
assert(html.includes("Opponent Range") && html.includes("Known Opponent Hand"), "modes must remain isolated");
assert(html.includes("not EV") && html.includes("Post-session"), "safety boundary must be visible");
console.log("what-if UI tests passed");
