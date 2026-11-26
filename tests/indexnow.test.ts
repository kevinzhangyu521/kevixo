import { readFileSync } from "node:fs";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
const modulePath = "../lib/indexnow";
let indexNow: Record<string, unknown> | null = null;

try {
  indexNow = (await import(modulePath)) as Record<string, unknown>;
} catch {
  // The first test run proves the implementation does not exist yet.
}

assert(indexNow, "Expected the IndexNow module to exist.");

const {
  INDEXNOW_ENDPOINT,
  INDEXNOW_HOST,
  INDEXNOW_KEY,
  INDEXNOW_KEY_LOCATION,
  getIndexNowAllowlist,
  selectIndexNowUrls,
  submitIndexNow,
  validateIndexNowUrl,
} = indexNow as {
  INDEXNOW_ENDPOINT: string;
  INDEXNOW_HOST: string;
  INDEXNOW_KEY: string;
  INDEXNOW_KEY_LOCATION: string;
  getIndexNowAllowlist: () => string[];
  selectIndexNowUrls: (options: { all: boolean; urls: string[] }) => string[];
  submitIndexNow: (
    urls: string[],
    fetchImplementation?: typeof fetch,
  ) => Promise<{ status: number; accepted: boolean; body: string }>;
  validateIndexNowUrl: (url: string, fetchImplementation?: typeof fetch) => Promise<void>;
};

function response(body: string, status = 200, contentType = "text/html") {
  return new Response(body, {
    status,
    headers: { "content-type": contentType },
  });
}

function testAllowlistComesFromTheSitemap() {
  const urls = getIndexNowAllowlist();
  assert(urls.length === 24, "Expected the current sitemap to provide 24 IndexNow URLs.");
  assert(new Set(urls).size === urls.length, "Expected sitemap URLs to be deduplicated.");
  assert(
    urls.every((url) => new URL(url).protocol === "https:" && new URL(url).hostname === INDEXNOW_HOST),
    "Expected every allowed URL to use the canonical HTTPS host.",
  );
  assert(
    urls.every((url) => !/\/(?:login|signup|account|admin|profile|auth|api)(?:\/|$)/.test(new URL(url).pathname)),
    "Expected the sitemap allowlist to exclude private and operational routes.",
  );
}

function testSelectionRequiresTheSitemapAllowlistAndDeduplicates() {
  const allowed = getIndexNowAllowlist();
  const selected = selectIndexNowUrls({ all: false, urls: [allowed[0], allowed[0], allowed[1]] });
  assert(selected.length === 2, "Expected repeated URLs to be submitted once.");

  for (const url of [
    "https://example.com/",
    "http://www.kevixo.com/",
    "https://www.kevixo.com/login",
    "https://www.kevixo.com/account",
  ]) {
    let rejected = false;
    try {
      selectIndexNowUrls({ all: false, urls: [url] });
    } catch {
      rejected = true;
    }
    assert(rejected, `Expected ${url} to be rejected outside the sitemap allowlist.`);
  }
}

async function testLivePageValidationRequiresCanonicalIndexableHtml() {
  const url = "https://www.kevixo.com/pricing";
  await validateIndexNowUrl(
    url,
    async () =>
      response(
        '<html><head><meta name="robots" content="index, follow"><link rel="canonical" href="https://www.kevixo.com/pricing"></head></html>',
      ),
  );
  await validateIndexNowUrl(
    "https://www.kevixo.com/",
    async () =>
      response(
        '<meta name="robots" content="index, follow"><link rel="canonical" href="https://www.kevixo.com">',
      ),
  );

  const invalidBodies = [
    '<meta name="robots" content="noindex, nofollow"><link rel="canonical" href="https://www.kevixo.com/pricing">',
    '<meta name="robots" content="index, follow"><link rel="canonical" href="https://www.kevixo.com/">',
    '<meta name="robots" content="index, follow">',
  ];

  for (const body of invalidBodies) {
    let rejected = false;
    try {
      await validateIndexNowUrl(url, async () => response(body));
    } catch {
      rejected = true;
    }
    assert(rejected, "Expected noindex, missing canonical, and canonical mismatches to be rejected.");
  }

  let headerNoindexRejected = false;
  try {
    await validateIndexNowUrl(
      url,
      async () =>
        new Response(
          '<link rel="canonical" href="https://www.kevixo.com/pricing">',
          {
            status: 200,
            headers: { "content-type": "text/html", "x-robots-tag": "noindex" },
          },
        ),
    );
  } catch {
    headerNoindexRejected = true;
  }
  assert(headerNoindexRejected, "Expected an X-Robots-Tag noindex response to be rejected.");
}

async function testSubmissionUsesTheOfficialBulkPayloadAndRecordsTheResponse() {
  const urls = selectIndexNowUrls({ all: false, urls: ["https://www.kevixo.com/pricing"] });
  let requestUrl = "";
  let requestBody = "";
  const result = await submitIndexNow(urls, async (input, init) => {
    requestUrl = String(input);
    requestBody = String(init?.body ?? "");
    return response("Accepted", 202, "text/plain");
  });
  const payload = JSON.parse(requestBody) as Record<string, unknown>;

  assert(requestUrl === INDEXNOW_ENDPOINT, "Expected the official IndexNow endpoint.");
  assert(payload.host === INDEXNOW_HOST, "Expected the submission host to be www.kevixo.com.");
  assert(payload.key === INDEXNOW_KEY, "Expected the payload key to match the hosted key.");
  assert(payload.keyLocation === INDEXNOW_KEY_LOCATION, "Expected the payload to identify the HTTPS key location.");
  assert(JSON.stringify(payload.urlList) === JSON.stringify(urls), "Expected only selected sitemap URLs in the payload.");
  assert(result.status === 202 && result.accepted, "Expected a 202 response to be recorded as accepted, not indexed.");
  assert(result.body === "Accepted", "Expected the real response body to be retained for reporting.");
}

function testHostedKeyMatchesTheSubmissionKey() {
  const keyFileName = new URL(INDEXNOW_KEY_LOCATION).pathname.slice(1);
  const keyFile = readFileSync(`public/${keyFileName}`, "utf8").trim();
  assert(keyFile === INDEXNOW_KEY, "Expected the root key file to contain the submission key.");
  assert(/^[A-Za-z0-9-]{8,128}$/.test(keyFile), "Expected the key to satisfy the IndexNow protocol.");
}

testAllowlistComesFromTheSitemap();
testSelectionRequiresTheSitemapAllowlistAndDeduplicates();
await testLivePageValidationRequiresCanonicalIndexableHtml();
await testSubmissionUsesTheOfficialBulkPayloadAndRecordsTheResponse();
testHostedKeyMatchesTheSubmissionKey();
console.log("indexnow tests passed");
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
