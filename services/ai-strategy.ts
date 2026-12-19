import type { DecisionEvidence } from "./ai-evidence";

type Choice = {id:string; when:string; alternative:string; practice:string};
const choice=(id:string,when:string,alternative:string,practice:string):Choice=>({id,when,alternative,practice});

export function strategyMenu(e:DecisionEvidence):Choice[] {
  if(e.street==="preflop") return [
    choice("position","If acting earlier on later streets would reduce how much equity you realize","compare a tighter continuing range with folding","Replay this preflop decision from two different positions."),
    choice("stack","If the effective stack leaves little room to maneuver after a call","compare calling with folding before considering a raise","Compare the remaining stack to the pot after the call."),
    choice("opening_range","If the opponent's entering range contains many hands that cannot continue against a raise","compare a conditional raise with a passive continue","Write a tight and a wide range, then test both in Equity Lab."),
  ];
  if(e.callMinor>0) return [
    choice("value_heavy","If a defensible value-heavy range leaves your estimated equity below the break-even price","consider folding instead of paying to find out","Test a value-heavy range in Equity Lab before adding weaker hands."),
    choice("wider_betting","If a plausible wider range gives you enough equity after accounting for future action","compare calling with folding under both range assumptions","Remove weaker betting combinations until the call no longer clears the price."),
    choice("price_sensitivity","If a modest change in the opponent range flips the equity comparison","treat the call-or-fold decision as sensitive to your assumptions","Record the break-even price and try two materially different ranges."),
    ...(e.cards.flushCompletionCards+e.cards.straightCompletionCards>0?[choice("dirty_improvements","If some improving cards also improve the opponent","discount those cards before using the draw to justify a call","In What-If, compare two improving cards against the same opponent range.")]:[]),
  ];
  return [
    choice("thin_value","If enough weaker hands would call and stronger hands are not the main callers","compare a small value bet with checking","List plausible worse calls and stronger calls before assigning a size."),
    choice("check_value","If the hands that continue against a bet tend to be stronger than yours","compare checking with betting rather than assuming the bet earns value","Compare a check and a small bet under the same range assumptions."),
    choice("pressure","If better hands plausibly fold to the proposed size","compare a conditional bluff with checking; otherwise do not assume fold equity","Write down better combinations that would fold and how your conclusion changes if they do not."),
  ];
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
