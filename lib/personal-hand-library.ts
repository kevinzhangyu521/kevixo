import { randomUUID } from "node:crypto";
import { createLocalAnalysis, type LocalAnalysisSummary } from "@/lib/local-analysis";
import type { CanonicalHand } from "@/lib/poker-lab/model";

export const personalHandLibraryVersion = 1;

export type LocalHandPayload = {
  version: 1;
  hand: CanonicalHand;
  summary: LocalAnalysisSummary;
};

export type NewLocalHandRecord = {
  reviewId: string;
  handHistory: string;
  title: string;
  saveRequestId: string;
  payload: LocalHandPayload;
};

export function createLocalHandRecord(input: {
  handHistory: string;
  saveRequestId: string;
  title?: string;
}): NewLocalHandRecord {
  if (!isUuid(input.saveRequestId)) throw new Error("A valid save request ID is required.");
  const result = createLocalAnalysis(input.handHistory);
  if (!result.ok) throw new Error(result.error);
  return {
    reviewId: `local_${randomUUID()}`,
    handHistory: input.handHistory,
    saveRequestId: input.saveRequestId,
    title: normalizeTitle(input.title) || buildDefaultTitle(result.hand),
    payload: { version: personalHandLibraryVersion, hand: result.hand, summary: result.summary },
  };
}

export function normalizeTitle(value: string | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
}

function buildDefaultTitle(hand: CanonicalHand) {
  const hero = hand.players.find((player) => player.isHero);
  return [hero?.cards.join(" ") || "Poker Hand", hero?.position || "Unknown position", hand.game]
    .join(" · ")
    .slice(0, 120);
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
