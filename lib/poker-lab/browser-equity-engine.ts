import type { EquityResult } from "./equity-engine";

const ranks = "23456789TJQKA";
const suits = "cdhs";
const deck = [...ranks].flatMap((rank) => [...suits].map((suit) => `${rank}${suit}`));
export const holdemDeck = [...deck];

export function calculateBrowserRangeEquity(input: { hero: [string, string]; board: string[]; opponentCombos: Array<[string, string]>; method: "exact" | "monteCarlo"; trials: number; seed: number }): EquityResult {
  validateKnownCards([...input.hero, ...input.board]);
  if (!input.opponentCombos.length) throw new Error("The selected range has no unblocked combinations.");
  let wins = 0; let ties = 0; let losses = 0; let samples = 0;
  const random = seededRandom(input.seed);
  if (input.method === "monteCarlo") {
    for (let trial = 0; trial < input.trials; trial += 1) {
      const opponent = input.opponentCombos[Math.floor(random() * input.opponentCombos.length)];
      const known = [...input.hero, ...input.board, ...opponent];
      if (new Set(known.map(normalize)).size !== known.length) { trial -= 1; continue; }
      const runout = draw(deck.filter((card) => !known.some((knownCard) => normalize(knownCard) === normalize(card))), 5 - input.board.length, random);
      score([...input.board, ...runout], input.hero, opponent);
    }
  } else {
    for (const opponent of input.opponentCombos) {
      const known = [...input.hero, ...input.board, ...opponent];
      if (new Set(known.map(normalize)).size !== known.length) continue;
      const remaining = deck.filter((card) => !known.some((knownCard) => normalize(knownCard) === normalize(card)));
      for (const runout of combinations(remaining, 5 - input.board.length)) score([...input.board, ...runout], input.hero, opponent);
    }
  }
  if (!samples) throw new Error("No legal outcomes remain for this range.");
  const win = wins / samples; const tie = ties / samples; const lose = losses / samples; const equity = win + tie / 2;
  return { win, tie, lose, equity, samples, exact: input.method === "exact", method: input.method === "exact" ? "Exact enumeration" : "Monte Carlo", ...(input.method === "exact" ? {} : { estimatedMargin: 1.96 * Math.sqrt((equity * (1 - equity)) / samples) }) };

  function score(board: string[], hero: [string, string], opponent: [string, string]) {
    const comparison = compareSeven([...hero, ...board], [...opponent, ...board]);
    if (comparison > 0) wins += 1; else if (comparison === 0) ties += 1; else losses += 1;
    samples += 1;
  }
}

export function compareSeven(first: string[], second: string[]) {
  validateKnownCards(first); validateKnownCards(second);
  return compareScores(bestScore(first), bestScore(second));
}

export function bestScore(cards: string[]) {
  if (cards.length < 5 || cards.length > 7) throw new Error("A Hold'em hand needs five to seven known cards.");
  validateKnownCards(cards);
  let best: number[] | undefined;
  for (const five of combinations(cards, 5)) { const candidate = scoreFive(five); if (!best || compareScores(candidate, best) > 0) best = candidate; }
  return best!;
}

export function handCategory(cards: string[]) {
  return ["High Card", "Pair", "Two Pair", "Three of a Kind", "Straight", "Flush", "Full House", "Four of a Kind", "Straight Flush"][bestScore(cards)[0]];
}

function scoreFive(cards: string[]) {
  const values = cards.map((card) => ranks.indexOf(card[0].toUpperCase()) + 2).sort((a, b) => b - a);
  const counts = new Map<number, number>(); for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every((card) => card[1].toLowerCase() === cards[0][1].toLowerCase());
  const unique = [...new Set(values)]; if (unique[0] === 14) unique.push(1);
  let straightHigh = 0; for (let index = 0; index <= unique.length - 5; index += 1) if (unique[index] - unique[index + 4] === 4) { straightHigh = unique[index]; break; }
  if (flush && straightHigh) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, groups[0][0], groups[1][0]];
  if (groups[0][1] === 3 && groups[1]?.[1] === 2) return [6, groups[0][0], groups[1][0]];
  if (flush) return [5, ...values];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) return [3, groups[0][0], ...groups.filter((group) => group[1] === 1).map((group) => group[0])];
  const pairs = groups.filter((group) => group[1] === 2).map((group) => group[0]);
  if (pairs.length >= 2) return [2, pairs[0], pairs[1], groups.find((group) => group[1] === 1)![0]];
  if (pairs.length === 1) return [1, pairs[0], ...groups.filter((group) => group[1] === 1).map((group) => group[0])];
  return [0, ...values];
}

function compareScores(first: number[], second: number[]) { for (let index = 0; index < Math.max(first.length, second.length); index += 1) { const difference = (first[index] ?? 0) - (second[index] ?? 0); if (difference) return difference; } return 0; }
function combinations<T>(items: T[], size: number): T[][] { if (size === 0) return [[]]; const result: T[][] = []; for (let index = 0; index <= items.length - size; index += 1) for (const tail of combinations(items.slice(index + 1), size - 1)) result.push([items[index], ...tail]); return result; }
function draw(items: string[], count: number, random: () => number) { const pool = [...items]; const result: string[] = []; for (let index = 0; index < count; index += 1) { const selected = Math.floor(random() * pool.length); result.push(pool[selected]); pool.splice(selected, 1); } return result; }
function seededRandom(seed: number) { let state = seed >>> 0; return () => { state += 0x6D2B79F5; let value = state; value = Math.imul(value ^ value >>> 15, value | 1); value ^= value + Math.imul(value ^ value >>> 7, value | 61); return ((value ^ value >>> 14) >>> 0) / 4294967296; }; }
function normalize(card: string) { return `${card[0]?.toUpperCase()}${card[1]?.toLowerCase()}`; }
function validateKnownCards(cards: string[]) { const normalized = cards.map(normalize); if (normalized.some((card) => !/^[2-9TJQKA][cdhs]$/.test(card))) throw new Error("Invalid card in equity request."); if (new Set(normalized).size !== normalized.length) throw new Error("Duplicate cards are not legal."); }
