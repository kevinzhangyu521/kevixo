import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
assert.match(home, /<PokerReplayLab\b[^>]*\bhomeDemo\b/, "the homepage mounts the real replay with a built-in sample");
assert.match(home, /<AnalyticsLink href="\/review" event="analyze_button_clicked">/, "preserve the primary conversion event");
assert.match(home, /JSON\.stringify\(faqJsonLd\)/, "preserve FAQ structured data");
for (const link of ["/review", "/pricing", "/blog"]) assert.ok(home.includes(`href="${link}"`), `keep the ${link} entry`);
assert.ok(!home.includes("<WhyPlayersChooseSection"), "avoid repeating the hero's promise in a separate mobile block");
assert.match(home, /<section id="example-review"[^>]*>\s*<details/, "keep the linked sample report but collapse the whole module by default");
const lab = readFileSync(new URL("../components/poker-replay-lab.tsx", import.meta.url), "utf8");
assert.match(lab, /<EquityRangeLab\b/);
assert.match(lab, /<WhatIfLab\b/);
console.log("Homepage labs, conversion event, and SEO contracts passed.");
