import { demoHands } from "../lib/demo-hands";
import { buildReplayLedger } from "../lib/poker-lab/ledger";
import type { CanonicalHand } from "../lib/poker-lab/model";
import { parsePokerStarsHand } from "../lib/poker-lab/parser";
import { createDemoReport } from "../lib/demo-reports";
import { buildPotChart, findCoachingDecisionIndex, findSupportedDecisionIndex, getSeatPosition } from "../lib/poker-lab/visualization";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function testVisualModelsStayInsideTheirRealDataBounds() {
  const chart = buildPotChart([0, 0, 100, 100, 40], { left: 8, right: 92, top: 6, bottom: 42 });
  assert(chart.points.every(([x, y]) => x >= 8 && x <= 92 && y >= 6 && y <= 42), "pot chart points must remain inside the plot area");
  assert(chart.maxValue === 100 && chart.finalValue === 40, "pot chart must distinguish its peak from the post-award remainder");
  const zeroChart = buildPotChart([0], { left: 8, right: 92, top: 6, bottom: 42 });
  assert(zeroChart.points.length === 1 && zeroChart.points[0][0] === 50 && zeroChart.points[0][1] === 24, "single zero-pot snapshots must render at the plot center");

  const { hand } = parse(demoHands[0].hand);
  const replay = buildReplayLedger(hand);
  const supportedDecision = findSupportedDecisionIndex(replay);
  assert(supportedDecision > 0, "a supported heads-up decision must be selected instead of the initial snapshot");
  assert(replay.snapshots[supportedDecision].amountToCall > 0, "River Bluff Catch must focus the verified coaching decision");

  const heroSeat = getSeatPosition(2, 6, 2);
  assert(heroSeat.left === 50 && heroSeat.top > 85, "Hero must be fixed at the bottom of the table");
  const rotatedSeat = getSeatPosition(5, 6, 2);
  assert(rotatedSeat.top < 50, "other seats must rotate around Hero without changing seat identity");

  const expectedStreet: Record<string, string> = { "river-bluff-catch": "river", "missed-cbet": "turn", "turn-barrel": "turn", "thin-value": "turn", "three-bet-pot": "turn" };
  for (const demo of demoHands) {
    const demoReport = createDemoReport(demo.id);
    assert(demoReport, `${demo.id}: report must exist`);
    const demoReplay = buildReplayLedger(parse(demo.hand).hand);
    const focus = demoReplay.snapshots[findCoachingDecisionIndex(demoReplay, demoReport)];
    assert(focus.street === expectedStreet[demo.id], `${demo.id}: coaching focus must use the evidence-backed ${expectedStreet[demo.id]} decision`);
  }
}

function parse(input: string): { hand: CanonicalHand; issues: string[] } {
  const result = parsePokerStarsHand(input);
  assert(result.hand, `Expected parsed hand, got: ${result.issues.join("; ")}`);
  return { hand: result.hand, issues: result.issues };
}

const expectedActionPots: Record<string, number> = {
  "river-bluff-catch": 4725,
  "missed-cbet": 320,
  "turn-barrel": 3300,
  "thin-value": 1195,
  "three-bet-pot": 14600,
};

function testFiveDemosParseWithoutInventingMoney() {
  for (const demo of demoHands) {
    const parsed = parse(demo.hand);
    assert(parsed.hand.players.length === 6, `${demo.id}: expected six players`);
    assert(parsed.hand.actions.length > 12, `${demo.id}: actions must not be truncated`);
    const replay = buildReplayLedger(parsed.hand);
    assert(replay.status !== "unsupported", `${demo.id}: replay should be available`);
    assert(replay.maximumPot === expectedActionPots[demo.id], `${demo.id}: wrong action-derived pot`);
    const awards = parsed.hand.actions.filter((action) => action.kind === "award").reduce((sum, action) => sum + (action.amount ?? 0), 0);
    assert(parsed.hand.summaryPot === replay.maximumPot, `${demo.id}: summary must match action-derived pot`);
    assert(parsed.hand.summaryRake === replay.maximumPot - awards, `${demo.id}: rake must reconcile pot and awards`);
    assert(replay.status === "complete", `${demo.id}: corrected demo replay must be complete`);
    assert(replay.snapshots.every((snapshot) => snapshot.chipConservation.valid), `${demo.id}: chips must be conserved`);
  }
}

function testFiveDemosHaveLegalBlindAndActionOrder() {
  for (const demo of demoHands) {
    const { hand } = parse(demo.hand);
    const sb = hand.players.find((player) => player.position === "SB");
    const bb = hand.players.find((player) => player.position === "BB");
    const posts = hand.actions.filter((action) => action.kind === "post");
    assert(posts[0]?.actor === sb?.name && posts[0]?.amount === hand.smallBlind, `${demo.id}: SB must post first`);
    assert(posts[1]?.actor === bb?.name && posts[1]?.amount === hand.bigBlind, `${demo.id}: BB must post second`);
    const firstVoluntary = hand.actions.find((action) => action.street === "preflop" && action.kind !== "post");
    assert(firstVoluntary?.actor === hand.players.find((player) => player.position === "UTG")?.name, `${demo.id}: UTG must act first preflop`);
  }
}

function testRaiseToAndMultiWordPlayerNames() {
  const fixture = demoHands[0].hand
    .replaceAll("Villain", "Very Tough Villain")
    .replace("Seat 6: Very Tough Villain", "Seat 6: Very Tough Villain")
    .replace("Very Tough Villain calls $1.25", "Very Tough Villain calls $1.25");
  const { hand } = parse(fixture);
  const raise = hand.actions.find((action) => action.kind === "raise");
  const call = hand.actions.find((action) => action.actor === "Very Tough Villain" && action.kind === "call");
  assert(raise?.amountTo === 150 && raise.contribution === 150, "raise-to must preserve target and contribution");
  assert(call?.contribution === 100, "multi-word actor call must parse the additional amount");
}

function testDuplicateCardsAreRejected() {
  const duplicate = demoHands[0].hand.replace("[Qh 8s 4d]", "[As 8s 4d]");
  const result = parsePokerStarsHand(duplicate);
  assert(result.status === "unsupported", "duplicate cards must reject replay");
  assert(result.issues.some((issue) => issue.includes("Duplicate card")), "duplicate issue must be explicit");
}

function testUncalledReturnAndHiddenInformation() {
  const { hand } = parse(demoHands[1].hand);
  const replay = buildReplayLedger(hand);
  const returnSnapshot = replay.snapshots.find((snapshot) => snapshot.action?.kind === "return");
  assert(returnSnapshot?.pot === 320, "uncalled river bet must be returned from the pot");
  const preflop = replay.snapshots.find((snapshot) => snapshot.street === "preflop" && snapshot.action?.kind === "raise");
  assert(preflop?.board.length === 0, "future board must stay hidden preflop");
  assert(preflop?.players.every((player) => player.isHero || player.cards.length === 0), "future opponent cards must stay hidden");
}

function testPotOddsAndEffectiveStack() {
  const { hand } = parse(demoHands[0].hand);
  const replay = buildReplayLedger(hand);
  const beforeHeroCall = replay.snapshots.find((snapshot) => snapshot.action?.actor === "Villain" && snapshot.action.kind === "bet" && snapshot.street === "river");
  assert(beforeHeroCall?.amountToCall === 1600, "hero must face the river bet amount");
  assert(beforeHeroCall?.math.potOddsPercent === 33.86, "pot odds must be call / (pot + call)");
  assert(beforeHeroCall?.effectiveStack === 3060, "effective stack must use the shorter active stack after the bet");
  const terminal = replay.snapshots.at(-1);
  assert(terminal?.effectiveStack == null, "terminal state must not expose an effective stack");
  assert(terminal?.math.stackToPotRatio == null, "terminal state must not expose SPR");
}

function testIncompleteAndSidePotHandsFailSafely() {
  const incomplete = parsePokerStarsHand("PokerStars Hand #1: Hold'em No Limit ($1/$2 USD)\nSeat 1: Hero ($100)");
  assert(incomplete.status === "incomplete" && !incomplete.hand, "incomplete input must not invent a replay");

  const sidePot = demoHands[4].hand.replace("Villain ($203.00)", "Villain ($30.00)");
  const parsed = parsePokerStarsHand(sidePot);
  assert(parsed.status === "unsupported", "unsupported all-in/side-pot input must fail safely");

  const ante = demoHands[0].hand.replace("Slate posts small blind $0.25", "Nova posts the ante $0.05\nSlate posts small blind $0.25");
  const anteResult = parsePokerStarsHand(ante);
  assert(anteResult.status === "unsupported", "ante input must fail safely until it is included in the ledger");
}

function testHeadsUpAllInConservesChips() {
  const allInHand = `PokerStars Hand #9001: Hold'em No Limit ($0.50/$1.00 USD) - 2026/12/03 12:00:00 ET
Table 'Kevixo Test' 6-max Seat #1 is the button
Seat 1: Hero ($10.00)
Seat 2: Villain ($10.00)
Hero posts small blind $0.50
Villain posts big blind $1.00
*** HOLE CARDS ***
Dealt to Hero [As Ah]
Hero raises $9.00 to $10.00 and is all-in
Villain calls $9.00 and is all-in
*** FLOP *** [2c 7d Jh]
*** TURN *** [2c 7d Jh] [Qs]
*** RIVER *** [2c 7d Jh Qs] [3h]
*** SHOW DOWN ***
Villain shows [Kd Kc]
Hero shows [As Ah]
Hero collected $20.00 from pot
*** SUMMARY ***
Total pot $20.00 | Rake $0.00
Board [2c 7d Jh Qs 3h]`;
  const { hand } = parse(allInHand);
  const replay = buildReplayLedger(hand);
  assert(replay.maximumPot === 2000, `all-in pot must equal both starting stacks (got ${replay.maximumPot})`);
  assert(replay.snapshots.some((snapshot) => snapshot.players.every((player) => player.status === "all-in")), "both players must be marked all-in");
  const afterVillainAllIn = replay.snapshots.find((snapshot) => snapshot.action?.actor === "Villain" && snapshot.action.kind === "all-in");
  assert(afterVillainAllIn?.effectiveStack === 0, "remaining effective stack after a heads-up all-in must be zero");
  assert(replay.snapshots.every((snapshot) => snapshot.chipConservation.valid), "all-in replay must conserve chips");
}

function testReplayIsDeterministic() {
  const { hand } = parse(demoHands[3].hand);
  const left = JSON.stringify(buildReplayLedger(hand).snapshots);
  const right = JSON.stringify(buildReplayLedger(hand).snapshots);
  assert(left === right, "same hand must produce identical snapshots");
}

function run() {
  testVisualModelsStayInsideTheirRealDataBounds();
  testFiveDemosParseWithoutInventingMoney();
  testFiveDemosHaveLegalBlindAndActionOrder();
  testRaiseToAndMultiWordPlayerNames();
  testDuplicateCardsAreRejected();
  testUncalledReturnAndHiddenInformation();
  testPotOddsAndEffectiveStack();
  testIncompleteAndSidePotHandsFailSafely();
  testHeadsUpAllInConservesChips();
  testReplayIsDeterministic();
  console.log("poker lab tests passed");
}

run();
