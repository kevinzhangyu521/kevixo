import assert from "node:assert/strict";
import { demoHands } from "../lib/demo-hands";
import { buildDecisionEvidence, computeCardFacts as math } from "../services/ai-evidence";
const rows:[string,string,string|null,number,number][]=[
 ["Ad Ac","Jh 7d 4c Ts","Pair",0,0],
 ["Kc Qd","Kh 9c 5s 9d 3s","Two Pair",0,0],
 ["As Qs","Qh 8s 4d 9s 2c","Pair",0,0],
 ["As Ks","Qs Js Ts","Royal Flush",0,0],
 ["9h 8h","7h 6h 5h","Straight Flush",0,0],
 ["Ad Ac","As Ah 7d","Four of a Kind",0,0],
 ["Ad Ac","As Kh Kd","Full House",0,0],
 ["As 9s","Ks 7s 2s","Flush",0,0],
 ["As 2d","3c 4d 5h","Straight",0,0],
 ["7s 7d","7c Jh 2h","Three of a Kind",0,0],
 ["As Kh","Ah Kd 4c","Two Pair",0,0],
 ["As Kd","9c 7h 2d","High Card",0,0],
 ["Ah Kh","7h 2h 4d","High Card",9,0],
 ["Ah Kh","7h 2h 4d 8s","High Card",9,0],
 ["Ah Kd","7h 2h 4d","High Card",0,0],
 ["8s 7d","6h 5c Kd","High Card",0,8],
 ["8s 7d","6h 4c Kd","High Card",0,4],
 ["As 2d","3h 4c Kd","High Card",0,4],
 ["As Kd","Qh Jc 4d","High Card",0,4],
 ["8s 7s","6s 5s Kd","High Card",9,8],
 ["8s 7s","6s 5s Kd 9h","Straight",9,0],
 ["2s 3h","As Ks Qs Js Ts","Royal Flush",0,0],
 ["As Kd","",null,0,0],
 ["As Ad","",null,0,0],
 ["As Kd","Jh 7d 4c Ts 2h","High Card",0,0],
 ["8s 7d","6h 5c Kd 2h","High Card",0,8],
 ["As 3d","4h 5c Th 2s","Straight",0,0],
 ["Td Jd","Qd Kd 2s","High Card",9,8],
];
for(const [hole,board,category,flush,straight] of rows){
 const split=(s:string)=>s?s.split(" "):[];
 const f=math(split(hole),split(board));
 assert(f,hole+" / "+board);
 assert.deepEqual([f.category,f.flushCompletionCards,f.straightCompletionCards],[category,flush,straight],hole+" / "+board);
}
for(const [id,expected] of [
 ["river-bluff-catch",["river","BTN","call",3125,1600,33.86]],
 ["missed-cbet",["river","BTN","fold",595,275,31.61]],
 ["turn-barrel",["preflop","SB","raise",150,50,25]],
 ["thin-value",["river","HJ","bet",495,0,null]],
 ["three-bet-pot",["turn","HJ","call",10400,4200,28.77]],
] as const){
 const e=buildDecisionEvidence(demoHands.find(d=>d.id===id)!.hand);
 assert(e);assert.deepEqual([e.street,e.position,e.actualAction,e.potMinor,e.callMinor,e.potOddsPercent],expected,id);
}
assert.equal(math(["Ac","Ac"],["Jd","Ts","4c"]),null);
assert.equal(math(["Ax","Kd"],["Jd","Ts","4c"]),null);
assert.equal(math(["Ac","Kd"],["Jd","Ts"]),null);
console.log("36 independent local goldens passed: 28 card cases, 5 decision cases, 3 invalid inputs.");
assert.deepEqual(
  [math(["Ad","Ac"],["Jh","7d","4c","Ts"])?.suitPattern,math(["Kc","Qd"],["Kh","9c","5s","9d","3s"])?.pairedBoard],
  ["rainbow",true],
);
