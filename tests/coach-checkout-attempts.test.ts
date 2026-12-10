import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveCoachCheckoutTransaction, type CheckoutAttempt, type CheckoutDependencies } from "../lib/coach-checkout-attempt";

function fixture() {
  let row: CheckoutAttempt | null = null;
  let creates = 0;
  let status = "ready";
  let failCreate = false;
  let terminal = false;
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
    async getTransaction(id) { return { id, status, subscriptionId: "sub_fixture" }; },
    async hasSyncedTerminalSubscription() { return terminal; },
    async release(attempt) {
      if (row?.attemptId === attempt.attemptId && row?.transactionId === attempt.transactionId) row = null;
    },
  };
  return { deps, creates: () => creates, status: (value: string) => status = value,
    failCreate: () => failCreate = true, terminal: () => terminal = true };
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
