import assert from "node:assert/strict";
import { readAiBudgetConfig, prepareAiRequest } from "../lib/ai-budget-policy";
import { isAiBudgetRuntimeReady, runBudgetedAiRequest, type AiBudgetStore } from "../lib/ai-budget";

const limits = { dailyMicros: 1_000_000, monthlyMicros: 10_000_000 };
const config = {
  AI_BUDGET_ENABLED: "true",
  AI_BUDGET_EMERGENCY_STOP: "false",
  OPENAI_MODEL: "gpt-6-luna",
  AI_BUDGET_DAILY_MICRODOLLARS: "1000000",
  AI_BUDGET_MONTHLY_MICRODOLLARS: "10000000",
};
const subject = "a".repeat(64);
const prompt = [{ role: "user", content: "Practice this hand." }] as const;

async function testRuntimeProbe() {
  const fixture = {
    ...config,
    NEXT_PUBLIC_SUPABASE_URL: "https://budget-fixture.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "offline-only",
  };
  const previous = Object.fromEntries(Object.keys(fixture).map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  try {
    Object.assign(process.env, fixture);
    let allow = false;
    const calls: string[] = [];
    globalThis.fetch = async (input, init) => {
      calls.push(String(input));
      assert.equal(String(input), "https://budget-fixture.supabase.co/rest/v1/rpc/kevixo_ai_budget_ready");
      assert.equal(JSON.parse(String(init?.body)).p_required_micros, 3054);
      return allow ? Response.json(true) : Response.json({ code: "PGRST202" }, { status: 404 });
    };
    assert.equal(await isAiBudgetRuntimeReady(), false, "Absent migration must not advertise AI as ready");
    allow = true;
    assert.equal(await isAiBudgetRuntimeReady(), true);
    process.env.AI_BUDGET_EMERGENCY_STOP = "true";
    assert.equal(await isAiBudgetRuntimeReady(), false);
    assert.equal(calls.length, 2, "Emergency stop must not need the database");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function run() {
  assert.equal(readAiBudgetConfig({}), null);
  assert.equal(readAiBudgetConfig({ ...config, AI_BUDGET_EMERGENCY_STOP: "true" }), null);
  assert.equal(readAiBudgetConfig({ ...config, OPENAI_MODEL: "gpt-4.1-mini" }), null);
  assert.equal(readAiBudgetConfig({ ...config, AI_BUDGET_DAILY_MICRODOLLARS: "1000001" }), null);
  assert.deepEqual(readAiBudgetConfig(config), limits);
  const review = prepareAiRequest("review", { input: prompt });
  const followUp = prepareAiRequest("follow_up", { input: prompt });
  assert.equal(review?.payload.max_output_tokens, 1500);
  assert.equal(followUp?.payload.max_output_tokens, 500);
  assert.equal(review?.payload.model, "gpt-6-luna");
  assert.equal(review?.payload.store, false);
  assert.ok(review && followUp && review.reservedMicros > followUp.reservedMicros);
  assert.equal(prepareAiRequest("follow_up", { input: [{ role: "user", content: "🎴".repeat(4000) }] }), null);

  let claims = 0;
  let calls = 0;
  const booked: Array<number | null> = [];
  const underlying: AiBudgetStore = {
    async reserve(input) { claims++; assert.equal(input.amountMicros, review.reservedMicros); return "lease"; },
    async finish(_id, amount) { booked.push(amount); return true; },
  };
  const deps = {
    config: limits,
    subject,
    store: underlying,
    async invoke() { calls++; return { output_text: "ok", usage: { input_tokens: 100, output_tokens: 50 } }; },
  };

  await assert.rejects(() => runBudgetedAiRequest(review, {
    ...deps, store: { ...underlying, async reserve() { return null; } },
  }));
  assert.equal(calls, 0, "Budget denial must not contact the provider");

  await assert.rejects(() => runBudgetedAiRequest(review, {
    ...deps, store: { ...underlying, async reserve() { throw new Error("RPC missing"); } },
  }));
  assert.equal(calls, 0, "A missing RPC must not contact the provider");

  await assert.rejects(() => runBudgetedAiRequest(review, { ...deps, subject: "" }));
  assert.equal(claims, 0, "Missing verified subject must not consume budget");

  const reply = await runBudgetedAiRequest(review, deps);
  assert.equal(reply.output_text, "ok");
  assert.deepEqual(booked, [38], "settle usage at conservative price without assuming cache discounts");

  await assert.rejects(() => runBudgetedAiRequest(review, {
    ...deps, async invoke() { calls++; throw new Error("response lost"); },
  }));
  assert.equal(calls, 2, "Ambiguous provider responses must not be retried");
  assert.deepEqual(booked, [38], "Ambiguous usage must retain the full reservation");
  await assert.rejects(() => runBudgetedAiRequest(review, {
    ...deps, async invoke() { return { output_text: "unmetered" }; },
  }));
  assert.deepEqual(booked, [38], "Unmetered provider response must retain the full reservation");
  await testRuntimeProbe();
  console.log("AI spend-control tests passed");
}

void run();
