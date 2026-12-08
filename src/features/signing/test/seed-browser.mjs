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
      "../btl-backend/postman/contract.postman_collection.json",
    ),
    "utf8",
  ),
);
collection.item = collection.item.slice(0, 8);
const createDraft = collection.item.find(({ name }) => name.startsWith("04 "));
createDraft.request.body.raw = createDraft.request.body.raw.replace(
  "Postman Contract Review Flow",
  "Kiểm thử tab thiết bị ký",
);
createDraft.event[0].script.exec.push(
  "const rows = c.milestones.map(({ sequence }) => sequence);",
  'pm.collectionVariables.set("membersBody", JSON.stringify({ version: c.version, members: [' +
    '{ userId: "u-owner", party: "BUYER", role: "CONTRACT_OWNER", duties: rows.map(sequence => ({ sequence, duty: "APPROVER" })) },' +
    '{ userId: "u-novaan-controller", party: "BUYER", role: "ADMIN_AUDITOR", duties: rows.map(sequence => ({ sequence, duty: "EXECUTOR" })) },' +
    '{ userId: "u-supplier", party: "SUPPLIER", role: "SUPPLIER", duties: rows.map(sequence => ({ sequence, duty: "EXECUTOR" })) }' +
    "] }));",
);
collection.item.find(({ name }) => name.startsWith("05 ")).request.body.raw =
  "{{membersBody}}";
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
if (result.run.failures.length) {
  const failed = result.run.executions.find(
    ({ response }) => response?.code >= 400,
  );
  const problem = failed?.response?.json();
  throw new Error(
    JSON.stringify({
      step: failed?.item?.name,
      code: problem?.code,
      errors: problem?.errors,
      assertions: result.run.failures.map((f) => f.error.message),
    }),
  );
}
const contractId = result.run.executions.at(-1).response.json().data.id;
await writeFile(
  join(output, "fixture.json"),
  JSON.stringify({ contractId }, null, 2),
);
console.log(JSON.stringify({ contractId, status: "AGREED" }));
