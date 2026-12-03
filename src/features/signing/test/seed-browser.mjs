import { createRequire } from "node:module";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
const frontendRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const output = resolve(
  process.env.TV3_BROWSER_DATA_DIR ??
    resolve(frontendRoot, "../.local-backups/signing-browser"),
);
await mkdir(output, { recursive: true });
const require = createRequire(
  resolve(frontendRoot, "../btl-backend-signing/service/package.json"),
);
const newman = require("newman");
const collection = JSON.parse(
  await readFile(
    resolve(
      frontendRoot,
      "../btl-backend/postman/signing-newman.postman_collection.json",
    ),
    "utf8",
  ),
);
collection.item = collection.item.slice(0, 9);
const result = await new Promise((resolve, reject) =>
  newman.run(
    {
      collection,
      envVar: [
        {
          key: "baseUrl",
          value: process.env.TV3_API_URL ?? "http://127.0.0.1:3400/api/v1",
        },
        {
          key: "seedPassword",
          value: process.env.SEED_PASSWORD ?? "Passw0rd!",
        },
      ],
      reporters: [],
      bail: true,
    },
    (err, result) => (err ? reject(err) : resolve(result)),
  ),
);
if (result.run.failures.length)
  throw new Error(result.run.failures.map((f) => f.error.message).join("; "));
const contractId = result.run.executions.at(-1).response.json().data.id;
await writeFile(
  join(output, "fixture.json"),
  JSON.stringify({ contractId }, null, 2),
);
console.log(JSON.stringify({ contractId, status: "AGREED" }));
