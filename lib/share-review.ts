import type { CoachingReport } from "@/services/ai";
import { demoHands } from "@/lib/demo-hands";
import { buildReplayLedger } from "@/lib/poker-lab/ledger";
import { formatMoney } from "@/lib/poker-lab/model";
import { parsePokerStarsHand } from "@/lib/poker-lab/parser";
import { buildPotChart, findCoachingDecisionIndex } from "@/lib/poker-lab/visualization";

export const shareCardWidth = 1200;
export const shareCardHeight = 630;

export type ShareReview = Pick<
  CoachingReport,
  | "reviewId"
  | "grade"
  | "confidence"
  | "biggestMistake"
  | "betterDecision"
  | "coachNote"
  | "keyLesson"
  | "homework"
  | "difficulty"
>;

export function toShareReview(report: CoachingReport): ShareReview {
  return {
    reviewId: report.reviewId,
    grade: report.grade,
    confidence: report.confidence,
    biggestMistake: report.biggestMistake,
    betterDecision: report.betterDecision,
    coachNote: shortenText(report.coachNote, 150),
    keyLesson: report.keyLesson,
    homework: report.homework,
    difficulty: report.difficulty,
  };
}

export function getSharePath(reviewId: string) {
  return `/share/${encodeURIComponent(reviewId)}`;
}

export function getShareUrl(reviewId: string, origin = "https://www.kevixo.com") {
  return `${origin}${getSharePath(reviewId)}`;
}

export function createShareCardSvg(review: ShareReview, options: { isSample?: boolean; handHistory?: string } = {}) {
  const visual = options.isSample && options.handHistory ? getDemoVisual(options.handHistory, review) : null;
  if (visual) return createVisualShareCardSvg(review, visual);
  const title = options.isSample ? "Kevixo Sample Analysis" : "Kevixo Coaching Review";
  const mistakeLines = wrapText(review.biggestMistake, 50, 2);
  const decisionLines = wrapText(review.betterDecision, 52, 2);
  const noteLines = wrapText(review.coachNote, 64, 2);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${shareCardWidth}" height="${shareCardHeight}" viewBox="0 0 ${shareCardWidth} ${shareCardHeight}">
  <rect width="${shareCardWidth}" height="${shareCardHeight}" fill="#020617"/>
  <rect x="52" y="52" width="1096" height="526" rx="32" fill="#07111f" stroke="#1e293b" stroke-width="2"/>
  <rect x="84" y="84" width="54" height="54" rx="15" fill="#38BDF8"/>
  <path d="M104 100h10v16l18-16h15l-23 21 25 30h-16l-19-23v23h-10z" fill="#020617"/>
  <text x="154" y="112" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="700">Kevixo</text>
  <text x="154" y="140" fill="#94A3B8" font-family="Inter, Arial, sans-serif" font-size="16">${escapeXml(title)}</text>

  <rect x="84" y="182" width="220" height="150" rx="24" fill="#020617" stroke="#1e293b"/>
  <text x="108" y="222" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2">GRADE</text>
  <text x="108" y="295" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="78" font-weight="800">${escapeXml(review.grade)}</text>

  <rect x="328" y="182" width="736" height="150" rx="24" fill="#020617" stroke="#1e293b"/>
  <text x="352" y="222" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2">BIGGEST MISTAKE</text>
  ${mistakeLines.map((line, index) => `<text x="352" y="${262 + index * 31}" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="25" font-weight="700">${escapeXml(line)}</text>`).join("")}

  <rect x="84" y="356" width="480" height="138" rx="24" fill="#020617" stroke="#1e293b"/>
  <text x="108" y="396" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2">BETTER DECISION</text>
  ${decisionLines.map((line, index) => `<text x="108" y="${435 + index * 29}" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(line)}</text>`).join("")}

  <rect x="588" y="356" width="476" height="138" rx="24" fill="#020617" stroke="#1e293b"/>
  <text x="612" y="396" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" letter-spacing="2">COACH NOTE</text>
  ${noteLines.map((line, index) => `<text x="612" y="${433 + index * 27}" fill="#CBD5E1" font-family="Inter, Arial, sans-serif" font-size="21">${escapeXml(line)}</text>`).join("")}

  <text x="84" y="540" fill="#64748B" font-family="Inter, Arial, sans-serif" font-size="18">Analyze your own hand at kevixo.com</text>
  <text x="905" y="540" fill="#64748B" font-family="Inter, Arial, sans-serif" font-size="16">Review ${escapeXml(review.reviewId.slice(0, 8))}</text>
</svg>`;
}

function createVisualShareCardSvg(review: ShareReview, visual: NonNullable<ReturnType<typeof getDemoVisual>>) {
  const lessonLines = wrapSvgSummary(review.keyLesson, 920, 15, 2);
  const mistakeLines = wrapSvgSummary(review.biggestMistake, 600, 16, 2);
  const chart = visual.potPoints.map(([x, y]) => `${x},${y}`).join(" ");
  const cards = [...visual.heroCards, ...visual.board];
  const cardMarkup = cards.map((card, index) => {
    const x = 88 + index * 58 + (index >= visual.heroCards.length ? 36 : 0);
    const red = /[♥♦]/.test(card);
    return `<rect x="${x}" y="198" width="46" height="64" rx="8" fill="#F8FAFC"/><text x="${x + 23}" y="238" text-anchor="middle" fill="${red ? "#DC2626" : "#0F172A"}" font-family="Inter, Arial, sans-serif" font-size="21" font-weight="800">${escapeXml(card)}</text>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${shareCardWidth}" height="${shareCardHeight}" viewBox="0 0 ${shareCardWidth} ${shareCardHeight}">
  <defs><clipPath id="pot-chart-clip"><rect x="628" y="218" width="448" height="168" rx="8"/></clipPath></defs>
  <rect width="1200" height="630" fill="#020617"/>
  <rect x="44" y="42" width="1112" height="546" rx="30" fill="#07111f" stroke="#1e293b" stroke-width="2"/>
  <rect x="72" y="68" width="48" height="48" rx="13" fill="#38BDF8"/><path d="M89 82h9v14l16-14h13l-20 18 22 27h-14l-17-21v21h-9z" fill="#020617"/>
  <text x="136" y="92" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="800">Kevixo</text>
  <text x="136" y="116" fill="#7DD3FC" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700">Kevixo Sample Analysis</text>
  <text x="72" y="166" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800">${escapeXml(visual.title)}</text>
  <text x="1080" y="104" text-anchor="end" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="58" font-weight="900">${escapeXml(review.grade)}</text>
  ${cardMarkup}
  <text x="88" y="286" fill="#94A3B8" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700">HERO</text>
  <text x="240" y="286" fill="#94A3B8" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700">BOARD</text>
  <rect x="72" y="316" width="500" height="112" rx="20" fill="#020617" stroke="#1e293b"/>
  <text x="96" y="346" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700">KEY DECISION · ${escapeXml(visual.street.toUpperCase())}</text>
  <text x="96" y="382" fill="#F8FAFC" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="700">Pot ${escapeXml(visual.pot)}  ·  To call ${escapeXml(visual.amountToCall)}  ·  Pot odds ${escapeXml(visual.potOdds)}</text>
  <text x="96" y="410" fill="#94A3B8" font-family="Inter, Arial, sans-serif" font-size="15">Final ${escapeXml(visual.finalPot)} · Rake ${escapeXml(visual.rake)} · Award ${escapeXml(visual.award)}</text>
  <rect x="596" y="166" width="512" height="262" rx="20" fill="#020617" stroke="#1e293b"/>
  <text x="620" y="198" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="700">POT DEVELOPMENT</text>
  <text x="628" y="220" fill="#7DD3FC" font-family="Inter, Arial, sans-serif" font-size="12">PEAK POT ${escapeXml(visual.peakPot)}</text>
  <text x="1076" y="405" text-anchor="end" fill="#94A3B8" font-family="Inter, Arial, sans-serif" font-size="12">AFTER PAYOUT ${escapeXml(visual.afterPayout)}</text>
  <line x1="628" y1="376" x2="1076" y2="376" stroke="#334155"/><line x1="628" y1="234" x2="628" y2="376" stroke="#334155"/>
  <g clip-path="url(#pot-chart-clip)"><polyline points="${chart}" fill="none" stroke="#38BDF8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${visual.potPoints.at(-1)?.[0]}" cy="${visual.potPoints.at(-1)?.[1]}" r="7" fill="#F8FAFC" stroke="#38BDF8" stroke-width="4"/></g>
  <text x="72" y="462" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700">REPLAY FOCUS</text>
  <text x="72" y="488" fill="#E2E8F0" font-family="Inter, Arial, sans-serif" font-size="17" font-weight="700">${escapeXml(visual.replayFocus)}</text>
  <text x="400" y="462" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700">COACHING FOCUS</text>
  ${mistakeLines.map((line, index) => `<text x="400" y="${488 + index * 22}" fill="#E2E8F0" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="600">${escapeXml(line)}</text>`).join("")}
  <text x="72" y="528" fill="#38BDF8" font-family="Inter, Arial, sans-serif" font-size="13" font-weight="700">KEY LESSON · SUMMARY</text>
  ${lessonLines.map((line, index) => `<text x="72" y="${550 + index * 18}" fill="#CBD5E1" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="600">${escapeXml(line)}</text>`).join("")}
  <text x="1088" y="570" text-anchor="end" fill="#7DD3FC" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800">kevixo.com</text>
</svg>`;
}

function getDemoVisual(handHistory: string, review: ShareReview) {
  const demo = demoHands.find((candidate) => candidate.hand.trim() === handHistory.trim());
  if (!demo) return null;
  const parsed = parsePokerStarsHand(demo.hand);
  if (!parsed.hand) return null;
  const replay = buildReplayLedger(parsed.hand);
  const decision = replay.snapshots[findCoachingDecisionIndex(replay, review)];
  if (!decision) return null;
  const chart = buildPotChart(replay.snapshots.map((snapshot) => snapshot.pot), { left: 640, right: 1062, top: 242, bottom: 370 });
  const potPoints = chart.points;
  const hero = parsed.hand.players.find((player) => player.isHero);
  const award = parsed.hand.actions.find((action) => action.kind === "award")?.amount;
  return {
    title: demo.title,
    heroCards: (hero?.cards ?? []).map(formatCard),
    board: [...parsed.hand.board.flop, parsed.hand.board.turn, parsed.hand.board.river].filter(Boolean).map((card) => formatCard(card!)),
    street: decision.street,
    pot: formatMoney(decision.pot, parsed.hand.currency, parsed.hand.unitScale),
    amountToCall: formatMoney(decision.amountToCall, parsed.hand.currency, parsed.hand.unitScale),
    potOdds: decision.math.potOddsPercent == null ? "Not applicable" : `${decision.math.potOddsPercent}%`,
    finalPot: parsed.hand.summaryPot == null ? "Not available" : formatMoney(parsed.hand.summaryPot, parsed.hand.currency, parsed.hand.unitScale),
    rake: parsed.hand.summaryRake == null ? "Unknown" : formatMoney(parsed.hand.summaryRake, parsed.hand.currency, parsed.hand.unitScale),
    award: award == null ? "Unknown" : formatMoney(award, parsed.hand.currency, parsed.hand.unitScale),
    replayFocus: `${capitalize(decision.street)} before Hero acts`,
    potPoints,
    peakPot: formatMoney(chart.maxValue, parsed.hand.currency, parsed.hand.unitScale),
    afterPayout: formatMoney(chart.finalValue, parsed.hand.currency, parsed.hand.unitScale),
  };
}

function wrapSvgSummary(value: string, maxWidth: number, fontSize: number, maxLines: number) {
  const words = value.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (estimateTextWidth(candidate, fontSize) > maxWidth && line) { lines.push(line); line = word; }
    else line = candidate;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.join(" ").split(" ").length < words.length) {
    const suffix = "Full lesson in report";
    const last = lines.length - 1;
    while (lines[last] && estimateTextWidth(`${lines[last]} · ${suffix}`, fontSize) > maxWidth) lines[last] = lines[last].split(" ").slice(0, -1).join(" ");
    lines[last] = `${lines[last]} · ${suffix}`;
  }
  return lines;
}

function estimateTextWidth(value: string, fontSize: number) {
  return [...value].reduce((width, character) => width + fontSize * (/\s/.test(character) ? 0.32 : /[MW@#%]/.test(character) ? 0.86 : /[ilI1.,'’]/.test(character) ? 0.3 : 0.56), 0);
}

function formatCard(card: string) { const suits: Record<string, string> = { c: "♣", d: "♦", h: "♥", s: "♠" }; return `${card[0] ?? "?"}${suits[card[1]?.toLowerCase()] ?? card.slice(1)}`; }
function capitalize(value: string) { return `${value[0]?.toUpperCase() ?? ""}${value.slice(1)}`; }

function shortenText(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1).trim()}...`;
}

function wrapText(value: string, maxCharacters: number, maxLines: number) {
  const words = value.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;

    if (candidate.length > maxCharacters && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = candidate;
    }

    if (lines.length === maxLines) {
      break;
    }
  }

  if (lines.length < maxLines && currentLine) {
    lines.push(currentLine);
  }

  if (lines.length > 0 && words.join(" ").length > lines.join(" ").length) {
    lines[lines.length - 1] = shortenText(lines[lines.length - 1], maxCharacters);
  }

  return lines;
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
