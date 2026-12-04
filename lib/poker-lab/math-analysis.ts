import { calculateBrowserRangeEquity, handCategory, holdemDeck } from "./browser-equity-engine";
import type { EquityResult } from "./equity-engine";
import { expandRangeClasses, getRangeSummary } from "./range";

export type AnalysisMode = "range" | "known_hand";
export type StreetEquity = { street: "Preflop" | "Flop" | "Turn" | "River"; board: string[]; effectiveCombos: number; blockedCombos: number; result: EquityResult };
export type RiverOutcome = { card: string; category: string; improved: boolean; probability: number; result: EquityResult; potentiallyDirty: boolean; effectiveCombos: number };
export type MathAnalysisSnapshot = {
  key: string; snapshotIndex: number; mode: AnalysisMode; assumption: string; opponentCards?: [string, string]; selectedClasses?: string[];
  current: EquityResult; effectiveCombos: number; blockedCombos: number; seed?: number; journey: StreetEquity[];
  riverExplorer?: { unknownCards: number; improvementProbability: number; outcomes: RiverOutcome[] };
};

export function validateKnownOpponentHand(cards: string[], deadCards: string[]): cards is [string, string] {
  return cards.length === 2 && new Set([...cards, ...deadCards].map(normalize)).size === cards.length + deadCards.length && cards.every((card) => holdemDeck.some((candidate) => normalize(candidate) === normalize(card)));
}

export function calculateMathAnalysis(input: { key: string; snapshotIndex: number; hero: [string, string]; currentBoard: string[]; streetBoards: Array<{ street: StreetEquity["street"]; board: string[] }>; mode: AnalysisMode; selectedClasses: string[]; knownOpponent?: [string, string]; trials: number; seed: number }): MathAnalysisSnapshot {
  const currentDead = [...input.hero, ...input.currentBoard];
  const currentCombos = opponentCombos(input.mode, input.selectedClasses, input.knownOpponent, currentDead);
  const summary = input.mode === "range" ? getRangeSummary(input.selectedClasses, currentDead) : { effectiveCombos: currentCombos.length, blockedCombos: 0 };
  const method = chooseMethod(input.currentBoard.length, currentCombos.length);
  const current = calculateBrowserRangeEquity({ hero: input.hero, board: input.currentBoard, opponentCombos: currentCombos, method, trials: boundedTrials(input.trials), seed: input.seed });
  const journey = input.streetBoards.map(({ street, board }, index) => {
    const dead = [...input.hero, ...board];
    const combos = opponentCombos(input.mode, input.selectedClasses, input.knownOpponent, dead);
    const streetSummary = input.mode === "range" ? getRangeSummary(input.selectedClasses, dead) : { effectiveCombos: combos.length, blockedCombos: 0 };
    return { street, board, effectiveCombos: streetSummary.effectiveCombos, blockedCombos: streetSummary.blockedCombos, result: calculateBrowserRangeEquity({ hero: input.hero, board, opponentCombos: combos, method: chooseMethod(board.length, combos.length), trials: boundedTrials(Math.max(3000, Math.floor(input.trials / Math.max(1, input.streetBoards.length)))), seed: input.seed + index + 1 }) };
  });
  const riverExplorer = input.currentBoard.length === 4 ? calculateRiverExplorer({ hero: input.hero, board: input.currentBoard, mode: input.mode, selectedClasses: input.selectedClasses, knownOpponent: input.knownOpponent }) : undefined;
  return { key: input.key, snapshotIndex: input.snapshotIndex, mode: input.mode, assumption: input.mode === "range" ? "Equally weighted selected opponent combinations" : "User-selected known opponent hand", opponentCards: input.knownOpponent, selectedClasses: input.mode === "range" ? input.selectedClasses : undefined, current, effectiveCombos: summary.effectiveCombos, blockedCombos: summary.blockedCombos, seed: current.exact ? undefined : input.seed, journey, riverExplorer };
}

export function calculateRiverExplorer(input: { hero: [string, string]; board: string[]; mode: AnalysisMode; selectedClasses: string[]; knownOpponent?: [string, string] }) {
  if (input.board.length !== 4) throw new Error("River-card exploration requires a turn board.");
  const dead = [...input.hero, ...input.board];
  const baseCombos = opponentCombos(input.mode, input.selectedClasses, input.knownOpponent, dead);
  const currentCategory = handCategory([...input.hero, ...input.board]);
  const denominator = baseCombos.length * (52 - dead.length - 2);
  const outcomes: RiverOutcome[] = [];
  for (const card of holdemDeck.filter((candidate) => !dead.map(normalize).includes(normalize(candidate)))) {
    const combos = baseCombos.filter((combo) => !combo.map(normalize).includes(normalize(card)));
    if (!combos.length) continue;
    const result = calculateBrowserRangeEquity({ hero: input.hero, board: [...input.board, card], opponentCombos: combos, method: "exact", trials: 1, seed: 1 });
    const category = handCategory([...input.hero, ...input.board, card]);
    const improved = categoryRank(category) > categoryRank(currentCategory);
    outcomes.push({ card, category, improved, probability: combos.length / denominator, result, potentiallyDirty: improved && result.win < 0.999999, effectiveCombos: combos.length });
  }
  return { unknownCards: outcomes.length, improvementProbability: outcomes.filter((outcome) => outcome.improved).reduce((sum, outcome) => sum + outcome.probability, 0), outcomes };
}

export function isCurrentAnalysis(result: MathAnalysisSnapshot | undefined, key: string, snapshotIndex: number) { return Boolean(result && result.key === key && result.snapshotIndex === snapshotIndex); }
export function getAnalysisSupport(input: { game: string; heroCards: number; activeOpponents: number; sidePots: number }) { if (input.game !== "NLHE" || input.heroCards !== 2) return "Not supported: Phase 2 requires a valid NLHE Hero hand."; if (input.activeOpponents !== 1) return "Not supported: Phase 2 equity is heads-up only; multiway equity is not shown."; if (input.sidePots > 0) return "Not supported: side-pot equity is not represented as whole-pot equity."; return undefined; }
function opponentCombos(mode: AnalysisMode, classes: string[], known: [string, string] | undefined, dead: string[]) { if (mode === "known_hand") { if (!known || !validateKnownOpponentHand(known, dead)) throw new Error("Choose two legal, unblocked opponent cards."); return [known]; } const combos = expandRangeClasses(classes, dead); if (!combos.length) throw new Error("The selected range has no effective combinations."); return combos; }
function chooseMethod(boardCards: number, combos: number) { return boardCards >= 4 && combos <= 300 ? "exact" as const : "monteCarlo" as const; }
function boundedTrials(value: number) { return Math.max(1000, Math.min(25000, Math.round(value))); }
function normalize(card: string) { return `${card[0]?.toUpperCase()}${card[1]?.toLowerCase()}`; }
function categoryRank(category: string) { return ["High Card", "Pair", "Two Pair", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"].indexOf(category); }
