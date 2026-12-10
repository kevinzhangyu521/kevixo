import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PokerReplayLab } from "../components/poker-replay-lab";
import { ReviewShareCard } from "../components/review-share-card";
import { demoHands } from "../lib/demo-hands";
import { createDemoReport } from "../lib/demo-reports";
import { createShareCardSvg, toShareReview } from "../lib/share-review";
import { readFileSync } from "node:fs";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const markup = renderToStaticMarkup(<PokerReplayLab handHistory={demoHands[0].hand} />);
for (const label of ["Visual Replay Lab", "Play", "Previous Action", "Next Action", "Restart", "Action Timeline", "Pot Development", "Mathematical Facts", "Copy Full Review"]) {
  assert(markup.includes(label), `replay UI must expose ${label}`);
}
assert(!markup.includes("Discuss with ChatGPT"), "review export must not promote another AI tool");
assert(markup.includes("Hero"), "table must render Hero");
assert(markup.includes('translate="no"'), "poker terminology and cards must opt out of browser translation");
assert(markup.includes("River"), "street controls must render");
assert(markup.includes("Pot odds"), "math facts must render");
assert(markup.includes("Practice This Hand"), "a supported free replay exposes the decision drill");
const homeMarkup = renderToStaticMarkup(<PokerReplayLab handHistory={demoHands[0].hand} source="demo" homeDemo />);
assert(!homeMarkup.includes("Practice This Hand"), "the homepage must not expose or expand the drill");
assert(!markup.includes("Check estimate"), "practice is not open by default");
const replaySource = readFileSync(new URL("../components/poker-replay-lab.tsx", import.meta.url), "utf8");
assert(replaySource.includes('aria-label="Manual review copy"'), "clipboard failure must expose a manual-copy field");
assert(replaySource.includes("Clipboard access failed. Select and copy the review below manually."), "clipboard failure must not claim success");

const report = createDemoReport(demoHands[0].id);
assert(report, "demo report fixture must exist");
const sampleShare = renderToStaticMarkup(<ReviewShareCard report={report} handHistory={demoHands[0].hand} showActions={false} isSample />);
assert(sampleShare.includes("Kevixo Sample Analysis"), "fixed demo must be labeled as a sample");
assert(!sampleShare.includes("Confidence"), "uncalibrated confidence must not be displayed");
assert(!sampleShare.includes("Public share URL"), "actionless public card must not reserve an empty action column");
const sampleSvg = createShareCardSvg(toShareReview(report), { isSample: true, handHistory: demoHands[0].hand });
assert(sampleSvg.includes("Kevixo Sample Analysis"), "downloaded demo card must disclose sample status");
assert(sampleSvg.includes("clipPath"), "pot development chart must be clipped to its plot area");
assert(sampleSvg.includes("REPLAY FOCUS"), "downloaded card must distinguish the replay selection");
assert(sampleSvg.includes("COACHING FOCUS"), "downloaded card must distinguish the coaching finding");
assert(!sampleSvg.includes("CONFIDENCE"), "downloaded card must not present confidence as probability");
for (const expected of ["River Bluff Catch", "A\u2660", "Q\u2660", "$47.25", "$16.00", "33.86%", "KEY LESSON", "kevixo.com"]) {
  assert(sampleSvg.includes(expected), `downloaded demo card must include ${expected}`);
}
assert(!sampleSvg.includes("BIGGEST MISTAKE"), "visual demo image must replace the overflowing text-heavy layout");
for (const demo of demoHands) {
  const demoReport = createDemoReport(demo.id);
  assert(demoReport, `report must exist for ${demo.id}`);
  const svg = createShareCardSvg(toShareReview(demoReport), { isSample: true, handHistory: demo.hand });
  assert(svg.includes("POT DEVELOPMENT"), `${demo.id} image must include the deterministic pot chart`);
  assert(svg.includes("PEAK POT") && svg.includes("AFTER PAYOUT"), `${demo.id} image must distinguish pre-payout pot from the remaining pot`);
  assert(svg.includes("KEY LESSON"), `${demo.id} image must include a wrapped lesson`);
  assert(!svg.includes("..."), `${demo.id} image must not silently truncate lesson text`);
  const textY = [...svg.matchAll(/<text[^>]+y="([\d.]+)"/g)].map((match) => Number(match[1]));
  assert(textY.every((value) => value >= 20 && value <= 606), `${demo.id} image text must stay inside the 630px canvas safety area`);
  const chartPoints = [...svg.matchAll(/(?:polyline points="|circle cx=")([^\"]+)/g)].map((match) => match[1]);
  assert(chartPoints.length > 0, `${demo.id} image must render chart geometry`);
}
const ogSource = readFileSync(new URL("../app/share/[reviewId]/opengraph-image.tsx", import.meta.url), "utf8");
assert(!ogSource.includes('label="Confidence"'), "public social image must not present uncalibrated confidence");
assert(ogSource.includes('review.isSample'), "public social image must distinguish allowlisted demo samples");
const publicShareSource = readFileSync(new URL("../app/share/[reviewId]/page.tsx", import.meta.url), "utf8");
assert(publicShareSource.includes('review.isSample'), "public share page must distinguish allowlisted demo samples");
assert(publicShareSource.includes("Kevixo Sample Analysis"), "public share page must use the sample label");
assert(publicShareSource.includes('href="/review"') && publicShareSource.includes('href="/tools"'), "public share page must offer both review and free-tool conversion paths");
const shareCardSource = readFileSync(new URL("../components/review-share-card.tsx", import.meta.url), "utf8");
assert(shareCardSource.includes("<ShareDialog"), "review Share must open the shared Kevixo dialog");
assert(!shareCardSource.includes("await navigator.share({"), "review Share button must no longer invoke the OS sheet directly");
assert(shareCardSource.includes("createShareCardSvg"), "review dialog must reuse the existing share-image generator");
console.log("poker replay UI tests passed");
