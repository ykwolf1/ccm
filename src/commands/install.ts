import path from "node:path";
import fs from "fs-extra";
import chalk from "chalk";
import type { Kind, Scope } from "../lib/paths.ts";
import { parseKind, claudeRoot } from "../lib/paths.ts";
import { entryId, upsertEntry } from "../lib/manifest.ts";
import { getStrategy } from "../kinds/index.ts";
import { cloneToTemp, isGitUrl } from "../lib/git.ts";
import { discoverCapabilities } from "../lib/discover.ts";
import type { DiscoveredItem } from "../lib/discover.ts";
import { resolveRegistryEntry } from "../lib/registry.ts";

export interface InstallOptions {
  scope: Scope;
  kind?: Kind;
  force: boolean;
  rename?: string;
  event?: string;
  matcher?: string;
}

interface ResolvedSource {
  sourcePath: string;
  sourceLabel: string;
  kindHint?: Kind;
  cleanup?: () => Promise<void>;
}

async function resolveSource(
  source: string,
  opts: InstallOptions
): Promise<ResolvedSource> {
  if (isGitUrl(source)) {
    const { dir, cleanup } = await cloneToTemp(source);
    return { sourcePath: dir, sourceLabel: `git:${source}`, cleanup };
  }

  if (await fs.pathExists(source)) {
    return { sourcePath: source, sourceLabel: `local:${source}` };
  }

  if (source.includes("/")) {
    const [kindSeg, ...rest] = source.split("/");
    const maybeKind = parseKind(kindSeg);
    if (maybeKind) {
      const name = rest.join("/");
      if (!name) throw new Error(`invalid source "${source}"`);
      const entry = await resolveRegistryEntry(name, maybeKind);
      if (entry) {
        return {
          sourcePath: entry.path,
          sourceLabel: `registry:${maybeKind}s/${name}`,
          kindHint: entry.kind,
        };
      }
    }
  }

  const entry = await resolveRegistryEntry(source, opts.kind);
  if (entry) {
    return {
      sourcePath: entry.path,
      sourceLabel: `registry:${entry.kind}s/${source}`,
      kindHint: entry.kind,
    };
  }

  throw new Error(
    `cannot resolve source "${source}". Expected a git url, local path, or registry name. Run "ccm search" (when available) to list built-in capabilities.`
  );
}

function guessKindFromPath(sourcePath: string): Kind | null {
  const parent = path.basename(path.dirname(sourcePath));
  if (parent === "agents") return "agent";
  if (parent === "commands") return "command";
  if (parent === "skills") return "skill";
  if (parent === "hooks") return "hook";
  return null;
}

async function discoverItems(
  sourcePath: string,
  opts: InstallOptions
): Promise<DiscoveredItem[]> {
  const stat = await fs.stat(sourcePath);
  if (stat.isDirectory()) {
    const items = await discoverCapabilities(sourcePath);
    if (items.length > 0) {
      return opts.kind ? items.filter((i) => i.kind === opts.kind) : items;
    }
    throw new Error(
      `no capabilities discovered under ${sourcePath}. Expected skills/<name>/SKILL.md, agents/*.md, commands/*.md, or hooks/<name>/.`
    );
  }
  if (stat.isFile()) {
    const kind = opts.kind ?? guessKindFromPath(sourcePath);
    if (!kind) {
      throw new Error(
        `single-file source requires --kind <skill|agent|command|hook>. Got: ${sourcePath}`
      );
    }
    const ext = path.extname(sourcePath);
    const name = path.basename(sourcePath, ext);
    return [{ kind, name, sourcePath }];
  }
  throw new Error(`unsupported source: ${sourcePath}`);
}

export async function runInstall(source: string, opts: InstallOptions): Promise<void> {
  const resolved = await resolveSource(source, opts);
  const effectiveOpts: InstallOptions = { ...opts, kind: opts.kind ?? resolved.kindHint };
  try {
    const items = await discoverItems(resolved.sourcePath, effectiveOpts);
    if (items.length === 0) {
      console.warn(chalk.yellow(`no matching capabilities found in ${source}`));
      return;
    }

    let installed = 0;
    for (const item of items) {
      const strategy = getStrategy(item.kind);
      const metadata: Record<string, unknown> = { ...item.metadata };
      if (opts.event) metadata.event = opts.event;
      if (opts.matcher) metadata.matcher = opts.matcher;

      const targetName = opts.rename ?? item.name;
      const result = await strategy.install({
        sourcePath: item.sourcePath,
        scope: opts.scope,
        name: targetName,
        force: opts.force,
        metadata,
      });

      await upsertEntry(opts.scope, {
        id: entryId(item.kind, targetName),
        kind: item.kind,
        name: targetName,
        scope: opts.scope,
        source: resolved.sourceLabel,
        installedAt: new Date().toISOString(),
        files: result.files,
        settingsHookPath: result.settingsHookPath ?? null,
      });

      for (const w of result.warnings) {
        console.warn(chalk.yellow(`warning: ${w}`));
      }

      console.log(
        chalk.green(
          `✓ ${item.kind} "${targetName}" installed at ${claudeRoot(opts.scope)}`
        )
      );
      for (const f of result.files) {
        console.log(chalk.gray(`  ${f}`));
      }
      if (result.settingsHookPath) {
        console.log(chalk.gray(`  settings.json: ${result.settingsHookPath}`));
      }
      installed++;
    }

    console.log(
      chalk.gray(`\n  source: ${resolved.sourceLabel}  •  ${installed} item(s)`)
    );
  } finally {
    if (resolved.cleanup) await resolved.cleanup();
  }
}
