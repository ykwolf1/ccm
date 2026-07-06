import path from "node:path";
import fs from "fs-extra";
import chalk from "chalk";
import type { Kind, Scope } from "../lib/paths.ts";
import { claudeRoot } from "../lib/paths.ts";
import { findEntry, readManifest } from "../lib/manifest.ts";

export interface ShowOptions {
  scope: Scope;
  lines?: number;
}

const DEFAULT_PREVIEW_LINES = 30;

export async function runShow(
  kind: Kind,
  name: string,
  opts: ShowOptions
): Promise<void> {
  const manifest = await readManifest(opts.scope);
  const entry = findEntry(manifest, kind, name);
  if (!entry) {
    throw new Error(
      `${kind} "${name}" not found in ${opts.scope} manifest. Run "ccm list" to see installed capabilities.`
    );
  }

  const lines = opts.lines ?? DEFAULT_PREVIEW_LINES;

  console.log(chalk.bold(`${kind}:${name}`));
  console.log(chalk.gray(`  scope:     ${entry.scope}`));
  console.log(chalk.gray(`  source:    ${entry.source}`));
  console.log(chalk.gray(`  installed: ${entry.installedAt}`));
  if (entry.version) {
    console.log(chalk.gray(`  version:   ${entry.version}`));
  }
  if (entry.settingsHookPath) {
    console.log(chalk.gray(`  hook:      ${entry.settingsHookPath}`));
  }
  console.log(chalk.gray(`  files:`));
  for (const f of entry.files) {
    console.log(chalk.gray(`    - ${f}`));
  }

  for (const f of entry.files.slice(0, 2)) {
    const abs = path.resolve(claudeRoot(opts.scope), f);
    console.log("");
    console.log(chalk.cyan(`--- ${f} ---`));
    try {
      const content = await fs.readFile(abs, "utf8");
      const fileLines = content.split("\n");
      const preview = fileLines.slice(0, lines).join("\n");
      console.log(preview);
      if (fileLines.length > lines) {
        console.log(chalk.gray(`... (${fileLines.length - lines} more lines)`));
      }
    } catch (err) {
      console.log(chalk.red(`  (cannot read: ${(err as Error).message})`));
    }
  }
}
