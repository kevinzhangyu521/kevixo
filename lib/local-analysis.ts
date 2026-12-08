import { buildReplayLedger } from "@/lib/poker-lab/ledger";
import { formatMoney, type CanonicalHand, type ReplayLedger } from "@/lib/poker-lab/model";
import { parsePokerStarsHand } from "@/lib/poker-lab/parser";
import { findSupportedDecisionIndex } from "@/lib/poker-lab/visualization";

export type LocalAnalysisSummary = {
  decisionSnapshotIndex: number;
  finalPot: number;
  heroContribution: number;
  amountToCall?: number;
  requiredEquity?: number;
  street: string;
  limitations: string[];
};

export type LocalAnalysisResult =
  | { ok: true; hand: CanonicalHand; replay: ReplayLedger; summary: LocalAnalysisSummary }
  | { ok: false; error: string };

export function createLocalAnalysis(handHistory: string): LocalAnalysisResult {
  const parsed = parsePokerStarsHand(handHistory);
  if (!parsed.hand) {
    return {
      ok: false,
      error: parsed.issues[0] ?? "Paste a complete, supported PokerStars NLHE hand history.",
    };
  }

  const replay = buildReplayLedger(parsed.hand);
  if (replay.status === "unsupported") {
    return { ok: false, error: replay.issues[0] ?? "This hand cannot be analyzed safely yet." };
  }

  const decisionSnapshotIndex = findSupportedDecisionIndex(replay);
  const decision = replay.snapshots[decisionSnapshotIndex];
  const final = replay.snapshots.at(-1)!;
  return {
    ok: true,
    hand: parsed.hand,
    replay,
    summary: {
      decisionSnapshotIndex,
      finalPot: replay.maximumPot,
      heroContribution: final.heroContribution,
      amountToCall: decision.amountToCall || undefined,
      requiredEquity: decision.math.potOddsPercent,
      street: decision.street,
      limitations: [...parsed.issues, ...replay.issues],
    },
  };
}

export function createLocalAnalysisMarkdown(hand: CanonicalHand, replay: ReplayLedger, snapshotIndex: number) {
  const snapshot = replay.snapshots[Math.min(snapshotIndex, replay.snapshots.length - 1)];
  const hero = hand.players.find((player) => player.isHero);
  return [
    "# Kevixo Local Analysis",
    "",
    "Mathematical facts, not AI coaching or GTO advice.",
    "",
    `- Game: ${hand.game} · ${hand.players.length} players`,
    `- Hero position: ${hero?.position ?? "Unknown"}`,
    `- Hero cards: ${hero?.cards.join(" ") || "Unknown"}`,
    `- Board known at selected point: ${snapshot.board.join(" ") || "None"}`,
    `- Selected street: ${snapshot.street}`,
    `- Current pot: ${formatMoney(snapshot.pot, hand.currency, hand.unitScale)}`,
    `- Amount to call: ${snapshot.amountToCall > 0 ? formatMoney(snapshot.amountToCall, hand.currency, hand.unitScale) : "Not applicable"}`,
    `- Required equity: ${snapshot.math.potOddsPercent == null ? "Not available" : `${snapshot.math.potOddsPercent}%`}`,
    `- Effective stack: ${snapshot.effectiveStack == null ? "Not available" : formatMoney(snapshot.effectiveStack, hand.currency, hand.unitScale)}`,
    `- SPR: ${snapshot.math.stackToPotRatio == null ? "Not available" : snapshot.math.stackToPotRatio.toFixed(2)}`,
    `- Final recorded pot before awards: ${formatMoney(replay.maximumPot, hand.currency, hand.unitScale)}`,
    "",
    "## Data limits",
    "Opponent ranges are user-selected assumptions. Equity is not EV or a solver recommendation. Future board cards and later-revealed hands are excluded from historical decision calculations unless explicitly selected for retrospective study.",
  ].join("\n");
}
