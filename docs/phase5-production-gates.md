# Phase 5 production gates (review only)

Do not perform any rollout step against production until individually authorized.
Live Checkout, AI, database migrations, prices, Save Hand, and billing changes are
outside this verification turn.

## Checks before the production change window

- Match the approved Draft PR tree, Vercel preview SHA and the exact SQL hashes.
  Confirm the production project ID independently. Use an operator with scoped
  database access; never reuse the project or its keys for Sandbox.
- Rehearse on a disposable database with synthetic users and baselined schema.
  Confirm migration history and actual catalog: existing 009/016 columns and
  partial unique index for non-null Paddle subscription IDs; unique Webhook
  event ID; valid subscription owner/foreign keys; and service-role access to
  the existing subscription and receipt tables. Check that the independent
  Phase 4A migration is not in the batch. Snapshot production through the
  existing approved process and verify a recovery point without exporting
  customer records in chat or work artifacts.
- Check for a long-running transaction or table lock. Set a short lock timeout
  and bounded statement timeout per migration; stop on error. Check database
  backup health, app error rate, Paddle undelivered/failed notifications, and
  any orphaned old receipts against authoritative provider data. Count all
  open legacy checkout attempts: 019 does not track an already-open overlay.
- Keep **both** server and public new-sale switches off, clear any obsolete
  legacy allowlist at the separately authorized configuration step, and keep
  AI and all offered-benefit readiness controls off. An app flag is not
  provider-side cancellation of a previously opened transaction.

## Execution sequence, only after formal approval

1. On the authorized database apply **019 first** in one transaction. Verify
   one private reservation per account, distinct attempt/transaction IDs,
   RLS and that anon/authenticated cannot read or write it. No backfill.
2. Apply **020 second** in one transaction. Verify additive receipt and
   subscription fields, the pending-effect index, and RPC signature. Confirm
   the function is executable only by service role and grants/privileges of
   the underlying tables work. 020 references 019, so never reverse the order.
3. If this release includes a further approved AI budget migration, apply it
   after the billing pair. Verify its emergency stop is engaged and no
   project/model/provider call is enabled. Do not enable AI or apply an
   unrelated migration to satisfy a status check.
4. Only after migrations and protected preview/isolated verification, deploy
   the authorized app commit with paid controls still closed. Verify 401 for
   guests at Checkout, no live purchases for signed-in users, browser Local
   Analysis/Replay and demo unchanged, and portal/Webhook route healthy. Do
   not inject a synthetic event into Live. Monitor natural provider retry
   logs or validate against the isolated endpoint.
5. Reconcile known provider records and prior receipt anomalies from authorized
   read-only Paddle evidence. Obtain separate approvals for restarting AI,
   readiness attestation and subsequently opening Checkout. Do not turn every
   gate on at once.

## Compatibility and rollback

- 019 creates an independent reservation table; 020 adds nullable columns and
  a separate RPC. The old app ignores the additions. The new app cannot
  process billing Webhooks without the 020 RPC; missing schema must not be
  treated as a successful receipt. Do not deploy code first.
- If an additive SQL step fails, roll back that SQL transaction, leave all
  flags closed, and do not deploy. If the app fails after migrations, disable
  server sale/AI first; roll back the app to the confirmed prior deployment
  with the original production safety switches closed and legacy allowlist
  empty. Keep the additive SQL in place: dropping reservation/receipt state
  can reopen a charge or erase evidence. Never reset or delete outstanding
  reservations automatically. Preserve Paddle portal and provider delivery.
- Inspect any transactions created before rollback, resume via the original
  provider transaction or escalate to Paddle; reconcile failed deliveries
  against verified Paddle subscription/transaction records before retry.
  Investigate stuck records without granting rights from a refund/transaction.
  Old receipts may already have been recorded without effects; the new RPC
  does not retroactively repair them. Keep site/portal verification and incident
  record before considering a second rollout.

## Product decisions still requiring authorization

- **Full refund:** recommended, if the customer requested to leave, handle
  cancellation as an explicit authorized action so the authoritative Paddle
  subscription status controls access. Do not infer cancellation from a full
  refund webhook alone, or remove rights while approval is pending. Respect
  the agreed refund terms and applicable law.
- **Partial refund:** recommended as a financial adjustment only, keeping the
  subscription/access unchanged unless an independently authorized change
  applies. Do not automate either refund policy in this PR.
- **Failed renewal:** recommended initially keep the existing no-extra-grace
  behavior, route a past-due account to Paddle to update payment, and restore
  membership on verified active status. If introducing a grace period later,
  choose a fixed duration and test no double entitlement/double charge.
- **AI:** approve individually the candidate model, redacted test dataset and
  real canary, budget, provider access, and emergency stop/alert owner. Daily
  $1 and monthly $10 are a proposal, not production values. Canary quality
  gates: strict report schema on every returned success, no fabricated cards
  or actions, correct street/action reconstruction and pot-odds numbers on
  the reviewed hand, follow-up stays grounded in the same hand, failure holds
  or correctly settles the guest/free quota, and measured p95 latency within
  an approved 20-second request ceiling. Allow missing-data refusal rather
  than guessing. No test model call or price change is authorized here.

## GO / NO-GO checkpoint

| Gate | Proceed only when |
|---|---|
| Source & preview | Exact candidate SHA is in Draft PR #7; new checks and protected Preview pass. |
| Checkout & retry | Real Sandbox using no Live keys passes the lifecycle matrix, including duplicate tabs and lost response with Webhook absent. Directly rejected requests recover; an ambiguous absence stays held unless reconciled. |
| DB & webhook | Disposable SQL checks pass; authorized production preflight is done; 019 then 020 (then the separately approved 022), with rollback posture confirmed. |
| AI | Actual project can access the documented model; approved, redacted quality canary passes; hard stop and shared spend ledger verified; no charges before budget approval. |
| Billing policy | Owner approves refund effects, renewal grace and budget; release and reopening real checkout separately authorized. |

Any unresolved row is **NO-GO for the paid launch**, not a reason to enable flags as a test.
