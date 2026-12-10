# Phase 5: safe Coach recovery

Draft only. Do not merge, deploy, run migrations against production, open Live Checkout,
use a real payment card, or call OpenAI without separate authorization. Save Hand and
Phase 4A are out of scope. Coach stays USD $9.99/month.

## What the branch changes

- Live AI, verified Coach benefit readiness, and new-sale permission remain separate,
  default-closed controls. Built-in reports and Local Analysis remain free. Billing
  management and Paddle events do not depend on the sale or AI flags.
- One private database reservation per account. After claiming it, the server creates
  exactly one Paddle transaction and the browser opens **that transaction ID**, not an
  item-based checkout. Other sessions either reopen the same draft/ready transaction or
  wait for confirmation. Paid, completed-but-unsynced, billed, and unknown outcomes
  never authorize a replacement. Cancellation must be confirmed by Paddle; a paid
  attempt can be released only after the matching subscription is synced as terminal.
- The reservation has no time-based expiry. After an ambiguous provider response,
  check the signed transaction event (including `transaction.created`) or reconcile
  the recorded attempt against Paddle before any operator intervention. A verified
  matching event attaches the missing transaction ID; it never replaces a different
  ID. Never release a reservation solely because the overlay closed or a timeout elapsed.
- The Webhook receipt and financial writes now commit together. An aborted write
  leaves no receipt, so a provider retry can apply the event. Subscription, payment,
  and adjustment timestamps are independent; early payment/refund metadata is staged
  until the subscription exists. Only verified subscription status grants Coach.
  Purchase analytics stays outside the financial transaction. Monitor failed deliveries
  and pending effects; reconcile any suspected **pre-migration** orphaned receipts
  from authoritative Paddle snapshots instead of deleting production receipts.
- Database files 019/020 are reviewed and applied only in a disposable environment
  now. A later authorized rollout needs migrations first, then app, with all gates
  still off. Existing direct/legacy checkout attempts are not retroactively reserved:
  reconcile those and all live purchase entry points before selling again.

## Isolated payment acceptance: zero real charges

1. Use an existing [Paddle Sandbox](https://developer.paddle.com/sdks/sandbox/) and an
   isolated disposable database with synthetic users. On that database only, apply
   requisite baseline schema, then 019/020. Compare project IDs and credentials;
   do not copy live keys, account rows, or the production Webhook destination.
2. Use a **separate test-only server/checkout harness**, with Sandbox API origin, test
   client token, a sandbox USD $9.99 recurring catalog price, and server-generated
   synthetic account binding. The checked-in app keeps live checkout restricted to
   the production environment; its payment adapter is not a Sandbox adapter. Do not
   enable live flags or reuse the Live credential to test. No Sandbox harness has been
   connected to a real merchant Sandbox in this step.
3. Point the [Paddle Webhook simulator](https://developer.paddle.com/webhooks/simulator/)
   and signed Sandbox notifications (including transaction.created, payments,
   adjustments and subscription events) only at that isolated receiver; confirm
   exact price and bindings. Test the held/reopened transaction and all scenarios
   below against both provider history and database state. Keep AI off; use local mocks.
4. In the separate Live dashboard, with authorized read-only access, confirm configured
   monthly price, approved domain, webhook delivery health and aggregate subscription
   status: active with next billing scheduled, active with scheduled cancel/pause,
   past due, paused, and terminal. Exclude Sandbox and do not export customer data,
   resume/stop existing billing, or create any Live transaction.

| Scenario | Isolation acceptance | Policy status |
|---|---|---|
| Two devices/tabs; reload after payment | One provider transaction; no replacement while paid/completed is awaiting subscription confirmation | Technical |
| Overlay closes; payment declined; provider POST/response lost | Same verified draft/ready transaction can reopen; hold on ambiguity; signed event can recover ID after response loss | Technical |
| Crash before receipt/state commit; duplicate delivery | Failed transaction rolls back both; retry applies once; replay does not reapply | Technical |
| Payment or refund arrives before subscription; older event arrives last | Stage payment/adjustment metadata separately; no resurrection of canceled subscription; refund events cannot change entitlement | Technical |
| Cancellation at period end | Active until authoritative canceled event, then Free; verify planned vs effective dates in Paddle | Existing policy; no change |
| Pause then resume | Paused blocks new checkout, no Coach while paused; verified active resume restores Coach | Existing policy; no change |
| Renewal decline then recovery | Past due blocks duplicate purchase; Portal recovery and verified active restore Coach; no new grace period | Existing policy; grace period requires decision |
| Full or partial refund, pending/approved/rejected | Verify independent transaction/adjustment records; no policy change from a refund alone | Decide explicitly if and when full or partial refund should change access; separately decide existing renewal treatment |

## AI cost and restart gate (proposal, no API calls)

The previously deployed implementation defaulted to GPT-4.1 mini. Per [published rates](https://developers.openai.com/api/docs/models/gpt-4.1-mini),
uncached input/output are $0.40/$1.60 per million tokens. OpenAI lists [shutdown on
2027-01-14](https://developers.openai.com/api/docs/deprecations#upcoming-shutdowns).
Prefer validating `gpt-6-luna` in Standard Responses before launch; [published
rates](https://developers.openai.com/api/docs/models/gpt-6-luna) are $0.10/$0.50
per million input/output. Use text only, no provider tools, no paid fast tier,
and reasoning off initially, subject to schema and accuracy validation.

| Example usage, incl. prompts/schema | GPT-6 Luna | GPT-4.1 mini legacy |
|---|---:|---:|
| Review: 4,000 input + up to 1,500 output | $0.00115 | $0.00400 |
| Follow-up: 2,000 input + up to 500 output | $0.00045 | $0.00160 |

A 20-review/20-follow-up Luna canary costs at most $0.032 at those measured
ceilings, without cache savings, premiums, retry, or tools. Measure true usage
before declaring margins; estimates are not observed charges. Reject or compact
oversized follow-up context using server-owned or signed context instead of trusting
unbounded browser report data. Confirm quality on redacted representative hands.

On this Draft branch, the governor is implemented but disabled. It only accepts
explicit `gpt-6-luna` Standard configuration and assigns each review or follow-up
to a verified account or a signed guest identity. Both paths reserve worst-case
microdollars in PostgreSQL before **one** upstream call. A 20-second timeout,
unknown usage, network failure or malformed response is not retried and retains
the reserve. A measured charge greater than reserved records the measurement and
flips the database stop. Concurrent admission: one per identity, four globally,
with an additional abuse throttle. Measured usage settles reservations; budget
windows are UTC and based on reservation admission. Independent from product quotas.

Input is bounded by the entire serialized UTF-8 request, including prompt/schema:
16,384 bytes review and 12,288 bytes follow-up, plus a 2,048-byte reserve margin,
with provider caps of 1,500 and 500 output tokens. Conservative maximum admission
reserve is **$0.003054/review or $0.002042/follow-up**, at the higher input
cache-write rate with no cache savings assumed. These are not observed bills;
the smaller dollar amounts above are example usage. A 20+20 canary has a maximum
admission reserve of about $0.102 before measured settlement. Offline fixtures
do not validate tokenizer behavior or real provider quality/access.

Pilot budget proposal: $1 UTC/day and $10 UTC/month, or lower, subject to
formal approval. Requires explicit env values in microdollars, both AI gates,
existing product quota, all storage RPCs deployed and an owner-enabled singleton.
By default both the emergency env setting and database stop stay closed.
A separate OpenAI project/hard limit where supported is an extra defense; do not
treat an alert as a cap. Set operational alerts at 50/80/95% before enabling.
If emergency stopping after rollout, close AI and new Checkout independently,
keep free analysis, Webhook and Portal available, and reconcile already-open
transactions. Production API access and canary quality still require approval.

**Required approvals:** model/canary and hard budgets; actual Sandbox access and
isolated setup where required; decisions for refund entitlement, grace periods and
existing renewals; later production migration, merge/deploy, and separate authorization
to enable real AI and eventually open new purchases after acceptance.


## Current verification handoff

- See [production gates](./phase5-production-gates.md) for the preflight, migration order,
  compatibility, rollback, and policy decisions. No production migrations were executed.
- Run the read-only sandbox price preflight only after obtaining access to the **sandbox**
  merchant and local disposable database. Set `PADDLE_SANDBOX_API_KEY`,
  `PADDLE_SANDBOX_CLIENT_TOKEN`, `PADDLE_SANDBOX_PRICE_ID`, and
  `PADDLE_SANDBOX_LOCAL_DB_ORIGIN` in the local environment via a secure channel, then run
  `node --import tsx scripts/paddle-sandbox-preflight.ts`. It rejects Live credentials
  and a non-loopback database target, uses a fixed Sandbox origin, and checks price,
  currency and monthly cycle. It does not connect to the database or make a payment.
- Sandbox account access is separate from Live; do not share secrets in chat. The actual
  provider-to-app flow still requires a Sandbox receiver wired to isolated persistence
  and a Sandbox-only checkout adapter. A passed preflight or an offline fixture is not
  a passed Sandbox purchase.
