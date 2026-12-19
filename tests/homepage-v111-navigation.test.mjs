import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../components/unauthenticated-homepage.tsx");
const header = read("../components/homepage-audience.tsx");
const sample = read("../components/poker-replay-lab.tsx");

assert.match(homepage, /"What-If Lab"[^\n]*HOME_LAB_TARGETS\["what-if"\]/, "The What-If card must target its own mode, not the Replay anchor");
assert.match(homepage, /"Test alternatives",HOME_LAB_TARGETS\["what-if"\]/);
assert.match(homepage, /"Visual Replay Lab"[^\n]*HOME_LAB_TARGETS.replay/);
assert.match(homepage, /"Replay each street",HOME_LAB_TARGETS.replay/);
assert.match(homepage, /"Equity Lab"[^\n]*"\/poker-equity-calculator"/, "Existing standalone Equity tool destination is preserved");
assert.match(header, /"What-If Lab \(sample\)",HOME_LAB_TARGETS\["what-if"\]/);
assert.match(homepage, /<PokerReplayLab [^>]*linkedHomeModes/);
assert.match(sample, /homeDemo && linkedHomeModes/);
assert.match(homepage, /<AnalyticsLink [^>]*href="\/review"[^>]*event="analyze_button_clicked"/);
console.log("v1.1.1 homepage entry-point contracts passed");
