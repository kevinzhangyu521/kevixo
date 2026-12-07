import { readFileSync } from "node:fs";
import { calculatePotOdds, validateToolCards } from "../lib/poker-tools";

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const potOdds = calculatePotOdds(75, 25, 40);
assert(potOdds.requiredEquity === 25, "required equity must be call / final pot");
assert(potOdds.assumedEquity === 40 && potOdds.edge === 15, "optional equity comparison must be arithmetic only");
assert(calculatePotOdds(0, 0).requiredEquity === 0, "zero call must not produce NaN");

assert(validateToolCards(["As", "Qh", "Td"]).valid, "legal distinct cards must pass");
assert(!validateToolCards(["As", "AS"]).valid, "duplicate cards must fail case-insensitively");
assert(!validateToolCards(["1s"]).valid, "invalid cards must fail");

const routes = [
  "tools",
  "poker-equity-calculator",
  "poker-pot-odds-calculator",
  "poker-range-calculator",
  "poker-hand-replayer",
  "poker-outs-calculator",
];

for (const route of routes) {
  const source = readFileSync(new URL(`../app/${route}/page.tsx`, import.meta.url), "utf8");
  assert(source.includes("canonical"), `${route} must declare a canonical URL`);
  assert(source.includes("openGraph"), `${route} must declare Open Graph metadata`);
}

const sitemap = readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
for (const route of routes) assert(sitemap.includes(`"${route}"`), `sitemap must include /${route}`);

const analytics = readFileSync(new URL("../lib/analytics.ts", import.meta.url), "utf8");
assert(analytics.includes("free_tool_calculated"), "analytics must track completed free-tool calculations");
assert(analytics.includes("free_tool_review_clicked"), "analytics must track full-review CTA clicks");
assert(!analytics.includes("hand_history:"), "analytics must not send raw hand history");

const toolUi = readFileSync(new URL("../components/free-poker-tools.tsx", import.meta.url), "utf8");
assert(toolUi.includes("<ToolShareButton") && toolUi.includes("<ShareDialog"), "all free tools must reuse the shared dialog");
for (const route of routes.slice(1)) assert(toolUi.includes(`/${route}`), `${route} must share only its canonical public route`);
assert(toolUi.includes("Share this tool"), "tool share entry must be explicit");
assert(!toolUi.includes("window.location.href") && !toolUi.includes("handHistory:"), "tool sharing must not serialize private calculations or hand text");

console.log("free poker tools tests passed");
