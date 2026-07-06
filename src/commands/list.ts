import chalk from "chalk";
import path from "node:path";
import type { Scope } from "../lib/paths.ts";
import { claudeRoot, ALL_KINDS } from "../lib/paths.ts";
import { listEntries, readManifest } from "../lib/manifest.ts";
import type { ManifestEntry } from "../lib/manifest.ts";

export interface ListOptions {
  scope: Scope | "all";
}

function prettyScope(scope: Scope): string {
  return scope === "project" ? claudeRoot("project") : path.join("~", ".claude");
}

function printGroup(scope: Scope, entries: ManifestEntry[]): void {
  console.log(chalk.bold(`\n${scope} scope (${prettyScope(scope)}):`));

  if (entries.length === 0) {
    console.log(chalk.gray("  (no capabilities installed)"));
    return;
  }

  const byKind = new Map<string, ManifestEntry[]>();
  for (const e of entries) {
    const list = byKind.get(e.kind) ?? [];
    list.push(e);
    byKind.set(e.kind, list);
  }

  const maxNameLen = Math.max(...entries.map((e) => e.name.length));

  for (const kind of ALL_KINDS) {
    const group = byKind.get(kind);
    if (!group || group.length === 0) continue;
    const title = kind.charAt(0).toUpperCase() + kind.slice(1) + "s";
    console.log(chalk.cyan(`\n  ${title}:`));
    for (const e of group) {
      const name = e.name.padEnd(maxNameLen);
      const file = e.files[0] ?? "(no files)";
      console.log(`    ${name}  ${chalk.gray(file)}`);
    }
  }
}

export async function runList(opts: ListOptions): Promise<void> {
  const scopes: Scope[] = opts.scope === "all" ? ["project", "user"] : [opts.scope];

  for (const scope of scopes) {
    const manifest = await readManifest(scope);
    const entries = listEntries(manifest);
    printGroup(scope, entries);
  }
  console.log("");
}
