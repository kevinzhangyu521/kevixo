import assert from "node:assert/strict";
import {
  INTERNAL_TRAFFIC_COOKIE,
  buildAnalyticsEventParams,
  getAnalyticsContextFromCookieHeader,
  getAnalysisSource,
  getClarityTrafficType,
  getInternalTrafficCookieSettings,
  parseInternalTrafficToggle,
  shouldTrackReviewCompletion,
  shouldTrackReviewCompletionInStorage,
} from "../lib/analytics-context";
import { buildPurchaseMeasurementPayload } from "../lib/ga4-server";
import { redactSensitiveLogText } from "../lib/log-privacy";
import { buildReviewCompletedEventParams, createGoogleTagQueue } from "../lib/analytics";
import {
  getPrivacySafePageLocation,
  getSharePrivacyHeaders,
  isThirdPartyAnalyticsAllowed,
  sanitizeAnalyticsParams,
  shouldForceDocumentNavigation,
} from "../lib/analytics-privacy";

function testQueuesGoogleTagCommandsInOfficialArgumentsFormat() {
  const dataLayer: unknown[] = [];
  const gtag = createGoogleTagQueue(dataLayer);

  gtag("event", "page_view", { page_path: "/?utm_source=chatgpt" });

  assert.equal(dataLayer.length, 1);
  assert.equal(Object.prototype.toString.call(dataLayer[0]), "[object Arguments]");
  assert.deepEqual(Array.from(dataLayer[0] as ArrayLike<unknown>), [
    "event",
    "page_view",
    { page_path: "/?utm_source=chatgpt" },
  ]);
}

function testBlocksThirdPartyAnalyticsOnEveryShareRoute() {
  assert.equal(isThirdPartyAnalyticsAllowed("/"), true);
  assert.equal(isThirdPartyAnalyticsAllowed("/review"), true);
  assert.equal(isThirdPartyAnalyticsAllowed("/my-reviews"), false);
  assert.equal(isThirdPartyAnalyticsAllowed("/review", "resumeLocal=1"), false);
  assert.equal(shouldForceDocumentNavigation("https://www.kevixo.com/", "https://www.kevixo.com/my-reviews", "https://www.kevixo.com"), true);
  assert.equal(isThirdPartyAnalyticsAllowed("/review", "reviewId=private-review-id"), false);
  assert.equal(isThirdPartyAnalyticsAllowed("/share/demo-river-bluff-catch-sample-v1"), false);
  assert.equal(isThirdPartyAnalyticsAllowed("/share/synthetic-private-token"), false);
  assert.equal(isThirdPartyAnalyticsAllowed("/share/synthetic-private-token/opengraph-image"), false);
}

function testForcesDocumentNavigationAcrossSharePrivacyBoundary() {
  const origin = "https://www.kevixo.com";
  assert.equal(shouldForceDocumentNavigation(`${origin}/review`, `${origin}/share/token`, origin), true);
  assert.equal(shouldForceDocumentNavigation(`${origin}/share/token`, `${origin}/review`, origin), true);
  assert.equal(shouldForceDocumentNavigation(`${origin}/review`, `${origin}/review?reviewId=private`, origin), true);
  assert.equal(shouldForceDocumentNavigation(`${origin}/review`, `${origin}/tools`, origin), false);
  assert.equal(shouldForceDocumentNavigation(`${origin}/share/token`, "https://x.com/intent/tweet", origin), false);
}

function testShareResponsesBlockTrackingAndReferrers() {
  const headers = getSharePrivacyHeaders();
  assert.equal(headers["Referrer-Policy"], "no-referrer");
  assert.match(headers["Content-Security-Policy"], /connect-src 'self'/);
  assert.doesNotMatch(headers["Content-Security-Policy"], /google|clarity|googletagmanager/);
}

function testReviewCompletedPayloadNeverContainsPrivateIdentifiers() {
  assert.deepEqual(
    buildReviewCompletedEventParams(
      { reviewId: "private-review-id", grade: "B", confidence: 80, difficulty: 3 },
      "user_hand",
    ),
    { analysis_source: "user_hand", grade: "B", confidence: 80, difficulty: 3 },
  );
}

function testStripsPrivateIdentifiersFromEveryClientAnalyticsPayload() {
  assert.deepEqual(
    sanitizeAnalyticsParams({
      analysis_id: "private-review-id",
      email: "private@example.com",
      handHistory: "private hand",
      reviewId: "private-review-id",
      share_token: "private-token",
      source_type: "review",
    }),
    { source_type: "review" },
  );
  assert.deepEqual(
    sanitizeAnalyticsParams({
      nested: { shareUrl: "https://www.kevixo.com/share/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" },
      destination: "https://x.com/intent/tweet?url=https%3A%2F%2Fwww.kevixo.com%2Fshare%2FAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      link_url: "https://www.kevixo.com/share/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      source_type: "review",
    }),
    {
      nested: {},
      destination: "https://x.com/intent/tweet?url=https%3A%2F%2Fwww.kevixo.com%2Fshare",
      link_url: "https://www.kevixo.com/share",
      source_type: "review",
    },
  );
  assert.equal(
    getPrivacySafePageLocation("https://www.kevixo.com/review?reviewId=private-review-id&utm_source=test"),
    "https://www.kevixo.com/review?utm_source=test",
  );
  assert.equal(
    getPrivacySafePageLocation("https://www.kevixo.com/share/private-token"),
    "https://www.kevixo.com/share",
  );
}

function testRedactsPrivateIdentifiersFromApplicationLogs() {
  const message = redactSensitiveLogText(
    "review 123e4567-e89b-42d3-a456-426614174000 token AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA email private@example.com",
  );
  assert.equal(message.includes("123e4567-e89b-42d3-a456-426614174000"), false);
  assert.equal(message.includes("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), false);
  assert.equal(message.includes("private@example.com"), false);
}

function testReadsPersistentInternalTrafficBeforeAnalyticsStarts() {
  assert.deepEqual(
    getAnalyticsContextFromCookieHeader(
      `_ga=GA1.1.123456789.987654321; _ga_4QJ105MCSE=GS2.1.s1796100000$o2$g1$t1796100300$j60$l0$h0; ${INTERNAL_TRAFFIC_COOKIE}=1`,
    ),
    { clientId: "123456789.987654321", internalTraffic: true, sessionId: "1796100000" },
  );
  assert.deepEqual(getAnalyticsContextFromCookieHeader(""), {
    clientId: undefined,
    internalTraffic: false,
    sessionId: undefined,
  });
}

function testDeduplicatesCompletedReviewsAcrossRefreshes() {
  const values = new Map<string, string>();
  const firstTab = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
  const secondTab = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };

  assert.equal(shouldTrackReviewCompletionInStorage(firstTab, "review-1"), true);
  assert.equal(shouldTrackReviewCompletionInStorage(secondTab, "review-1"), false);
  assert.equal(shouldTrackReviewCompletionInStorage(secondTab, "review-2"), true);
}

function testAcceptsOnlyExplicitAdminToggleValues() {
  assert.equal(parseInternalTrafficToggle({ enabled: true }), true);
  assert.equal(parseInternalTrafficToggle({ enabled: false }), false);
  assert.equal(parseInternalTrafficToggle({ enabled: "true" }), null);
  assert.equal(parseInternalTrafficToggle({}), null);
}

function testCreatesRevocableAnalyticsOnlyCookie() {
  assert.deepEqual(getInternalTrafficCookieSettings(true), {
    httpOnly: false,
    maxAge: 31536000,
    name: INTERNAL_TRAFFIC_COOKIE,
    path: "/",
    sameSite: "lax",
    secure: true,
    value: "1",
  });
  assert.deepEqual(getInternalTrafficCookieSettings(false), {
    httpOnly: false,
    maxAge: 0,
    name: INTERNAL_TRAFFIC_COOKIE,
    path: "/",
    sameSite: "lax",
    secure: true,
    value: "",
  });
}

function testAddsInternalTrafficToEveryEventWithoutChangingAttribution() {
  assert.deepEqual(
    buildAnalyticsEventParams(
      { clientId: "123.456", internalTraffic: true },
      { page_path: "/?utm_source=producthunt&utm_medium=launch" },
    ),
    {
      page_path: "/?utm_source=producthunt&utm_medium=launch",
      traffic_type: "internal",
    },
  );
  assert.deepEqual(
    buildAnalyticsEventParams(
      { clientId: "123.456", internalTraffic: false },
      { page_path: "/?utm_source=producthunt" },
    ),
    { page_path: "/?utm_source=producthunt" },
  );
}

function testClassifiesBothInternalAndExternalClaritySessions() {
  assert.equal(getClarityTrafficType({ internalTraffic: true }), "internal");
  assert.equal(getClarityTrafficType({ internalTraffic: false }), "external");
}

function testDeduplicatesCompletedReviewsByStableReviewId() {
  const seen = new Set<string>();

  assert.equal(shouldTrackReviewCompletion(seen, "review-1"), true);
  assert.equal(shouldTrackReviewCompletion(seen, "review-1"), false);
  assert.equal(shouldTrackReviewCompletion(seen, "review-2"), true);
}

function testDistinguishesDemoFromSubmittedHands() {
  assert.equal(getAnalysisSource("river-bluff-catch"), "demo");
  assert.equal(getAnalysisSource(""), "user_hand");
}

function testBuildsPrivacySafeTrustedPurchasePayload() {
  assert.deepEqual(
    buildPurchaseMeasurementPayload({
      clientId: "123.456",
      currency: "USD",
      internalTraffic: true,
      sessionId: "1796100000",
      transactionId: "txn_123",
      value: 9.99,
    }),
    {
      client_id: "123.456",
      events: [{
        name: "purchase",
        params: {
          currency: "USD",
          engagement_time_msec: 1,
          items: [{ item_id: "kevixo_coach_monthly", item_name: "Kevixo Coach", price: 9.99, quantity: 1 }],
          session_id: "1796100000",
          traffic_type: "internal",
          transaction_id: "txn_123",
          value: 9.99,
        },
      }],
    },
  );
}

testReadsPersistentInternalTrafficBeforeAnalyticsStarts();
testCreatesRevocableAnalyticsOnlyCookie();
testAcceptsOnlyExplicitAdminToggleValues();
testAddsInternalTrafficToEveryEventWithoutChangingAttribution();
testClassifiesBothInternalAndExternalClaritySessions();
testDeduplicatesCompletedReviewsByStableReviewId();
testDistinguishesDemoFromSubmittedHands();
testBuildsPrivacySafeTrustedPurchasePayload();
testDeduplicatesCompletedReviewsAcrossRefreshes();
testQueuesGoogleTagCommandsInOfficialArgumentsFormat();
testBlocksThirdPartyAnalyticsOnEveryShareRoute();
testForcesDocumentNavigationAcrossSharePrivacyBoundary();
testShareResponsesBlockTrackingAndReferrers();
testReviewCompletedPayloadNeverContainsPrivateIdentifiers();
testStripsPrivateIdentifiersFromEveryClientAnalyticsPayload();
testRedactsPrivateIdentifiersFromApplicationLogs();

console.log("analytics conversion tests passed");
