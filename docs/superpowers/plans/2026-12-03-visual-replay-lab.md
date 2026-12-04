# Visual Replay Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a deterministic NLHE replay, pot ledger, basic math facts, and privacy-safe full-review export to the existing Review result page.

**Architecture:** Parse supported PokerStars histories into a typed canonical model using integer cents, replay every action through one immutable ledger, and render table, controls, timeline, pot development, and math facts from the same snapshots. Unsupported or incomplete histories return a limited-replay result without affecting AI analysis.

**Tech Stack:** Next.js, React, TypeScript, Tailwind, native SVG; no new runtime dependency.

**Spec:** User-provided Phase 1 request in this chat.

## Global Constraints

- Five built-in demos and tested PokerStars NLHE first.
- No AI, quota, payment, database, analytics, environment, or public-share permission changes.
- No equity, solver, GTO frequency, or invented math.
- Test-first; no production calls; no commit or deployment.

## Review Focus

- Raise-to versus additional contribution must remain distinct.
- Future board and opponent hole cards must remain hidden in earlier snapshots.
- Incomplete and unsupported pots must degrade safely.
- Uncalled returns and awards must preserve chip conservation.
- Export must exclude raw hand text and identity data unless explicitly requested.

---

### Task 1: Canonical parser and ledger

**Files:**
- Create: `lib/poker-lab/model.ts`
- Create: `lib/poker-lab/parser.ts`
- Create: `lib/poker-lab/ledger.ts`
- Test: `tests/poker-lab.test.ts`

- [ ] Write failing tests for all five demos, multi-word names, 12+ actions, duplicate cards, raise-to, folds, all-in, returns, pot odds, effective stack, hidden future information, replay determinism, and safe degradation.
- [ ] Run the focused test and confirm feature-missing failure.
- [ ] Implement typed integer-money parsing and immutable ledger snapshots.
- [ ] Run the focused test and confirm pass.

### Task 2: Replay UI and report integration

**Files:**
- Create: `components/poker-replay-lab.tsx`
- Create: `lib/full-review-export.ts`
- Modify: `app/review/page.tsx`
- Modify: `components/review-share-card.tsx`
- Test: `tests/poker-replay-ui.test.tsx`
- Test: `tests/full-review-export.test.ts`

- [ ] Write failing tests for table/controls/timeline/math rendering, Sample Analysis labeling, confidence treatment, saved-email visibility, compact public share layout, and privacy-safe export.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement the replay component, export actions, and minimal report-display fixes.
- [ ] Run focused tests and confirm pass.

### Task 3: Verification and visual QA

**Files:**
- Modify: `package.json` only to include new tests.

- [ ] Run all automated checks.
- [ ] Build locally and inspect `/review` at 1440, 768, and 390 widths using a built-in demo.
- [ ] Capture evidence and report unsupported cases, dependencies, privacy, and git status.
