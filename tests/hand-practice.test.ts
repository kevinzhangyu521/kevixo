import assert from "node:assert/strict";
import { demoHands } from "../lib/demo-hands";
import { getHandPractice, gradeHandPractice } from "../lib/poker-lab/hand-practice";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";
import { findSupportedDecisionIndex } from "../lib/poker-lab/visualization";

const parsed = parsePokerStarsHand(demoHands[0].hand);
assert.ok(parsed.hand);
const replay = buildReplayLedger(parsed.hand);
const spot = findSupportedDecisionIndex(replay);
const snapshot = replay.snapshots[spot];
const exercise = getHandPractice(replay, spot, parsed.status);
assert.deepEqual(exercise, { pot: 3125, amountToCall: 1600, minimumEquity: 33.86 });
assert.equal(exercise?.minimumEquity, snapshot.math.potOddsPercent, "reuse the ledger's result");
assert.deepEqual(gradeHandPractice(" 33.86% ", 33.86), { estimate: 33.86, difference: 0 });
assert.deepEqual(gradeHandPractice("30", 33.86), { estimate: 30, difference: -3.86 });
assert.deepEqual(gradeHandPractice("37,25", 33.86), { estimate: 37.25, difference: 3.39 });
assert.deepEqual(gradeHandPractice("100", 33.86), { estimate: 100, difference: 66.14 });
assert.deepEqual(gradeHandPractice("0", 33.86), { estimate: 0, difference: -33.86 });
for (const input of ["", " ", "101", "-1", "1e1", "Infinity", "12..2", "12;5", "5.555"]) {
  assert.equal(gradeHandPractice(input, 33.86), null, `reject ${input}`);
}
assert.equal(getHandPractice(replay, spot, "limited"), null);
assert.equal(getHandPractice({ ...replay, status: "limited" }, spot, parsed.status), null);
assert.equal(getHandPractice(replay, 0, parsed.status), null);
assert.equal(getHandPractice(replay, -1, parsed.status), null);
assert.equal(getHandPractice(replay, replay.snapshots.length - 1, parsed.status), null);
assert.equal(getHandPractice(replay, 5, parsed.status), null, "multiway decision is not supported");

function changed(edit: (ledger: typeof replay) => void) {
  const copy = structuredClone(replay);
  edit(copy);
  return getHandPractice(copy, spot, parsed.status);
}
assert.equal(changed(c => { c.snapshots[spot + 1].action!.actor = "Opponent"; }), null, "not Hero’s turn");
assert.equal(changed(c => { c.snapshots[spot + 1].street = "showdown"; }), null, "no look-ahead across streets");
assert.equal(changed(c => { c.snapshots[spot].sidePots.push({ amount: 100, eligiblePlayers: ["Hero"] }); }), null);
assert.equal(changed(c => { c.snapshots[spot].players.find(p => p.isHero)!.remainingStack = 500; }), null, "call is not fully covered");
assert.equal(changed(c => { c.snapshots[spot].players.find(p => !p.isHero && p.status === "active")!.status = "all-in"; }), null);
assert.equal(changed(c => { c.snapshots[spot].chipConservation.valid = false; }), null);
assert.equal(changed(c => { c.snapshots[spot].math.potOddsPercent = undefined; }), null);
assert.equal(changed(c => { c.snapshots[spot].board.pop(); }), null, "incomplete public board");
assert.equal(changed(c => { c.snapshots[spot].players.find(p => !p.isHero && p.status === "active")!.visibleCards = ["As", "Kd"]; }), null);
console.log("hand practice: real ledger, eligibility, malformed inputs and signed percentage-point differences passed");
