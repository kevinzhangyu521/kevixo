import { readFileSync } from "node:fs";
import { demoHands } from "../lib/demo-hands";
import { createLocalHandRecord } from "../lib/personal-hand-library";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const migration = readFileSync("supabase/migrations/018_personal_hand_library.sql", "utf8");
const library = readFileSync("lib/personal-hand-library.ts", "utf8");
const reviewStorage = readFileSync("lib/supabase-hand-reviews.ts", "utf8");
const reviewsApi = readFileSync("app/api/reviews/route.ts", "utf8");
const reviewApi = readFileSync("app/api/reviews/[reviewId]/route.ts", "utf8");
const reviewPage = readFileSync("app/review/page.tsx", "utf8");
const historyPage = readFileSync("app/my-reviews/page.tsx", "utf8");

assert(/analysis_kind[\s\S]+ai_review[\s\S]+local_analysis/i.test(migration), "migration must distinguish AI and Local Analysis records");
assert(/analysis_kind = 'local_analysis'[\s\S]+user_id is not null[\s\S]+save_request_id is not null/i.test(migration), "local hands must have an owner and idempotency key");
assert(/analysis_kind = 'ai_review'[\s\S]+review_json is not null[\s\S]+jsonb_typeof\(review_json\) = 'object'/i.test(migration), "AI reviews must reject a NULL report payload");
assert(/analysis_kind = 'local_analysis'[\s\S]+local_analysis_json is not null[\s\S]+jsonb_typeof\(local_analysis_json\) = 'object'/i.test(migration), "Local Analysis must reject a NULL structured payload");
assert(/analysis_kind = 'local_analysis'[\s\S]+grade is null[\s\S]+review_source is null[\s\S]+decision_theme is null/i.test(migration), "local hands must not masquerade as AI coaching evidence");
assert(/review_json[\s\S]+drop not null/i.test(migration), "Local Analysis must not fabricate a coaching report");
assert(/local_analysis_json jsonb/i.test(migration), "migration must store a structured local analysis payload");
assert(/save_request_id uuid/i.test(migration) && /unique/i.test(migration), "save requests must be idempotent");
assert(/on delete cascade/i.test(readFileSync("supabase/migrations/017_review_shares.sql", "utf8")), "deleting a hand must remove its share authorization");
assert(/analysisKind !== "ai_review"/.test(reviewStorage), "Local Analysis must not enter the AI review sharing flow");
assert(/not\("review_json", "is", null\)/.test(reviewStorage), "AI leak statistics must exclude Local Analysis");
assert(/not\("review_json", "is", null\)/.test(readFileSync("lib/training-server.ts", "utf8")), "Training must exclude Local Analysis");
assert(/not\("review_json", "is", null\)/.test(readFileSync("lib/homepage-stats.ts", "utf8")), "Homepage AI review statistics must exclude Local Analysis");
assert(/not\("review_json", "is", null\)/.test(readFileSync("lib/admin-dashboard.ts", "utf8")), "Admin AI review statistics must exclude Local Analysis");
assert(/not\("review_json", "is", null\)/.test(readFileSync("lib/admin-users.ts", "utf8")), "Per-user AI review counts must exclude Local Analysis");
assert(/enable row level security/i.test(migration), "private hand storage must keep RLS enabled");
assert(/drop policy if exists "Allow anonymous hand review inserts"/i.test(migration), "the legacy anonymous direct insert policy must be removed");
assert(/revoke all[\s\S]+public, anon, authenticated/i.test(migration), "clients must not receive direct table access");

assert(/createLocalHandRecord/.test(library), "server must build the local record from the existing parser and ledger");
assert(!/OpenAI|\/api\/analyze/.test(library), "the personal library must not invoke AI");
assert(/getSupabaseServiceRoleKey\(\)/.test(reviewStorage) && !/getSupabaseServiceRoleKey\(\) \?\? getSupabaseAnonKey\(\)/.test(reviewStorage), "server review writes must not fall back to the anonymous client role");
assert(/POST/.test(reviewsApi), "the authenticated reviews API must save Local Analysis");
assert(/PATCH/.test(reviewApi) && /DELETE/.test(reviewApi), "owners must be able to rename and delete their own hands");
assert(/getUserFromRequest/.test(reviewsApi + reviewApi), "all cloud library operations must authenticate the caller");
assert(/getAnalyticsContextFromCookieHeader/.test(reviewsApi) && !/body\.isInternal/.test(reviewsApi), "internal traffic classification must come from the trusted browser cookie, not request JSON");
assert(/Save Hand/.test(reviewPage), "Local Analysis must expose an explicit Save Hand action");
assert(/Create Free Account|Sign in/.test(reviewPage), "guest save must guide the user to authentication");
assert(/Local Analysis/.test(historyPage) && /AI Review/.test(historyPage), "My Reviews must label both record sources");
assert(/Rename/.test(historyPage) && /Delete/.test(historyPage), "My Reviews must support management actions");
assert(/Sort/.test(historyPage) && /Filter/.test(historyPage), "My Reviews must support filtering and sorting");

const record = createLocalHandRecord({
  handHistory: demoHands[0].hand,
  saveRequestId: "123e4567-e89b-42d3-a456-426614174000",
  title: "  River   bluff catch  ",
});
assert(record.title === "River bluff catch", "saved hand names must be normalized");
assert(record.payload.version === 1 && record.payload.hand.platform === "PokerStars", "saved data must come from the canonical parser");
assert(record.payload.summary.finalPot > 0, "saved data must include deterministic mathematical facts");
assert(!("report" in record), "Local Analysis storage must not fabricate an AI report");

console.log("personal hand library tests passed");
