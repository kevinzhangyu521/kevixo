import type { ReplayLedger } from "./model";
import type { CoachingReport } from "@/services/ai";

export type PlotBounds = { left: number; right: number; top: number; bottom: number };

export function buildPotChart(values: number[], bounds: PlotBounds) {
  const safeValues = values.length ? values.map((value) => Math.max(0, value)) : [0];
  const maxValue = Math.max(0, ...safeValues);
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  const points = safeValues.map((value, index) => {
    if (safeValues.length === 1) return [(bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2] as [number, number];
    const x = bounds.left + (index / (safeValues.length - 1)) * width;
    const y = maxValue === 0 ? bounds.bottom : bounds.bottom - (value / maxValue) * height;
    return [round(x), round(y)] as [number, number];
  });
  return { points, maxValue, finalValue: safeValues.at(-1) ?? 0 };
}

export function findSupportedDecisionIndex(replay: ReplayLedger) {
  const candidates = replay.snapshots.filter((snapshot, index) => {
    if (index === 0 || snapshot.street === "showdown" || snapshot.sidePots.length) return false;
    const activeOpponents = snapshot.players.filter((player) => !player.isHero && player.status !== "folded").length;
    return activeOpponents === 1 && snapshot.players.some((player) => player.isHero && player.cards.length === 2);
  });
  const pricedDecision = [...candidates].reverse().find((snapshot) => snapshot.amountToCall > 0);
  if (pricedDecision) return replay.snapshots.indexOf(pricedDecision);

  for (let index = replay.snapshots.length - 2; index >= 1; index -= 1) {
    const current = replay.snapshots[index];
    const next = replay.snapshots[index + 1];
    if (current.street === "preflop" || current.street === "showdown") continue;
    if (next.action?.actor === current.players.find((player) => player.isHero)?.name) return index;
  }
  return replay.snapshots.indexOf(candidates.at(-1) ?? replay.snapshots[0]);
}

export function findCoachingDecisionIndex(replay: ReplayLedger, report: Pick<CoachingReport, "biggestMistake" | "betterDecision">) {
  const text = `${report.biggestMistake} ${report.betterDecision}`.toLowerCase();
  const street = (["preflop", "flop", "turn", "river"] as const)
    .map((candidate) => ({ candidate, index: text.search(new RegExp(`\\b${candidate}\\b`)) }))
    .filter((item) => item.index >= 0)
    .sort((left, right) => left.index - right.index)[0]?.candidate;
  if (!street) return findSupportedDecisionIndex(replay);
  const streetSnapshots = replay.snapshots.filter((snapshot) => snapshot.street === street);
  const pricedDecision = streetSnapshots.find((snapshot) => snapshot.amountToCall > 0);
  if (pricedDecision) return replay.snapshots.indexOf(pricedDecision);
  const streetStart = streetSnapshots.find((snapshot) => !snapshot.action);
  return replay.snapshots.indexOf(streetStart ?? streetSnapshots[0] ?? replay.snapshots[findSupportedDecisionIndex(replay)]);
}

export function getSeatPosition(index: number, playerCount: number, heroIndex: number) {
  const relativeIndex = (index - heroIndex + playerCount) % playerCount;
  const angle = Math.PI / 2 + (relativeIndex * Math.PI * 2) / playerCount;
  return {
    left: round(50 + Math.cos(angle) * 42),
    top: round(50 + Math.sin(angle) * 38),
  };
}

function round(value: number) { return Math.round(value * 100) / 100; }
