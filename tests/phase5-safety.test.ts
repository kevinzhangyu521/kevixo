import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { POST } from "../app/api/analyze/route";
import { demoHands } from "../lib/demo-hands";

test("paused AI rejects real analysis and follow-ups without contacting any service; built-in demo still works", async () => {
  Object.assign(process.env, {
    NEXT_PUBLIC_AI_COACHING_ENABLED: "false",
    AI_COACHING_SERVER_ENABLED: "false",
    OPENAI_API_KEY: "offline-placeholder",
    ANALYSIS_QUOTA_ENABLED: "false",
  });
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input) => {
    calls.push(String(input));
    throw new Error("Offline test: outbound request forbidden");
  }) as typeof fetch;
  const req = (handHistory: string, extras = {}) => new Request("http://localhost/api/analyze", {
    method: "POST", body: JSON.stringify({ handHistory, ...extras }),
  });

  try {
    const demo = await POST(req(demoHands[0].hand));
    assert.equal(demo.status, 200);
    assert.equal((await demo.json()).analysisSource, "demo");
    const real = await POST(req(demoHands[0].hand.replace("#300000000001", "#300000099999")));
    assert.equal(real.status, 503);
    assert.equal((await real.json()).code, "analysis_unavailable");
    assert.equal((await POST(req(demoHands[0].hand, { question: "Why?", report: {} }))).status, 503);
    assert.deepEqual(calls, []);
  } finally {
    globalThis.fetch = original;
  }
});

test("Live Checkout route never has a test allowlist", () => {
  const route = readFileSync("app/api/billing/checkout/route.ts", "utf8");
  assert.doesNotMatch(route, /COACH_CHECKOUT_TEST_USER_IDS|testUserIds/);
});

test("Paddle commits webhook receipt and financial state in one RPC", () => {
  const worker = readFileSync("lib/paddle-admin.ts", "utf8");
  assert.match(worker, /rpc\("apply_kevixo_paddle_event"/);
  assert.doesNotMatch(worker, /from\(webhookEventsTable\)\.delete\(/);
});

test("AI, benefits, and Live Checkout remain separate and fail closed", async () => {
  const { getPaidServicePolicy, getPaidServiceRuntimePolicy } = await import("../lib/paid-service-policy");
  assert.deepEqual(getPaidServicePolicy({}), {
    aiAvailable: false, coachBenefitsReady: false, newCoachCheckoutOpen: false,
  });
  const ready = {
    VERCEL_ENV: "production", OPENAI_API_KEY: "offline-placeholder", OPENAI_MODEL: "gpt-6-luna",
    AI_BUDGET_ENABLED: "true", AI_BUDGET_EMERGENCY_STOP: "false",
    AI_BUDGET_DAILY_MICRODOLLARS: "1000000", AI_BUDGET_MONTHLY_MICRODOLLARS: "10000000",
    AI_COACHING_SERVER_ENABLED: "true", NEXT_PUBLIC_AI_COACHING_ENABLED: "true",
    COACH_AI_BENEFITS_READY: "true", ANALYSIS_QUOTA_ENABLED: "true",
    COACH_CHECKOUT_ENABLED: "true", NEXT_PUBLIC_COACH_CHECKOUT_ENABLED: "true",
    NEXT_PUBLIC_PADDLE_CLIENT_SIDE_TOKEN: "live_offline-placeholder",
    NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID: "pri_offline-placeholder",
    PADDLE_API_KEY: "offline-placeholder", PADDLE_WEBHOOK_SECRET: "offline-placeholder",
  };
  assert.equal(getPaidServicePolicy(ready).newCoachCheckoutOpen, true);
  for (const key of Object.keys(ready)) {
    assert.equal(getPaidServicePolicy({ ...ready, [key]: undefined }).newCoachCheckoutOpen, false, key);
  }
  const noBenefits = getPaidServicePolicy({ ...ready, COACH_AI_BENEFITS_READY: "false" });
  assert.equal(noBenefits.aiAvailable, true);
  assert.equal(noBenefits.coachBenefitsReady, false);
  assert.equal(noBenefits.newCoachCheckoutOpen, false);
  assert.equal(getPaidServicePolicy({ ...ready, VERCEL_ENV: "preview" }).newCoachCheckoutOpen, false);
  assert.equal((await getPaidServiceRuntimePolicy(ready, async () => true)).newCoachCheckoutOpen, true);
  assert.deepEqual(await getPaidServiceRuntimePolicy(ready, async () => false), getPaidServicePolicy({}));
  assert.deepEqual(await getPaidServiceRuntimePolicy(ready, async () => { throw new Error("ledger unavailable"); }), getPaidServicePolicy({}));
  let probed = false;
  await getPaidServiceRuntimePolicy({}, async () => { probed = true; return true; });
  assert.equal(probed, false);
});

test("signed webhook replay and older activation leave a newer cancellation intact (offline REST double)", async () => {
  const { createHmac } = await import("node:crypto");
  const { createCheckoutBinding } = await import("../lib/paddle-billing");
  const { POST: webhook } = await import("../app/api/paddle/webhook/route");
  const fakeDb = "https://kevixo-offline-fixture.supabase.co";
  const signingSecret = "offline-signing-placeholder";
  const apiKey = "offline-binding-placeholder";
  const userId = "11111111-1111-4111-8111-111111111111";
  const priceId = "pri_offline";
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: fakeDb,
    SUPABASE_SERVICE_ROLE_KEY: "offline-db-placeholder",
    PADDLE_API_KEY: apiKey,
    PADDLE_WEBHOOK_SECRET: signingSecret,
    NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID: priceId,
  };
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const original = globalThis.fetch;
  const receipts = new Set<string>();
  let updates = 0;
  let saved: { status: string; last_event_occurred_at: string; paddle_subscription_id: string } | undefined;
  let failOnce = true;
  globalThis.fetch = (async (input, init) => {
    const parsed = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(parsed.origin, fakeDb, "network is forbidden in this test");
    const method = init?.method;
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (parsed.pathname === "/rest/v1/rpc/apply_kevixo_paddle_event" && method === "POST") {
      if (body.p_event_id === "evt_2" && failOnce) {
        failOnce = false;
        return Response.json({ code: "XX000", message: "Synthetic rollback" }, { status: 500 });
      }
      if (receipts.has(body.p_event_id)) return Response.json(false);
      receipts.add(body.p_event_id);
      assert.equal(body.p_subscription_id, "sub_offline");
      if (body.p_event_type.startsWith("subscription.") &&
          (!saved || saved.last_event_occurred_at < body.p_occurred_at)) {
        saved = { status: body.p_effect.status, last_event_occurred_at: body.p_occurred_at,
          paddle_subscription_id: body.p_subscription_id };
        updates++;
      }
      return Response.json(true);
    }
    if (parsed.pathname === "/rest/v1/growth_events" && method === "POST") return new Response(null, { status: 201 });
    throw new Error("Unexpected offline REST operation: " + method + " " + parsed.pathname);
  }) as typeof fetch;
  async function send(id: string, event: string, status: string, occurredAt: string) {
    const payload = JSON.stringify({
      event_id: id, event_type: event, occurred_at: occurredAt,
      data: { id: "sub_offline", customer_id: "ctm_offline", status, items: [{ price: { id: priceId } }],
        custom_data: { kevixo_user_id: userId, kevixo_checkout_binding: createCheckoutBinding(userId, apiKey) } },
    });
    const ts = Math.floor(Date.now() / 1000);
    const mac = createHmac("sha256", signingSecret).update(ts + ":" + payload).digest("hex");
    return webhook(new Request("http://localhost/api/paddle/webhook", {
      method: "POST", body: payload, headers: { "paddle-signature": "ts=" + ts + ";h1=" + mac },
    }));
  }
  try {
    assert.equal((await send("evt_1", "subscription.created", "active", "2026-01-01T00:00:00.123456Z")).status, 200);
    assert.equal((await send("evt_2", "subscription.canceled", "canceled", "2026-01-01T00:00:02.123456Z")).status, 500);
    assert.equal(receipts.has("evt_2"), false);
    assert.equal((await send("evt_2", "subscription.canceled", "canceled", "2026-01-01T00:00:02.123456Z")).status, 200);
    assert.equal((await send("evt_2", "subscription.canceled", "canceled", "2026-01-01T00:00:02.123456Z")).status, 200);
    assert.equal((await send("evt_3", "subscription.activated", "active", "2026-01-01T00:00:01.123456Z")).status, 200);
    assert.equal(saved?.status, "canceled");
    assert.equal(updates, 2);
    assert.equal(receipts.size, 3);
  } finally {
    globalThis.fetch = original;
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("early Paddle transaction recovers only a Coach-price attempt with signed account binding", async () => {
  const { processPaddleWebhook } = await import("../lib/paddle-admin");
  const { createCheckoutBinding } = await import("../lib/paddle-billing");
  const userId = "11111111-1111-4111-8111-111111111111";
  const attemptId = "22222222-2222-4222-8222-222222222222";
  const txn = "txn_" + "7".repeat(26);
  const fakeDb = "https://kevixo-offline-fixture.supabase.co";
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: fakeDb,
    SUPABASE_SERVICE_ROLE_KEY: "offline-db-placeholder",
    PADDLE_API_KEY: "offline-binding-placeholder",
    NEXT_PUBLIC_PADDLE_COACH_MONTHLY_PRICE_ID: "pri_coach",
  };
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const original = globalThis.fetch;
  const received: unknown[] = [];
  globalThis.fetch = (async (input, init) => {
    const parsed = new URL(input instanceof Request ? input.url : String(input));
    assert.equal(parsed.origin, fakeDb);
    assert.equal(parsed.pathname, "/rest/v1/rpc/apply_kevixo_paddle_event");
    assert.equal(init?.method, "POST");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.p_subscription_id, null);
    received.push(body.p_attempt);
    return Response.json(false);
  }) as typeof fetch;
  const send = (price: string, bind: string) => processPaddleWebhook({
    event_id: "evt_offline", event_type: "transaction.created", occurred_at: "2026-01-01",
    data: { id: txn, items: [{ price: { id: price } }], custom_data: {
      kevixo_user_id: userId, kevixo_checkout_attempt_id: attemptId, kevixo_checkout_binding: bind,
    } },
  });
  const validBinding = createCheckoutBinding(userId, env.PADDLE_API_KEY);
  try {
    await send("pri_coach", validBinding);
    await send("pri_other", validBinding);
    await send("pri_coach", "bad-binding");
    assert.deepEqual(received, [{ userId, attemptId, transactionId: txn }, null, null]);
  } finally {
    globalThis.fetch = original;
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
