import { readFileSync } from "node:fs";
import { isStoredAiReviewRow } from "../lib/supabase-hand-reviews";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const storage = readFileSync("lib/supabase-hand-reviews.ts", "utf8");
const training = readFileSync("lib/training-server.ts", "utf8");
const homepage = readFileSync("lib/homepage-stats.ts", "utf8");
const adminDashboard = readFileSync("lib/admin-dashboard.ts", "utf8");
const adminUsers = readFileSync("lib/admin-users.ts", "utf8");

function legacyQuery(name: string) {
  const source = storage.split(`export async function ${name}(`)[1];
  assert(source, `Missing legacy read path: ${name}`);
  return source.split(/\n(?:export )?(?:async )?function /)[0];
}

for (const [name, source] of Object.entries({
  publicAndAdmin: legacyQuery("findHandReviewByReviewId"),
  ownedAiReview: legacyQuery("findHandReviewForUserByReviewId"),
  leakTracker: legacyQuery("getLeakTrackerForUser"),
  training, homepage, adminDashboard, adminUsers,
})) {
  assert(/not\("review_json", "is", null\)/.test(source), `${name} must exclude Local Analysis without relying on post-018 columns`);
  assert(!/analysis_kind/.test(source), `${name} must remain compatible before Migration 018`);
}

assert(!/getSupabaseServiceRoleKey\(\) \?\? getSupabaseAnonKey\(\)/.test(storage), "server writes must not fall back to the anonymous key");
assert(/findHandReviewForUserByReviewId\(ownerId, reviewId\)/.test(storage), "share creation must require a readable AI Review owned by the caller");
assert(isStoredAiReviewRow({ review_json: { reviewId: "ai" } as never }), "valid AI report rows must remain readable");
assert(!isStoredAiReviewRow({ review_json: null }), "Local Analysis NULL reports must be rejected at runtime");

console.log("rollback compatibility tests passed");
