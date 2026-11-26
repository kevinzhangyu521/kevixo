import sitemap from "@/app/sitemap";

export const INDEXNOW_HOST = "www.kevixo.com";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_KEY = "77beade45ee762278a1fd5b9fcbffe9a28ee06697e98072a4854d5d92ab1e0a5";
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;

export type IndexNowResponse = {
  status: number;
  accepted: boolean;
  body: string;
};

export function getIndexNowAllowlist() {
  const urls = sitemap().map((entry) => entry.url);
  const uniqueUrls = [...new Set(urls)];

  for (const url of uniqueUrls) {
    assertCanonicalHost(url);
  }

  return uniqueUrls;
}

export function selectIndexNowUrls({ all, urls }: { all: boolean; urls: string[] }) {
  if (all && urls.length > 0) {
    throw new Error("Use either --all or one or more --url values, not both.");
  }

  const allowlist = getIndexNowAllowlist();
  const requestedUrls = all ? allowlist : [...new Set(urls)];

  if (requestedUrls.length === 0) {
    throw new Error("Select --all or provide at least one --url from the current sitemap.");
  }

  const allowed = new Set(allowlist);
  for (const url of requestedUrls) {
    assertCanonicalHost(url);
    if (!allowed.has(url)) {
      throw new Error(`IndexNow URL is not in the current sitemap: ${url}`);
    }
  }

  return requestedUrls;
}

export async function validateIndexNowUrl(
  url: string,
  fetchImplementation: typeof fetch = fetch,
) {
  assertCanonicalHost(url);
  if (!new Set(getIndexNowAllowlist()).has(url)) {
    throw new Error(`IndexNow URL is not in the current sitemap: ${url}`);
  }

  const response = await fetchImplementation(url, {
    method: "GET",
    redirect: "manual",
    headers: {
      "user-agent": "Kevixo-IndexNow-Preflight/1.0",
    },
  });

  if (response.status !== 200) {
    throw new Error(`IndexNow preflight requires HTTP 200 for ${url}; received ${response.status}.`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("text/html")) {
    throw new Error(`IndexNow preflight requires HTML for ${url}; received ${contentType || "no content type"}.`);
  }

  const headerRobots = response.headers.get("x-robots-tag")?.toLowerCase() ?? "";
  if (headerRobots.includes("noindex")) {
    throw new Error(`IndexNow preflight rejected X-Robots-Tag noindex URL: ${url}`);
  }

  const html = await response.text();
  const robots = getMetaRobots(html);
  if (robots.includes("noindex")) {
    throw new Error(`IndexNow preflight rejected noindex URL: ${url}`);
  }

  const canonical = getCanonicalUrl(html);
  if (!canonical) {
    throw new Error(`IndexNow preflight found no canonical URL for ${url}.`);
  }
  if (new URL(canonical).href !== new URL(url).href) {
    throw new Error(`IndexNow preflight canonical mismatch for ${url}: ${canonical}`);
  }
}

export async function submitIndexNow(
  urls: string[],
  fetchImplementation: typeof fetch = fetch,
): Promise<IndexNowResponse> {
  const selectedUrls = selectIndexNowUrls({ all: false, urls });
  const response = await fetchImplementation(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
    body: JSON.stringify({
      host: INDEXNOW_HOST,
      key: INDEXNOW_KEY,
      keyLocation: INDEXNOW_KEY_LOCATION,
      urlList: selectedUrls,
    }),
  });

  return {
    status: response.status,
    accepted: response.status === 200 || response.status === 202,
    body: await response.text(),
  };
}

function assertCanonicalHost(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname !== INDEXNOW_HOST ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  ) {
    throw new Error(`IndexNow only accepts canonical HTTPS URLs on ${INDEXNOW_HOST}: ${value}`);
  }
}

function getMetaRobots(html: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attributes = getAttributes(tag);
    if (attributes.name?.toLowerCase() === "robots") {
      return (attributes.content ?? "").toLowerCase();
    }
  }
  return "";
}

function getCanonicalUrl(html: string) {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const attributes = getAttributes(tag);
    const rel = (attributes.rel ?? "").toLowerCase().split(/\s+/);
    if (rel.includes("canonical")) {
      return attributes.href ?? "";
    }
  }
  return "";
}

function getAttributes(tag: string) {
  const attributes: Record<string, string> = {};
  const pattern = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  for (const match of tag.matchAll(pattern)) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  }
  return attributes;
}
