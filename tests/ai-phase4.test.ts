import assert from "node:assert/strict";
import { blindCases } from "./fixtures/ai-phase4-holdout";
import { buildDecisionEvidence } from "../services/ai-evidence";
import { factEcho, selectStrategy, strategyMenu } from "../services/ai-strategy";
for(const {id,hand,expected:x} of blindCases){
 const e=buildDecisionEvidence(hand);
 assert(e,id+" does not parse");
 assert.deepEqual([e.street,e.heroCards.join(" "),e.board.join(" "),e.cards.category,e.actualAction,e.potMinor,e.callMinor,e.potOddsPercent],
  [x.street,x.hero,x.board,x.category,x.action,x.potMinor,x.callMinor,x.odds],id);
 if(x.group==="made") assert(!strategyMenu(e).some(x=>x.id==="pressure"),id+" advertises bluff as the primary made-hand lesson");
 if(x.group==="board"&&x.category==="Royal Flush")assert(strategyMenu(e).every(y=>y.id.startsWith("locked_")),id+" permits an impossible board improvement");
 if(x.group==="board") assert(!selectStrategy({fact:factEcho(e),focus:"pressure",practice:"pressure"},e).ok,id+" treats a shared board hand as a generic bluff");
}
console.log("40 held-out decisions passed deterministic facts and policy checks.");
