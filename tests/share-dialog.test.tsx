import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { ShareDialog } from "../components/share-dialog";

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }

const html = renderToStaticMarkup(<ShareDialog
  open
  onClose={() => undefined}
  sourceType="demo"
  publicUrl="https://www.kevixo.com/share/demo-river-bluff-catch-sample-v1"
  title="Kevixo poker review"
  previewSvg="<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='630'></svg>"
  onDownloadImage={async () => undefined}
  onCreateImageFile={async () => new File([], "review.png", { type: "image/png" })}
  nativeShareAvailable
/>);

assert(html.includes('role="dialog"') && html.includes('aria-modal="true"'), "share UI must expose modal dialog semantics");
assert(html.includes('data-clarity-mask="true"'), "share dialog must mask public tokens and review content from Clarity recordings");
assert(html.includes("Share your poker review"), "review dialog must use the approved title");
assert(html.includes("Anyone with the link can view the shared summary."), "review dialog must explain public-link visibility");
for (const label of ["Copy Link", "X", "Reddit", "LinkedIn", "Facebook", "Telegram", "WhatsApp", "Download Image", "More sharing options"]) {
  assert(html.includes(label), `dialog must include ${label}`);
}
assert(html.includes("Preview of the public review summary"), "dialog must preview the existing share card");
assert(!html.includes("Discuss with ChatGPT"), "deprecated external AI sharing must remain absent");
assert(!html.includes("Include What-If") && !html.includes("Opponent Range"), "private mathematical scenario data must not enter the share dialog");
assert(!html.includes('href="https://x.com/intent/tweet'), "platform targets containing public tokens must not be rendered as outbound links collected by GA4 enhanced measurement");

const toolHtml = renderToStaticMarkup(<ShareDialog open onClose={() => undefined} sourceType="free_tool" toolName="poker_equity_calculator" publicUrl="https://www.kevixo.com/poker-equity-calculator" title="Poker Equity Calculator" />);
assert(toolHtml.includes("Share this tool"), "free tools must use a tool-specific dialog heading");
assert(toolHtml.includes("This link opens the calculator; it does not save or restore your current inputs or results."), "tool dialog must disclose that calculations are not encoded in the URL");
assert(!toolHtml.includes("Download Image"), "tool sharing must not invent a second image exporter");
const failedPreview = renderToStaticMarkup(<ShareDialog open onClose={() => undefined} sourceType="demo" publicUrl="https://www.kevixo.com/share/demo" title="Demo" previewState="error" onRetryPreview={() => undefined} />);
assert(failedPreview.includes("Preview unavailable") && failedPreview.includes("Retry preview"), "failed review previews must offer an honest retry state");
const privateReview = renderToStaticMarkup(<ShareDialog open onClose={() => undefined} sourceType="review" title="Private review" authorizationState="private" onCreatePublicLink={async () => undefined} onDownloadImage={async () => undefined} />);
assert(privateReview.includes("This review is private") && privateReview.includes("Only you can access this review."), "private reviews must not claim a public link exists");
assert(privateReview.includes("Create public link"), "private reviews must require explicit authorization");
for (const label of ["Copy Link", "X", "Reddit", "LinkedIn", "Facebook", "Telegram", "WhatsApp", "More sharing options"]) assert(!privateReview.includes(label), `private review must hide ${label}`);
assert(privateReview.includes("Download Image"), "private image download must remain local and available");
const source = readFileSync(new URL("../components/share-dialog.tsx", import.meta.url), "utf8");
assert(source.includes("createPortal") && source.includes("document.body"), "dialog must escape transformed cards and mount at the viewport root");
assert(!source.includes('className="max-w-full truncate"'), "mobile share labels must wrap instead of being visually truncated");
assert(!source.includes("break-words leading-3"), "mobile share labels must wrap at spaces rather than splitting words");

console.log("share dialog markup tests passed");
