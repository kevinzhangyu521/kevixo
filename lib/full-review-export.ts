import type { CanonicalHand, ReplayLedger } from "@/lib/poker-lab/model";
import { formatMoney } from "@/lib/poker-lab/model";
import type { CoachingReport } from "@/services/ai";
import type { MathAnalysisSnapshot } from "@/lib/poker-lab/math-analysis";
import type { WhatIfScenario } from "@/lib/poker-lab/what-if";

export function createFullReviewMarkdown({ hand, replay, report, source, includeRawHand = false, selectedSnapshotIndex, mathAnalysis, whatIfScenarios }: {
  hand: CanonicalHand;
  replay: ReplayLedger;
  report: CoachingReport;
  source: "demo" | "user_hand";
  includeRawHand?: boolean;
  selectedSnapshotIndex?: number;
  mathAnalysis?: MathAnalysisSnapshot;
  whatIfScenarios?: WhatIfScenario[];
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
  const mathSection = mathAnalysis ? [
    "## User-selected Mathematical Analysis",
    `- Replay snapshot: ${mathAnalysis.snapshotIndex}`,
    `- Mode: ${mathAnalysis.mode === "range" ? "Opponent range" : "Known opponent hand"}`,
    `- Assumption: ${mathAnalysis.assumption}`,
    ...(mathAnalysis.opponentCards ? [`- Opponent cards: ${mathAnalysis.opponentCards.map(formatCard).join(" ")} (user-selected retrospective assumption)`] : [`- Selected range classes: ${mathAnalysis.selectedClasses?.join(", ") ?? "Not available"}`]),
    `- Effective combinations: ${mathAnalysis.effectiveCombos}`,
    `- Blocked combinations: ${mathAnalysis.blockedCombos}`,
    `- Win / Tie / Lose: ${formatPercent(mathAnalysis.current.win)} / ${formatPercent(mathAnalysis.current.tie)} / ${formatPercent(mathAnalysis.current.lose)}`,
    `- Equity: ${formatPercent(mathAnalysis.current.equity)}`,
    `- Method: ${mathAnalysis.current.method}`,
    `- Sample count: ${mathAnalysis.current.samples}`,
    `- Seed: ${mathAnalysis.seed ?? "Not applicable (exact enumeration)"}`,
    ...(mathAnalysis.current.estimatedMargin != null ? [`- Approximate 95% sampling margin: ±${formatPercent(mathAnalysis.current.estimatedMargin)}; range-model uncertainty is excluded.`] : ["- Uncertainty: exact over the stated range and known cards; the range assumption itself remains uncertain."]),
    "- Equity journey:",
    ...mathAnalysis.journey.map((point) => `  - ${point.street}: ${formatPercent(point.result.equity)} · ${point.result.method} · ${point.effectiveCombos} effective combinations · ${point.result.samples} outcomes`),
    ...(mathAnalysis.riverExplorer ? [`- Turn-to-river improvement probability: ${formatPercent(mathAnalysis.riverExplorer.improvementProbability)}`, ...mathAnalysis.riverExplorer.outcomes.filter((item) => item.improved).map((item) => `  - ${formatCard(item.card)}: ${item.category}; ${item.potentiallyDirty ? "potentially dirty improvement" : "winning improvement in stated range"}; conditional equity ${formatPercent(item.result.equity)}`)] : ["- Improvement explorer: Not calculated for this replay point"]),
    "- These figures are post-session study results, not GTO frequencies, EV, or live-play advice.",
    "",
  ] : [];
  const whatIfSection = whatIfScenarios?.filter((scenario) => scenario.result).length ? [
    "## User-selected What-If Scenarios",
    "These are post-session assumptions calculated locally. They do not change the recorded hand and are not EV, profit, GTO, or optimal-action claims.",
    ...whatIfScenarios.filter((scenario) => scenario.result).flatMap((scenario) => {
      const analysis = scenario.result!; const result = analysis.current;
      return [
        `### ${scenario.name}`,
        `- Replay point: ${capitalize(scenario.street)} · snapshot ${scenario.snapshotIndex}`,
        `- Known board at that point: ${scenario.originalBoard.map(formatCard).join(" ") || "Preflop"}`,
        `- Hypothetical future board: ${scenario.hypotheticalBoard.map(formatCard).join(" ") || "None"}`,
        `- Assumption mode: ${scenario.mode === "range" ? "Equally weighted opponent range" : "User-selected known opponent hand"}`,
        ...(scenario.mode === "range" ? [`- Selected range classes: ${scenario.selectedClasses.join(", ") || "None"}`] : [`- Opponent cards: ${scenario.knownOpponent.map(formatCard).join(" ") || "Not available"}`, `- Retrospective mode: ${scenario.retrospective ? "Explicitly enabled" : "Not enabled"}`]),
        `- Effective / blocked combinations: ${analysis.effectiveCombos} / ${analysis.blockedCombos}`,
        `- Win / Tie / Lose / Equity: ${formatPercent(result.win)} / ${formatPercent(result.tie)} / ${formatPercent(result.lose)} / ${formatPercent(result.equity)}`,
        `- Method and samples: ${result.method} · ${result.samples}`,
        result.estimatedMargin != null ? `- Approximate 95% sampling margin: ±${formatPercent(result.estimatedMargin)}; range uncertainty excluded.` : "- Exact enumeration over the stated cards and assumptions.",
      ];
    }), "",
  ] : [];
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
    ...mathSection,
    ...whatIfSection,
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
function formatPercent(value: number) { return `${(value * 100).toFixed(2)}%`; }
