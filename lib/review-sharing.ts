import { randomBytes } from "node:crypto";
import { createDemoReport } from "@/lib/demo-reports";
import { demoHands } from "@/lib/demo-hands";
import type { CoachingReport } from "@/services/ai";

export type PublicShareSummary = Pick<CoachingReport,
  "grade" | "difficulty" | "keyLesson" | "biggestMistake" | "betterDecision" | "coachNote" | "homework"
>;

export type PublicSharedReview = {
  summary: PublicShareSummary;
  isSample: boolean;
};

export function generateReviewShareToken() {
  return randomBytes(32).toString("base64url");
}

export function isValidReviewShareToken(value: string) {
  return /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").byteLength === 32;
}

export function createPublicShareSummary(review: {
  report: CoachingReport;
  reviewId?: string;
  reviewSource?: string | null;
  handHistory?: string;
  userId?: string | null;
}): PublicShareSummary {
  const { report } = review;
  return {
    grade: report.grade,
    difficulty: report.difficulty,
    keyLesson: report.keyLesson,
    biggestMistake: report.biggestMistake,
    betterDecision: report.betterDecision,
    coachNote: report.coachNote,
    homework: report.homework,
  };
}

const publicDemoIds = new Set(demoHands.map((demo) => `demo-${demo.id}-sample-v1`));

export function getPublicDemoReview(token: string): PublicSharedReview | null {
  if (!publicDemoIds.has(token)) return null;
  const demoId = token.replace(/^demo-/, "").replace(/-sample-v1$/, "");
  const report = createDemoReport(demoId);
  return report ? { summary: createPublicShareSummary({ report }), isSample: true } : null;
}
