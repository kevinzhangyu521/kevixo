"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { createFullReviewMarkdown } from "@/lib/full-review-export";
import { createLocalAnalysisMarkdown } from "@/lib/local-analysis";
import { HandPracticePanel } from "@/components/hand-practice-panel";
import { getHandPractice } from "@/lib/poker-lab/hand-practice";
import { buildReplayLedger } from "@/lib/poker-lab/ledger";
import { formatMoney, type PokerStreet } from "@/lib/poker-lab/model";
import { parsePokerStarsHand } from "@/lib/poker-lab/parser";
import type { CoachingReport } from "@/services/ai";
import { EquityRangeLab } from "@/components/equity-range-lab";
import { WhatIfLab } from "@/components/what-if-lab";
import type { MathAnalysisSnapshot } from "@/lib/poker-lab/math-analysis";
import type { WhatIfScenario } from "@/lib/poker-lab/what-if";
import { buildPotChart, findCoachingDecisionIndex, findSupportedDecisionIndex, getSeatPosition } from "@/lib/poker-lab/visualization";

import { HOME_LAB_TARGETS, defaultHomeLab, getHomeLabFromFragment, noHomeLabSubscription, watchHomeLabFragment } from "@/lib/homepage-lab-navigation";

const streetLabels: Array<{ street: PokerStreet; label: string }> = [
  { street: "preflop", label: "Preflop" }, { street: "flop", label: "Flop" },
  { street: "turn", label: "Turn" }, { street: "river", label: "River" }, { street: "showdown", label: "Showdown" },
];

const homeLabs = [
  { id: "replay", label: "Replay" },
  { id: "equity", label: "Equity Lab" },
  { id: "what-if", label: "What-If Lab" },
] as const;

export function PokerReplayLab({
  handHistory, report, source = "user_hand", homeDemo = false, linkedHomeModes = false, onPracticeVisibilityChange,
}: {
  handHistory: string;
  report?: CoachingReport;
  source?: "demo" | "user_hand";
  homeDemo?: boolean;
  linkedHomeModes?: boolean;
  onPracticeVisibilityChange?: (visible: boolean) => void;
}) {
  const [localLab, setLocalLab] = useState<(typeof homeLabs)[number]["id"]>("replay");
  const linkModes = homeDemo && linkedHomeModes;
  const linkedLab = useSyncExternalStore(linkModes ? watchHomeLabFragment : noHomeLabSubscription, linkModes ? getHomeLabFromFragment : defaultHomeLab, defaultHomeLab);
  const homeLab = linkModes ? linkedLab : localLab;
  const parsed = useMemo(() => parsePokerStarsHand(handHistory), [handHistory]);
  const replay = useMemo(() => parsed.hand ? buildReplayLedger(parsed.hand) : null, [parsed.hand]);
  const homeExampleIndex = replay?.snapshots.findIndex((item) => item.street === "turn") ?? -1;
  const [index, setIndex] = useState(() => {
    if (!replay) return 0;
    if (homeDemo && homeExampleIndex >= 0) return homeExampleIndex;
    return report ? findCoachingDecisionIndex(replay, report) : findSupportedDecisionIndex(replay);
  });
  const [playing, setPlaying] = useState(false);
  const [practicePosition, setPracticePosition] = useState<{ replay: typeof replay; index: number } | null>(null);
  const practiceTrigger = useRef<HTMLButtonElement>(null);
  const equityDestination = useRef<HTMLDivElement>(null);
  const whatIfDestination = useRef<HTMLDivElement>(null);
  const inPractice = practicePosition !== null && practicePosition.replay === replay && practicePosition.index === index;
  const [speed, setSpeed] = useState(1);
  const [includeRaw, setIncludeRaw] = useState(false);
  const [includeMath, setIncludeMath] = useState(false);
  const [includeWhatIf, setIncludeWhatIf] = useState(false);
  const [mathAnalysis, setMathAnalysis] = useState<MathAnalysisSnapshot>();
  const [whatIfScenarios, setWhatIfScenarios] = useState<WhatIfScenario[]>([]);
  const [status, setStatus] = useState("Ready to copy.");
  const [manualCopyText, setManualCopyText] = useState("");
  useLayoutEffect(() => {
    if (!inPractice || !onPracticeVisibilityChange) return;
    onPracticeVisibilityChange(true);
    return () => onPracticeVisibilityChange(false);
  }, [inPractice, onPracticeVisibilityChange]);
  useEffect(() => {
    if (!linkModes) return;
    return watchHomeLabFragment(() => setPlaying(false));
  }, [linkModes]);
  useEffect(() => {
    if (!playing || !replay || inPractice || (homeDemo && homeLab !== "replay")) return;
    if (index >= replay.snapshots.length - 1) return;
    const timer = window.setTimeout(() => {
      const nextIndex = Math.min(index + 1, replay.snapshots.length - 1);
      setIndex(nextIndex);
      if (nextIndex === replay.snapshots.length - 1) setPlaying(false);
    }, 900 / speed);
    return () => window.clearTimeout(timer);
  }, [index, playing, replay, speed, inPractice, homeDemo, homeLab]);

  if (!parsed.hand || !replay) {
    return <Card className="mt-8 border-amber-400/25 bg-amber-400/5"><CardTitle>Replay unavailable</CardTitle><p className="mt-3 text-sm leading-6 text-slate-300">{parsed.issues[0] ?? "This hand cannot be replayed safely yet."} The original hand and coaching report remain available.</p></Card>;
  }
  const snapshot = replay.snapshots[Math.min(index, replay.snapshots.length - 1)];
  const hand = parsed.hand;
  const exercise = homeDemo || report ? null : getHandPractice(replay, index, parsed.status);
  const practiceVisible = Boolean(inPractice && exercise);

  function moveTo(next: number | ((current: number) => number)) {
    setPlaying(false);
    setPracticePosition(null);
    setIndex(next);
  }

  function exitPractice(lab?: "equity" | "what-if") {
    setPracticePosition(null);
    window.requestAnimationFrame(() => {
      const destination = lab === "equity" ? equityDestination.current
        : lab === "what-if" ? whatIfDestination.current : practiceTrigger.current;
      destination?.focus();
    });
  }
  const potChart = buildPotChart(replay.snapshots.map((item) => item.pot), { left: 8, right: 92, top: 7, bottom: 37 });
  const potPoints = potChart.points.map(([x, y]) => `${x},${y}`).join(" ");
  const currentPotPoint = potChart.points[Math.min(index, potChart.points.length - 1)];
  const supportedDecisionIndex = report ? findCoachingDecisionIndex(replay, report) : findSupportedDecisionIndex(replay);

  async function copyReview() {
    const markdown = report
      ? createFullReviewMarkdown({ hand, replay: replay!, report, source, includeRawHand: includeRaw, selectedSnapshotIndex: index, mathAnalysis: includeMath && mathAnalysis?.snapshotIndex === snapshot.index ? mathAnalysis : undefined, whatIfScenarios: includeWhatIf ? whatIfScenarios : undefined })
      : createLocalAnalysisMarkdown(hand, replay!, index);
    setManualCopyText("");
    try {
      await navigator.clipboard.writeText(markdown);
      setStatus("Full review copied as Markdown.");
    } catch {
      setManualCopyText(markdown);
      setStatus("Clipboard access failed. Select and copy the review below manually.");
    }
  }

  const equityLab = <EquityRangeLab hand={hand} snapshot={snapshot} autoCalculate={!homeDemo && source === "demo" && index === supportedDecisionIndex} onJumpToSupportedDecision={index === supportedDecisionIndex ? undefined : () => { moveTo(supportedDecisionIndex); }} onAnalysisChange={setMathAnalysis} onSelectStreet={(street) => { const target = replay.snapshots.findIndex((item) => item.street === street); if (target >= 0) { moveTo(target); } }} />;
  const whatIfLab = <WhatIfLab key={snapshot.index} hand={hand} snapshot={snapshot} onScenariosChange={setWhatIfScenarios} />;

  return (
    <section className={homeDemo ? "notranslate min-w-0" : "notranslate fade-in mt-8"} aria-label={homeDemo ? "Interactive poker demo" : "Visual Replay Lab"} translate="no" data-home-mode={linkModes ? homeLab : undefined}>
      <Card className="overflow-hidden border-primary/30 bg-slate-950/72 p-0">
        {homeDemo ? (
          <div className="border-b border-slate-800 p-3">
            <h2 className="mb-2 text-sm font-semibold text-slate-100">Try a sample hand</h2>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Demo tools">
              {homeLabs.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={homeLab === id} onClick={() => {
                  setPlaying(false);
                  if (!linkModes) return setLocalLab(id);
                  if (window.location.hash === HOME_LAB_TARGETS[id]) return;
                  window.history.replaceState(window.history.state, "", HOME_LAB_TARGETS[id]);
                  window.dispatchEvent(new Event("hashchange"));
                }}
                  className={`min-h-11 rounded-lg border px-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary ${homeLab === id ? "border-primary bg-primary/15 text-primary" : "border-slate-700 text-slate-200 hover:border-primary/60"}`}>
                  {label}
                </button>
              ))}
            </div>
            {homeLab !== "replay" && homeExampleIndex >= 0 && index !== homeExampleIndex && (
              <button type="button" className="mt-2 min-h-10 text-xs font-semibold text-primary" onClick={() => setIndex(homeExampleIndex)}>Return to sample turn</button>
            )}
          </div>
        ) : <div className="border-b border-slate-800 p-5 md:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Visual first · verified actions</p>
          <CardTitle className="mt-2">Visual Replay Lab</CardTitle>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">Replay the recorded action one step at a time. Pot, stacks, and odds come from the hand history—not the AI report.</p>
          {[...parsed.issues, ...replay.issues].length ? <div className="mt-4 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-sm leading-6 text-amber-100">Limited replay: {[...parsed.issues, ...replay.issues].join(" ")}</div> : null}
        </div>}

        {(!homeDemo || homeLab === "replay") && <div className={homeDemo || practiceVisible ? "" : "grid gap-0 xl:grid-cols-[minmax(0,1.45fr)_minmax(330px,.55fr)]"}>
          <div className={homeDemo ? "p-3" : practiceVisible ? "mx-auto max-w-[808px] p-4 md:p-6" : "p-4 md:p-6"}>
            <div className="kv-board relative mx-auto aspect-[4/3] w-full max-w-[760px] overflow-hidden rounded-[38%] border-4 border-slate-700 bg-[radial-gradient(ellipse_at_center,#14532d_0%,#064e3b_55%,#022c22_100%)] shadow-[inset_0_0_80px_rgba(0,0,0,.45)] sm:aspect-[16/10]">
              <div className="absolute inset-0">
                {snapshot.players.map((player, playerIndex) => <PlayerSeat key={player.name} player={player} index={playerIndex} heroIndex={snapshot.players.findIndex((candidate) => candidate.isHero)} playerCount={snapshot.players.length} />)}
              </div>
              <div className="absolute left-1/2 top-1/2 z-10 flex w-[44%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 sm:w-[46%]">
                <div className="flex min-h-12 items-center justify-center gap-1.5">{snapshot.board.map((card) => <PlayingCard key={card} card={card} />)}</div>
                <div className="rounded-full border border-emerald-300/20 bg-slate-950/75 px-4 py-2 text-center text-xs font-semibold text-white shadow-xl sm:text-sm">Pot {formatMoney(snapshot.pot, hand.currency, hand.unitScale)}</div>
              </div>
            </div>

            <div className={homeDemo ? "mt-3 grid grid-cols-3 gap-1.5 [&>button]:min-h-11 [&>button]:min-w-0 [&>button]:px-1" : practiceVisible ? "mt-3 grid grid-cols-4 gap-1.5 [&>button]:min-w-0 [&>button]:px-1" : "kv-control-rack mt-5 flex flex-wrap items-center gap-2 rounded-b-xl p-2.5"} aria-label="Replay controls">
              <Button type="button" variant="secondary" onClick={() => { if (homeDemo && index === replay.snapshots.length - 1) setIndex(0); setPracticePosition(null); setPlaying((value) => !value); }}>{playing ? "Pause" : "Play"}</Button>
              <Button type="button" variant="secondary" aria-label="Previous Action" disabled={homeDemo && index === 0} onClick={() => { moveTo((value) => Math.max(0, value - 1)); }}>{practiceVisible ? "Prev" : homeDemo ? "Previous" : "Previous Action"}</Button>
              <Button type="button" variant="secondary" aria-label="Next Action" disabled={homeDemo && index === replay.snapshots.length - 1} onClick={() => { moveTo((value) => Math.min(replay.snapshots.length - 1, value + 1)); }}>{homeDemo || practiceVisible ? "Next" : "Next Action"}</Button>
              {!homeDemo && <><Button type="button" variant="secondary" onClick={() => { moveTo(0); }}>Restart</Button>
              {!practiceVisible && <label className="ml-auto flex items-center gap-2 text-xs text-slate-400">Playback Speed<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-slate-100"><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option></select></label>}</>}
            </div>
            {homeDemo && <p className="mt-2 text-center text-xs text-slate-300" role="status"><span className="capitalize">{snapshot.street}</span> · Step {index + 1} of {replay.snapshots.length}</p>}
            {!homeDemo && <div className="mt-3 flex flex-wrap gap-2">{streetLabels.map(({ street, label }) => { const target = replay.snapshots.findIndex((item) => item.street === street); return target >= 0 ? <button key={street} type="button" onClick={() => { moveTo(target); }} className={`min-h-10 rounded-full border px-3 py-1.5 text-xs font-semibold ${snapshot.street === street ? "border-primary/60 bg-primary/15 text-primary" : "border-slate-700 text-slate-300"}`}>{label}</button> : null; })}</div>}
            {exercise && (practiceVisible ? (
              <HandPracticePanel
                key={snapshot.index}
                exercise={exercise} street={snapshot.street}
                potLabel={formatMoney(exercise.pot, hand.currency, hand.unitScale)}
                callLabel={formatMoney(exercise.amountToCall, hand.currency, hand.unitScale)}
                onReturn={() => exitPractice()} onOpenLab={exitPractice}
              />
            ) : (
              <Button asChild className="mt-4 min-h-11">
                <button ref={practiceTrigger} type="button" onClick={() => {
                  setPlaying(false);
                  setPracticePosition({ replay, index });
                }}>Practice This Hand</button>
              </Button>
            ))}
          </div>

          {!homeDemo && !practiceVisible && <div className="border-t border-slate-800 p-4 md:p-6 xl:border-l xl:border-t-0">
            <CardTitle>Mathematical Facts</CardTitle>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Fact label="Current pot" value={formatMoney(snapshot.pot, hand.currency, hand.unitScale)} />
              <Fact label="Amount to call" value={formatMoney(snapshot.amountToCall, hand.currency, hand.unitScale)} />
              <Fact label="Effective stack" value={snapshot.effectiveStack == null ? "Not available" : formatMoney(snapshot.effectiveStack, hand.currency, hand.unitScale)} />
              <Fact label="Hero contribution" value={formatMoney(snapshot.heroContribution, hand.currency, hand.unitScale)} />
              <Fact label="Pot odds" value={snapshot.math.potOddsPercent == null ? "Not applicable" : `${snapshot.math.potOddsPercent}%`} />
              <Fact label="Stack-to-pot ratio" value={snapshot.math.stackToPotRatio == null ? "Not available" : snapshot.math.stackToPotRatio.toFixed(2)} />
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">Pot odds = amount to call ÷ (current pot + amount to call). Shown only when Hero faces a known call amount. No equity or solver frequency is inferred.</p>

            <CardTitle className="mt-7">Pot Development</CardTitle>
            <svg viewBox="0 0 100 48" className="mt-3 h-28 w-full rounded-xl border border-slate-800 bg-slate-950/70" role="img" aria-label="Pot development by action">
              <line x1="8" y1="37" x2="92" y2="37" stroke="#334155" strokeWidth=".7" />
              <polyline points={potPoints} fill="none" stroke="var(--color-primary, #38bdf8)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              {currentPotPoint ? <><line x1={currentPotPoint[0]} y1="5" x2={currentPotPoint[0]} y2="39" stroke="#f8fafc" strokeWidth="1" vectorEffect="non-scaling-stroke" /><circle cx={currentPotPoint[0]} cy={currentPotPoint[1]} r="2" fill="#f8fafc" /></> : null}
              <text x="8" y="45" fill="#94a3b8" fontSize="4">Start</text><text x="92" y="45" textAnchor="end" fill="#94a3b8" fontSize="4">After payout</text><text x="8" y="5" fill="var(--color-sky-300, #7dd3fc)" fontSize="4">Peak {formatMoney(potChart.maxValue, hand.currency, hand.unitScale)}</text>
            </svg>
            <p className="mt-2 text-xs text-slate-500">Peak is the pot before payout. The final point is the amount remaining after recorded awards and returns.</p>
          </div>}
        </div>}

        {!homeDemo && !practiceVisible && <><div className="border-t border-slate-800 p-4 md:p-6">
          <CardTitle>Action Timeline</CardTitle>
          <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">{replay.snapshots.map((item, snapshotIndex) => ({ item, snapshotIndex })).filter(({ item }) => item.action).map(({ item, snapshotIndex }) => { const action = item.action!; const player = hand.players.find((candidate) => candidate.name === action.actor); return <button key={action.id} type="button" onClick={() => { moveTo(snapshotIndex); }} className={`grid w-full grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm ${index === snapshotIndex ? "border-primary/50 bg-primary/10" : "border-slate-800 bg-slate-950/45 hover:border-slate-700"}`}><span className="text-xs font-semibold uppercase text-primary">{action.street}</span><span className="min-w-0 text-slate-200"><strong>{action.actor}</strong> <span className="text-slate-500">({player?.position})</span> · {actionLabel(action.kind)}{(action.amountTo ?? action.amount) != null ? ` ${formatMoney((action.amountTo ?? action.amount)!, hand.currency, hand.unitScale)}` : ""}</span><span className="text-xs text-slate-500">Pot {formatMoney(item.pot, hand.currency, hand.unitScale)}</span></button>; })}</div>
        </div>

        <div className="border-t border-slate-800 p-4 md:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div><CardTitle>{report ? "Full Review Export" : "Local Analysis Export"}</CardTitle><p className="mt-2 text-sm leading-6 text-slate-400">Copy a structured, anonymous summary. Raw hand text and player names stay private.</p>{report ? <label className="mt-3 flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={includeRaw} onChange={(event) => setIncludeRaw(event.target.checked)} /> Include raw hand history and player names</label> : null}<label className="mt-2 flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={includeMath} disabled={!mathAnalysis || mathAnalysis.snapshotIndex !== snapshot.index} onChange={(event) => setIncludeMath(event.target.checked)} /> Include current mathematical analysis</label><label className="mt-2 flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={includeWhatIf} disabled={!whatIfScenarios.some((item) => item.result)} onChange={(event) => setIncludeWhatIf(event.target.checked)} /> Include What-If scenarios</label></div>
            <div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={() => void copyReview()}>Copy Full Review</Button></div>
          </div><p className="mt-3 text-xs text-slate-500" role="status">{status}</p>
          {manualCopyText ? <textarea readOnly aria-label="Manual review copy" value={manualCopyText} onFocus={(event) => event.currentTarget.select()} className="mt-3 h-48 w-full rounded-xl border border-amber-300/30 bg-slate-950 p-3 font-mono text-xs leading-5 text-slate-200" /> : null}
        </div></>}
        {homeDemo ? (
          <>{homeLab === "equity" && equityLab}{homeLab === "what-if" && whatIfLab}</>
        ) : (
          <div hidden={practiceVisible}>
            <div ref={equityDestination} tabIndex={-1} aria-label="Equity Lab" role="region">{equityLab}</div>
            <div ref={whatIfDestination} tabIndex={-1} aria-label="What-If Lab" role="region">{whatIfLab}</div>
          </div>
        )}
      </Card>
    </section>
  );
}

function PlayerSeat({ player, index, playerCount, heroIndex }: { player: ReturnType<typeof buildReplayLedger>["snapshots"][number]["players"][number]; index: number; playerCount: number; heroIndex: number }) {
  const { left, top } = getSeatPosition(index, playerCount, heroIndex);
  return <div style={{ left: `${left}%`, top: `${top}%` }} className={`absolute z-20 w-[54px] -translate-x-1/2 -translate-y-1/2 rounded-lg border px-1 py-1 text-center shadow-lg sm:w-[88px] sm:rounded-xl sm:px-2 sm:py-1.5 ${player.isHero ? "border-primary bg-primary/25 ring-2 ring-primary/35" : player.lastAction ? "border-amber-300/70 bg-slate-900 ring-1 ring-amber-300/30" : "border-slate-700 bg-slate-950/90"}`}><div className="truncate text-[8px] font-semibold text-white sm:text-[11px]">{player.name} · {player.position}</div><div className="text-[8px] font-semibold text-amber-200 sm:text-[11px]">{formatMoney(player.remainingStack)}</div><div className="mt-0.5 flex justify-center gap-0.5 sm:mt-1">{player.visibleCards.length ? player.visibleCards.map((card) => <PlayingCard key={card} card={card} small />) : <><PlayingCard card="?" small /><PlayingCard card="?" small /></>}</div>{player.lastAction ? <div className="mt-0.5 truncate text-[7px] font-bold uppercase text-primary sm:mt-1 sm:text-[9px]">{actionLabel(player.lastAction)}</div> : null}</div>;
}
function PlayingCard({ card, small = false }: { card: string; small?: boolean }) { const red = /[hd]$/i.test(card); const suit: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" }; const label = card === "?" ? "◆" : `${card[0]}${suit[card[1]?.toLowerCase()] ?? card.slice(1)}`; return <span translate="no" className={`notranslate inline-flex items-center justify-center rounded border border-slate-300 bg-white font-bold shadow ${small ? "h-5 w-3.5 text-[7px] sm:h-8 sm:w-6 sm:text-xs" : "h-8 w-5 text-[10px] sm:h-14 sm:w-10 sm:text-base"} ${red ? "text-red-600" : "text-slate-950"}`}>{label}</span>; }
function Fact({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-100">{value}</p></div>; }
function actionLabel(kind: string) { return kind === "return" ? "Return" : kind === "award" ? "Collected" : `${kind[0]?.toUpperCase() ?? ""}${kind.slice(1)}`; }
