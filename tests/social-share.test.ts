import { buildPlatformShareUrl, getShareMessage, type SharePlatform } from "../lib/social-share";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const url = "https://www.kevixo.com/share/demo-river-bluff-catch-sample-v1";
const reviewText = "I reviewed a poker hand with Kevixo. Explore the visual breakdown and key learning points.";
const expectedHosts: Record<SharePlatform, string> = {
  x: "x.com",
  reddit: "www.reddit.com",
  linkedin: "www.linkedin.com",
  facebook: "www.facebook.com",
  telegram: "t.me",
  whatsapp: "wa.me",
};

for (const platform of Object.keys(expectedHosts) as SharePlatform[]) {
  const target = new URL(buildPlatformShareUrl(platform, { url, text: reviewText, title: "Kevixo poker review" }));
  assert(target.hostname === expectedHosts[platform], `${platform} must use its approved share host`);
  assert(decodeURIComponent(target.href).includes(url), `${platform} must receive the public URL`);
  assert(!target.href.includes("demo-river-bluff-catch-sample-v1%252"), `${platform} must encode exactly once`);
}

assert(buildPlatformShareUrl("x", { url, text: reviewText, title: "Review" }).includes("intent/tweet"), "X must use the user-editable intent composer");
assert(buildPlatformShareUrl("reddit", { url, text: reviewText, title: "Review" }).includes("title=Review"), "Reddit must receive a title");
assert(buildPlatformShareUrl("linkedin", { url, text: reviewText, title: "Review" }).includes("share-offsite"), "LinkedIn must use the share-offsite UI");
assert(buildPlatformShareUrl("telegram", { url, text: reviewText, title: "Review" }).includes("text="), "Telegram must receive editable text");
assert(buildPlatformShareUrl("whatsapp", { url, text: reviewText, title: "Review" }).includes("text="), "WhatsApp must receive editable text");
assert(getShareMessage("review") === reviewText, "review copy must match the approved wording");
assert(getShareMessage("demo") === reviewText, "demo copy must not imply a real customer hand");
assert(getShareMessage("free_tool").includes("free visual poker tools"), "free-tool copy must describe the tool rather than saved results");

console.log("social share URL tests passed");
