import { existsSync, readFileSync } from "node:fs";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

function readIfPresent(path) {
  const url = new URL(`../${path}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, "utf8") : "";
}

function assertIncludes(source, expected, context) {
  assert(source.includes(expected), `${context} should include ${expected}.`);
}

const homepage = read("app/page.tsx");
const footer = read("components/site-footer.tsx");
const blogData = read("lib/blog.ts");
const blogIndex = read("app/blog/page.tsx");
const blogArticlePage = read("app/blog/[slug]/page.tsx");
const seoLandingData = read("lib/seo-landing-pages.ts");
const seoLandingPage = read("app/(seo)/[slug]/page.tsx");
const sitemap = read("app/sitemap.ts");
const robots = read("app/robots.ts");
const header = read("components/site-header.tsx");
const terms = read("app/terms/page.tsx");
const refundPolicy = read("app/refund-policy/page.tsx");
const privateFlowLayouts = [
  "app/login/layout.tsx",
  "app/signup/layout.tsx",
  "app/reset-password/layout.tsx",
  "app/auth/callback/layout.tsx",
  "app/welcome/coach/layout.tsx",
  "app/daily/history/layout.tsx",
];
const existingPrivateLayouts = [
  "app/account/layout.tsx",
  "app/profile/layout.tsx",
  "app/my-reviews/layout.tsx",
  "app/progress/layout.tsx",
  "app/admin/layout.tsx",
];
const importLayout = read("app/import/layout.tsx");
const importPage = read("app/import/page.tsx");
const importModel = read("lib/hand-import.ts");
const analyzerPage = read("app/poker-hand-analyzer/page.tsx");
const coachPage = read("app/ai-poker-coach/page.tsx");
const reviewLayout = read("app/review/layout.tsx");
const reviewPage = read("app/review/page.tsx");
const aiService = read("services/ai.ts");

const commercialPages = [
  "/poker-hand-analyzer",
  "/ai-poker-coach",
  "/poker-review-tool",
  "/hand-history-review",
  "/gto-poker-coach",
  "/poker-leak-finder",
];

for (const href of commercialPages) {
  assertIncludes(homepage, `href: "${href}"`, "Homepage learning tools");
  assertIncludes(footer, `href: "${href}"`, "Shared footer navigation");
}

assertIncludes(blogData, 'href: "/poker-review-tool"', "Blog product links");
assertIncludes(blogData, 'href: "/hand-history-review"', "Blog product links");
assertIncludes(blogData, 'href: "/ai-poker-coach"', "Blog product links");
assertIncludes(blogData, 'href: "/gto-poker-coach"', "Blog product links");
assertIncludes(blogData, 'href: "/poker-leak-finder"', "Blog product links");

assertIncludes(seoLandingData, '"how-to-review-poker-hands"', "Landing page article links");
assertIncludes(seoLandingData, '"poker-hand-history-guide"', "Landing page article links");
assertIncludes(seoLandingData, '"gto-poker-strategy"', "Landing page article links");
assertIncludes(seoLandingData, '"poker-mistakes-beginners"', "Landing page article links");
assertIncludes(
  seoLandingPage,
  "getRelatedArticles(page.slug)",
  "Landing page template",
);

assert(
  !sitemap.includes("const lastModified = new Date()"),
  "Sitemap should not generate a dynamic current date for static pages.",
);
assertIncludes(
  sitemap,
  "lastModified: new Date(article.updatedAt)",
  "Sitemap blog entries",
);
assertIncludes(sitemap, "https://www.kevixo.com/", "Sitemap canonical domain");
assertIncludes(robots, 'allow: "/"', "Robots rules");
assertIncludes(robots, "https://www.kevixo.com/sitemap.xml", "Robots sitemap");
assert(!seoLandingPage.includes("noindex"), "SEO landing page template should not noindex pages.");
assertIncludes(footer, 'label: "Refund Policy", href: "/refund-policy"', "Footer legal links");
assertIncludes(sitemap, 'url: "https://www.kevixo.com/refund-policy"', "Sitemap legal entries");
assertIncludes(
  terms,
  "Wuhan Yaxin Education Consulting Co., Ltd.",
  "Terms legal business name",
);
assertIncludes(terms, "Paddle acts as the Merchant of Record", "Terms Paddle payment statement");
assertIncludes(refundPolicy, "Refund Policy", "Refund policy page title");
assertIncludes(refundPolicy, "Paddle is the Merchant of Record", "Refund policy Paddle statement");

assertIncludes(
  blogData,
  'slug: "top-pair-facing-turn-raise"',
  "Hand review article data",
);
assertIncludes(
  blogData,
  "Top Pair Facing a Turn Raise: Call, Fold, or Continue?",
  "Hand review article title",
);
assertIncludes(blogData, "Illustrative educational example", "Hand review article disclosure");
assertIncludes(blogData, 'href: "/poker-hand-analyzer"', "Hand review product link");
assertIncludes(
  blogData,
  '"top-pair-facing-turn-raise"',
  "Hand review related article links",
);
assertIncludes(blogIndex, "blogArticles.map", "Blog index article discovery");
assertIncludes(blogArticlePage, "article.sections", "Hand review article section rendering");
assertIncludes(blogData, 'label: "Review Your Hand"', "Hand review CTA");
assertIncludes(
  sitemap,
  "getBlogArticleUrl(article.slug)",
  "Hand review sitemap inclusion",
);

assertIncludes(header, "aria-hidden={!isOpen}", "Header More dropdown");
assertIncludes(header, "pointer-events-none", "Header More dropdown");

for (const layoutPath of privateFlowLayouts) {
  const layout = readIfPresent(layoutPath);
  assertIncludes(layout, "index: false", `${layoutPath} robots metadata`);
  assertIncludes(layout, "follow: false", `${layoutPath} robots metadata`);
  assertIncludes(layout, "canonical: null", `${layoutPath} canonical override`);
}

for (const layoutPath of existingPrivateLayouts) {
  const layout = read(layoutPath);
  assertIncludes(layout, "index: false", `${layoutPath} robots metadata`);
  assertIncludes(layout, "follow: false", `${layoutPath} robots metadata`);
}

assert(
  !importLayout.toLowerCase().includes("screenshot"),
  "Import metadata should not advertise screenshot parsing.",
);
assert(
  !importPage.includes("ScreenshotImporter"),
  "Import page should not expose the unsupported screenshot importer.",
);
assert(
  !importPage.includes('useState<ImportMethodId>("screenshot")'),
  "Import page should default to a supported import method.",
);
assertIncludes(importModel, 'id: "paste"', "Import provider configuration");
assertIncludes(importModel, 'id: "manual"', "Import provider configuration");
assert(
  !importModel.includes('id: "screenshot"'),
  "Import provider configuration should not expose the unsupported screenshot method.",
);

assert(
  !blogData.includes("upload or import a complete hand history"),
  "Poker Analyzer article should not imply file upload support.",
);
assertIncludes(
  blogData,
  "paste a text hand history or manually enter a hand",
  "Poker Analyzer article input accuracy",
);

for (const label of [
  "Illustrative Example",
  "Key Lesson",
  "Biggest Mistake",
  "Better Decision",
  "Why",
  "Evidence",
  "Next Time Checklist",
  "Coach Note",
  "Homework",
]) {
  assertIncludes(analyzerPage, label, "Poker Hand Analyzer example");
}
assertIncludes(analyzerPage, "A♣ Q♣", "Poker Hand Analyzer example cards");
assertIncludes(analyzerPage, "Q♦ 8♠ 4♣ 9♠ 2♥", "Poker Hand Analyzer example board");
assertIncludes(analyzerPage, "not a real user hand or live AI output", "Poker Hand Analyzer disclosure");
assert(
  !analyzerPage.includes("Kevixo turns this part of the hand into readable feedback"),
  "Poker Hand Analyzer should replace repeated generic analysis-area copy.",
);

for (const label of [
  "Review",
  "Save Lesson",
  "Identify Leaks",
  "Progress, Daily, and Training",
]) {
  assertIncludes(coachPage, label, "AI Poker Coach learning loop");
}
assertIncludes(coachPage, "one real hand analysis", "AI Poker Coach guest allowance");
assertIncludes(coachPage, "10 successful hand analyses per UTC month", "AI Poker Coach Free allowance");
assertIncludes(coachPage, "$9.99/month", "AI Poker Coach Coach price");
assertIncludes(coachPage, "no monthly product analysis quota", "AI Poker Coach Coach allowance");
assertIncludes(coachPage, 'href="/pricing"', "AI Poker Coach pricing link");

assertIncludes(reviewLayout, "Free AI Poker Hand Analyzer | Kevixo", "Review metadata title");
assertIncludes(
  reviewLayout,
  "Analyze one poker hand for free with no sign-up required.",
  "Review metadata description",
);
assertIncludes(reviewPage, "Free AI Poker Hand Analyzer", "Review H1");
assertIncludes(reviewPage, "One free hand analysis without signing up.", "Review guest allowance");
assertIncludes(
  reviewPage,
  "Free accounts receive 10 successful analyses per UTC calendar month.",
  "Review Free allowance",
);
assertIncludes(
  reviewPage,
  "Coach subscription: $9.99/month, with no monthly analysis quota.",
  "Review Coach allowance",
);

assertIncludes(analyzerPage, "See What a Kevixo Hand Analysis Looks Like", "Analyzer demo proof");
assertIncludes(analyzerPage, 'demoHands[0]', "Analyzer shared demo input");
assertIncludes(analyzerPage, "demoReportPreview", "Analyzer shared demo output");
assertIncludes(analyzerPage, "Built-in Demo", "Analyzer demo disclosure");
assertIncludes(analyzerPage, 'href="/review#demo-hands"', "Analyzer demo CTA");
assertIncludes(analyzerPage, 'href="/review#hand-history"', "Analyzer hand analysis CTA");
for (const label of ["Key Lesson", "Biggest Mistake", "Better Decision", "Why"]) {
  assertIncludes(analyzerPage, label, "Analyzer real demo output");
}
assertIncludes(aiService, "export const demoReportPreview", "Shared demo report source");
assert(
  !aiService.includes("getMockReport("),
  "Real analysis should never fall back to the static demo report.",
);
assert(
  !analyzerPage.includes("analyzeHandHistory("),
  "Static Analyzer product proof should not invoke AI analysis.",
);

for (const statement of [
  "Paste a text-based poker hand history.",
  "Enter a poker hand manually.",
  "Explore a built-in demo.",
  "Designed for post-session poker hand review.",
  "AI coaching feedback, not a GTO solver.",
  "Screenshot OCR is not currently supported.",
]) {
  assertIncludes(analyzerPage, statement, "Analyzer product boundary");
  assertIncludes(seoLandingData, statement, "Hand History Review product boundary");
}

assertIncludes(blogData, "Illustrative analyzer example", "Poker Analyzer article example");
assertIncludes(blogData, "AI analyzer, solver, tracker, and human review", "Poker tool comparison");
for (const step of [
  "Situation —",
  "Preflop —",
  "Sizing —",
  "Board Texture —",
  "Range —",
  "Key Decision —",
  "Takeaway —",
]) {
  assertIncludes(blogData, step, "Poker hand analysis framework example");
}

console.log("seo sprint 1 tests passed");
