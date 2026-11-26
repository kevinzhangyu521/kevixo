import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY_LOCATION,
  selectIndexNowUrls,
  submitIndexNow,
  validateIndexNowUrl,
} from "@/lib/indexnow";

async function main() {
  const options = parseArguments(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const urls = selectIndexNowUrls({ all: options.all, urls: options.urls });
  console.log(`IndexNow preflight: validating ${urls.length} sitemap URL(s).`);
  for (const url of urls) {
    await validateIndexNowUrl(url);
    console.log(`PASS ${url}`);
  }

  if (!options.send) {
    console.log("Dry run complete. No IndexNow request was sent.");
    console.log("Re-run with --send only after the key file is live over HTTPS.");
    return;
  }

  console.log(`Submitting to ${INDEXNOW_ENDPOINT} with key location ${INDEXNOW_KEY_LOCATION}.`);
  const result = await submitIndexNow(urls);
  console.log(`IndexNow response: HTTP ${result.status}${result.body ? ` — ${result.body}` : ""}`);
  console.log(
    result.accepted
      ? "The request was accepted. This does not guarantee crawling or indexing."
      : "The request was not accepted. No indexing outcome should be inferred.",
  );
  if (!result.accepted) process.exitCode = 1;
}

function parseArguments(argumentsList: string[]) {
  const urls: string[] = [];
  let all = false;
  let send = false;
  let help = false;

  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === "--all") {
      all = true;
    } else if (argument === "--send") {
      send = true;
    } else if (argument === "--help" || argument === "-h") {
      help = true;
    } else if (argument === "--url") {
      const value = argumentsList[index + 1];
      if (!value) throw new Error("--url requires a value.");
      urls.push(value);
      index += 1;
    } else if (argument.startsWith("--url=")) {
      urls.push(argument.slice("--url=".length));
    } else {
      throw new Error(`Unknown IndexNow option: ${argument}`);
    }
  }

  return { all, send, help, urls };
}

function printHelp() {
  console.log("Usage:");
  console.log("  npm run indexnow:submit -- --all");
  console.log("  npm run indexnow:submit -- --url https://www.kevixo.com/page");
  console.log("Add --send only when the public key file is deployed and a real submission is intended.");
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
