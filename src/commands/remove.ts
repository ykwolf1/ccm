import path from "node:path";
import chalk from "chalk";
import type { Kind, Scope } from "../lib/paths.ts";
import { claudeRoot } from "../lib/paths.ts";
import { findEntry, readManifest, removeEntry } from "../lib/manifest.ts";
import { getStrategy } from "../kinds/index.ts";

export interface RemoveOptions {
  scope: Scope;
}

export async function runRemove(
  kind: Kind,
  name: string,
  opts: RemoveOptions
): Promise<void> {
  const manifest = await readManifest(opts.scope);
  const entry = findEntry(manifest, kind, name);
  if (!entry) {
    throw new Error(
      `${kind} "${name}" not found in ${opts.scope} manifest. Run "ccm list" to see installed capabilities.`
    );
  }

  const strategy = getStrategy(kind);
  const result = await strategy.uninstall(entry, opts.scope);
  await removeEntry(opts.scope, entry.id);

  console.log(chalk.green(`✓ ${kind} "${name}" removed from ${opts.scope} scope`));
  for (const f of result.removedFiles) {
    const rel = path.relative(claudeRoot(opts.scope), f) || f;
    console.log(chalk.gray(`  deleted: ${rel}`));
  }
  for (const w of result.warnings) {
    console.warn(chalk.yellow(`  ${w}`));
  }
}
