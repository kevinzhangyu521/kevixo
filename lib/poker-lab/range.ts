const ranks = "AKQJT98765432".split("");
const suits = "cdhs".split("");

export type RangeCell = { id: string; row: number; column: number; kind: "pair" | "suited" | "offsuit" };

export function buildRangeMatrix(): RangeCell[][] {
  return ranks.map((rowRank, row) => ranks.map((columnRank, column) => {
    if (row === column) return { id: `${rowRank}${columnRank}`, row, column, kind: "pair" };
    if (row < column) return { id: `${rowRank}${columnRank}s`, row, column, kind: "suited" };
    return { id: `${columnRank}${rowRank}o`, row, column, kind: "offsuit" };
  }));
}

export function expandRangeClasses(classes: string[], deadCards: string[]) {
  const dead = new Set(deadCards.map(normalizeCard));
  const combos = new Set<string>();
  for (const rangeClass of classes) {
    const match = rangeClass.match(/^([AKQJT2-9])([AKQJT2-9])([so])?$/);
    if (!match) continue;
    const [, high, low, kind] = match;
    if (high === low) {
      for (let first = 0; first < suits.length; first += 1) for (let second = first + 1; second < suits.length; second += 1) add(`${high}${suits[first]}`, `${low}${suits[second]}`);
    } else if (kind === "s") {
      for (const suit of suits) add(`${high}${suit}`, `${low}${suit}`);
    } else if (kind === "o") {
      for (const firstSuit of suits) for (const secondSuit of suits) if (firstSuit !== secondSuit) add(`${high}${firstSuit}`, `${low}${secondSuit}`);
    }
  }
  return [...combos].map((value) => value.split("/") as [string, string]);

  function add(first: string, second: string) {
    if (dead.has(normalizeCard(first)) || dead.has(normalizeCard(second))) return;
    combos.add([first, second].sort().join("/"));
  }
}

export function getRangeSummary(classes: string[], deadCards: string[]) {
  const selectedCombos = expandRangeClasses(classes, []).length;
  const effectiveCombos = expandRangeClasses(classes, deadCards).length;
  return {
    selectedCombos,
    effectiveCombos,
    blockedCombos: selectedCombos - effectiveCombos,
    percentOfAllCombos: Number(((selectedCombos / 1326) * 100).toFixed(2)),
  };
}

export const exampleRangePreset = ["AA", "KK", "QQ", "JJ", "TT", "99", "AKs", "AQs", "AJs", "KQs", "AKo", "AQo"];

function normalizeCard(card: string) { return `${card[0]?.toUpperCase() ?? ""}${card[1]?.toLowerCase() ?? ""}`; }
