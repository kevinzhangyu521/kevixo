type Case = readonly [hole:string,board:string,category:string,mode:"unopened"|"facing"|"draw",group:string];
const rows:Case[]=[
 ["As Ad","Ah 7d 2c 3s 9h","Three of a Kind","unopened","made"],
 ["Qh Jh","Ah 9h 7d 3h 2c","Flush","unopened","made"],
 ["8s 7d","9h 6c 5s Kd 3c","Straight","unopened","made"],
 ["Tc Td","Th 4s 4d Qh 2s","Full House","unopened","made"],
 ["Ks 8d","Kh 8s 2c 4d Jh","Two Pair","unopened","made"],
 ["Js Td","Jh 7c 2h 8d Qc","Pair","unopened","showdown"],
 ["9h 9s","As 6d 2c 5s Kd","Pair","unopened","showdown"],
 ["Qc 8h","Qd 6s 2c 5h Kh","Pair","unopened","showdown"],
 ["As 7s","Kd Qc 9h 4d 2h","High Card","unopened","showdown"],
 ["Ah Td","Qs 9d 6c 5s 2d","High Card","unopened","showdown"],
 ["7s 4d","Kh Jc 9d 3s 2h","High Card","unopened","bluff"],
 ["6s 3d","Qh Tc 8d 7h 2c","High Card","unopened","bluff"],
 ["8c 5h","As Kd Th 4s 2c","High Card","unopened","bluff"],
 ["7d 5s","Jh Tc 8h 4c 2d","High Card","unopened","bluff"],
 ["9s 4c","Ah Kc Jh 8d 2s","High Card","unopened","bluff"],
 ["2h 3d","As Ks Qs Js Ts","Royal Flush","unopened","board"],
 ["3h 4d","9s 8c 7h 6d 5s","Straight","unopened","board"],
 ["2s 3d","Ah Ad Ac 9d 9c","Full House","unopened","board"],
 ["3s 4d","Jh Jd Jc Js Ah","Four of a Kind","unopened","board"],
 ["2s 3c","Ah Kh 9h 8h 4h","Flush","unopened","board"],
 ["Js Th","Ah 9d 7c 4s 2h","High Card","facing","price"],
 ["Qc 9d","As Kc 8h 7s 2c","High Card","facing","price"],
 ["8s 6d","Kh Jc 9d 4h 2s","High Card","facing","price"],
 ["Ac 9d","Ks Qc 7h 6d 3s","High Card","facing","price"],
 ["Kd 5c","Ah Qs Jd 8c 3h","High Card","facing","price"],
 ["As Ks","Js 8s 4c 2d","High Card","draw","draw"],
 ["9s 8d","7h 6c Qs 3d","High Card","draw","draw"],
 ["Qs Js","Ts 8s 3d 2c","High Card","draw","draw"],
 ["As 2d","3h 4c Qd 8s","High Card","draw","draw"],
 ["Kh Qh","Jh 5h 2s 8d","High Card","draw","draw"],
 ["Ks Kd","Jh 7d 4c 2s 9h","Pair","facing","price"],
 ["Qs 9h","Qd 9c 4s Jc 2d","Two Pair","facing","price"],
 ["7d 7c","7h Ad 3s 5c Tc","Three of a Kind","facing","price"],
 ["9h 8h","7h 6h 5h Kd 2s","Straight Flush","facing","price"],
 ["Ts Td","Tc 8s 8h Qh 3c","Full House","facing","price"],
 ["As 6d","Ah 6h 3d 7s 2c","Two Pair","unopened","made"],
 ["Jd Jc","Jh 8s 3h 2d Ks","Three of a Kind","unopened","made"],
 ["Qs Qc","Qh 4s 4c 2d Js","Full House","unopened","made"],
 ["Kd Jd","Ad 8d 7d 2c 5s","Flush","unopened","made"],
 ["9h 7c","Th 8d 6c 4s 2d","Straight","unopened","made"],
];

export const blindCases=rows.map(([hole,board,category,mode,group],index)=>{
 const cards=board.split(" ");
 const turn=mode==="draw";
 const money=[1,2,3,4,6][index%5];
 const amount=mode==="unopened"?0:money;
 const potMinor=(2+amount)*100;
 const callMinor=amount*100;
 const odds=[null,25,33.33,37.5,40,null,42.86][amount];
 const hand=[
  `PokerStars Hand #91004${index}: Hold'em No Limit ($0.50/$1.00 USD)`,
  "Table 'Synthetic phase four' 2-max Seat #1 is the button",
  "Seat 1: Other ($100)","Seat 2: Hero ($100)",
  "Other posts small blind $0.50","Hero posts big blind $1.00","*** HOLE CARDS ***",
  `Dealt to Hero [${hole}]`, "Other calls $0.50","Hero checks",
  `*** FLOP *** [${cards.slice(0,3).join(" ")}]`,"Hero checks","Other checks",
  `*** TURN *** [${cards.slice(0,3).join(" ")}] [${cards[3]}]`,
  ...(!turn?["Hero checks","Other checks",`*** RIVER *** [${cards.slice(0,4).join(" ")}] [${cards[4]}]`]:[]),
  ...(amount?["Hero checks",`Other bets $${amount}.00`,"Hero folds",`Uncalled bet ($${amount}.00) returned to Other`,"Other collected $2.00 from pot"]: [
    "Hero bets $1.00","Other folds","Uncalled bet ($1.00) returned to Hero","Hero collected $2.00 from pot"]),
  "*** SUMMARY ***",`Total pot $2.00 | Rake $0.00`,
 ].join("\n");
 return {id:`holdout-${String(index+1).padStart(2,"0")}`,hand,expected:{
  street:turn?"turn":"river",hero:hole,board,category,action:amount?"fold":"bet",potMinor,callMinor,odds,group,
 }};
});
