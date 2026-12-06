import type { MathAnalysisSnapshot, AnalysisMode } from "./math-analysis";
import type { PokerStreet } from "./model";

export type WhatIfScenario = {
  id: string; name: string; snapshotIndex: number; street: PokerStreet; originalBoard: string[]; hypotheticalBoard: string[];
  mode: AnalysisMode; selectedClasses: string[]; knownOpponent: string[]; retrospective: boolean;
  taskKey: string; result?: MathAnalysisSnapshot; status: "ready" | "calculating" | "complete" | "cancelled" | "error"; error?: string;
  initial: { selectedClasses: string[]; knownOpponent: string[]; hypotheticalBoard: string[]; mode: AnalysisMode };
};

type CreateInput = { id: string; name: string; snapshotIndex: number; street: PokerStreet; board: string[]; selectedClasses: string[] };
export function createScenario(input: CreateInput): WhatIfScenario {
  const base = { mode: "range" as const, selectedClasses: [...input.selectedClasses], knownOpponent: [], hypotheticalBoard: [] };
  const scenario: WhatIfScenario = { id: input.id, name: input.name, snapshotIndex: input.snapshotIndex, street: input.street, originalBoard: [...input.board], ...base, retrospective: false, taskKey: "", status: "ready", initial: { ...base, selectedClasses: [...base.selectedClasses], knownOpponent: [], hypotheticalBoard: [] } };
  return { ...scenario, taskKey: scenarioKey(scenario) };
}
export function duplicateScenario(source: WhatIfScenario, id: string) { const copy = { ...source, id, name: `${source.name} copy`, selectedClasses: [...source.selectedClasses], knownOpponent: [...source.knownOpponent], originalBoard: [...source.originalBoard], hypotheticalBoard: [...source.hypotheticalBoard], result: undefined, status: "ready" as const, initial: { ...source.initial, selectedClasses: [...source.initial.selectedClasses], knownOpponent: [...source.initial.knownOpponent], hypotheticalBoard: [...source.initial.hypotheticalBoard] } }; return { ...copy, taskKey: scenarioKey(copy) }; }
export function renameScenario(source: WhatIfScenario, name: string) { return { ...source, name: name.trim().replace(/\s+/g, " ") || source.name }; }
export function updateScenario(source: WhatIfScenario, patch: Partial<Pick<WhatIfScenario, "mode" | "selectedClasses" | "knownOpponent" | "hypotheticalBoard" | "retrospective">>) { const next = { ...source, ...patch, selectedClasses: [...(patch.selectedClasses ?? source.selectedClasses)], knownOpponent: [...(patch.knownOpponent ?? source.knownOpponent)], hypotheticalBoard: [...(patch.hypotheticalBoard ?? source.hypotheticalBoard)], result: undefined, status: "ready" as const, error: undefined }; return { ...next, taskKey: scenarioKey(next) }; }
export function resetScenario(source: WhatIfScenario) { return updateScenario(source, { mode: source.initial.mode, selectedClasses: source.initial.selectedClasses, knownOpponent: source.initial.knownOpponent, hypotheticalBoard: source.initial.hypotheticalBoard, retrospective: false }); }
export function acceptScenarioResult(source: WhatIfScenario, result: MathAnalysisSnapshot) { return result.key === source.taskKey && result.snapshotIndex === source.snapshotIndex ? { ...source, result, status: "complete" as const } : undefined; }
export function validateHypotheticalBoard(original: string[], hypothetical: string[], hero: string[]) { const cards = [...original, ...hypothetical, ...hero].map(normalize); if (original.length + hypothetical.length > 5) return { valid: false, reason: "A Hold'em board cannot contain more than five cards." }; if (new Set(cards).size !== cards.length) return { valid: false, reason: "A selected card is already known or used." }; return { valid: true as const }; }
export function comparableScenarioGroup(scenarios: WhatIfScenario[]) { const signatures = new Set(scenarios.map((item) => `${item.snapshotIndex}:${item.originalBoard.join(",")}:${item.hypotheticalBoard.join(",")}`)); return { compatible: signatures.size <= 1, reason: signatures.size <= 1 ? undefined : "Scenarios use different replay states or hypothetical boards; compare assumptions, not like-for-like outcomes." }; }
export function scenarioKey(source: Pick<WhatIfScenario, "id" | "snapshotIndex" | "mode" | "selectedClasses" | "knownOpponent" | "hypotheticalBoard">) { return [source.id, source.snapshotIndex, source.mode, [...source.selectedClasses].sort().join(","), [...source.knownOpponent].sort().join(","), source.hypotheticalBoard.join(",")].join(":"); }
function normalize(card: string) { return `${card[0]?.toUpperCase()}${card[1]?.toLowerCase()}`; }
