const validCard = /^[2-9TJQKA][cdhs]$/i;

export function calculatePotOdds(currentPot: number, amountToCall: number, assumedEquity?: number) {
  const pot = Math.max(0, finite(currentPot));
  const call = Math.max(0, finite(amountToCall));
  const finalPot = pot + call;
  const requiredEquity = finalPot === 0 ? 0 : round((call / finalPot) * 100);
  const normalizedEquity = assumedEquity == null || !Number.isFinite(assumedEquity)
    ? undefined
    : Math.max(0, Math.min(100, assumedEquity));
  return {
    currentPot: pot,
    amountToCall: call,
    finalPot,
    requiredEquity,
    assumedEquity: normalizedEquity,
    edge: normalizedEquity == null ? undefined : round(normalizedEquity - requiredEquity),
  };
}

export function validateToolCards(cards: string[]) {
  const normalized = cards.filter(Boolean).map(normalizeCard);
  if (normalized.some((card) => !validCard.test(card))) return { valid: false, error: "Choose legal Hold'em cards." };
  if (new Set(normalized).size !== normalized.length) return { valid: false, error: "The same card cannot appear twice." };
  return { valid: true, cards: normalized };
}

export function normalizeCard(card: string) {
  return `${card[0]?.toUpperCase() ?? ""}${card[1]?.toLowerCase() ?? ""}`;
}

function finite(value: number) { return Number.isFinite(value) ? value : 0; }
function round(value: number) { return Math.round(value * 100) / 100; }
