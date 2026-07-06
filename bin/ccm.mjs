#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = join(here, "..");
const ccmTs = join(here, "ccm.ts");

const localTsx = join(pkgRoot, "node_modules", ".bin", "tsx");
const tsxBin = existsSync(localTsx) ? localTsx : "tsx";

const result = spawnSync(tsxBin, [ccmTs, ...process.argv.slice(2)], {
  stdio: "inherit",
});

if (result.error) {
  console.error(`ccm: failed to spawn tsx — ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 0);
