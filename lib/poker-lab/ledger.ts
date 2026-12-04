import type { CanonicalHand, Money, ReplayLedger, ReplayPlayerState, ReplaySnapshot } from "@/lib/poker-lab/model";

export function buildReplayLedger(hand: CanonicalHand): ReplayLedger {
  let pot = 0;
  let currentStreet = "preflop" as ReplaySnapshot["street"];
  let players: ReplayPlayerState[] = hand.players.map((player) => ({ ...player, remainingStack: player.startingStack, streetContribution: 0, totalContribution: 0, status: "active", visibleCards: player.isHero ? player.cards : [] }));
  const initialTotal = players.reduce((sum, player) => sum + player.startingStack, 0);
  const snapshots: ReplaySnapshot[] = [snapshot(0, currentStreet, undefined, players, pot, initialTotal, hand)];
  const issues: string[] = [];
  let maximumPot = 0;

  for (const current of hand.actions) {
    if (current.street !== currentStreet) {
      currentStreet = current.street;
      players = players.map((player) => ({ ...player, streetContribution: 0, lastAction: undefined }));
      snapshots.push(snapshot(snapshots.length, currentStreet, undefined, players, pot, initialTotal, hand));
    }
    if (current.kind === "award") maximumPot = pot;
    players = players.map((player) => {
      if (player.name !== current.actor) return { ...player, lastAction: undefined };
      let remainingStack = player.remainingStack;
      let streetContribution = player.streetContribution;
      let totalContribution = player.totalContribution;
      let status = player.status;
      let visibleCards = player.visibleCards;
      if (current.kind === "return") {
        const amount = current.amount ?? Math.abs(current.contribution);
        remainingStack += amount; streetContribution -= amount; totalContribution -= amount; pot -= amount;
      } else if (current.contribution > 0) {
        remainingStack -= current.contribution; streetContribution += current.contribution; totalContribution += current.contribution; pot += current.contribution;
      } else if (current.kind === "award") {
        const amount = Math.min(pot, current.amount ?? 0); remainingStack += amount; pot -= amount;
      }
      if (current.kind === "fold") status = "folded";
      if (current.kind === "all-in" || remainingStack === 0) status = "all-in";
      if (current.kind === "show" && current.cards) visibleCards = current.cards;
      return { ...player, remainingStack, streetContribution, totalContribution, status, visibleCards, lastAction: current.kind };
    });
    if (current.kind !== "award" && current.kind !== "return") maximumPot = pot;
    snapshots.push(snapshot(snapshots.length, currentStreet, current, players, pot, initialTotal, hand));
  }
  if (hand.summaryPot != null && hand.summaryPot !== maximumPot) issues.push(`Action ledger pot ${hand.summaryPot > maximumPot ? "is below" : "exceeds"} the hand summary by ${Math.abs(hand.summaryPot - maximumPot)} minor units.`);
  return { status: issues.length ? "limited" : "complete", issues, snapshots, maximumPot };
}

function snapshot(index: number, street: ReplaySnapshot["street"], action: ReplaySnapshot["action"], players: ReplayPlayerState[], pot: Money, expected: Money, hand: CanonicalHand): ReplaySnapshot {
  const clonedPlayers = players.map((player) => ({ ...player, cards: [...player.cards], visibleCards: [...player.visibleCards] }));
  const hero = clonedPlayers.find((player) => player.isHero)!;
  const eligibleOpponents = clonedPlayers.filter((player) => !player.isHero && player.status !== "folded");
  const highestContribution = Math.max(0, ...clonedPlayers.filter((player) => player.status !== "folded").map((player) => player.streetContribution));
  const amountToCall = hero.status === "active" ? Math.max(0, highestContribution - hero.streetContribution) : 0;
  const isTerminal = street === "showdown" || action?.kind === "award";
  const effectiveStack = !isTerminal && eligibleOpponents.length ? Math.min(hero.remainingStack, Math.max(...eligibleOpponents.map((player) => player.remainingStack))) : undefined;
  const actual = clonedPlayers.reduce((sum, player) => sum + player.remainingStack, 0) + pot;
  const board = street === "preflop" ? [] : street === "flop" ? hand.board.flop : street === "turn" ? [...hand.board.flop, ...(hand.board.turn ? [hand.board.turn] : [])] : [...hand.board.flop, ...(hand.board.turn ? [hand.board.turn] : []), ...(hand.board.river ? [hand.board.river] : [])];
  if (street === "showdown") {
    for (const player of clonedPlayers) if (player.cards.length) player.visibleCards = player.cards;
  }
  const potOddsPercent = amountToCall > 0 ? round((amountToCall / (pot + amountToCall)) * 100, 2) : undefined;
  return {
    index, street, action, board, players: clonedPlayers, pot, amountToCall, effectiveStack,
    heroContribution: hero.totalContribution, sidePots: [],
    math: {
      potOddsPercent,
      stackToPotRatio: pot > 0 && effectiveStack != null ? round(effectiveStack / pot, 2) : undefined,
      formula: potOddsPercent == null ? undefined : "amount to call ÷ (current pot + amount to call)",
    },
    chipConservation: { valid: actual === expected, expected, actual },
  };
}

function round(value: number, digits: number) { const factor = 10 ** digits; return Math.round(value * factor) / factor; }
