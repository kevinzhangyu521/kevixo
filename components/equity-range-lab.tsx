"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { holdemDeck } from "@/lib/poker-lab/browser-equity-engine";
import { getAnalysisSupport, isCurrentAnalysis, validateKnownOpponentHand, type AnalysisMode, type MathAnalysisSnapshot } from "@/lib/poker-lab/math-analysis";
import { buildRangeMatrix, exampleRangePreset, expandRangeClasses, getRangeSummary } from "@/lib/poker-lab/range";
import type { CanonicalHand, PokerStreet, ReplaySnapshot } from "@/lib/poker-lab/model";

const matrix = buildRangeMatrix();
const streetOrder: PokerStreet[] = ["preflop", "flop", "turn", "river", "showdown"];

export function EquityRangeLab({ hand, snapshot, autoCalculate = false, onJumpToSupportedDecision, onSelectStreet, onAnalysisChange }: { hand: CanonicalHand; snapshot: ReplaySnapshot; autoCalculate?: boolean; onJumpToSupportedDecision?: () => void; onSelectStreet?: (street: PokerStreet) => void; onAnalysisChange?: (analysis?: MathAnalysisSnapshot) => void }) {
  const hero = hand.players.find((player) => player.isHero);
  const revealedOpponent = hand.actions.find((action) => action.kind === "show" && action.actor !== hand.hero && action.cards?.length === 2)?.cards as [string, string] | undefined;
  const [mode, setMode] = useState<AnalysisMode>("range");
  const [selected, setSelected] = useState<string[]>(exampleRangePreset);
  const [knownOpponent, setKnownOpponent] = useState<string[]>([]);
  const [retrospective, setRetrospective] = useState(false);
  const [result, setResult] = useState<MathAnalysisSnapshot>();
  const [status, setStatus] = useState("Ready");
  const [progress, setProgress] = useState(0);
  const [panel, setPanel] = useState<"range" | "journey" | "outs">("range");
  const workerRef = useRef<Worker | null>(null);
  const cacheRef = useRef(new Map<string, MathAnalysisSnapshot>());
  const knownCards = useMemo(() => [...(hero?.cards ?? []), ...snapshot.board], [hero?.cards, snapshot.board]);
  const summary = useMemo(() => getRangeSummary(selected, knownCards), [selected, knownCards]);
  const combos = useMemo(() => expandRangeClasses(selected, knownCards), [selected, knownCards]);
  const calculationKey = `${snapshot.index}:${mode}:${mode === "range" ? selected.slice().sort().join(",") : knownOpponent.slice().sort().join(",")}`;
  const latestKeyRef = useRef(calculationKey);
  const autoCalculatedKeyRef = useRef<string | undefined>(undefined);
  const activeOpponents = snapshot.players.filter((player) => !player.isHero && player.status !== "folded").length;
  const supportIssue = getAnalysisSupport({ game: hand.game, heroCards: hero?.cards.length ?? 0, activeOpponents, sidePots: snapshot.sidePots.length });
  const knownValid = Boolean(hero && validateKnownOpponentHand(knownOpponent, knownCards));
  const resultCurrent = isCurrentAnalysis(result, calculationKey, snapshot.index);
  useEffect(() => () => workerRef.current?.terminate(), []);
  useEffect(() => { latestKeyRef.current = calculationKey; }, [calculationKey]);

  function invalidate() { setResult(undefined); setStatus("Ready"); setProgress(0); onAnalysisChange?.(undefined); }
  function updateMode(next: AnalysisMode) { workerRef.current?.terminate(); workerRef.current = null; invalidate(); setMode(next); }
  function updateRange(next: string[]) { workerRef.current?.terminate(); workerRef.current = null; invalidate(); setSelected(next); }
  function toggleKnownCard(card: string) { if (knownCards.some((known) => normalize(known) === normalize(card))) return; invalidate(); setRetrospective(false); setKnownOpponent((current) => current.includes(card) ? current.filter((item) => item !== card) : current.length < 2 ? [...current, card] : [current[1], card]); }

  function calculate() {
    if (supportIssue || !hero || (mode === "range" ? !combos.length : !knownValid)) return;
    const cached = cacheRef.current.get(calculationKey);
    if (cached) { setResult(cached); setStatus("Complete · cached"); setProgress(100); onAnalysisChange?.(cached); return; }
    workerRef.current?.terminate();
    const worker = new Worker(new URL("../lib/poker-lab/equity-worker.ts", import.meta.url));
    workerRef.current = worker;
    const id = Date.now();
    const requestedKey = calculationKey;
    const currentStreetIndex = Math.min(streetOrder.indexOf(snapshot.street), 3);
    const allBoards = [[], hand.board.flop, [...hand.board.flop, ...(hand.board.turn ? [hand.board.turn] : [])], [...hand.board.flop, ...(hand.board.turn ? [hand.board.turn] : []), ...(hand.board.river ? [hand.board.river] : [])]];
    const labels = ["Preflop", "Flop", "Turn", "River"] as const;
    const streetBoards = allBoards.slice(0, currentStreetIndex + 1).map((board, index) => ({ street: labels[index], board }));
    setStatus("Calculating safely in your browser…"); setProgress(5);
    worker.onmessage = (event: MessageEvent<{ id: number; result?: MathAnalysisSnapshot; progress?: number; error?: string }>) => {
      if (event.data.id !== id || requestedKey !== latestKeyRef.current) return;
      if (event.data.progress != null) setProgress(event.data.progress);
      if (event.data.result) { cacheRef.current.set(requestedKey, event.data.result); setResult(event.data.result); setStatus("Complete"); setProgress(100); onAnalysisChange?.(event.data.result); worker.terminate(); workerRef.current = null; }
      else if (event.data.error) { setStatus(event.data.error); worker.terminate(); workerRef.current = null; }
    };
    worker.onerror = () => { setStatus("Calculation failed safely. No result was stored."); worker.terminate(); workerRef.current = null; };
    worker.postMessage({ id, request: { key: requestedKey, snapshotIndex: snapshot.index, hero: hero.cards, currentBoard: snapshot.board, streetBoards, mode, selectedClasses: selected, knownOpponent: mode === "known_hand" ? knownOpponent : undefined, trials: 12000, seed: 20261204 } });
  }

  function cancel() { workerRef.current?.terminate(); workerRef.current = null; setStatus("Cancelled · no partial result stored"); setProgress(0); }
  useEffect(() => {
    if (!autoCalculate || supportIssue || !hero || !combos.length || autoCalculatedKeyRef.current === calculationKey) return;
    const timer = window.setTimeout(() => { autoCalculatedKeyRef.current = calculationKey; calculate(); }, 0);
    return () => window.clearTimeout(timer);
    // calculate intentionally uses the current replay snapshot and range key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCalculate, calculationKey, supportIssue]);
  const potOdds = snapshot.math.potOddsPercent;
  return <section className="border-t border-slate-800 p-4 md:p-6" aria-label="Equity and Range Lab" translate="no">
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Decision-time mathematics</p><h3 className="mt-2 text-xl font-semibold text-white">Equity &amp; Range Lab</h3><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">Post-session, heads-up NLHE study using only information available at each replay point. Assumed ranges are not inferred strategy or solver output.</p></div><div className="flex gap-2"><Button type="button" onClick={calculate} disabled={Boolean(supportIssue) || (mode === "range" ? !combos.length : !knownValid) || status.startsWith("Calculating")}>Calculate Analysis</Button>{status.startsWith("Calculating") ? <Button type="button" variant="secondary" onClick={cancel}>Cancel</Button> : null}</div></div>
    {supportIssue ? <Notice>{supportIssue}{onJumpToSupportedDecision ? <button type="button" onClick={onJumpToSupportedDecision} className="ml-2 font-semibold text-primary underline">Jump to supported decision</button> : null}</Notice> : null}
    <div className="kx-equity-results mt-5 grid gap-4 xl:grid-cols-[minmax(300px,.72fr)_minmax(0,1.28fr)]"><CurrentResult result={resultCurrent ? result!.current : undefined} potOdds={potOdds} status={status} progress={progress} /><Journey result={resultCurrent ? result : undefined} onSelectStreet={onSelectStreet} /></div>
    <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Equity Lab panels">{(["range", "journey", "outs"] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={panel === item} onClick={() => setPanel(item)} className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${panel === item ? "border-primary bg-primary/15 text-primary" : "border-slate-700 text-slate-300"}`}>{item === "range" ? "Range & Equity" : item === "journey" ? "Equity Journey" : "Improvement & Outs"}</button>)}</div>
    {panel === "range" ? <div className="mt-5 min-w-0 rounded-2xl border border-slate-800 bg-slate-950/55 p-3 sm:p-4"><div className="flex gap-2"><ModeButton active={mode === "range"} onClick={() => updateMode("range")}>Opponent Range</ModeButton><ModeButton active={mode === "known_hand"} onClick={() => updateMode("known_hand")}>Known Opponent Hand</ModeButton></div>{mode === "range" ? <RangeEditor selected={selected} summary={summary} onUpdate={updateRange} /> : <><h4 className="mt-4 font-semibold text-white">Choose two opponent cards</h4><p className="mt-1 text-xs leading-5 text-slate-400">No later-revealed cards are selected automatically. Your manual choice is a retrospective assumption.</p><CardGrid selected={knownOpponent} dead={knownCards} onToggle={toggleKnownCard} />{revealedOpponent ? <button type="button" className="mt-3 text-xs font-semibold text-primary underline" onClick={() => { invalidate(); setKnownOpponent([...revealedOpponent]); setRetrospective(true); }}>Use hand revealed at showdown</button> : null}{retrospective ? <Notice>Retrospective analysis — uses information revealed later.</Notice> : null}</>}</div> : null}
    {panel === "journey" ? <p className="mt-5 rounded-xl border border-slate-800 bg-slate-950/45 p-4 text-sm text-slate-400">The interactive Equity Journey is pinned above. Select a street there to synchronize the replay.</p> : null}
    {panel === "outs" ? <OutsExplorer result={resultCurrent ? result : undefined} /> : null}
    <p className="mt-4 text-xs leading-5 text-slate-500">All calculations use an equally weighted combination model. This is not a solver; equity is not EV or an optimal-action recommendation. Multiway and side-pot scenarios safely remain unavailable in Phase 2.</p>
  </section>;
}

function RangeEditor({ selected, summary, onUpdate }: { selected: string[]; summary: ReturnType<typeof getRangeSummary>; onUpdate: (next: string[]) => void }) { return <><div className="mt-4 flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold text-white">Opponent range</h4><div className="flex flex-wrap gap-2"><RangeButton label="Example preset" onClick={() => onUpdate(exampleRangePreset)} /><RangeButton label="Select all" onClick={() => onUpdate(matrix.flat().map((cell) => cell.id))} /><RangeButton label="Clear" onClick={() => onUpdate([])} /></div></div><RangeGrid selected={selected} onToggle={(cell) => onUpdate(selected.includes(cell) ? selected.filter((id) => id !== cell) : [...selected, cell])} /><div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-300 sm:grid-cols-4"><RangeFact label="Selected" value={`${summary.selectedCombos} combos`} /><RangeFact label="Effective" value={`${summary.effectiveCombos} combos`} /><RangeFact label="Blocked" value={`${summary.blockedCombos} combos`} /><RangeFact label="Range share" value={`${summary.percentOfAllCombos}% of 1,326`} /></div></>; }
function CurrentResult({ result, potOdds, status, progress }: { result?: MathAnalysisSnapshot["current"]; potOdds?: number; status: string; progress: number }) { return <div className="rounded-2xl border border-slate-800 bg-slate-950/55 p-4"><h4 className="font-semibold text-white">Win / Tie / Lose</h4>{result ? <><div className="mt-4 flex h-5 overflow-hidden rounded-full"><div className="bg-emerald-400" style={{ width: `${result.win * 100}%` }} /><div className="bg-amber-300" style={{ width: `${result.tie * 100}%` }} /><div className="bg-rose-500" style={{ width: `${result.lose * 100}%` }} /></div><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><ResultFact label="Win" value={percent(result.win)} /><ResultFact label="Tie" value={percent(result.tie)} /><ResultFact label="Lose" value={percent(result.lose)} /><ResultFact label="Equity" value={percent(result.equity)} /></div><div className="mt-4 space-y-1 text-xs leading-5 text-slate-400"><p>{result.method} · {result.samples.toLocaleString()} outcomes.</p>{result.estimatedMargin != null ? <p>Approx. 95% sampling margin ±{percent(result.estimatedMargin)}; range uncertainty excluded.</p> : <p>All legal outcomes were enumerated.</p>}{potOdds != null ? <p className="text-emerald-300">Equity {percent(result.equity)} vs base pot odds {potOdds.toFixed(2)}%. This alone does not determine EV.</p> : <p>Pot-odds comparison is not available here.</p>}</div></> : <Empty>Run an analysis for this replay point. Future board cards and unrevealed opponent cards are excluded.</Empty>}<div className="mt-4 h-1.5 overflow-hidden rounded bg-slate-800"><div className="h-full bg-primary" style={{ width: `${progress}%` }} /></div><p className="mt-2 text-xs text-slate-500" role="status">{status}</p></div>; }
function Journey({ result, onSelectStreet }: { result?: MathAnalysisSnapshot; onSelectStreet?: (street: PokerStreet) => void }) { return <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/55 p-4"><h4 className="font-semibold text-white">Equity Journey</h4><p className="mt-1 text-xs text-slate-400">Each point re-filters blockers and uses only its then-known board with one consistent assumption.</p>{result ? <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{result.journey.map((point) => <button key={point.street} type="button" onClick={() => onSelectStreet?.(point.street.toLowerCase() as PokerStreet)} className="rounded-xl border border-slate-700 p-4 text-left hover:border-primary"><span className="text-xs font-semibold uppercase text-primary">{point.street}</span><strong className="mt-2 block text-2xl text-white">{percent(point.result.equity)}</strong><span className="mt-1 block text-xs text-slate-400">{point.result.method}<br />{point.effectiveCombos} effective · {point.blockedCombos} blocked<br />{point.result.samples.toLocaleString()} outcomes</span></button>)}</div> : <Empty>Calculate first. Uncomputed streets never show placeholder percentages.</Empty>}</div>; }
function OutsExplorer({ result }: { result?: MathAnalysisSnapshot }) { const explorer = result?.riverExplorer; const [preview, setPreview] = useState<string>(); const selected = explorer?.outcomes.find((item) => item.card === preview); return <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950/55 p-4"><h4 className="font-semibold text-white">Turn → River Improvement Explorer</h4><p className="mt-1 text-xs text-slate-400">A stronger hand category is not automatically a clean out or a winning result.</p>{explorer ? <><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3"><ResultFact label="Legal river cards" value={`${explorer.unknownCards}`} /><ResultFact label="Improvement probability" value={percent(explorer.improvementProbability)} /><ResultFact label="Model" value="Range-conditioned exact" /></div><div className="mt-4 grid grid-cols-8 gap-1 sm:grid-cols-13">{explorer.outcomes.map((outcome) => <button key={outcome.card} type="button" onClick={() => setPreview(outcome.card)} className={`aspect-square rounded p-0 text-[10px] font-bold ${outcome.potentiallyDirty ? "bg-amber-400 text-slate-950" : outcome.improved ? "bg-emerald-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{formatCard(outcome.card)}</button>)}</div><p className="mt-3 text-xs text-slate-400"><span className="text-emerald-300">Green: improving and always winning in range</span> · <span className="text-amber-200">Amber: potentially dirty improvement</span> · Gray: no category improvement</p>{selected ? <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm text-slate-200"><strong>{formatCard(selected.card)} hypothetical river — {selected.category}</strong><p className="mt-2 text-xs leading-5 text-slate-400">Card probability {percent(selected.probability)} · {selected.effectiveCombos} effective combinations · Win {percent(selected.result.win)} · Tie {percent(selected.result.tie)} · Lose {percent(selected.result.lose)} · Equity {percent(selected.result.equity)}. The recorded hand is unchanged.</p></div> : null}</> : <Empty>{result ? "Supported only from a turn decision with four known board cards." : "Calculate a turn decision first."}</Empty>}</div>; }
function RangeGrid({ selected, onToggle }: { selected: string[]; onToggle: (cell: string) => void }) { return <div className="kv-matrix-scroll mt-3 grid gap-0.5 overflow-x-auto" style={{ gridTemplateColumns: "repeat(13,var(--kv-range-cell,minmax(0,1fr)))" }} aria-label="13 by 13 opponent range matrix">{matrix.flat().map((cell) => { const active = selected.includes(cell.id); return <button key={`${cell.row}-${cell.column}`} type="button" aria-pressed={active} style={{ fontSize: "clamp(5px,1.6vw,9px)", lineHeight: 1 }} onClick={() => onToggle(cell.id)} className={`aspect-square min-w-0 overflow-hidden rounded-sm p-0 font-semibold ${active ? cell.kind === "pair" ? "bg-violet-500 text-white" : cell.kind === "suited" ? "bg-sky-500 text-slate-950" : "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-500"}`}>{cell.id}</button>; })}</div>; }
function CardGrid({ selected, dead, onToggle }: { selected: string[]; dead: string[]; onToggle: (card: string) => void }) { return <div className="mt-3 grid grid-cols-8 gap-1 sm:grid-cols-13">{holdemDeck.map((card) => { const blocked = dead.map(normalize).includes(normalize(card)); const active = selected.includes(card); return <button key={card} type="button" disabled={blocked} aria-pressed={active} onClick={() => onToggle(card)} className={`aspect-square rounded p-0 text-[10px] font-bold ${blocked ? "bg-slate-900 text-slate-700" : active ? "bg-primary text-slate-950" : "bg-slate-800 text-slate-300"}`}>{formatCard(card)}</button>; })}</div>; }
function ModeButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) { return <button type="button" onClick={onClick} className={`min-h-10 rounded-lg border px-3 text-xs font-semibold ${active ? "border-primary bg-primary/15 text-primary" : "border-slate-700 text-slate-300"}`}>{children}</button>; }
function RangeButton({ label, onClick }: { label: string; onClick: () => void }) { return <button type="button" onClick={onClick} className="min-h-9 rounded-lg border border-slate-700 px-3 text-xs font-semibold text-slate-200 hover:border-primary">{label}</button>; }
function Notice({ children }: { children: React.ReactNode }) { return <div className="mt-4 rounded-xl border border-amber-300/25 bg-amber-300/5 p-3 text-sm text-amber-100">{children}</div>; }
function Empty({ children }: { children: React.ReactNode }) { return <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-6 text-sm text-slate-400">{children}</div>; }
function RangeFact({ label, value }: { label: string; value: string }) { return <div><span className="text-slate-500">{label}</span><strong className="mt-0.5 block text-slate-100">{value}</strong></div>; }
function ResultFact({ label, value }: { label: string; value: string }) { return <div className="rounded-xl border border-slate-800 p-3"><span className="text-[10px] uppercase tracking-wide text-slate-500">{label}</span><strong className="mt-1 block text-sm text-white">{value}</strong></div>; }
function percent(value: number) { return `${(value * 100).toFixed(2)}%`; }
function normalize(card: string) { return `${card[0]?.toUpperCase()}${card[1]?.toLowerCase()}`; }
function formatCard(card: string) { const suit: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" }; return `${card[0]}${suit[card[1]]}`; }
