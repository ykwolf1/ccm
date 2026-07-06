import fs from "fs-extra";
import path from "node:path";
import type { Scope } from "./paths.ts";
import { settingsPath } from "./paths.ts";

export type HookHandlerType = "command" | "http" | "mcp_tool" | "prompt" | "agent";

export interface HookHandler {
  type: HookHandlerType;
  command?: string;
  args?: string[];
  url?: string;
  prompt?: string;
  [k: string]: unknown;
}

export interface HookMatcherGroup {
  matcher?: string;
  if?: string;
  hooks: HookHandler[];
}

export type HooksMap = Partial<Record<string, HookMatcherGroup[]>>;

export interface SettingsFile {
  hooks?: HooksMap;
  [k: string]: unknown;
}

export interface AddHookInput {
  event: string;
  matcher?: string;
  handler: HookHandler;
  force?: boolean;
}

export interface AddHookResult {
  backupPath: string | null;
  settingsHookPath: string;
  created: boolean;
  warnings: string[];
}

function findGroup(groups: HookMatcherGroup[], matcher?: string): number {
  return groups.findIndex((g) => (g.matcher ?? "") === (matcher ?? ""));
}

function findIdenticalHandler(group: HookMatcherGroup, target: HookHandler): number {
  const targetJson = JSON.stringify(target);
  return group.hooks.findIndex((h) => JSON.stringify(h) === targetJson);
}

function findSameCommandHandler(group: HookMatcherGroup, command?: string): number {
  if (!command) return -1;
  return group.hooks.findIndex((h) => h.command === command);
}

export async function readSettings(scope: Scope): Promise<{ file: string; exists: boolean; settings: SettingsFile | null; raw: string | null }> {
  const file = settingsPath(scope);
  try {
    const raw = await fs.readFile(file, "utf8");
    return { file, exists: true, settings: null, raw };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { file, exists: false, settings: null, raw: null };
    }
    throw err;
  }
}

export async function addHook(scope: Scope, input: AddHookInput): Promise<AddHookResult> {
  const { file, exists, raw } = await readSettings(scope);
  const warnings: string[] = [];
  let backupPath: string | null = null;

  let settings: SettingsFile;
  if (!exists) {
    settings = {};
  } else if (raw === null) {
    settings = {};
  } else {
    try {
      settings = JSON.parse(raw) as SettingsFile;
    } catch {
      backupPath = `${file}.ccm-bak.${Date.now()}`;
      await fs.writeFile(backupPath, raw, "utf8");
      warnings.push(
        `original settings.json was invalid JSON; backed up to ${path.basename(backupPath)}`
      );
      settings = {};
    }
  }

  if (!settings.hooks) settings.hooks = {};
  const groups = settings.hooks[input.event] ?? [];

  let groupIdx = findGroup(groups, input.matcher);
  let group: HookMatcherGroup;
  if (groupIdx < 0) {
    group = input.matcher ? { matcher: input.matcher, hooks: [] } : { hooks: [] };
    groups.push(group);
    groupIdx = groups.length - 1;
  } else {
    group = groups[groupIdx]!;
  }
  settings.hooks[input.event] = groups;

  const identicalIdx = findIdenticalHandler(group, input.handler);
  if (identicalIdx >= 0) {
    const settingsHookPath = `hooks.${input.event}[${groupIdx}].hooks[${identicalIdx}]`;
    await fs.ensureDir(path.dirname(file));
    await fs.writeFile(file, JSON.stringify(settings, null, 2) + "\n", "utf8");
    return {
      backupPath,
      settingsHookPath,
      created: false,
      warnings: [...warnings, "identical hook already exists; no change"],
    };
  }

  const sameCmdIdx = findSameCommandHandler(group, input.handler.command);
  let finalIdx: number;
  if (sameCmdIdx >= 0) {
    if (!input.force) {
      throw new Error(
        `hook with command "${input.handler.command}" already exists at hooks.${input.event}[${groupIdx}].hooks[${sameCmdIdx}]. Use --force to overwrite.`
      );
    }
    group.hooks[sameCmdIdx] = input.handler;
    finalIdx = sameCmdIdx;
    warnings.push(`overwrote existing hook with same command at hooks.${input.event}[${groupIdx}].hooks[${sameCmdIdx}]`);
  } else {
    group.hooks.push(input.handler);
    finalIdx = group.hooks.length - 1;
  }

  await fs.ensureDir(path.dirname(file));
  await fs.writeFile(file, JSON.stringify(settings, null, 2) + "\n", "utf8");

  return {
    backupPath,
    settingsHookPath: `hooks.${input.event}[${groupIdx}].hooks[${finalIdx}]`,
    created: sameCmdIdx < 0,
    warnings,
  };
}

const HOOK_PATH_PATTERN = /^hooks\.(\w+)\[(\d+)\]\.hooks\[(\d+)\]$/;

export interface RemoveHookResult {
  removed: boolean;
  warnings: string[];
}

export async function removeHook(
  scope: Scope,
  settingsHookPath: string
): Promise<RemoveHookResult> {
  const match = HOOK_PATH_PATTERN.exec(settingsHookPath);
  if (!match) {
    return {
      removed: false,
      warnings: [`cannot parse settingsHookPath "${settingsHookPath}"; leaving settings.json untouched`],
    };
  }
  const [, event, groupIdxStr, handlerIdxStr] = match;
  const groupIdx = Number(groupIdxStr);
  const handlerIdx = Number(handlerIdxStr);

  const { file, exists, raw } = await readSettings(scope);
  if (!exists || raw === null) {
    return { removed: false, warnings: ["settings.json not found; nothing to remove"] };
  }

  let settings: SettingsFile;
  try {
    settings = JSON.parse(raw) as SettingsFile;
  } catch {
    return {
      removed: false,
      warnings: [
        `settings.json is invalid JSON; refusing to modify. Path was ${settingsHookPath}`,
      ],
    };
  }

  const groups = settings.hooks?.[event];
  if (!groups || groups.length <= groupIdx) {
    return { removed: false, warnings: [`hook at ${settingsHookPath} not found`] };
  }
  const group = groups[groupIdx]!;
  if (!group.hooks || group.hooks.length <= handlerIdx) {
    return { removed: false, warnings: [`hook at ${settingsHookPath} not found`] };
  }

  group.hooks.splice(handlerIdx, 1);
  const warnings: string[] = [`removed handler at ${settingsHookPath}`];

  if (group.hooks.length === 0) {
    groups.splice(groupIdx, 1);
    warnings.push(`removed empty matcher group at hooks.${event}[${groupIdx}]`);
    if (groups.length === 0) {
      delete settings.hooks?.[event];
      warnings.push(`removed empty event hooks.${event}`);
    }
  }

  await fs.writeFile(file, JSON.stringify(settings, null, 2) + "\n", "utf8");

  return { removed: true, warnings };
}
