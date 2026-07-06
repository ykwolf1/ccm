import path from "node:path";
import fs from "fs-extra";
import chalk from "chalk";
import type { Scope } from "../lib/paths.ts";
import { claudeRoot, kindDir } from "../lib/paths.ts";
import { listEntries, readManifest } from "../lib/manifest.ts";
import type { ManifestEntry } from "../lib/manifest.ts";
import { readSettings } from "../lib/settings.ts";
import type { SettingsFile } from "../lib/settings.ts";

const HOOK_PATH_PATTERN = /^hooks\.(\w+)\[(\d+)\]\.hooks\[(\d+)\]$/;

export interface DoctorOptions {
  scope: Scope | "all";
}

interface EntryCheck {
  entry: ManifestEntry;
  present: number;
  total: number;
  missingFiles: string[];
  hookStatus: "ok" | "missing" | "moved" | "n/a";
}

function checkHookInSettings(settings: SettingsFile | null, hookPath: string): "ok" | "missing" | "moved" | "n/a" {
  if (!hookPath) return "n/a";
  const m = HOOK_PATH_PATTERN.exec(hookPath);
  if (!m) return "missing";
  const [, event, gIdx, hIdx] = m;
  if (!settings?.hooks?.[event]) return "missing";
  const group = settings.hooks[event]?.[Number(gIdx)];
  if (!group) return "moved";
  const handler = group.hooks?.[Number(hIdx)];
  return handler ? "ok" : "moved";
}

async function checkEntry(entry: ManifestEntry, scope: Scope, settings: SettingsFile | null): Promise<EntryCheck> {
  const root = claudeRoot(scope);
  const missingFiles: string[] = [];
  let found = 0;
  for (const rel of entry.files) {
    const abs = path.resolve(root, rel);
    if (await fs.pathExists(abs)) {
      found++;
    } else {
      missingFiles.push(rel);
    }
  }
  const hookStatus = entry.kind === "hook" ? checkHookInSettings(settings, entry.settingsHookPath ?? "") : "n/a";
  return { entry, present: found, total: entry.files.length, missingFiles, hookStatus };
}

async function scanOrphanFiles(scope: Scope, manifestFiles: Set<string>): Promise<string[]> {
  const root = claudeRoot(scope);
  const orphans: string[] = [];

  for (const kind of ["skill", "agent", "command", "hook"] as const) {
    const dir = kindDir(scope, kind);
    if (!(await fs.pathExists(dir))) continue;
    async function walk(d: string): Promise<void> {
      for (const entry of await fs.readdir(d, { withFileTypes: true })) {
        if (entry.name === ".gitkeep") continue;
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          const rel = path.relative(root, full);
          if (!manifestFiles.has(rel)) orphans.push(rel);
        }
      }
    }
    await walk(dir);
  }

  return orphans;
}

function formatEntryLine(check: EntryCheck): string {
  const id = `${check.entry.kind}:${check.entry.name}`.padEnd(28);
  if (check.present === check.total && check.hookStatus !== "missing" && check.hookStatus !== "moved") {
    return `${chalk.green("✓")} ${id} ${check.present}/${check.total} files${
      check.hookStatus === "ok" ? chalk.gray("  hook registered") : ""
    }`;
  }
  if (check.present === 0) {
    return `${chalk.red("✗")} ${id} ${chalk.red("all files missing (deleted externally?)")}`;
  }
  const parts: string[] = [];
  if (check.missingFiles.length > 0) {
    parts.push(`${check.present}/${check.total} files; missing: ${check.missingFiles.join(", ")}`);
  }
  if (check.hookStatus === "missing") parts.push("hook missing from settings.json");
  if (check.hookStatus === "moved") parts.push("hook position changed in settings.json");
  return `${chalk.yellow("⚠")} ${id} ${chalk.yellow(parts.join(" | "))}`;
}

async function doctorScope(scope: Scope): Promise<void> {
  console.log(chalk.bold(`\n${scope} scope (${claudeRoot(scope)}):`));

  const manifest = await readManifest(scope);
  if (manifest.entries.length === 0) {
    console.log(chalk.gray("  (manifest empty — nothing to check)"));
    return;
  }

  const { settings } = await parseSettingsSafe(scope);

  const manifestFiles = new Set<string>();
  for (const entry of manifest.entries) {
    for (const f of entry.files) manifestFiles.add(f);
  }

  const checks: EntryCheck[] = [];
  for (const entry of listEntries(manifest)) {
    checks.push(await checkEntry(entry, scope, settings));
  }

  for (const check of checks) {
    console.log(`  ${formatEntryLine(check)}`);
  }

  const orphans = await scanOrphanFiles(scope, manifestFiles);
  if (orphans.length > 0) {
    console.log(chalk.yellow(`\n  Orphan files (on disk but not in manifest):`));
    for (const o of orphans) {
      console.log(chalk.gray(`    - ${o}`));
    }
  }

  const ok = checks.filter((c) => c.present === c.total && c.hookStatus !== "missing" && c.hookStatus !== "moved").length;
  const warn = checks.length - ok - checks.filter((c) => c.present === 0).length;
  const broken = checks.filter((c) => c.present === 0).length;
  console.log(
    chalk.gray(
      `\n  Summary: ${ok} ok, ${warn} warning(s), ${broken} broken${orphans.length > 0 ? `, ${orphans.length} orphan(s)` : ""}`
    )
  );
}

async function parseSettingsSafe(scope: Scope): Promise<{ settings: SettingsFile | null }> {
  const { exists, raw } = await readSettings(scope);
  if (!exists || raw === null) return { settings: null };
  try {
    return { settings: JSON.parse(raw) as SettingsFile };
  } catch {
    console.warn(chalk.yellow(`  (settings.json in ${scope} is invalid JSON; hook positions skipped)`));
    return { settings: null };
  }
}

export async function runDoctor(opts: DoctorOptions): Promise<void> {
  const scopes: Scope[] = opts.scope === "all" ? ["project", "user"] : [opts.scope];
  for (const scope of scopes) {
    await doctorScope(scope);
  }
  console.log("");
}
