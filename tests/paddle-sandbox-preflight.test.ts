import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSandboxCatalog } from "../scripts/paddle-sandbox-preflight";

const env = {
  PADDLE_SANDBOX_API_KEY: "pdl_sdbx_apikey_fixture",
  PADDLE_SANDBOX_CLIENT_TOKEN: "test_fixture",
  PADDLE_SANDBOX_PRICE_ID: "pri_aaaaaaaaaaaaaaaaaaaaaaaaaa",
  PADDLE_SANDBOX_LOCAL_DB_ORIGIN: "http://127.0.0.1:54321",
};
test("preflight uses fixed Paddle Sandbox origin, read only, and checks the recurring price", async () => {
  const value = await checkSandboxCatalog(env, async (url, options) => {
    assert.equal(url, "https://sandbox-api.paddle.com/prices/" + env.PADDLE_SANDBOX_PRICE_ID);
    assert.equal(options?.method, "GET");
    assert.equal(options?.redirect, "error");
    return Response.json({ data: {
      id: env.PADDLE_SANDBOX_PRICE_ID, status: "active", product_id: "pro_fixture",
      billing_cycle: { interval: "month", frequency: 1 },
      unit_price: { amount: "999", currency_code: "USD" },
    } });
  });
  assert.deepEqual(value, { sandboxCatalog: "verified", interval: "month", amount: "9.99", currency: "USD" });
});
test("live credentials and nonlocal database prevent any API request", async () => {
  let calls = 0;
  const blocked = async () => { calls++; throw new Error("must not call"); };
  await assert.rejects(checkSandboxCatalog({ ...env, PADDLE_SANDBOX_API_KEY: "pdl_live_apikey_fixture" }, blocked), /Sandbox API key/);
  await assert.rejects(checkSandboxCatalog({ ...env, PADDLE_SANDBOX_CLIENT_TOKEN: "live_fixture" }, blocked), /Sandbox client token/);
  await assert.rejects(checkSandboxCatalog({ ...env, PADDLE_SANDBOX_LOCAL_DB_ORIGIN: "https://example.supabase.co" }, blocked), /loopback/);
  await assert.rejects(checkSandboxCatalog({ ...env, PADDLE_SANDBOX_PRICE_ID: "../transactions" }, blocked), /price ID/);
  assert.equal(calls, 0);
});
test("wrong Sandbox price fails even from an authenticated response", async () => {
  await assert.rejects(checkSandboxCatalog(env, async () => Response.json({ data: {
    id: env.PADDLE_SANDBOX_PRICE_ID, status: "active",
    billing_cycle: { interval: "year", frequency: 1 },
    unit_price: { amount: "999", currency_code: "USD" },
  } })), /USD 9.99 monthly/);
});
