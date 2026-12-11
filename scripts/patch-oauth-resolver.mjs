import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const browser = require.resolve("@atproto/oauth-client-browser");
const client = createRequire(browser).resolve("@atproto/oauth-client");
const resolver = createRequire(client).resolve("@atproto/oauth-resolver");
const resolverUrl = pathToFileURL(resolver);
const manifest = JSON.parse(
  await readFile(new URL("../package.json", resolverUrl), "utf8"),
);
const PINNED_RESOLVER_VERSION = "0.0.7";

if (manifest.version !== PINNED_RESOLVER_VERSION) {
  throw new Error("Review the OAuth resolver patch for the installed version.");
}

const sourceUrl = new URL("./oauth-resolver-error.js", resolverUrl);
const source = await readFile(sourceUrl, "utf8");
const oldAccess = "cause.errors[0]";
const newAccess = "cause.issues[0]";

// The resolver uses the first validation issue to describe metadata errors.
if (source.includes(oldAccess)) {
  await writeFile(sourceUrl, source.replaceAll(oldAccess, newAccess));
} else if (!source.includes(newAccess)) {
  throw new Error("Could not find the OAuth resolver error handler.");
}
