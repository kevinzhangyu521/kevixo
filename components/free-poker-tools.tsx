"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PokerReplayLab } from "@/components/poker-replay-lab";
import { ShareDialog } from "@/components/share-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { demoHands } from "@/lib/demo-hands";
import { trackFreeToolCalculated, trackFreeToolReviewClicked, trackShareDialogOpened } from "@/lib/analytics";
import { holdemDeck } from "@/lib/poker-lab/browser-equity-engine";
import type { MathAnalysisSnapshot } from "@/lib/poker-lab/math-analysis";
import { buildRangeMatrix, exampleRangePreset, getRangeSummary } from "@/lib/poker-lab/range";
import { calculatePotOdds, validateToolCards } from "@/lib/poker-tools";

const matrix = buildRangeMatrix();
export function PokerEquityCalculator() {
  const [hero, setHero] = useState<[string, string]>(["As", "Qh"]);
  const [board, setBoard] = useState<string[]>(["Js", "Td", "2c", "", ""]);
  const [mode, setMode] = useState<"range" | "known_hand">("range");
  const [opponent, setOpponent] = useState<[string, string]>(["Kh", "Kc"]);
  const [selected, setSelected] = useState(exampleRangePreset);
  const calculation = useToolCalculation();
  const known = [...hero, ...board.filter(Boolean)];
  const summary = getRangeSummary(selected, known);

  function calculate() {
    const cards = [...known, ...(mode === "known_hand" ? opponent : [])];
    const validation = validateToolCards(cards);
    if (!validation.valid) return calculation.fail(validation.error!);
    calculation.run({
      key: `equity:${cards.join(":")}:${selected.join(",")}`,
      snapshotIndex: 0,
      hero,
      currentBoard: board.filter(Boolean),
      streetBoards: [{ street: streetName(board.filter(Boolean).length), board: board.filter(Boolean) }],
      mode,
      selectedClasses: selected,
      knownOpponent: mode === "known_hand" ? opponent : undefined,
      trials: 7500,
      seed: 20261205,
    }, "poker_equity_calculator");
  }

  return <ToolPanel title="Equity Result" action={<CalculateButtons calculation={calculation} onCalculate={calculate} />}>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="min-w-0 space-y-4"><CardPicker title="Hero cards" values={hero} onChange={(values) => setHero(values as [string, string])} /><CardPicker title="Board cards (optional)" values={board} onChange={setBoard} optional />
        <div className="flex flex-wrap gap-2"><ModeButton active={mode === "range"} onClick={() => setMode("range")}>Opponent Range</ModeButton><ModeButton active={mode === "known_hand"} onClick={() => setMode("known_hand")}>Known Hand</ModeButton></div>
        {mode === "known_hand" ? <CardPicker title="Opponent cards" values={opponent} onChange={(values) => setOpponent(values as [string, string])} /> : <RangeMatrix selected={selected} onChange={setSelected} summary={summary} />}
      </div>
      <EquityResult result={calculation.result} status={calculation.status} progress={calculation.progress} />
    </div>
    <ToolCta tool="poker_equity_calculator" sharePath="/poker-equity-calculator" shareTitle="Poker Equity Calculator" />
  </ToolPanel>;
}

export function PokerPotOddsCalculator() {
  const [pot, setPot] = useState(75);
  const [call, setCall] = useState(25);
  const [equity, setEquity] = useState(40);
  const result = calculatePotOdds(pot, call, equity);
  const positive = (result.edge ?? 0) >= 0;
  return <ToolPanel title="Pot Odds Result">
    <div className="grid gap-6 lg:grid-cols-2"><div className="grid gap-4 sm:grid-cols-3"><NumberInput label="Current Pot" value={pot} onChange={setPot} /><NumberInput label="Amount to Call" value={call} onChange={setCall} /><NumberInput label="Assumed Equity" value={equity} onChange={setEquity} suffix="%" /></div>
      <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-4 sm:p-5" aria-live="polite"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Required Equity</p><p className="mt-2 text-4xl font-semibold tabular-nums text-white sm:text-5xl">{result.requiredEquity.toFixed(2)}%</p><div className="mt-5 h-4 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-primary" style={{ width: `${Math.min(100, result.requiredEquity)}%` }} /></div><p className={`mt-4 font-semibold ${positive ? "text-emerald-300" : "text-amber-300"}`}>Assumed equity is {Math.abs(result.edge ?? 0).toFixed(2)} points {positive ? "above" : "below"} the call threshold.</p></div></div>
    <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/45 p-4 text-sm leading-6 text-slate-300">Formula: amount to call ÷ (current pot + amount to call) = {result.amountToCall} ÷ {result.finalPot}. This compares a break-even threshold with your own equity assumption; it is not a complete EV or GTO recommendation.</div>
    <ToolCta tool="poker_pot_odds_calculator" sharePath="/poker-pot-odds-calculator" shareTitle="Poker Pot Odds Calculator" />
  </ToolPanel>;
}

export function PokerRangeCalculator() {
  const [selected, setSelected] = useState(exampleRangePreset);
  const [blockers, setBlockers] = useState<string[]>(["As", "Kh", "", "", ""]);
  const validation = validateToolCards(blockers.filter(Boolean));
  const summary = getRangeSummary(selected, validation.valid ? blockers.filter(Boolean) : []);
  return <ToolPanel title="Range Composition">
    <div className="grid gap-5 xl:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)]"><div><CardPicker title="Hero and board blockers" values={blockers} onChange={setBlockers} optional />{!validation.valid ? <Notice>{validation.error}</Notice> : null}<div className="mt-4 grid grid-cols-2 gap-3"><Metric label="Selected" value={`${summary.selectedCombos} combos`} /><Metric label="Effective" value={`${summary.effectiveCombos} combos`} /><Metric label="Blocked" value={`${summary.blockedCombos} combos`} /><Metric label="Range" value={`${summary.percentOfAllCombos}% of 1,326`} /></div></div><RangeMatrix selected={selected} onChange={setSelected} summary={summary} /></div>
    <p className="mt-4 text-xs leading-5 text-slate-400">Every selected combination is equally weighted. The example range is a study preset, not a solver strategy or GTO frequency.</p><ToolCta tool="poker_range_calculator" sharePath="/poker-range-calculator" shareTitle="Poker Range Calculator" />
  </ToolPanel>;
}

export function PokerHandReplayerTool() {
  const [history, setHistory] = useState(demoHands[0].hand);
  const [active, setActive] = useState(demoHands[0].hand);
  return <div className="min-w-0 space-y-6"><Card className="min-w-0 border-slate-700 p-4 shadow-none sm:p-6"><CardTitle>Completed Hand History</CardTitle><textarea value={history} onChange={(event) => setHistory(event.target.value)} className="mt-4 h-56 w-full rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-base leading-6 text-slate-200 focus-visible:outline-2 focus-visible:outline-primary sm:text-sm" aria-label="Completed hand history" /><div className="mt-4 flex flex-wrap gap-3"><Button onClick={() => { setActive(history); trackFreeToolCalculated("poker_hand_replayer", "local_parser"); }}>Replay Hand</Button><Button variant="secondary" onClick={() => { setHistory(demoHands[0].hand); setActive(demoHands[0].hand); }}>Load Example</Button></div><p className="mt-3 text-xs text-slate-400">Parsing and replay run locally in your browser. Unsupported or incomplete formats are reported instead of guessed.</p></Card><PokerReplayLab handHistory={active} source="user_hand" /><ToolCta tool="poker_hand_replayer" sharePath="/poker-hand-replayer" shareTitle="Poker Hand Replayer" /></div>;
}

export function PokerOutsCalculator() {
  const [hero, setHero] = useState<[string, string]>(["Qs", "Js"]);
  const [board, setBoard] = useState<string[]>(["Ts", "8s", "2d", "4c"]);
  const [selected, setSelected] = useState(exampleRangePreset);
  const calculation = useToolCalculation();
  const known = [...hero, ...board];
  const summary = getRangeSummary(selected, known);
  function calculate() {
    const validation = validateToolCards(known);
    if (!validation.valid) return calculation.fail(validation.error!);
    calculation.run({ key: `outs:${known.join(":")}:${selected.join(",")}`, snapshotIndex: 0, hero, currentBoard: board, streetBoards: [{ street: "Turn", board }], mode: "range", selectedClasses: selected, trials: 5000, seed: 20261205 }, "poker_outs_calculator");
  }
  return <ToolPanel title="Turn to River Explorer" action={<CalculateButtons calculation={calculation} onCalculate={calculate} />}><div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.28fr)]"><div className="min-w-0 space-y-4"><CardPicker title="Hero cards" values={hero} onChange={(values) => setHero(values as [string, string])} /><CardPicker title="Turn board (four cards)" values={board} onChange={setBoard} /><RangeMatrix selected={selected} onChange={setSelected} summary={summary} compact /></div><OutsResult result={calculation.result} status={calculation.status} /></div><ToolCta tool="poker_outs_calculator" sharePath="/poker-outs-calculator" shareTitle="Poker Outs Calculator" /></ToolPanel>;
}

function useToolCalculation() {
  const workerRef = useRef<Worker | null>(null);
  const [result, setResult] = useState<MathAnalysisSnapshot>();
  const [status, setStatus] = useState("Ready");
  const [progress, setProgress] = useState(0);
  useEffect(() => () => workerRef.current?.terminate(), []);
  function run(request: Record<string, unknown>, tool: string) {
    workerRef.current?.terminate(); setResult(undefined); setStatus("Calculating in your browser…"); setProgress(0);
    const worker = new Worker(new URL("../lib/poker-lab/equity-worker.ts", import.meta.url), { type: "module" }); workerRef.current = worker; const id = Date.now();
    worker.onmessage = (event: MessageEvent<{ id: number; progress?: number; result?: MathAnalysisSnapshot; error?: string }>) => { if (event.data.id !== id) return; if (event.data.progress != null) setProgress(event.data.progress); if (event.data.error) { setStatus(event.data.error); worker.terminate(); } if (event.data.result) { setResult(event.data.result); setStatus("Complete"); setProgress(100); trackFreeToolCalculated(tool, event.data.result.current.method); worker.terminate(); } };
    worker.postMessage({ id, request });
  }
  function cancel() { workerRef.current?.terminate(); workerRef.current = null; setStatus("Cancelled"); setProgress(0); }
  function fail(message: string) { setResult(undefined); setStatus(message); setProgress(0); }
  return { result, status, progress, run, cancel, fail };
}

function CalculateButtons({ calculation, onCalculate }: { calculation: ReturnType<typeof useToolCalculation>; onCalculate: () => void }) { const busy = calculation.status.startsWith("Calculating"); return <div className="flex flex-wrap gap-2"><Button onClick={onCalculate} disabled={busy}>Calculate</Button>{busy ? <Button variant="secondary" onClick={calculation.cancel}>Cancel</Button> : null}</div>; }
function EquityResult({ result, status, progress }: { result?: MathAnalysisSnapshot; status: string; progress: number }) { if (!result) return <EmptyResult status={status} progress={progress} />; return <div className="min-w-0 rounded-xl border border-slate-700 bg-slate-950/60 p-3 sm:p-5"><div className="grid grid-cols-2 gap-2 md:grid-cols-4"><Metric label="Win" value={percent(result.current.win)} /><Metric label="Tie" value={percent(result.current.tie)} /><Metric label="Lose" value={percent(result.current.lose)} /><Metric label="Equity" value={percent(result.current.equity)} /></div><div className="mt-5 flex h-5 overflow-hidden rounded-full bg-slate-800"><div className="bg-emerald-400" style={{ width: percent(result.current.win) }} /><div className="bg-amber-300" style={{ width: percent(result.current.tie) }} /><div className="bg-rose-500" style={{ width: percent(result.current.lose) }} /></div><p className="mt-4 text-sm text-slate-300">{result.current.method} · {result.current.samples.toLocaleString()} outcomes · {result.effectiveCombos} effective combinations · {result.blockedCombos} blocked.</p>{result.current.estimatedMargin != null ? <p className="mt-2 text-xs text-slate-400">Estimated 95% sampling margin: ±{percent(result.current.estimatedMargin)}.</p> : null}</div>; }
function OutsResult({ result, status }: { result?: MathAnalysisSnapshot; status: string }) { const explorer = result?.riverExplorer; if (!explorer) return <EmptyResult status={status === "Complete" ? "Turn-to-river results are unavailable for this input." : status} progress={0} />; const sorted = [...explorer.outcomes].sort((a, b) => b.result.equity - a.result.equity); return <div className="min-w-0 rounded-xl border border-slate-700 bg-slate-950/60 p-3 sm:p-5"><div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Metric label="Possible Rivers" value={`${explorer.unknownCards}`} /><Metric label="Improvement Probability" value={percent(explorer.improvementProbability)} /><Metric label="Range Assumption" value="Equal weight" /></div><div className="mt-5 grid grid-cols-3 gap-2 min-[390px]:grid-cols-4 sm:grid-cols-6 lg:grid-cols-8">{sorted.map((outcome) => <div key={outcome.card} className={`rounded-lg border p-2 text-center ${outcome.improved ? "border-primary/60 bg-primary/10" : "border-slate-800 bg-slate-900"}`}><PlayingCardText card={outcome.card} /><p className="mt-1 text-[10px] text-slate-400">{percent(outcome.result.equity)}</p><p className="text-[10px] leading-tight text-slate-400">{outcome.improved ? outcome.potentiallyDirty ? "Dirty?" : "Improves" : "No hand upgrade"}</p></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-400">Hand improvement is not the same as winning. “Dirty?” marks an improvement that can still lose against part of the selected range.</p></div>; }

function RangeMatrix({ selected, onChange, summary, compact = false }: { selected: string[]; onChange: (next: string[]) => void; summary: ReturnType<typeof getRangeSummary>; compact?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-white">Opponent range</h3>
        <div className="flex flex-wrap gap-2">
          <SmallButton onClick={() => onChange(exampleRangePreset)}>Example</SmallButton>
          <SmallButton onClick={() => onChange(matrix.flat().map((cell) => cell.id))}>Select All</SmallButton>
          <SmallButton onClick={() => onChange([])}>Clear</SmallButton>
        </div>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-400 sm:hidden">Scroll across the grid to reach all hands.</p>
      <div role="group" aria-label="Opponent starting hands" tabIndex={0} className="mt-2 overflow-x-auto rounded-lg border border-slate-700 bg-slate-950/60 p-1">
        <div className={`grid min-w-[430px] grid-cols-[repeat(13,minmax(0,1fr))] gap-[2px] ${compact ? "max-w-xl" : "w-full"}`} translate="no">
          {matrix.flat().map((cell) => {
            const active = selected.includes(cell.id);
            const colors = !active ? "bg-slate-800 text-slate-300" : cell.kind === "pair" ? "bg-[#c4aa75] text-[#1c231e]" : cell.kind === "suited" ? "bg-[#98bca7] text-[#17271e]" : "bg-[#375b4e] text-white";
            return <button key={cell.id} type="button" aria-pressed={active} onClick={() => onChange(active ? selected.filter((id) => id !== cell.id) : [...selected, cell.id])} className={`min-h-9 min-w-0 rounded-sm border border-slate-700/60 text-[10px] font-semibold focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary ${colors}`}>{cell.id}</button>;
          })}
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-400" aria-live="polite">{summary.selectedCombos} selected · {summary.effectiveCombos} effective · {summary.blockedCombos} blocked · {summary.percentOfAllCombos}% of 1,326.</p>
    </div>
  );
}
function CardPicker({ title, values, onChange, optional = false }: { title: string; values: string[]; onChange: (next: string[]) => void; optional?: boolean }) { return <div><p className="mb-2 text-sm font-semibold text-slate-200">{title}</p><div className="flex flex-wrap gap-2">{values.map((value, index) => <select key={index} value={value} onChange={(event) => onChange(values.map((card, cardIndex) => cardIndex === index ? event.target.value : card))} className="min-h-11 min-w-14 rounded-lg border border-slate-700 bg-slate-950 px-2 text-base text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary" aria-label={`${title} ${index + 1}`}><option value="">{optional ? "—" : "Choose"}</option>{holdemDeck.map((card) => <option key={card} value={card}>{cardLabel(card)}</option>)}</select>)}</div></div>; }
function ToolPanel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) { return <Card className="min-w-0 border-slate-700 bg-panel p-4 shadow-none sm:p-6"><div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><CardTitle>{title}</CardTitle>{action}</div>{children}</Card>; }
function EmptyResult({ status, progress }: { status: string; progress: number }) { return <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center"><p className="font-semibold text-slate-200" role="status">{status}</p><p className="mt-2 text-sm text-slate-400">Results appear here after a local browser calculation.</p>{progress > 0 ? <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-primary" style={{ width: `${progress}%` }} /></div> : null}</div>; }
function ToolCta({ tool, sharePath, shareTitle }: { tool: string; sharePath: string; shareTitle: string }) { return <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center"><div><p className="font-semibold text-white">Want the complete decision story?</p><p className="mt-1 text-sm text-slate-300">Use Kevixo’s full post-session hand review for a structured study workflow.</p></div><div className="flex flex-wrap gap-2"><ToolShareButton tool={tool} sharePath={sharePath} shareTitle={shareTitle} /><Button asChild><Link href="/review" onClick={() => trackFreeToolReviewClicked(tool)}>Analyze Your Full Hand</Link></Button></div></div>; }
function ToolShareButton({ tool, sharePath, shareTitle }: { tool: string; sharePath: string; shareTitle: string }) { const [open, setOpen] = useState(false); const publicUrl = `https://www.kevixo.com${sharePath}`; return <><Button type="button" variant="secondary" onClick={() => { trackShareDialogOpened("free_tool", tool); setOpen(true); }}>Share this tool</Button><ShareDialog open={open} onClose={() => setOpen(false)} sourceType="free_tool" toolName={tool} publicUrl={publicUrl} title={shareTitle} /></>; }
function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) { return <button type="button" onClick={onClick} aria-pressed={active} className={`min-h-11 rounded-lg border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${active ? "border-primary bg-primary/15 text-primary" : "border-slate-700 text-slate-300"}`}>{children}</button>; }
function SmallButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) { return <button type="button" onClick={onClick} className="min-h-11 rounded-lg border border-slate-700 px-2.5 text-xs font-semibold text-slate-200 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary">{children}</button>; }
function NumberInput({ label, value, onChange, suffix }: { label: string; value: number; onChange: (value: number) => void; suffix?: string }) { return <label className="text-sm font-semibold text-slate-200">{label}<span className="relative mt-2 block"><input type="number" inputMode="decimal" min="0" step="0.01" value={value} onChange={(event) => onChange(Number(event.target.value))} className={`min-h-12 w-full rounded-xl border border-slate-700 bg-slate-950 pl-3 text-base text-white focus-visible:outline-2 focus-visible:outline-primary ${suffix ? "pr-10" : "pr-3"}`} />{suffix ? <span className="absolute right-3 top-3 text-slate-500">{suffix}</span> : null}</span></label>; }
function Metric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words font-semibold tabular-nums text-white">{value}</p></div>; }
function Notice({ children }: { children: React.ReactNode }) { return <p className="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/5 p-3 text-sm text-amber-100">{children}</p>; }
function PlayingCardText({ card }: { card: string }) { const red = /[hd]$/i.test(card); return <span translate="no" className={`notranslate font-bold ${red ? "text-red-400" : "text-slate-100"}`}>{cardLabel(card)}</span>; }
function cardLabel(card: string) { const suits: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" }; return `${card[0]}${suits[card[1]?.toLowerCase()] ?? ""}`; }
function percent(value: number) { return `${(value * 100).toFixed(2)}%`; }
function streetName(boardCards: number): "Preflop" | "Flop" | "Turn" | "River" { return boardCards >= 5 ? "River" : boardCards === 4 ? "Turn" : boardCards === 3 ? "Flop" : "Preflop"; }
