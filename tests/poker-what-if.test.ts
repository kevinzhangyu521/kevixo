import { createScenario, duplicateScenario, renameScenario, resetScenario, updateScenario, acceptScenarioResult, validateHypotheticalBoard, comparableScenarioGroup } from "../lib/poker-lab/what-if";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const original = createScenario({ id: "one", name: "Tight range", snapshotIndex: 7, street: "turn", board: ["Qs", "8d", "4c", "9h"], selectedClasses: ["AA", "KK"] });
const copied = duplicateScenario(original, "two");
assert(copied.id === "two" && copied.name === "Tight range copy", "duplicate must get an independent identity");
const changed = updateScenario(copied, { selectedClasses: ["AA"] });
assert(original.selectedClasses.length === 2, "scenario updates must not mutate another scenario");
assert(changed.result === undefined && changed.taskKey !== copied.taskKey, "assumption changes must invalidate results");
assert(renameScenario(changed, "  River test  ").name === "River test", "rename must normalize whitespace");
assert(resetScenario(changed).selectedClasses.length === 2, "reset must restore original assumptions");
const result = { key: changed.taskKey, snapshotIndex: 7, mode: "range" as const, assumption: "Equal weight", selectedClasses: ["AA"], current: { win: .5, tie: .1, lose: .4, equity: .55, samples: 1000, exact: false, method: "Monte Carlo" as const, estimatedMargin: .03 }, effectiveCombos: 6, blockedCombos: 0, seed: 1, journey: [] };
assert(acceptScenarioResult(changed, result)?.result === result, "current result must be accepted");
assert(acceptScenarioResult(updateScenario(changed, { selectedClasses: ["KK"] }), result) === undefined, "stale result must be rejected");
assert(validateHypotheticalBoard(["Qs", "8d", "4c"], ["9h"], ["As", "Ad"]).valid, "legal future card must pass");
assert(!validateHypotheticalBoard(["Qs", "8d", "4c"], ["As"], ["As", "Ad"]).valid, "Hero duplicate must fail");
assert(!validateHypotheticalBoard(["Qs", "8d", "4c"], ["Qs"], ["As", "Ad"]).valid, "board duplicate must fail");
assert(comparableScenarioGroup([original, copied]).compatible, "same state is directly comparable");
assert(!comparableScenarioGroup([original, createScenario({ id: "three", name: "Flop", snapshotIndex: 4, street: "flop", board: ["Qs", "8d", "4c"], selectedClasses: ["AA"] })]).compatible, "different states need disclosure");
console.log("poker what-if tests passed");
