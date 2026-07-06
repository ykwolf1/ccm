import path from "node:path";
import fs from "fs-extra";
import os from "node:os";
import type { Scope } from "../lib/paths.ts";
import { claudeRoot, kindDir, relativeToRoot } from "../lib/paths.ts";
import { render } from "../lib/render.ts";
import { addHook, removeHook } from "../lib/settings.ts";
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

const TEMPLATE = `#!/usr/bin/env bash
# Hook: {{name}} (event: {{event}})
# TODO: implement hook logic.
# Claude Code sends a JSON payload via stdin. Respond with JSON on stdout.
# Reference: https://code.claude.com/docs/en/hooks.md
set -euo pipefail

input="$(cat)"
# TODO: parse $input and decide: allow / block / modify.
# echo '{}' to acknowledge, or exit non-zero to block (where supported).
echo '{}'
`;

function hookCommand(scope: Scope, name: string): string {
  const scriptPath = path.join(kindDir(scope, "hook"), `${name}.sh`);
  if (scope === "project") {
    return `\${CLAUDE_PROJECT_DIR}/${path.relative(process.cwd(), scriptPath)}`;
  }
  return path.join(os.homedir(), ".claude", "hooks", `${name}.sh`);
}

async function tryReadJson<T = unknown>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export const hookStrategy: KindStrategy = {
  kind: "hook",

  resolvePaths(scope: Scope, name: string): string[] {
    return [path.join(kindDir(scope, "hook"), `${name}.sh`)];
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
    const event = input.event as string | undefined;
    const matcher = input.matcher as string | undefined;

    if (!event) {
      throw new Error(
        "hook requires --event <EventName>. Common events: PreToolUse, PostToolUse, UserPromptSubmit, Stop."
      );
    }

    const conflict = await this.detectConflict(scope, name);
    if (conflict.exists && !force) {
      throw new Error(
        `hook "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const [scriptFile] = this.resolvePaths(scope, name);
    await fs.ensureDir(path.dirname(scriptFile));
    const scriptContent = render(TEMPLATE, { name, event });
    await fs.writeFile(scriptFile, scriptContent, "utf8");
    await fs.chmod(scriptFile, 0o755);

    const result = await addHook(scope, {
      event,
      matcher,
      handler: {
        type: "command",
        command: hookCommand(scope, name),
      },
      force: force ?? false,
    });

    const warnings = [...result.warnings];
    if (conflict.exists) {
      warnings.push(`overwrote existing hook script at ${scriptFile}`);
    }
    if (result.backupPath) {
      warnings.push(`settings.json was backed up (see previous warning)`);
    }

    return {
      files: [relativeToRoot(scope, scriptFile)],
      settingsHookPath: result.settingsHookPath,
      warnings,
    };
  },

  async install(input: InstallInput): Promise<InstallResult> {
    const { sourcePath, scope, force, metadata = {} } = input;
    const name = input.name ?? path.basename(sourcePath).replace(/\.sh$/, "");

    let scriptSource: string;
    const combinedMeta: Record<string, unknown> = { ...metadata };

    const stat = await fs.stat(sourcePath).catch(() => null);
    if (stat?.isDirectory()) {
      const candidate = path.join(sourcePath, `${name}.sh`);
      if (!(await fs.pathExists(candidate))) {
        throw new Error(`hook source directory ${sourcePath} has no ${name}.sh`);
      }
      scriptSource = candidate;
      const ccmJsonPath = path.join(sourcePath, "ccm.json");
      const fromFile = await tryReadJson<Record<string, unknown>>(ccmJsonPath);
      if (fromFile) Object.assign(combinedMeta, fromFile);
    } else if (stat?.isFile()) {
      scriptSource = sourcePath;
    } else {
      throw new Error(`hook source not found: ${sourcePath}`);
    }

    const event = combinedMeta.event as string | undefined;
    const matcher = combinedMeta.matcher as string | undefined;

    if (!event) {
      throw new Error(
        `hook "${name}" install requires event (provide via ccm.json in source dir or pass --event)`
      );
    }

    const conflict = await this.detectConflict(scope, name);
    if (conflict.exists && !force) {
      throw new Error(
        `hook "${name}" already exists at:\n  ${conflict.existingFiles.join("\n  ")}\nUse --force to overwrite.`
      );
    }

    const [targetScript] = this.resolvePaths(scope, name);
    await fs.ensureDir(path.dirname(targetScript));
    await fs.copyFile(scriptSource, targetScript);
    await fs.chmod(targetScript, 0o755);

    const hookResult = await addHook(scope, {
      event,
      matcher,
      handler: { type: "command", command: hookCommand(scope, name) },
      force: force ?? false,
    });

    const warnings = [...hookResult.warnings];
    if (conflict.exists) warnings.push(`overwrote existing hook script at ${targetScript}`);

    return {
      files: [relativeToRoot(scope, targetScript)],
      settingsHookPath: hookResult.settingsHookPath,
      warnings,
    };
  },

  async uninstall(entry: ManifestEntry, scope: Scope): Promise<UninstallResult> {
    const removedFiles: string[] = [];
    const warnings: string[] = [];

    for (const relPath of entry.files) {
      const abs = path.resolve(claudeRoot(scope), relPath);
      if (await fs.pathExists(abs)) {
        await fs.remove(abs);
        removedFiles.push(abs);
      }
    }

    if (entry.settingsHookPath) {
      const result = await removeHook(scope, entry.settingsHookPath);
      warnings.push(...result.warnings);
    }

    return { removedFiles, warnings };
  },
};
