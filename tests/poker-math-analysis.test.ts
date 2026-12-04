import { showdown } from "pi-poker-eval";
import { compareSeven, holdemDeck } from "../lib/poker-lab/browser-equity-engine";
import { calculateMathAnalysis, calculateRiverExplorer, getAnalysisSupport, isCurrentAnalysis, validateKnownOpponentHand } from "../lib/poker-lab/math-analysis";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const dead = ["Ah", "Kh", "Qh", "Jh", "2c", "3d"];
assert(validateKnownOpponentHand(["As", "Ad"], dead), "legal known hand must pass");
assert(!validateKnownOpponentHand(["Ah", "Ad"], dead), "known hand must reject a Hero duplicate");
assert(!validateKnownOpponentHand(["1h", "Ad"], dead), "known hand must reject an illegal card");

const river = calculateRiverExplorer({ hero: ["Ah", "Kh"], board: ["Qh", "Jh", "2c", "3d"], mode: "known_hand", selectedClasses: [], knownOpponent: ["As", "Ad"] });
assert(river.outcomes.length === 44, "known opponent turn analysis must expose 44 legal river cards");
assert(Math.abs(river.outcomes.reduce((sum, outcome) => sum + outcome.probability, 0) - 1) < 1e-12, "conditional river probabilities must sum to one");
const tenHearts = river.outcomes.find((outcome) => outcome.card === "Th");
assert(tenHearts?.category === "Straight Flush" && tenHearts.improved && tenHearts.result.win === 1, "royal-flush river must be a winning improvement");
assert(river.outcomes.some((outcome) => outcome.improved && outcome.potentiallyDirty), "improvements that do not always win must be marked potentially dirty");

const analysis = calculateMathAnalysis({ key: "range:river", snapshotIndex: 14, hero: ["As", "Qs"], currentBoard: ["Qh", "8s", "4d", "9s", "2c"], streetBoards: [{ street: "Preflop", board: [] }, { street: "Flop", board: ["Qh", "8s", "4d"] }, { street: "Turn", board: ["Qh", "8s", "4d", "9s"] }, { street: "River", board: ["Qh", "8s", "4d", "9s", "2c"] }], mode: "range", selectedClasses: ["AA", "KK", "QQ", "AKs", "AQs", "AKo"], trials: 4000, seed: 44 });
assert(analysis.journey.length === 4, "equity journey must contain all requested streets");
assert(analysis.journey[0].board.length === 0 && analysis.journey[1].board.length === 3 && analysis.journey[2].board.length === 4, "each street must use only its then-known board");
assert(analysis.journey.every((point) => point.effectiveCombos > 0), "each street must report effective combinations");
assert(isCurrentAnalysis(analysis, "range:river", 14) && !isCurrentAnalysis(analysis, "changed", 14), "stale task keys must be rejected");

assert(getAnalysisSupport({ game: "NLHE", heroCards: 2, activeOpponents: 2, sidePots: 0 })?.includes("multiway"), "multiway must safely degrade");
assert(getAnalysisSupport({ game: "NLHE", heroCards: 2, activeOpponents: 1, sidePots: 1 })?.includes("side-pot"), "side pot must safely degrade");
assert(getAnalysisSupport({ game: "NLHE", heroCards: 2, activeOpponents: 1, sidePots: 0 }) === undefined, "heads-up all-in remains supported");

let emptyRangeRejected = false;
try { calculateMathAnalysis({ key: "empty", snapshotIndex: 0, hero: ["As", "Ks"], currentBoard: [], streetBoards: [], mode: "range", selectedClasses: [], trials: 1000, seed: 1 }); } catch { emptyRangeRejected = true; }
assert(emptyRangeRejected, "empty range must fail safely");

// Differential sample: independently shuffle legal complete boards and compare winners with PokerInfra.
let state = 9173;
function random() { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }
for (let sample = 0; sample < 20; sample += 1) {
  const cards = [...holdemDeck];
  for (let index = cards.length - 1; index > 0; index -= 1) { const swap = Math.floor(random() * (index + 1)); [cards[index], cards[swap]] = [cards[swap], cards[index]]; }
  const hero: [string, string] = [cards[0], cards[1]]; const opponent: [string, string] = [cards[2], cards[3]]; const board = cards.slice(4, 9);
  const ours = Math.sign(compareSeven([...hero, ...board], [...opponent, ...board]));
  const reference = showdown("NLH", board, [hero, opponent]).winners;
  const expected = reference.length === 2 ? 0 : reference[0] === 0 ? 1 : -1;
  assert(ours === expected, `differential showdown ${sample + 1} must match PokerInfra`);
}
console.log("poker math analysis tests passed");
