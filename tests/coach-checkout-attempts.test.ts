import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCoachCheckoutTransaction, type CheckoutAttempt, type CheckoutDependencies } from "../lib/coach-checkout-attempt";

function fixture() {
  let row: CheckoutAttempt | null = null;
  let creates = 0;
  let status = "ready";
  let failCreate = false;
  let terminal = false;
  let recovered: string | null = null;
  let serial = 0;
  const deps: CheckoutDependencies = {
    async claim() {
      if (row) return { attempt: { ...row }, created: false };
      row = { attemptId: "attempt-" + ++serial, transactionId: null };
      return { attempt: { ...row }, created: true };
    },
    async createTransaction() {
      creates++;
      if (failCreate) throw new Error("network response lost");
      return { id: "txn_" + creates, status, subscriptionId: "sub_fixture" };
    },
    async persistTransaction(attempt, id) {
      assert.equal(row?.attemptId, attempt.attemptId);
      assert.ok(!row?.transactionId || row.transactionId === id);
      row = { ...attempt, transactionId: id };
    },
    async recoverTransaction() { return recovered; },
    async getTransaction(id) { return { id, status, subscriptionId: "sub_fixture" }; },
    async hasSyncedTerminalSubscription() { return terminal; },
    async releaseRejectedCreate(attempt) {
      if (row?.attemptId === attempt.attemptId && row.transactionId === null) row = null;
    },
    async release(attempt) {
      if (row?.attemptId === attempt.attemptId && row?.transactionId === attempt.transactionId) row = null;
    },
  };
  return { deps, creates: () => creates, status: (value: string) => status = value,
    failCreate: () => failCreate = true, terminal: () => terminal = true, recover: (id: string) => recovered = id };
}

test("parallel browser requests create just one Paddle transaction and reopening reuses it", async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({ length: 20 }, () => resolveCoachCheckoutTransaction(f.deps)));
  assert.equal(f.creates(), 1);
  assert.ok(results.some((r) => r.kind === "open" && r.id === "txn_1"));
  assert.ok(results.every((r) => r.kind === "wait" || (r.kind === "open" && r.id === "txn_1")));
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "open", id: "txn_1" });
});

test("paid/completed transaction cannot open a second checkout while subscription is unsynced", async () => {
  const f = fixture();
  await resolveCoachCheckoutTransaction(f.deps);
  for (const state of ["paid", "completed", "past_due", "billed", "unexpected"]) {
    f.status(state);
    assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "wait" });
  }
  assert.equal(f.creates(), 1);
  f.status("completed");
  f.terminal();
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "retry" });
  f.status("draft");
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "open", id: "txn_2" });
});

test("a provider-confirmed canceled transaction allows a new attempt, not a failed or unknown request", async () => {
  const f = fixture();
  await resolveCoachCheckoutTransaction(f.deps);
  f.status("canceled");
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "retry" });
  f.status("ready");
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "open", id: "txn_2" });
  const lost = fixture();
  lost.failCreate();
  await assert.rejects(resolveCoachCheckoutTransaction(lost.deps), /response lost/);
  assert.deepEqual(await resolveCoachCheckoutTransaction(lost.deps), { kind: "wait" });
  assert.equal(lost.creates(), 1);
});


test("a positive provider recovery without Webhook persists and reuses the original transaction", async () => {
  const lost = fixture();
  lost.failCreate();
  await assert.rejects(resolveCoachCheckoutTransaction(lost.deps), /response lost/);
  lost.recover("txn_1");
  assert.deepEqual(await resolveCoachCheckoutTransaction(lost.deps), { kind: "open", id: "txn_1" });
  lost.status("paid");
  assert.deepEqual(await resolveCoachCheckoutTransaction(lost.deps), { kind: "wait" });
  assert.equal(lost.creates(), 1);
});

test("Paddle read-only lookup requires one exact provider transaction and every page in its bounded scan", async () => {
  const { findTrackedPaddleTransaction } = await import("../lib/paddle-checkout-attempt");
  const { createCheckoutBinding } = await import("../lib/paddle-billing");
  const original = {
    attempt: { attemptId: "attempt-1", transactionId: null, createdAt: "2026-01-01T00:00:00Z" },
    apiKey: "offline-demo-key", userId: "user-1", priceId: "price-1",
  };
  const txn = "txn_" + "a".repeat(26);
  const otherTxn = "txn_" + "b".repeat(26);
  const cursor = "txn_" + "c".repeat(26);
  const valid = {
    id: txn, origin: "api", collection_mode: "automatic",
    custom_data: { kevixo_checkout_attempt_id: "attempt-1", kevixo_user_id: "user-1",
      kevixo_checkout_binding: createCheckoutBinding("user-1", original.apiKey) },
    items: [{ price: { id: "price-1" }, quantity: 1 }],
  };
  const listed = (data: unknown[], has_more = false, next = "") =>
    Response.json({ data, meta: { pagination: { has_more, next } } });
  const clock = Date.parse("2026-01-01T00:01:00Z");
  const run = (responses: Response[]) => {
    const seen: URL[] = [];
    const recovery = findTrackedPaddleTransaction(original, async (input, options) => {
      assert.equal(options?.method ?? "GET", "GET");
      assert.equal(options?.redirect, "error");
      const requestUrl = new URL(String(input));
      assert.equal(requestUrl.origin, "https://api.paddle.com");
      assert.equal(requestUrl.pathname, "/transactions");
      assert.equal(requestUrl.searchParams.get("origin"), "api");
      assert.equal(requestUrl.searchParams.get("created_at[GTE]"), "2025-12-31T23:58:00.000Z");
      seen.push(requestUrl);
      const next = responses.shift();
      if (!next) throw new Error("Unexpected page");
      return next;
    }, clock);
    return { recovery, seen };
  };
  const next = "https://api.paddle.com/transactions?after=" + cursor;
  const paginated = run([listed([], true, next), listed([valid])]);
  assert.equal(await paginated.recovery, txn);
  assert.equal(paginated.seen.length, 2);
  assert.equal(paginated.seen[1].searchParams.get("after"), cursor);

  for (const responses of [
    [listed([])],
    [listed([{ ...valid, origin: "subscription_recurring" }])],
    [listed([{ ...valid, items: [{ price: { id: "wrong-price" }, quantity: 1 }] }])],
    [listed([{ ...valid, items: [{ price: { id: "price-1" }, quantity: 2 }] }])],
    [listed([{ ...valid, custom_data: { ...valid.custom_data, kevixo_user_id: "other-user" } }])],
    [listed([{ ...valid, custom_data: { ...valid.custom_data, kevixo_checkout_binding: "bad" } }])],
    [listed([valid, { ...valid, id: otherTxn }])],
    [listed([valid], true, "https://example.test/transactions?after=" + cursor)],
    [listed([valid], true, next), new Response("transient", { status: 503 })],
  ]) assert.equal(await run(responses).recovery, null);

  let queried = false;
  const tooEarly = await findTrackedPaddleTransaction(original, async () => {
    queried = true;
    throw new Error("Recovery must allow the creator time to finish");
  }, Date.parse(original.attempt.createdAt) + 1000);
  assert.equal(tooEarly, null);
  assert.equal(queried, false);
});

test("provider-confirmed pre-create validation rejection releases only the unlinked reservation", async () => {
  const { PaddleCheckoutRejectedBeforeCreate } = await import("../lib/coach-checkout-attempt");
  const f = fixture();
  let rejected = false;
  const original = f.deps.createTransaction;
  f.deps.createTransaction = async (attempt) => {
    if (!rejected) {
      rejected = true;
      throw new PaddleCheckoutRejectedBeforeCreate("fixture");
    }
    return original(attempt);
  };
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "retry" });
  assert.deepEqual(await resolveCoachCheckoutTransaction(f.deps), { kind: "open", id: "txn_1" });
});

test("only a definitive Paddle invalid_field response classifies as a known no-create result", async () => {
  const { isDefinitivePaddleCreateRejection } = await import("../lib/paddle-checkout-attempt");
  const raw = { error: { type: "request_error", code: "invalid_field", errors: [{ field: "items" }] },
    meta: { request_id: "9346b365-4cad-43a6-b7c1-48ff6a1c7836" } };
  assert.equal(isDefinitivePaddleCreateRejection(400, raw), true);
  for (const status of [409, 429, 500, 502, 503, 504]) {
    assert.equal(isDefinitivePaddleCreateRejection(status, raw), false);
  }
  assert.equal(isDefinitivePaddleCreateRejection(400, { ...raw, data: null }), false);
  assert.equal(isDefinitivePaddleCreateRejection(400, { ...raw, meta: {} }), false);
  assert.equal(isDefinitivePaddleCreateRejection(400, { error: { type: "request_error", code: "bad_request" }, meta: raw.meta }), false);
});
