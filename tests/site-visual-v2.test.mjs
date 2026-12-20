import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
const source=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const css=source("app/studio-theme.css");
assert(css.includes(".kv-studio {"));
assert(!css.includes("\n:root"));
assert(source("components/studio-theme-boundary.tsx").includes('path==="/" ? children'));
assert(source("app/page.tsx").includes('member={<main className="kv-studio'));
const art=source("app/blog/article-cover.tsx");
assert(art.includes('${raster}-cover-${size}.webp'));
for(const slug of ["poker-hand-history-guide","top-pair-facing-turn-raise"]) for(const size of [480,800,1440])
 assert(existsSync(new URL(`../public/blog/${slug}-cover-${size}.webp`,import.meta.url)));
assert(source("app/review/page.tsx").includes("AI plan reference · currently paused"));
assert(source("app/layout.tsx").includes('process.env.VERCEL_ENV !== "preview"'), "Vercel previews must not initialize production trackers");
console.log("Visual scope: archived home boundary, member theme and article assets verified.");
