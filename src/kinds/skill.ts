import path from "node:path";
import fs from "fs-extra";
import type { Scope } from "../lib/paths.ts";
import { claudeRoot, kindDir, relativeToRoot } from "../lib/paths.ts";
import { render } from "../lib/render.ts";
import type {
  ConflictInfo,
  InstallInput,
  InstallResult,
  KindStrategy,
  ScaffoldInput,
  ScaffoldResult,
  UninstallResult,
} from "./types.ts";
import type { ManifestEntry } from "../lib/manifest.ts";

const TEMPLATE = `---
name: {{name}}
description: {{description}}
allowed-tools: Read, Grep, Glob
---

# {{pascalName}}

TODO: describe what this skill does, when Claude should use it, and what inputs it expects.

## When to use

<!-- One-sentence trigger condition. Example: "Use when the user edits a README." -->

## Steps

1. TODO
2. TODO

## Outputs

<!-- What this skill produces: a file edit, a report, a CLI invocation? -->
`;

async function listFilesRecursive(dir: string): Promise<string[]> {
  const out: string[] = [];
  async function walk(d: string): Promise<void> {
    for (const entry of await fs.readdir(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        out.push(full);
      }
    }
  }
  await walk(dir);
  return out;
}

export const skillStrategy: KindStrategy = {
  kind: "skill",

  resolvePaths(scope: Scope, name: string): string[] {
    return [path.join(kindDir(scope, "skill"), name, "SKILL.md")];
  },

  async detectConflict(scope: Scope, name: string): Promise<ConflictInfo> {
    const files = this.resolvePaths(scope, name);
    const existingFiles: string[] = [];
    for (const f of files) {
      if (await fs.pathExists(f)) existingFiles.push(f);
    }
    return { exists: existingFiles.length > 0, existingFiles };
  },

  async scaffold(input: ScaffoldInput): Promise<ScaffoldResult> {
    const { scope, name, force } = input;
    const conflict = await this.detectConflict(scope, name);
    if (conflict.exists && !force) {
      throw new Error(
        `skill "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const description = input.description?.trim() || "TODO: describe when Claude should use this skill";
    const content = render(TEMPLATE, { name, description });

    const [skillFile] = this.resolvePaths(scope, name);
    await fs.ensureDir(path.dirname(skillFile));
    await fs.writeFile(skillFile, content, "utf8");

    const warnings: string[] = [];
    if (conflict.exists) {
      warnings.push(`overwrote existing skill at ${skillFile}`);
    }

    return {
      files: [relativeToRoot(scope, skillFile)],
      settingsHookPath: null,
      warnings,
    };
  },

  async install(input: InstallInput): Promise<InstallResult> {
    const { sourcePath, scope, force } = input;
    const name = input.name ?? path.basename(path.resolve(sourcePath));

    const sourceSkill = path.join(sourcePath, "SKILL.md");
    if (!(await fs.pathExists(sourceSkill))) {
      throw new Error(`source is not a skill: ${sourcePath} (no SKILL.md found)`);
    }

    const conflict = await this.detectConflict(scope, name);
    if (conflict.exists && !force) {
      throw new Error(
        `skill "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const [targetSkill] = this.resolvePaths(scope, name);
    const targetDir = path.dirname(targetSkill);
    await fs.ensureDir(targetDir);
    await fs.copy(sourcePath, targetDir, { overwrite: true });

    const files = (await listFilesRecursive(targetDir)).map((f) => relativeToRoot(scope, f));
    return {
      files,
      settingsHookPath: null,
      warnings: conflict.exists ? [`overwrote existing skill at ${targetDir}`] : [],
    };
  },

  async uninstall(entry: ManifestEntry, scope: Scope): Promise<UninstallResult> {
    const removedFiles: string[] = [];
    for (const relPath of entry.files) {
      const abs = path.resolve(claudeRoot(scope), relPath);
      if (await fs.pathExists(abs)) {
        await fs.remove(abs);
        removedFiles.push(abs);
      }
    }
    if (entry.files.length > 0) {
      const skillDir = path.dirname(path.resolve(claudeRoot(scope), entry.files[0]!));
      const remaining = await fs.readdir(skillDir).catch(() => ["."]);
      if (remaining.length === 0) {
        await fs.remove(skillDir);
      }
    }
    return { removedFiles, warnings: [] };
  },
};
