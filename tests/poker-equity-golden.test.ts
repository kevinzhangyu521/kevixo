import { calculateHeadsUpEquity, evaluateBestHand } from "../lib/poker-lab/equity-engine";
import { calculateBrowserRangeEquity } from "../lib/poker-lab/browser-equity-engine";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

async function run() {
const categoryCases = [
  [["Ah", "Kh"], ["Qh", "Jh", "Th", "2c", "3d"], "Royal Flush"],
  [["9h", "8h"], ["7h", "6h", "5h", "2c", "3d"], "Straight Flush"],
  [["As", "Ad"], ["Ac", "Ah", "2d", "3c", "4s"], "Four of a Kind"],
  [["Ks", "Kd"], ["Kc", "2h", "2d", "7c", "8s"], "Full House"],
  [["Ah", "9h"], ["Kh", "7h", "3h", "2c", "4d"], "Flush"],
  [["As", "2d"], ["3c", "4h", "5s", "9d", "Td"], "Straight"],
  [["Qs", "Qd"], ["Qc", "2h", "5d", "8c", "9s"], "Three of a Kind"],
  [["Js", "Jd"], ["4c", "4h", "8d", "2c", "9s"], "Two Pair"],
  [["Ts", "Td"], ["2c", "5h", "8d", "9c", "Ks"], "Pair"],
  [["As", "Kd"], ["2c", "5h", "8d", "9c", "Js"], "High Card"],
] as const;
for (const [hole, board, category] of categoryCases) {
  assert(evaluateBestHand([...hole], [...board]).category === category, `${category} golden case must classify correctly`);
}
assert(evaluateBestHand(["As", "Kd"], ["Ac", "Qh", "9d", "7c", "2s"]).cards.includes("Kd"), "pair kicker must be retained in the verified best five cards");
let duplicateRejected = false;
try { evaluateBestHand(["As", "As"], ["2c", "3d", "4h", "5s", "6c"]); } catch { duplicateRejected = true; }
assert(duplicateRejected, "duplicate cards must be rejected");

const heroWins = await calculateHeadsUpEquity({ hero: ["Ah", "Ad"], opponent: ["Kc", "Kd"], board: ["2c", "3d", "4h", "5s", "9c"], method: { type: "exact" } });
assert(heroWins.win === 1 && heroWins.tie === 0 && heroWins.lose === 0 && heroWins.equity === 1, "complete-board winner must be exact");
const boardTie = await calculateHeadsUpEquity({ hero: ["2c", "3d"], opponent: ["4c", "5d"], board: ["As", "Ks", "Qs", "Js", "Ts"], method: { type: "exact" } });
assert(boardTie.win === 0 && boardTie.tie === 1 && boardTie.lose === 0 && boardTie.equity === 0.5, "public royal flush must split");

const exact = await calculateHeadsUpEquity({ hero: ["Ah", "As"], opponent: ["Kd", "Kc"], board: [], method: { type: "exact" } });
assert(Math.abs(exact.equity - 0.8125549) < 0.000001, "AA vs KK exact equity must match independent exhaustive reference");
const mc1 = await calculateHeadsUpEquity({ hero: ["Ah", "As"], opponent: ["Kd", "Kc"], board: [], method: { type: "monteCarlo", trials: 20000, seed: 20261204 } });
const mc2 = await calculateHeadsUpEquity({ hero: ["Ah", "As"], opponent: ["Kd", "Kc"], board: [], method: { type: "monteCarlo", trials: 20000, seed: 20261204 } });
assert(JSON.stringify(mc1) === JSON.stringify(mc2), "fixed seed Monte Carlo must reproduce exactly");
assert(Math.abs(mc1.equity - exact.equity) < 0.02, "Monte Carlo must stay within a stated two-point tolerance");
assert(Math.abs((mc1.win + mc1.tie + mc1.lose) - 1) < 0.000001, "win tie lose must sum to one");
assert(Math.abs(mc1.equity - (mc1.win + mc1.tie / 2)) < 0.000001, "heads-up equity must equal win plus half ties");
const browserExact = calculateBrowserRangeEquity({ hero: ["Ah", "Ad"], opponentCombos: [["Kc", "Kd"]], board: ["2c", "3d", "4h", "5s", "9c"], method: "exact", trials: 1, seed: 7 });
assert(browserExact.win === heroWins.win && browserExact.tie === heroWins.tie && browserExact.equity === heroWins.equity, "browser evaluator must agree with admitted engine on a complete board");
const browserTie = calculateBrowserRangeEquity({ hero: ["2c", "3d"], opponentCombos: [["4c", "5d"]], board: ["As", "Ks", "Qs", "Js", "Ts"], method: "exact", trials: 1, seed: 7 });
assert(browserTie.tie === 1 && browserTie.equity === 0.5, "browser evaluator must split a public-board royal flush");
const browserMc1 = calculateBrowserRangeEquity({ hero: ["Ah", "As"], opponentCombos: [["Kd", "Kc"]], board: [], method: "monteCarlo", trials: 20000, seed: 20261204 });
const browserMc2 = calculateBrowserRangeEquity({ hero: ["Ah", "As"], opponentCombos: [["Kd", "Kc"]], board: [], method: "monteCarlo", trials: 20000, seed: 20261204 });
assert(JSON.stringify(browserMc1) === JSON.stringify(browserMc2), "browser Monte Carlo must be reproducible with a fixed seed");
assert(Math.abs(browserMc1.equity - exact.equity) < 0.02, "browser Monte Carlo must remain within two points of independent exact enumeration");
console.log("poker equity golden tests passed");
}

void run();
