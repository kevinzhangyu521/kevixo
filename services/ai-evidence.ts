import { bestScore, compareSeven, handCategory, holdemDeck } from "@/lib/poker-lab/browser-equity-engine";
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
  cards: CardFacts;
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
  if(before.amountToCall>before.players.find(p=>p.isHero)!.remainingStack || before.sidePots.length) return null;
  const cards=computeCardFacts(hero.cards,before.board);
  if(!cards) return null;
  return {
    cards, street, position: hero.position, heroCards: hero.cards, board: before.board,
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


export type CardFacts = {
  category: string | null;
  suitPattern: "not dealt" | "rainbow" | "two to a suit" | "three to a suit" | "four to a suit" | "five to a suit";
  pairedBoard: boolean;
  flushCompletionCards: number;
  straightCompletionCards: number;
  unseenCards: number;
};

export function computeCardFacts(hole: string[], board: string[]): CardFacts | null {
  const cards=[...hole,...board];
  if(hole.length!==2 || ![0,3,4,5].includes(board.length) ||
     new Set(cards).size!==cards.length || cards.some(c=>!holdemDeck.includes(c))) return null;
  const unseen=holdemDeck.filter(c=>!cards.includes(c));
  const category=board.length?categoryOf([...hole,...board]):null;
  const maxSuit=board.length?Math.max(...board.map(c=>board.filter(b=>b[1]===c[1]).length)):0;
  const suitPattern=(["not dealt","rainbow","two to a suit","three to a suit","four to a suit","five to a suit"] as const)[maxSuit];
  const pairedBoard=new Set(board.map(c=>c[0])).size<board.length;
  let flushCompletionCards=0;
  let straightCompletionCards=0;
  const flushes=["Flush","Straight Flush","Royal Flush"];
  const straights=["Straight","Straight Flush","Royal Flush"];
  if(board.length===3 || board.length===4) for(const c of unseen){
    const next=[...board,c];
    const current=categoryOf([...hole,...next]);
    // Count one-card improvements to Hero's best hand, not winning outs.
    if(next.length===5 && compareSeven([...hole,...next],next)<=0) continue;
    if(flushes.includes(current) && !flushes.includes(category??"")) flushCompletionCards++;
    if(straights.includes(current) && !straights.includes(category??"")) straightCompletionCards++;
  }
  return {category,suitPattern,pairedBoard,flushCompletionCards,straightCompletionCards,unseenCards:unseen.length};
}

// Equity Lab treats a royal as an ace-high straight flush. Preserve the display label.
function categoryOf(cards:string[]){
  const category=handCategory(cards);
  return category==="Straight Flush" && bestScore(cards)[1]===14 ? "Royal Flush" : category;
}

export function canonicalObservation(e: DecisionEvidence) {
  const facts=e.cards;
  const draw=(e.street==="flop"||e.street==="turn")
    ? ` Of ${facts.unseenCards} unseen cards, ${facts.flushCompletionCards} make a new best-hand flush, and ${facts.straightCompletionCards} make a new best-hand straight on the next card (counts may overlap and are not winning outs).`
    : "";
  return `Verified facts · ${e.street}, ${e.position}: Hero held ${e.heroCards.join(" ")} and chose ${e.actualAction}. Board: ${e.board.join(" ") || "not dealt"}` +
    (e.board.length?` (${facts.suitPattern}, ${facts.pairedBoard?"paired":"unpaired"}). Best hand: ${facts.category}.`:". No board or postflop hand yet.")+draw+
    (e.potOddsPercent == null ? " No call price at this decision." :
      ` Call price: ${e.callMinor} ÷ (${e.potMinor} + ${e.callMinor}) = ${e.potOddsPercent}% break-even equity, not estimated actual equity.`);
}
