import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPublicShareSummary, generateReviewShareToken, getPublicDemoReview, isValidReviewShareToken } from "../lib/review-sharing";
import { createDemoReport } from "../lib/demo-reports";
import { createShareCardSvg, toShareReview } from "../lib/share-review";

function testTokensAreOpaqueAndStrong() {
  const first = generateReviewShareToken();
  const second = generateReviewShareToken();
  assert.equal(isValidReviewShareToken(first), true);
  assert.equal(isValidReviewShareToken(second), true);
  assert.notEqual(first, second);
  assert.equal(Buffer.from(first, "base64url").byteLength, 32);
  assert.equal(isValidReviewShareToken("known-private-review-id"), false);
}

function testPublicSummaryIsAllowlisted() {
  const report = createDemoReport("river-bluff-catch");
  assert(report);
  const summary = createPublicShareSummary({ reviewId: "private-review-id", report, reviewSource: "hand_history", handHistory: "PRIVATE RAW HAND", userId: "private-user" });
  assert.equal("reviewId" in summary, false);
  assert.equal("handHistory" in summary, false);
  assert.equal("userId" in summary, false);
  assert.equal(summary.grade, report.grade);
  assert.equal(summary.keyLesson, report.keyLesson);
}

function testOnlyFixedDemosBypassDatabaseAuthorization() {
  const demo = getPublicDemoReview("demo-river-bluff-catch-sample-v1");
  assert(demo);
  assert.equal(demo.isSample, true);
  assert.equal(getPublicDemoReview("demo-river-bluff-catch-sample-v1-modified"), null);
  assert.equal(getPublicDemoReview("private-review-id"), null);
}

function testPublicRoutesUseTokensAndDisableCaching() {
  const page = readFileSync(new URL("../app/share/[reviewId]/page.tsx", import.meta.url), "utf8");
  const image = readFileSync(new URL("../app/share/[reviewId]/opengraph-image.tsx", import.meta.url), "utf8");
  for (const source of [page, image]) {
    assert.match(source, /findPublicReviewByToken/);
    assert.doesNotMatch(source, /findHandReviewByReviewId/);
    assert.match(source, /force-dynamic/);
    assert.match(source, /revalidate\s*=\s*0/);
  }
}

function testMigrationDefaultsToDeny() {
  const sql = readFileSync(new URL("../supabase/migrations/017_review_shares.sql", import.meta.url), "utf8");
  assert.match(sql, /create table if not exists public\.review_shares/i);
  assert.match(sql, /share_token text not null unique/i);
  assert.match(sql, /owner_id uuid not null references auth\.users/i);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.review_shares from public, anon, authenticated/i);
  assert.match(sql, /where revoked_at is null/i);
  assert.doesNotMatch(sql, /create policy/i);
}

function testShareManagementRequiresAuthAndOwnership() {
  const route = readFileSync(new URL("../app/api/review-shares/[reviewId]/route.ts", import.meta.url), "utf8");
  assert.match(route, /getUserFromRequest/);
  assert.match(route, /findHandReviewForUserByReviewId/);
  assert.match(route, /createReviewShare/);
  assert.match(route, /revokeReviewShare/);
  assert.match(route, /Cache-Control[^\n]*no-store/);
}

function testShareAnalyticsExcludePrivateIdentifiers() {
  const card = readFileSync(new URL("../components/review-share-card.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(card, /saveGrowthEvent\("(?:share_clicked|copy_link_clicked|image_downloaded)",\s*review\.reviewId/);
  const analytics = readFileSync(new URL("../lib/analytics.ts", import.meta.url), "utf8");
  assert.doesNotMatch(analytics, /share_token|publicUrl|reviewId[\s\S]{0,80}share_platform_clicked/);
}

function testShareImageDoesNotExposePrivateReviewId() {
  const report = createDemoReport("river-bluff-catch");
  assert(report);
  const privateId = "private-review-id-never-render";
  const svg = createShareCardSvg({ ...toShareReview(report), reviewId: privateId });
  assert.equal(svg.includes(privateId), false);
  assert.equal(svg.includes(privateId.slice(0, 8)), false);
}

testTokensAreOpaqueAndStrong();
testPublicSummaryIsAllowlisted();
testOnlyFixedDemosBypassDatabaseAuthorization();
testPublicRoutesUseTokensAndDisableCaching();
testMigrationDefaultsToDeny();
testShareManagementRequiresAuthAndOwnership();
testShareAnalyticsExcludePrivateIdentifiers();
testShareImageDoesNotExposePrivateReviewId();
console.log("review share authorization security tests passed");
