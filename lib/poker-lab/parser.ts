import { normalizeHandHistory } from "@/lib/hand-history/normalizer";
import type {
  CanonicalAction,
  CanonicalActionKind,
  CanonicalHand,
  CanonicalPlayer,
  Money,
  ParseHandResult,
  PokerStreet,
} from "@/lib/poker-lab/model";

const cardPattern = "[2-9TJQKA][cdhs]";

export function parsePokerStarsHand(input: string): ParseHandResult {
  const text = normalizeHandHistory(input).text;
  const issues: string[] = [];
  if (!/PokerStars Hand #/i.test(text)) {
    return { status: text.length < 120 ? "incomplete" : "unsupported", issues: ["Replay currently supports tested PokerStars NLHE histories."] };
  }

  const header = text.match(/PokerStars Hand #([^:]+): Hold'em No Limit \(\$?([\d.]+)\/\$?([\d.]+)\s*([^)]*)\)/i);
  const table = text.match(/Table '([^']+)'\s+(\d+)-max Seat #(\d+) is the (button|small blind|big blind|hijack|cutoff|under the gun)/i);
  const seatMatches = [...text.matchAll(/^Seat (\d+): (.+) \(\$?([\d.]+)\)$/gm)];
  if (!header || !table || seatMatches.length < 2) {
    return { status: "incomplete", issues: ["Replay needs a PokerStars header, table line, seats, and starting stacks."] };
  }

  const smallBlind = toMoney(header[2]);
  const bigBlind = toMoney(header[3]);
  const currency = /USD/i.test(header[4]) ? "USD" : "CHIPS";
  const tableSize = Number(table[2]);
  const markedSeat = Number(table[3]);
  const seats = seatMatches.map((match) => Number(match[1])).sort((a, b) => a - b);
  const buttonSeat = inferButtonSeat(seats, markedSeat, table[4]);
  const players: CanonicalPlayer[] = seatMatches.map((match) => ({
    seat: Number(match[1]),
    name: match[2],
    position: positionForSeat(Number(match[1]), seats, buttonSeat),
    startingStack: toMoney(match[3]),
    isHero: false,
    cards: [],
  }));

  const heroCards = text.match(new RegExp(`Dealt to (.+) \\[(${cardPattern})\\s+(${cardPattern})\\]`, "i"));
  if (!heroCards) return { status: "incomplete", issues: ["Replay needs the Hero name and two hole cards."] };
  const hero = heroCards[1];
  const heroPlayer = players.find((player) => player.name === hero);
  if (!heroPlayer) return { status: "unsupported", issues: ["Hero does not match a seated player."] };
  heroPlayer.isHero = true;
  heroPlayer.cards = [heroCards[2], heroCards[3]];

  const board = parseBoard(text);
  const actionResult = parseActions(text, players);
  issues.push(...actionResult.issues);
  if (/posts (?:the )?ante|straddles?|Side pot/i.test(text)) {
    return { status: "unsupported", issues: [...issues, "Ante, straddle, and explicit side-pot histories are not supported safely yet."] };
  }
  const foldedPlayers = new Set(actionResult.actions.filter((action) => action.kind === "fold").map((action) => action.actor));
  const remainingContenders = players.filter((player) => !foldedPlayers.has(player.name));
  if (actionResult.actions.some((action) => action.kind === "all-in") && remainingContenders.length > 2) {
    return { status: "unsupported", issues: [...issues, "Multiway all-in hands require side-pot eligibility tracking and are not supported safely yet."] };
  }
  const knownCards = [...heroPlayer.cards, ...board.flop, ...(board.turn ? [board.turn] : []), ...(board.river ? [board.river] : [])];
  for (const action of actionResult.actions) {
    if (action.kind === "show" && action.cards && action.actor !== hero) knownCards.push(...action.cards);
  }
  const duplicate = knownCards.find((card, index) => knownCards.indexOf(card) !== index);
  if (duplicate) return { status: "unsupported", issues: [`Duplicate card ${duplicate} makes deterministic replay unsafe.`] };
  if (actionResult.unsupported) return { status: "unsupported", issues };

  const summary = text.match(/Total pot \$?([\d.]+) \| Rake \$?([\d.]+)/i);
  const hand: CanonicalHand = {
    id: header[1], game: "NLHE", platform: "PokerStars", tableSize, currency, unitScale: 100,
    smallBlind, bigBlind, ante: 0, players, hero, board, actions: actionResult.actions,
    summaryPot: summary ? toMoney(summary[1]) : undefined,
    summaryRake: summary ? toMoney(summary[2]) : undefined,
    rawText: input,
  };
  return { status: issues.length ? "limited" : "complete", hand, issues };
}

function parseBoard(text: string) {
  const flop = text.match(new RegExp(`\\*\\*\\* FLOP \\*\\*\\* \\[(${cardPattern})\\s+(${cardPattern})\\s+(${cardPattern})\\]`, "i"));
  const turn = text.match(new RegExp(`\\*\\*\\* TURN \\*\\*\\* \\[[^\\]]+\\] \\[(${cardPattern})\\]`, "i"));
  const river = text.match(new RegExp(`\\*\\*\\* RIVER \\*\\*\\* \\[[^\\]]+\\] \\[(${cardPattern})\\]`, "i"));
  return { flop: flop ? [flop[1], flop[2], flop[3]] : [], turn: turn?.[1], river: river?.[1] };
}

function parseActions(text: string, players: CanonicalPlayer[]) {
  const actions: CanonicalAction[] = [];
  const issues: string[] = [];
  const invested = new Map<string, Money>();
  const total = new Map<string, Money>();
  let street: PokerStreet = "preflop";
  let unsupported = false;
  for (const raw of text.split("\n")) {
    if (/^\*\*\* FLOP/i.test(raw)) { street = "flop"; invested.clear(); continue; }
    if (/^\*\*\* TURN/i.test(raw)) { street = "turn"; invested.clear(); continue; }
    if (/^\*\*\* RIVER/i.test(raw)) { street = "river"; invested.clear(); continue; }
    if (/^\*\*\* SHOW DOWN/i.test(raw)) { street = "showdown"; invested.clear(); continue; }
    if (/^\*\*\*/.test(raw) || /^Seat \d+:/.test(raw) || /^Table /.test(raw) || /^PokerStars /.test(raw) || /^Total pot /.test(raw)) continue;
    const parsed = parseActionLine(raw, players, street, invested);
    if (!parsed) continue;
    parsed.index = actions.length;
    parsed.id = `action-${parsed.index}`;
    actions.push(parsed);
    if (parsed.contribution !== 0) {
      invested.set(parsed.actor, (invested.get(parsed.actor) ?? 0) + parsed.contribution);
      total.set(parsed.actor, (total.get(parsed.actor) ?? 0) + parsed.contribution);
      const player = players.find((candidate) => candidate.name === parsed.actor);
      if (player && (total.get(parsed.actor) ?? 0) > player.startingStack) {
        issues.push(`${parsed.actor} contributes more than the recorded starting stack.`);
        unsupported = true;
      }
    }
  }
  if (!actions.length) return { actions, issues: ["No supported betting actions were found."], unsupported: true };
  return { actions, issues, unsupported };
}

function parseActionLine(raw: string, players: CanonicalPlayer[], street: PokerStreet): CanonicalAction | null;
function parseActionLine(raw: string, players: CanonicalPlayer[], street: PokerStreet, invested: Map<string, Money>): CanonicalAction | null;
function parseActionLine(raw: string, players: CanonicalPlayer[], street: PokerStreet, invested = new Map<string, Money>()) {
  const actor = [...players].sort((a, b) => b.name.length - a.name.length).find((player) => raw.startsWith(`${player.name} `))?.name;
  const returnMatch = raw.match(/^Uncalled bet \(\$?([\d.]+)\) returned to (.+)$/i);
  if (returnMatch) return action("", 0, street, returnMatch[2], "return", -toMoney(returnMatch[1]), raw, { amount: toMoney(returnMatch[1]) });
  if (!actor) return null;
  const rest = raw.slice(actor.length + 1);
  const raise = rest.match(/^raises(?: \$?[\d.]+)? to \$?([\d.]+)(?: and is all-in)?/i);
  if (raise) {
    const amountTo = toMoney(raise[1]);
    const contribution = amountTo - (invested.get(actor) ?? 0);
    return action("", 0, street, actor, /all-in/i.test(rest) ? "all-in" : "raise", contribution, raw, { amount: contribution, amountTo });
  }
  const moneyAction = rest.match(/^(posts (?:small blind|big blind|the ante)|calls|bets) \$?([\d.]+)(?: and is all-in)?/i);
  if (moneyAction) {
    const amount = toMoney(moneyAction[2]);
    const kind: CanonicalActionKind = /all-in/i.test(rest) ? "all-in" : moneyAction[1].startsWith("posts") ? "post" : moneyAction[1] === "calls" ? "call" : "bet";
    return action("", 0, street, actor, kind, amount, raw, { amount });
  }
  if (/^folds/i.test(rest)) return action("", 0, street, actor, "fold", 0, raw);
  if (/^checks/i.test(rest)) return action("", 0, street, actor, "check", 0, raw);
  const cards = rest.match(new RegExp(`^(shows|mucks) \\[(${cardPattern})\\s+(${cardPattern})\\]`, "i"));
  if (cards) return action("", 0, street, actor, cards[1].toLowerCase() === "shows" ? "show" : "muck", 0, raw, { cards: [cards[2], cards[3]] });
  const award = rest.match(/^collected \$?([\d.]+) from pot/i);
  if (award) return action("", 0, street, actor, "award", 0, raw, { amount: toMoney(award[1]) });
  return null;
}

function action(id: string, index: number, street: PokerStreet, actor: string, kind: CanonicalActionKind, contribution: Money, raw: string, extra: Partial<CanonicalAction> = {}): CanonicalAction {
  return { id, index, street, actor, kind, contribution, raw, ...extra };
}

function toMoney(value: string) { return Math.round(Number(value) * 100); }
function previousSeat(seats: number[], seat: number) { const index = seats.indexOf(seat); return seats[(index - 1 + seats.length) % seats.length]; }
function inferButtonSeat(seats: number[], markedSeat: number, label: string) {
  const distanceByLabel: Record<string, number> = { button: 0, "small blind": 1, "big blind": 2, "under the gun": 3, hijack: Math.max(3, seats.length - 2), cutoff: Math.max(2, seats.length - 1) };
  const markedIndex = seats.indexOf(markedSeat);
  const distance = distanceByLabel[label.toLowerCase()] ?? 0;
  return seats[(markedIndex - distance + seats.length) % seats.length] ?? previousSeat(seats, markedSeat);
}
function positionForSeat(seat: number, seats: number[], button: number) {
  const buttonIndex = seats.indexOf(button);
  const distance = (seats.indexOf(seat) - buttonIndex + seats.length) % seats.length;
  const bySize: Record<number, string[]> = {
    2: ["BTN/SB", "BB"], 3: ["BTN", "SB", "BB"], 4: ["BTN", "SB", "BB", "UTG"],
    5: ["BTN", "SB", "BB", "UTG", "CO"], 6: ["BTN", "SB", "BB", "UTG", "HJ", "CO"],
    7: ["BTN", "SB", "BB", "UTG", "UTG+1", "HJ", "CO"],
    8: ["BTN", "SB", "BB", "UTG", "UTG+1", "MP", "HJ", "CO"],
    9: ["BTN", "SB", "BB", "UTG", "UTG+1", "UTG+2", "MP", "HJ", "CO"],
  };
  return bySize[seats.length]?.[distance] ?? `Seat ${seat}`;
}
