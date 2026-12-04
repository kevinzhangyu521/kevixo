import { buildRangeMatrix, expandRangeClasses, getRangeSummary } from "../lib/poker-lab/range";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const matrix = buildRangeMatrix();
assert(matrix.length === 13 && matrix.every((row) => row.length === 13), "matrix must be 13x13");
assert(new Set(matrix.flat().map((cell) => cell.id)).size === 169, "matrix must contain 169 unique classes");
assert(matrix[0][0].id === "AA", "top-left must be AA");
assert(matrix[0][1].id === "AKs", "upper triangle must be suited");
assert(matrix[1][0].id === "AKo", "lower triangle must be offsuit");

const allClasses = matrix.flat().map((cell) => cell.id);
const all = expandRangeClasses(allClasses, []);
assert(all.length === 1326, `full range must contain 1326 combos, got ${all.length}`);
assert(expandRangeClasses(["AA"], []).length === 6, "pair class must contain 6 combos");
assert(expandRangeClasses(["AKs"], []).length === 4, "suited class must contain 4 combos");
assert(expandRangeClasses(["AKo"], []).length === 12, "offsuit class must contain 12 combos");
assert(expandRangeClasses(["AA"], ["As"]).length === 3, "one ace blocker must reduce AA to three combos");
assert(expandRangeClasses(["AKs"], ["As", "Kh"]).length === 2, "blockers must remove exact suited combos");
const summary = getRangeSummary(["AA", "AKs"], ["As"]);
assert(summary.selectedCombos === 10 && summary.effectiveCombos === 6 && summary.blockedCombos === 4, "summary must separate selected and blocker-filtered combos");
assert(summary.percentOfAllCombos === Number(((10 / 1326) * 100).toFixed(2)), "range percentage denominator must be 1326");
console.log("poker range tests passed");
