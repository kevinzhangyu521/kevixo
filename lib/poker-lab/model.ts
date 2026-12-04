export type Money = number;
export type PokerStreet = "preflop" | "flop" | "turn" | "river" | "showdown";
export type PlayerStatus = "active" | "folded" | "all-in";
export type ReplaySupport = "complete" | "limited" | "incomplete" | "unsupported";

export type CanonicalPlayer = {
  seat: number;
  name: string;
  position: string;
  startingStack: Money;
  isHero: boolean;
  cards: string[];
};

export type CanonicalActionKind =
  | "post"
  | "fold"
  | "check"
  | "call"
  | "bet"
  | "raise"
  | "all-in"
  | "return"
  | "show"
  | "muck"
  | "award";

export type CanonicalAction = {
  id: string;
  index: number;
  street: PokerStreet;
  actor: string;
  kind: CanonicalActionKind;
  amount?: Money;
  amountTo?: Money;
  contribution: Money;
  cards?: string[];
  raw: string;
};

export type CanonicalHand = {
  id: string;
  game: "NLHE";
  platform: "PokerStars";
  tableSize: number;
  currency: string;
  unitScale: number;
  smallBlind: Money;
  bigBlind: Money;
  ante: Money;
  players: CanonicalPlayer[];
  hero: string;
  board: { flop: string[]; turn?: string; river?: string };
  actions: CanonicalAction[];
  summaryPot?: Money;
  summaryRake?: Money;
  rawText: string;
};

export type ParseHandResult = {
  status: ReplaySupport;
  hand?: CanonicalHand;
  issues: string[];
};

export type ReplayPlayerState = CanonicalPlayer & {
  remainingStack: Money;
  streetContribution: Money;
  totalContribution: Money;
  status: PlayerStatus;
  visibleCards: string[];
  lastAction?: CanonicalActionKind;
};

export type ReplaySnapshot = {
  index: number;
  street: PokerStreet;
  action?: CanonicalAction;
  board: string[];
  players: ReplayPlayerState[];
  pot: Money;
  amountToCall: Money;
  effectiveStack?: Money;
  heroContribution: Money;
  sidePots: Array<{ amount: Money; eligiblePlayers: string[] }>;
  math: {
    potOddsPercent?: number;
    stackToPotRatio?: number;
    formula?: string;
  };
  chipConservation: { valid: boolean; expected: Money; actual: Money };
};

export type ReplayLedger = {
  status: "complete" | "limited" | "unsupported";
  issues: string[];
  snapshots: ReplaySnapshot[];
  maximumPot: Money;
};

export function formatMoney(amount: Money, currency = "USD", scale = 100) {
  if (currency === "CHIPS") return `${amount}`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / scale);
}
