import type { ReplayLedger, ReplaySupport } from "@/lib/poker-lab/model";

export type HandPractice = {
  pot: number;
  amountToCall: number;
  minimumEquity: number;
};

export type HandPracticeGrade = { estimate: number; difference: number };

const boardSizes = { preflop: 0, flop: 3, turn: 4, river: 5 } as const;
const heroDecisions = new Set(["call", "fold", "raise", "all-in"]);

export function getHandPractice(replay: ReplayLedger, index: number, parseStatus: ReplaySupport): HandPractice | null {
  const snapshot = replay.snapshots[index];
  const next = replay.snapshots[index + 1];
  if (parseStatus !== "complete" || replay.status !== "complete" || !snapshot || !next?.action ||
      snapshot.street === "showdown" || next.street !== snapshot.street ||
      next.action.street !== snapshot.street || !heroDecisions.has(next.action.kind)) return null;

  const hero = snapshot.players.find((player) => player.isHero);
  const opponents = snapshot.players.filter((player) => !player.isHero && player.status !== "folded");
  const opponent = opponents[0];
  const { pot, amountToCall } = snapshot;
  const answer = snapshot.math.potOddsPercent;
  if (!hero || hero.status !== "active" || next.action.actor !== hero.name ||
      opponents.length !== 1 || opponent.status !== "active" || opponent.visibleCards.length ||
      hero.visibleCards.length !== 2 || snapshot.sidePots.length || !snapshot.chipConservation.valid ||
      snapshot.board.length !== boardSizes[snapshot.street] ||
      new Set([...snapshot.board, ...hero.visibleCards]).size !== snapshot.board.length + 2 ||
      !Number.isFinite(pot) || pot <= 0 || !Number.isFinite(amountToCall) ||
      amountToCall <= 0 || amountToCall >= hero.remainingStack ||
      answer == null || !Number.isFinite(answer) || answer < 0 || answer > 100) return null;

  return { pot, amountToCall, minimumEquity: answer };
}

export function gradeHandPractice(value: string, minimumEquity: number): HandPracticeGrade | null {
  const clean = value.trim().replace(/\s*%$/, "").replace(",", ".");
  if (!/^(?:\d{1,3}(?:\.\d{1,2})?|\.\d{1,2})$/.test(clean)) return null;
  const estimate = Number(clean);
  if (estimate > 100) return null;
  const difference = (Math.round(estimate * 100) - Math.round(minimumEquity * 100)) / 100;
  return { estimate, difference };
}
