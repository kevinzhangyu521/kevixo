// Read-only operator preflight. This module cannot access Paddle Live, use a
// production database, create a transaction, or verify the full payment loop.
import { pathToFileURL } from "node:url";

class SandboxPreflightError extends Error {}

export async function checkSandboxCatalog(
  env: Record<string, string | undefined> = process.env,
  request: typeof fetch = fetch,
) {
  const key = env.PADDLE_SANDBOX_API_KEY?.trim();
  const clientToken = env.PADDLE_SANDBOX_CLIENT_TOKEN?.trim();
  const priceId = env.PADDLE_SANDBOX_PRICE_ID?.trim();
  if (!key?.startsWith("pdl_sdbx_apikey_")) throw new SandboxPreflightError("Sandbox API key is required.");
  if (!clientToken?.startsWith("test_")) throw new SandboxPreflightError("Sandbox client token is required.");
  if (!priceId || !/^pri_[a-z0-9]{26}$/.test(priceId)) throw new SandboxPreflightError("Sandbox price ID is required.");

  const db = URL.canParse(env.PADDLE_SANDBOX_LOCAL_DB_ORIGIN ?? "")
    ? new URL(env.PADDLE_SANDBOX_LOCAL_DB_ORIGIN!)
    : undefined;
  if (!db || !["http:", "https:"].includes(db.protocol) ||
      !["127.0.0.1", "[::1]"].includes(db.hostname) ||
      db.username || db.password || db.pathname !== "/" || db.search || db.hash) {
    throw new SandboxPreflightError("Use a loopback-only disposable database endpoint.");
  }

  const response = await request("https://sandbox-api.paddle.com/prices/" + priceId, {
    method: "GET",
    headers: { Authorization: "Bearer " + key },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new SandboxPreflightError("Sandbox price read failed (HTTP " + response.status + ").");
  const { data } = await response.json();
  if (data?.id !== priceId || data?.status !== "active" ||
      data?.billing_cycle?.interval !== "month" || data?.billing_cycle?.frequency !== 1 ||
      data?.unit_price?.amount !== "999" || data?.unit_price?.currency_code !== "USD") {
    throw new SandboxPreflightError("Expected an active USD 9.99 monthly Sandbox price.");
  }
  return { sandboxCatalog: "verified", interval: "month", amount: "9.99", currency: "USD" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void checkSandboxCatalog().then(
    (result) => console.log(JSON.stringify(result)),
    (error: unknown) => {
      // Do not log headers, credentials, raw response bodies, or URLs with secrets.
      console.error(error instanceof SandboxPreflightError ? error.message : "Sandbox preflight failed.");
      process.exitCode = 1;
    },
  );
}
