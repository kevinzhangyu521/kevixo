import assert from "node:assert/strict";
import { GET, POST } from "../app/api/reviews/route";
import { GET as GET_PRIVATE_REVIEW } from "../app/api/reviews/[reviewId]/route";
import * as authClient from "../lib/auth-client";

const tester = "123e4567-e89b-42d3-a456-426614174000";
const ordinaryUser = "123e4567-e89b-42d3-a456-426614174001";
const settings = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "KEVIXO_PHASE4A_SAVE_ENABLED",
  "KEVIXO_PHASE4A_SAVE_ALLOWED_USER_IDS",
] as const;

async function run() {
  const previous = settings.map((key) => process.env[key]);
  const originalFetch = globalThis.fetch;
  let storageRequests = 0;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://phase4a-test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-test-placeholder";
    delete process.env.KEVIXO_PHASE4A_SAVE_ENABLED;
    delete process.env.KEVIXO_PHASE4A_SAVE_ALLOWED_USER_IDS;

    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      if (new URL(request.url).pathname !== "/auth/v1/user") {
        storageRequests++;
        throw new Error("The save gate must refuse before reaching storage.");
      }
      const id = request.headers.get("authorization") === "Bearer allowed-user-test-session" ? tester : ordinaryUser;
      return Response.json({ id, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} });
    };

    const request = (method: "GET" | "POST", token?: string) => new Request(
      "https://kevixo.test/api/reviews" + (method === "GET" ? "?capability=save-hand" : ""),
      {
        method,
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
        // Empty payload: an eligible POST must reach validation, but never storage in this test.
        body: method === "POST" ? "{}" : undefined,
      },
    );

    assert.equal(typeof authClient.hasPrivateLibraryIdentityChanged, "function");
    assert.equal(authClient.hasPrivateLibraryIdentityChanged(undefined, tester), false);
    assert.equal(authClient.hasPrivateLibraryIdentityChanged(tester, tester), false);
    assert.equal(authClient.hasPrivateLibraryIdentityChanged(tester, null), true);
    assert.equal(authClient.hasPrivateLibraryIdentityChanged(tester, ordinaryUser), true);
    const privateResponse = await GET_PRIVATE_REVIEW(new Request("https://kevixo.test/api/reviews/local_fixture"), { params: Promise.resolve({ reviewId: "local_fixture" }) });
    assert.equal(privateResponse.status, 401);
    assert.match(privateResponse.headers.get("cache-control") ?? "", /no-store/);
    const anonymous = await POST(request("POST"));
    assert.equal(anonymous.status, 401);
    assert.match(anonymous.headers.get("cache-control") ?? "", /no-store/);
    const closed = await POST(request("POST", "ordinary-user-test-session"));
    assert.equal(closed.status, 403);
    assert.match(closed.headers.get("cache-control") ?? "", /no-store/);
    assert.equal((await POST(request("POST", "allowed-user-test-session"))).status, 403, "signed-in users must be denied when the feature is unset");
    const disabled = await GET(request("GET", "allowed-user-test-session"));
    assert.deepEqual(await disabled.json(), { ok: true, canSaveLocalHand: false });
    assert.match(disabled.headers.get("cache-control") ?? "", /no-store/);

    process.env.KEVIXO_PHASE4A_SAVE_ENABLED = "true";
    assert.equal((await POST(request("POST", "allowed-user-test-session"))).status, 403, "enabling without an explicit allowlist is still closed");
    process.env.KEVIXO_PHASE4A_SAVE_ALLOWED_USER_IDS = `  ${tester.toUpperCase()}  `;
    assert.equal((await POST(request("POST", "ordinary-user-test-session"))).status, 403, "ordinary accounts are not allowed even with the test switch enabled");
    const enabled = await GET(request("GET", "allowed-user-test-session"));
    assert.deepEqual(await enabled.json(), { ok: true, canSaveLocalHand: true });
    assert.equal((await POST(request("POST", "allowed-user-test-session"))).status, 400, "an eligible account reaches ordinary input validation");
    assert.equal(storageRequests, 0, "closed or invalid requests must not reach review storage");
  } finally {
    globalThis.fetch = originalFetch;
    settings.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    });
  }
}

run().then(() => console.log("private hand save gate route tests passed")).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
