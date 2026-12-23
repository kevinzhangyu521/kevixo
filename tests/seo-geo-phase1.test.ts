import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { seoLandingPages } from "../lib/seo-landing-pages";
import { blogArticles } from "../lib/blog";
import { calculateBrowserRangeEquity } from "../lib/poker-lab/browser-equity-engine";
import { calculateRiverExplorer } from "../lib/poker-lab/math-analysis";
import { getRangeSummary } from "../lib/poker-lab/range";
import { calculatePotOdds } from "../lib/poker-tools";

const read = (path: string) => readFileSync(path, "utf8");
const paused = /AI coaching is (?:currently )?paused/i;
for (const [path, expected] of [
  ["app/poker-hand-analyzer/page.tsx", "Free Poker Hand Analyzer"],
  ["app/ai-poker-coach/page.tsx", "AI Poker Coach (Paused)"],
  ["app/about/page.tsx", "Free Poker Study Tools"],
  ["app/review/layout.tsx", "Free Poker Hand Analyzer"],
  ["app/pricing/layout.tsx", "AI Coaching Paused"],
  ["app/blog/page.tsx", "Poker Study Guides"],
]) {
  const source = read(path);
  assert(source.includes(expected), `${path}: accurate title`);
  assert(paused.test(source), `${path}: clear paused live AI status`);
}
for (const page of seoLandingPages) {
  assert(paused.test(page.metaDescription), `${page.slug}: metadata identifies pause`);
  assert(paused.test(page.heroDescription), `${page.slug}: body identifies pause`);
  assert(page.faqs.some(f => /available now/i.test(f.question) && paused.test(f.answer)), `${page.slug}: truthful visible FAQ`);
}
for (const slug of ["ai-poker-coach", "poker-analyzer"]) {
  const article = blogArticles.find(a => a.slug === slug)!;
  assert(paused.test(article.description), `${slug}: metadata is honest about current status`);
  assert(article.paragraphs.some(p => paused.test(p)), `${slug}: status in crawlable text`);
}
const toolRoutes = ["poker-equity-calculator", "poker-hand-replayer", "poker-pot-odds-calculator", "poker-range-calculator", "poker-outs-calculator"];
for (const route of toolRoutes) {
  const source = read(`app/${route}/page.tsx`);
  assert(source.includes("relatedTools="), `${route}: useful related links`);
  assert(source.includes("Is this tool free?"), `${route}: visible free FAQ matches structured data`);
  assert(source.includes("No account or AI credit is required"), `${route}: no fake free allowance`);
}
const shell = read("components/tool-page-shell.tsx");
assert(shell.includes("relatedTools.map"), "related links must render visibly");
assert(shell.includes('price: "0"'), "schema free offer must be retained");
assert(shell.includes('isAccessibleForFree: true'), "schema free access should be explicit");
const equity = calculateBrowserRangeEquity({hero:["As","Ah"], board:["2c","4d","7h","9s","Jc"], opponentCombos:[["Ks","Kh"]],method:"exact",trials:1,seed:1});
assert.equal(equity.equity, 1);
assert.equal(equity.samples, 1);
assert.equal(calculatePotOdds(75,25).requiredEquity,25);
const range = getRangeSummary(["AA"], ["As"]);
assert.equal(range.selectedCombos,6);
assert.equal(range.effectiveCombos,3);
const explorer = calculateRiverExplorer({hero:["Qs","Js"],board:["Ts","8s","2d","4c"],mode:"range",selectedClasses:["AA"]});
const river = explorer.outcomes.find(o => o.card === "9h")!;
assert.equal(river.category,"Straight");
assert.equal(river.result.equity,1);
console.log("SEO + GEO Phase 1 copy, linking, FAQ and calculation assertions passed.");
