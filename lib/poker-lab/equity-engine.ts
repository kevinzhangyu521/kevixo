import { equity as engineEquity, evaluate, type EquityMethod } from "pi-poker-eval";

export type EquityResult = {
  win: number;
  tie: number;
  lose: number;
  equity: number;
  samples: number;
  exact: boolean;
  method: "Exact enumeration" | "Monte Carlo";
  estimatedMargin?: number;
};

export type HeadsUpEquityRequest = {
  hero: [string, string] | string[];
  opponent: [string, string] | string[];
  board: string[];
  method: EquityMethod;
};

export function evaluateBestHand(hole: string[], board: string[]) {
  const result = evaluate("NLH", hole, board);
  return {
    ...result,
    category: result.description === "Royal Flush" ? "Royal Flush" : result.category,
  };
}

export async function calculateHeadsUpEquity(request: HeadsUpEquityRequest): Promise<EquityResult> {
  const result = engineEquity({
    variant: "NLH",
    players: [request.hero, request.opponent],
    board: request.board,
    method: request.method,
  });
  const hero = result.players[0];
  const lose = clampProbability(1 - hero.win - hero.tie);
  return {
    win: hero.win,
    tie: hero.tie,
    lose,
    equity: hero.equity,
    samples: result.runouts,
    exact: result.exact,
    method: result.exact ? "Exact enumeration" : "Monte Carlo",
    ...(result.exact ? {} : { estimatedMargin: monteCarloMargin(hero.equity, result.runouts) }),
  };
}

export async function calculateEquityAgainstRange(input: {
  hero: [string, string];
  board: string[];
  opponentCombos: Array<[string, string]>;
  method: "exact" | "monteCarlo";
  trials?: number;
  seed?: number;
}): Promise<EquityResult> {
  if (!input.opponentCombos.length) throw new Error("The selected range has no unblocked combinations.");
  const totalTrials = Math.max(input.opponentCombos.length, input.trials ?? 12000);
  let win = 0;
  let tie = 0;
  let equityShare = 0;
  let samples = 0;

  for (let index = 0; index < input.opponentCombos.length; index += 1) {
    const method: EquityMethod = input.method === "exact"
      ? { type: "exact" }
      : { type: "monteCarlo", trials: Math.max(1, Math.floor(totalTrials / input.opponentCombos.length)), seed: (input.seed ?? 20261204) + index };
    const result = engineEquity({ variant: "NLH", players: [input.hero, input.opponentCombos[index]], board: input.board, method });
    const weight = result.runouts;
    win += result.players[0].win * weight;
    tie += result.players[0].tie * weight;
    equityShare += result.players[0].equity * weight;
    samples += weight;
  }
  const normalizedWin = win / samples;
  const normalizedTie = tie / samples;
  const normalizedEquity = equityShare / samples;
  const exact = input.method === "exact";
  return {
    win: normalizedWin,
    tie: normalizedTie,
    lose: clampProbability(1 - normalizedWin - normalizedTie),
    equity: normalizedEquity,
    samples,
    exact,
    method: exact ? "Exact enumeration" : "Monte Carlo",
    ...(exact ? {} : { estimatedMargin: monteCarloMargin(normalizedEquity, samples) }),
  };
}

export function chooseCalculationMethod(boardCardCount: number, effectiveComboCount: number) {
  return boardCardCount >= 4 && effectiveComboCount <= 300 ? "exact" as const : "monteCarlo" as const;
}

function monteCarloMargin(probability: number, samples: number) {
  if (!samples) return undefined;
  return 1.96 * Math.sqrt((probability * (1 - probability)) / samples);
}

function clampProbability(value: number) {
  if (Math.abs(value) < 1e-12) return 0;
  if (Math.abs(1 - value) < 1e-12) return 1;
  return Math.max(0, Math.min(1, value));
}
