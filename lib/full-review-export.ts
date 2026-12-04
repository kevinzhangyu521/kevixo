import type { CanonicalHand, ReplayLedger } from "@/lib/poker-lab/model";
import { formatMoney } from "@/lib/poker-lab/model";
import type { CoachingReport } from "@/services/ai";

export function createFullReviewMarkdown({ hand, replay, report, source, includeRawHand = false, selectedSnapshotIndex }: {
  hand: CanonicalHand;
  replay: ReplayLedger;
  report: CoachingReport;
  source: "demo" | "user_hand";
  includeRawHand?: boolean;
  selectedSnapshotIndex?: number;
}) {
  const playerLabels = new Map<string, string>();
  let opponentNumber = 0;
  hand.players.forEach((player) => {
    if (!player.isHero) opponentNumber += 1;
    playerLabels.set(
      player.name,
      includeRawHand ? player.name : player.isHero ? "Hero" : `Opponent ${opponentNumber}`,
    );
  });
  const actionLines = hand.actions.map((action) => {
    const state = replay.snapshots.find((snapshot) => snapshot.action?.id === action.id);
    const player = hand.players.find((candidate) => candidate.name === action.actor);
    const amount = action.amountTo ?? action.amount;
    return `- **${capitalize(action.street)} · ${player?.position ?? "Unknown"}** — ${playerLabels.get(action.actor) ?? "Unknown player"}: ${formatAction(action.kind)}${amount != null ? ` ${formatMoney(amount, hand.currency, hand.unitScale)}` : ""}${state ? ` · Pot ${formatMoney(state.pot, hand.currency, hand.unitScale)}` : ""}`;
  });
  const selectedSnapshot = selectedSnapshotIndex == null ? undefined : replay.snapshots[selectedSnapshotIndex];
  const decision = selectedSnapshot ?? [...replay.snapshots].reverse().find((snapshot) => snapshot.math.potOddsPercent != null);
  const awards = hand.actions.filter((action) => action.kind === "award");
  const knownShowdowns = hand.actions.filter((action) => action.kind === "show" && action.cards?.length);
  const hero = hand.players.find((player) => player.isHero);
  const limitations = [
    source === "demo" ? "This is a pre-generated sample analysis, not a live AI result." : "Coaching text is AI-assisted and is not a solver verdict.",
    ...replay.issues,
    "No equity, EV loss, or GTO frequency is claimed in this report.",
  ];
  return [
    "# Kevixo Poker Hand Review",
    "",
    `- Hand: ${includeRawHand ? hand.id : "Private identifier omitted"}`,
    `- Game: ${hand.game}`,
    `- Source: ${source === "demo" ? "Built-in demo (pre-generated sample)" : hand.platform}`,
    "- Hero: Hero",
    `- Hero cards: ${hero?.cards.length ? hero.cards.map(formatCard).join(" ") : "Unknown"}`,
    `- Board: ${[...hand.board.flop, hand.board.turn, hand.board.river].filter(Boolean).map((card) => formatCard(card!)).join(" ") || "Unknown"}`,
    `- Blinds: ${formatMoney(hand.smallBlind, hand.currency, hand.unitScale)} / ${formatMoney(hand.bigBlind, hand.currency, hand.unitScale)}`,
    "- Starting stacks:",
    ...hand.players.map((player) => `  - ${playerLabels.get(player.name)} (${player.position || "Unknown position"}): ${player.startingStack == null ? "Unknown" : formatMoney(player.startingStack, hand.currency, hand.unitScale)}`),
    "",
    "## Action Timeline",
    ...actionLines,
    "",
    "## Mathematical Facts",
    decision?.action ? `- Decision point: ${capitalize(decision.street)} — ${describeDecision(decision.action.actor === hand.hero, decision.action.kind, decision.amountToCall, hand.currency, hand.unitScale)}` : "- Decision point: Not available",
    decision ? `- Pot before Hero's decision: ${formatMoney(decision.pot, hand.currency, hand.unitScale)}` : "- Pot before Hero's decision: Not available",
    decision ? `- Hero contribution before decision: ${formatMoney(decision.heroContribution, hand.currency, hand.unitScale)}` : "- Hero contribution before decision: Not available",
    decision?.amountToCall ? `- Amount to call: ${formatMoney(decision.amountToCall, hand.currency, hand.unitScale)}` : "- Amount to call: Not applicable at the selected state",
    decision?.math.potOddsPercent != null ? `- Pot odds: ${decision.math.potOddsPercent}% (${decision.math.formula}); this uses the decision-time pot and does not adjust for the later ${hand.summaryRake != null ? formatMoney(hand.summaryRake, hand.currency, hand.unitScale) : "unknown"} rake.` : "- Pot odds: Not available for the selected state.",
    `- Final pot before rake: ${hand.summaryPot != null ? formatMoney(hand.summaryPot, hand.currency, hand.unitScale) : "Not available"}`,
    `- Rake: ${hand.summaryRake != null ? formatMoney(hand.summaryRake, hand.currency, hand.unitScale) : "Unknown"}`,
    ...(awards.length ? awards.map((action) => `- Actual award: ${playerLabels.get(action.actor) ?? "Unknown player"} collected ${action.amount != null ? formatMoney(action.amount, hand.currency, hand.unitScale) : "Unknown"}`) : ["- Actual award: Unknown"]),
    ...(knownShowdowns.length ? ["- Revealed at showdown:", ...knownShowdowns.map((action) => `  - ${playerLabels.get(action.actor) ?? "Unknown player"}: ${action.cards!.map(formatCard).join(" ")}`)] : ["- Revealed at showdown: None recorded"]),
    "",
    "## Coaching Report",
    `### Key Lesson\n${report.keyLesson}`,
    `### Biggest Mistake\n${report.biggestMistake}`,
    `### Better Decision\n${report.betterDecision}`,
    `### Why\n${report.why}`,
    `### Evidence\n${report.evidence}`,
    `### Next Time Checklist\n${report.nextTimeChecklist.map((item) => `- ${item}`).join("\n")}`,
    `### Coach Note\n${report.coachNote}`,
    `### Homework\n${report.homework}`,
    "",
    "## Data Limits and Assumptions",
    ...limitations.map((item) => `- ${item}`),
    includeRawHand ? `\n## Raw Hand History\n\`\`\`text\n${hand.rawText}\n\`\`\`` : "",
  ].filter(Boolean).join("\n");
}

function capitalize(value: string) { return `${value[0]?.toUpperCase() ?? ""}${value.slice(1)}`; }
function formatAction(value: string) { return value === "return" ? "Uncalled bet returned" : value === "award" ? "Collected pot" : capitalize(value); }
function formatCard(card: string) { const suits: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" }; return `${card[0] ?? "?"}${suits[card[1]?.toLowerCase()] ?? card.slice(1)}`; }
function describeDecision(heroActed: boolean, kind: string, amountToCall: number, currency: string, scale: number) { if (amountToCall > 0) return `Hero faces Call ${formatMoney(amountToCall, currency, scale)}`; return heroActed ? `Hero ${formatAction(kind)}` : `After opponent ${formatAction(kind)}`; }
