import { test } from "node:test";
import assert from "node:assert/strict";
import { vercelConfig } from "./configure-vercel.mjs";
test("Vercel routes API before SPA fallback and never caches authenticated API responses", () => {
  const config = vercelConfig("https://fixture-gateway.onrender.com/");
  assert.equal(
    config.rewrites[0].destination,
    "https://fixture-gateway.onrender.com/api/:path*",
  );
  assert.equal(config.rewrites[1].destination, "/index.html");
  assert.equal(config.headers[0].headers[0].value, "no-store");
  assert.equal(config.env, undefined);
});
test("Vercel refuses unconfigured, non-TLS and credential-bearing gateway destinations", () => {
  for (const url of [
    "http://gateway.test",
    "https://gateway.invalid",
    "https://user:password@gateway.test",
    "https://gateway.test/api",
    "https://gateway.test/?secret=x",
  ])
    assert.throws(() => vercelConfig(url));
});
