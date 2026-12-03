import type { CoachingReport } from "@/services/ai";
import { demoReportPreview } from "@/services/ai";

type DemoReportTemplate = Omit<CoachingReport, "reviewId">;

const demoReportTemplates: Record<string, DemoReportTemplate> = {
  "river-bluff-catch": {
    ...demoReportPreview,
    confidence: 88,
    difficulty: 4,
  },
  "missed-cbet": {
    keyLesson:
      "A missed continuation bet does not make every later draw worth chasing. Reassess the price, clean outs, and river plan when the turn action changes.",
    biggestMistake:
      "You called the turn with ace-high and a gutshot without showing a clear plan for which rivers you could continue on.",
    betterDecision:
      "After checking back the flop, fold the turn against this substantial lead unless you have a specific read that adds enough bluffing and future payoff.",
    why:
      "The turn improves your possibilities, but most river cards still leave you with ace-high. Calling once and folding the common river follow-up spends chips without a strong route to showdown.",
    evidence:
      "Villain called preflop, the flop checked through, and villain then led the turn and followed with a larger river bet. Your hand never made a pair.",
    nextTimeChecklist: [
      "Count clean outs before calling a turn bet.",
      "Name the river cards you can continue on.",
      "Do not use a missed flop bet as a reason to chase automatically.",
    ],
    coachNote:
      "Checking back the flop can be reasonable. The key is making a fresh turn decision instead of feeling committed to recover missed aggression.",
    homework:
      "Review three checked-back flops and write down your turn continue cards before looking at the result.",
    leak: "Turn calls without a river plan",
    grade: "C+",
    confidence: 82,
    difficulty: 3,
    followUpSuggestions: [
      "Which turn outs are clean here?",
      "When should ace-high continue after checking the flop?",
      "How should I plan the river before calling?",
    ],
  },
  "turn-barrel": {
    keyLesson:
      "Strong draws still need a sizing plan. Choose a turn size that fits the hands you want to fold, the hands that can call, and the rivers you will barrel.",
    biggestMistake:
      "The large turn barrel committed a lot of the stack without first defining how the ace river would change your bluffing story.",
    betterDecision:
      "Use a more controlled turn size or check some of the time, then decide in advance which rivers improve your hand and which support a credible final barrel.",
    why:
      "Your draw has real equity, but a large bet narrows the calling range toward stronger hands. That makes the river decision more expensive when you miss.",
    evidence:
      "Villain called both the flop bet and the large turn bet. The ace river changed the board, and the final large bet succeeded only because villain folded.",
    nextTimeChecklist: [
      "Name the hands your turn size is targeting.",
      "Plan value, bluff, and give-up rivers before betting.",
      "Avoid judging the size only by whether villain folded later.",
    ],
    coachNote:
      "The result was favorable, but good review separates a successful outcome from a repeatable decision process.",
    homework:
      "Take three strong-draw turns and write a small-size, large-size, and check plan for each.",
    leak: "Large barrels without a complete river plan",
    grade: "B-",
    confidence: 84,
    difficulty: 4,
    followUpSuggestions: [
      "Which river cards should I keep bluffing?",
      "What does the large turn size target?",
      "When is checking the turn better?",
    ],
  },
  "thin-value": {
    keyLesson:
      "Thin value comes from identifying worse hands that can call, not simply from holding top pair at the river.",
    biggestMistake:
      "The turn check may have missed a chance to take a smaller value bet from weaker kings and draws while the board was still easier to navigate.",
    betterDecision:
      "Consider a modest turn value bet, then use a controlled river size that targets worse king-x hands when checked to again.",
    why:
      "KQ remains ahead of several plausible calls. Smaller, deliberate sizing can collect value without forcing the pot to grow against only the strongest part of villain's range.",
    evidence:
      "Villain check-called the flop, checked the paired turn, and check-called the river with KJ, confirming that a worse king could pay a value bet.",
    nextTimeChecklist: [
      "List the worse hands that can call.",
      "Choose a size those hands can realistically pay.",
      "Do not let a paired board automatically end the value plan.",
    ],
    coachNote:
      "The river value bet worked for the right general reason. Improve the hand by planning value across both turn and river.",
    homework:
      "Review five top-pair hands and identify the weakest worse hand you expect to call each street.",
    leak: "Missing earlier thin-value opportunities",
    grade: "B+",
    confidence: 86,
    difficulty: 3,
    followUpSuggestions: [
      "Which worse kings can call the turn?",
      "How should a paired board change my sizing?",
      "When is checking back top pair correct?",
    ],
  },
  "three-bet-pot": {
    keyLesson:
      "An overpair in a three-bet pot is strong, but the board and betting line still determine whether to build the pot or control it.",
    biggestMistake:
      "The main risk was reaching the large turn call without an explicit river plan for connected cards that could improve villain's range.",
    betterDecision:
      "Call the turn only with a clear plan to check back many difficult rivers when villain slows down, as you correctly did on the eight.",
    why:
      "The river completes more two-pair and straight possibilities, while a worse overpair may still be present. Checking behind protects the showdown value of aces without reopening the betting.",
    evidence:
      "Villain three-bet preflop, bet flop and turn, then checked the connected river. Hero checked back and beat pocket kings at showdown.",
    nextTimeChecklist: [
      "Track how each board card changes the value range.",
      "Plan the river before calling a large turn bet.",
      "Use position to take showdown when thin value is uncertain.",
    ],
    coachNote:
      "The river check was disciplined. Keep the same process even when an overpair feels too strong to slow down.",
    homework:
      "Review three three-bet pots with an overpair and write which river cards favor checking behind.",
    leak: "Turn calls without explicit river branches",
    grade: "B+",
    confidence: 87,
    difficulty: 4,
    followUpSuggestions: [
      "Which rivers are safest for a value bet?",
      "Could hero raise earlier in the hand?",
      "How does the connected river change villain's range?",
    ],
  },
};

export function createDemoReport(
  demoId: string,
  templates: Record<string, DemoReportTemplate> = demoReportTemplates,
): CoachingReport | undefined {
  const template = templates[demoId];
  if (!template) return undefined;

  return {
    reviewId: `demo-${demoId}-sample-v1`,
    ...template,
  };
}

export function hasDemoReport(demoId: string) {
  return Boolean(demoReportTemplates[demoId]);
}
