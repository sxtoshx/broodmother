import { readFileSync } from "node:fs";

const SECRETS_DIR = "/run/secrets/";
const SUFFIX = "_FILE";

for (const [name, path] of Object.entries(process.env)) {
  if (name.endsWith(SUFFIX) && path?.startsWith(SECRETS_DIR)) {
    process.env[name.slice(0, -SUFFIX.length)] = readFileSync(path, "utf8").replace(/\r?\n$/, "");
  }
}
