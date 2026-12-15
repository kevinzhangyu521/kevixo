import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { handleSignupNotices, sendSignupNotice, type SignupJob } from "../lib/signup-notice";

const env = {
  SIGNUP_NOTICE_ENABLED: "true",
  SIGNUP_NOTICE_CRON_SECRET: "a".repeat(36),
  SIGNUP_NOTICE_ADMIN_EMAIL: "owner@example.invalid",
  SIGNUP_NOTICE_FROM_EMAIL: "admin-alerts@example.invalid",
  SIGNUP_NOTICE_RESEND_API_KEY: "synthetic-test-only",
};
const job: SignupJob = {
  user_id: "11111111-1111-4111-8111-111111111111",
  lease_token: "22222222-2222-4222-8222-222222222222",
  email: "synthetic@example.invalid",
  registered_at: "2026-12-15T14:30:00Z",
  confirmed_at: "2026-12-15T14:30:05Z",
};
const request = (token: string) => new Request("http://localhost/api/internal/signup-notices", {
  method: "POST", headers: { authorization: `Bearer ${token}` },
});
async function run() {
  let claims = 0;
  let scope = "";
  const outcomes: string[] = [];
  const deps = {
    claim: async (s: string) => { claims++; scope = s; return [job]; },
    finish: async (_job: SignupJob, state: string) => { outcomes.push(state); },
    send: async () => "sent" as const,
  };
  for (const config of [{}, {...env, SIGNUP_NOTICE_ENABLED: "false"}, {...env, SIGNUP_NOTICE_FROM_EMAIL: ""}]) {
    assert.equal((await handleSignupNotices(request(env.SIGNUP_NOTICE_CRON_SECRET), config, deps)).status, 404);
  }
  assert.equal((await handleSignupNotices(request("wrong"), env, deps)).status, 401);
  assert.equal(claims, 0);
  assert.equal((await handleSignupNotices(request(env.SIGNUP_NOTICE_CRON_SECRET), env, deps)).status, 200);
  assert.equal(claims, 1);
  assert.match(scope, /^[0-9a-f]{64}$/);
  assert.notEqual(scope, createHash("sha256").update(env.SIGNUP_NOTICE_CRON_SECRET).digest("hex"));
  assert.deepEqual(outcomes, ["sent"]);

  const payloads: string[] = [];
  const keys: string[] = [];
  const sender = (status: number) => (async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options?.redirect, "error");
    keys.push(new Headers(options?.headers).get("Idempotency-Key") ?? "");
    payloads.push(String(options?.body));
    return new Response("synthetic response body not used", { status });
  }) as typeof fetch;
  const config = {from: env.SIGNUP_NOTICE_FROM_EMAIL, to: env.SIGNUP_NOTICE_ADMIN_EMAIL, key: env.SIGNUP_NOTICE_RESEND_API_KEY};
  assert.equal(await sendSignupNotice(job, config, sender(429)), "provider_throttled");
  assert.equal(await sendSignupNotice({...job, lease_token:"other"}, config, sender(200)), "sent");
  assert.equal(await sendSignupNotice(job, config, sender(400)), "provider_rejected");
  assert.equal(await sendSignupNotice(job, config, async () => { throw Error("private upstream data"); }), "provider_unavailable");
  assert.equal(keys[0], keys[1]);
  assert.ok(keys[0]);
  assert.equal(payloads[0], payloads[1]);
  assert.equal(JSON.parse(payloads[0]).to[0], config.to);
  assert.ok(JSON.parse(payloads[0]).text.includes(job.email));
  assert.ok(JSON.parse(payloads[0]).text.includes(job.registered_at));
  assert.equal(await sendSignupNotice({...job, confirmed_at: ""}, config, sender(200)), "invalid_record");
  assert.equal(payloads.length, 3);
  const response = await handleSignupNotices(request(env.SIGNUP_NOTICE_CRON_SECRET), env, {
    ...deps, claim: async () => { throw Error(job.email); },
  });
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes(job.email));
  console.log("Signup notification worker: disabled, authorization, private failures, stable idempotency and provider retry passed.");
}
void run().catch((error) => { console.error(error); process.exitCode = 1; });
