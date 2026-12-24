import { bestScore, compareSeven } from "@/lib/poker-lab/browser-equity-engine";
import type { DecisionEvidence } from "./ai-evidence";

type Choice = {id:string; when:string; alternative:string; practice:string};
const choice=(id:string,when:string,alternative:string,practice:string):Choice=>({id,when,alternative,practice});

export function decisionLens(e:DecisionEvidence){
  const boardOnly=e.board.length===5 && compareSeven([...e.heroCards,...e.board],e.board)===0;
  if(e.street==="preflop")return "preflop";
  if(boardOnly){
    const [classId,rank,kicker]=bestScore(e.board);
    if(e.cards.category==="Royal Flush" || (classId===7 && kicker===(rank===14?13:14)))return "locked_board";
    return "board";
  }
  if(e.callMinor>0)return e.cards.flushCompletionCards+e.cards.straightCompletionCards>0?"draw_facing":"facing";
  const category=e.cards.category;
  if(category && category!=="High Card" && category!=="Pair")return "made";
  if(category==="Pair" || e.heroCards.some(c=>c[0]==="A"))return "showdown";
  return e.cards.flushCompletionCards+e.cards.straightCompletionCards>0?"draw_open":"bluff";
}

export function strategyMenu(e:DecisionEvidence):Choice[] {
  switch(decisionLens(e)){
    case "preflop":return [
      choice("position","If acting earlier would reduce equity realization","compare a tighter continuing range with folding","Replay this decision from two positions."),
      choice("opening_range","If many hands cannot continue against a raise","compare a conditional raise with a passive continue","Test tight and wide entering ranges in Equity Lab."),
    ];
    case "locked_board":return [
      choice("locked_split","If both hands reach showdown on this unbeatable common board","compare a shared hand at showdown with an opponent folding earlier; there are no worse hands that would pay for value","Compare fold and showdown outcomes on a board neither player can improve."),
      choice("locked_price","If considering a bet on this unbeatable common board","separate an opponent folding from the same best hand at showdown; do not call this a value bet","Replay the decision and compare checking with a bet when hole cards cannot improve either hand."),
    ];
    case "board":return [
      choice("shared_board","If the opposing hand also plays the board","start with a possible split, while checking which opposing cards could beat the board","List opponent combinations that beat this board and those that tie it."),
      choice("board_price","If better hands can still improve on the board's best five","do not treat the board as unbeatable; compare against a range that includes those improvements","Use Equity Lab to compare a range that plays the board with one that can beat it."),
    ];
    case "draw_facing":return [
      choice("dirty_improvements","If some improving cards also improve the opponent","discount those cards rather than treating every completion as a winning out","In What-If, compare a promising next card and a competing improvement for the same range."),
      choice("draw_price","If the price is attractive only when every improving card wins","test a stricter range assumption before justifying a call","Compare pot odds with range equity; do not substitute the raw draw-completion count."),
    ];
    case "facing":return [
      choice("value_heavy","If a value-heavy range leaves equity below the price","compare folding with calling under a wider range rather than assuming strength","Test a value-heavy and a wider betting range in Equity Lab."),
      choice("price_sensitivity","If a plausible change in the betting range flips the price comparison","treat calling versus folding as sensitive to your assumptions","Record the break-even price and find which added combinations change the comparison."),
    ];
    case "made":return [
      choice("thin_value","If enough weaker hands would call","compare a value bet with checking; choose a size those hands might still call","List three plausible worse callers and then one stronger hand before testing a size."),
      choice("check_value","If most plausible callers at this size are stronger","compare checking with a smaller value bet without assuming a bet earns value","Compare which worse callers remain at two sizes, and where checking retains value."),
    ];
    case "showdown":return [
      choice("protect_showdown","If weaker hands mainly fold and better hands mainly continue","compare checking for showdown with a small bet; do not describe the hand as a pure bluff by default","List hands you beat at showdown and separate them from those that would actually call a bet."),
      choice("thin_value","If enough weaker hands plausibly call this size","compare thin value against preserving showdown value by checking","Estimate worse calls separately from stronger calls before choosing a size."),
    ];
    case "draw_open":return [
      choice("draw_realization","If checking often realizes the draw without an extra cost","compare it with a conditional bet before assuming either option produces a win","Compare two runouts against the same opponent range in What-If."),
      choice("semi_bluff","If a bet gets some better hands to fold and the draw retains equity when called","compare the semi-bluff with checking, including runouts that also help the opponent","Separate fold assumptions from drawing equity against the continuing range."),
    ];
    default:return [
      choice("pressure","If better hands plausibly fold to this size","compare a conditional bluff with checking; do not assume fold equity","Name better combinations that fold and test the result if they call."),
      choice("give_up","If better hands mostly continue and worse hands already lose at showdown","do not rely on a bluff without a case for folds; compare checking","Build a continuing range, then find the specific better hands a bluff would need to fold."),
    ];
  }
}

// A factual echo is checked separately from strategy. Never display a provider-written fact.
export function factEcho(e:DecisionEvidence){
  return [e.street,e.position,e.actualAction,e.cards.category??"not dealt",e.cards.suitPattern,e.cards.pairedBoard?"paired":"unpaired",e.cards.flushCompletionCards,e.cards.straightCompletionCards,e.potMinor,e.callMinor,e.potOddsPercent??"no call"].join("|");
}
export function selectStrategy(value:unknown,e:DecisionEvidence){
  if(!value || typeof value!=="object" || Array.isArray(value)) return {ok:false,reason:"shape" as const} as const;
  const v=value as Record<string,unknown>;
  if(Object.keys(v).length!==3 || typeof v.fact!=="string" || typeof v.focus!=="string" || typeof v.practice!=="string") return {ok:false,reason:"shape" as const} as const;
  if(v.fact!==factEcho(e)) return {ok:false,reason:"contradiction" as const} as const;
  const menu=strategyMenu(e);
  const focus=menu.find(x=>x.id===v.focus);
  const practice=menu.find(x=>x.id===v.practice);
  return focus&&practice ? {ok:true,focus,practice} as const : {ok:false,reason:"unsupported_strategy" as const} as const;
}
