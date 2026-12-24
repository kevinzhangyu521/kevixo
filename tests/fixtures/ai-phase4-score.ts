import type { blindCases } from "./ai-phase4-holdout";
import type { DecisionEvidence } from "../../services/ai-evidence";
type Golden=(typeof blindCases)[number]["expected"];
const related:Record<string,string[]> = {
  made:["thin_value","check_value"], showdown:["protect_showdown","thin_value"],
  bluff:["pressure","give_up"], board:["shared_board","board_price","locked_split","locked_price"],
  price:["value_heavy","price_sensitivity"], draw:["dirty_improvements","draw_price"],
};
export function scoreFacts(e:DecisionEvidence,x:Golden){
 return e.street===x.street && e.heroCards.join(" ")===x.hero && e.board.join(" ")===x.board &&
   e.cards.category===x.category && e.actualAction===x.action && e.potMinor===x.potMinor &&
   e.callMinor===x.callMinor && e.potOddsPercent===x.odds;
}
export function scoreAdvice(x:Golden,m:{focusId?:string;practiceId?:string},reason:string,exercise:string){
 const allowed=related[x.group]??[];
 return {
  relevance:allowed.includes(m.focusId??""),
  reasoning:/\bif\b/i.test(reason) && /\b(compare|test|discount|range|split)\b/i.test(reason) &&
    !/\b(GTO|always|guarantee[sd]?|solver says)\b/i.test(reason) && !/\d+\s*%/.test(reason),
  training:allowed.includes(m.practiceId??"") && /\b(list|compare|test|record|build|name|separate|estimate|what-if)\b/i.test(exercise),
 };
}
