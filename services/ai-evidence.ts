import { buildReplayLedger } from "@/lib/poker-lab/ledger";
import { parsePokerStarsHand } from "@/lib/poker-lab/parser";

export type DecisionEvidence = {
  street: "preflop" | "flop" | "turn" | "river";
  position: string;
  heroCards: string[];
  board: string[];
  potMinor: number;
  callMinor: number;
  potOddsPercent: number | null;
  effectiveStackMinor: number | null;
  actualAction: string;
  actions: { street: string; actor: string; kind: string; amountMinor: number | null }[];
};

export function buildDecisionEvidence(text: string): DecisionEvidence | null {
  if (Buffer.byteLength(text, "utf8") > 16_000) return null;
  const parsed = parsePokerStarsHand(text);
  if (parsed.status !== "complete" || !parsed.hand) return null;
  const { hand } = parsed;
  const replay = buildReplayLedger(hand);
  if (replay.status !== "complete" || replay.snapshots.some(s => !s.chipConservation.valid)) return null;
  const hero = hand.players.find(p => p.isHero);
  if (!hero || hero.cards.length !== 2) return null;
  const candidates = replay.snapshots.flatMap((before, i) => {
    const next = replay.snapshots[i + 1]?.action;
    if (!next || next.actor !== hand.hero || before.street !== next.street || before.street === "showdown" ||
        !["check", "fold", "call", "bet", "raise", "all-in"].includes(next.kind) ||
        before.players.filter(p => !p.isHero && p.status !== "folded").length !== 1) return [];
    return [{ before, next }];
  });
  const selected = [...candidates].reverse().find(x => x.before.amountToCall > 0) ?? candidates.at(-1);
  if (!selected || selected.before.street === "showdown") return null;
  const { before, next } = selected;
  const street = before.street;
  if (street === "showdown") return null;
  const alias = new Map(hand.players.map((p, i) => [p.name, p.isHero ? "Hero" : `Seat${i + 1}`]));
  return {
    street, position: hero.position, heroCards: hero.cards, board: before.board,
    potMinor: before.pot, callMinor: before.amountToCall,
    effectiveStackMinor: before.effectiveStack ?? null,
    potOddsPercent: before.math.potOddsPercent ?? null,
    actualAction: next.kind,
    actions: hand.actions.filter(a => a.index < next.index && a.street !== "showdown")
      .slice(-9).map(a => ({
        street: a.street, actor: alias.get(a.actor) ?? "Seat",
        kind: a.kind, amountMinor: a.amountTo ?? a.amount ?? null,
      })),
  };
}

export function canonicalObservation(e: DecisionEvidence) {
  return `Recorded at the ${e.street} decision: Hero chose ${e.actualAction}; the board was ${e.board.join(" ") || "not dealt"}.` +
    (e.potOddsPercent == null ? " No call threshold was calculated at this decision." :
      ` The verified break-even pot-odds threshold was ${e.potOddsPercent}% before future actions.`);
}
