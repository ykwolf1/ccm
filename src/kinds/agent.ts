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
tools: Read, Grep, Glob
model: inherit
---

You are a {{name}} specialist.

TODO: describe this agent's expertise, when it should be invoked, and how it should approach tasks.

## Preferred tools

- Read: ...
- Grep: ...

## Output format

<!-- What this agent should return to the caller. -->
`;

function deriveNameFromSource(sourcePath: string): string {
  const base = path.basename(sourcePath);
  return base.replace(/\.md$/, "");
}

export const agentStrategy: KindStrategy = {
  kind: "agent",

  resolvePaths(scope: Scope, name: string): string[] {
    return [path.join(kindDir(scope, "agent"), `${name}.md`)];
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
        `agent "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const description =
      input.description?.trim() ||
      "TODO: describe when Claude should delegate to this agent";
    const content = render(TEMPLATE, { name, description });

    const [agentFile] = this.resolvePaths(scope, name);
    await fs.ensureDir(path.dirname(agentFile));
    await fs.writeFile(agentFile, content, "utf8");

    const warnings: string[] = [];
    if (conflict.exists) {
      warnings.push(`overwrote existing agent at ${agentFile}`);
    }

    return {
      files: [relativeToRoot(scope, agentFile)],
      settingsHookPath: null,
      warnings,
    };
  },

  async install(input: InstallInput): Promise<InstallResult> {
    const { sourcePath, scope, force } = input;
    const name = input.name ?? deriveNameFromSource(sourcePath);

    let sourceFile: string;
    const asFile = sourcePath.endsWith(".md") ? sourcePath : `${sourcePath}.md`;
    if (await fs.pathExists(asFile)) {
      sourceFile = asFile;
    } else if ((await fs.pathExists(sourcePath)) && (await fs.stat(sourcePath)).isFile()) {
      sourceFile = sourcePath;
    } else {
      throw new Error(`source is not an agent: ${sourcePath} (no .md file found)`);
    }

    const conflict = await this.detectConflict(scope, name);
    if (conflict.exists && !force) {
      throw new Error(
        `agent "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const [targetFile] = this.resolvePaths(scope, name);
    await fs.ensureDir(path.dirname(targetFile));
    await fs.copyFile(sourceFile, targetFile);

    return {
      files: [relativeToRoot(scope, targetFile)],
      settingsHookPath: null,
      warnings: conflict.exists ? [`overwrote existing agent at ${targetFile}`] : [],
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
    return { removedFiles, warnings: [] };
  },
};
