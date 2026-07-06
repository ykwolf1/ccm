import os from "node:os";
import path from "node:path";

export type Scope = "project" | "user";
export type Kind = "skill" | "agent" | "command" | "hook" | "plugin";

export const ALL_KINDS: readonly Kind[] = ["skill", "agent", "command", "hook", "plugin"] as const;

const PLURALS: Record<Kind, string> = {
  skill: "skills",
  agent: "agents",
  command: "commands",
  hook: "hooks",
  plugin: "plugins",
};

export function claudeRoot(scope: Scope): string {
  return scope === "project"
    ? path.join(process.cwd(), ".claude")
    : path.join(os.homedir(), ".claude");
}

export function kindDir(scope: Scope, kind: Kind): string {
  return path.join(claudeRoot(scope), PLURALS[kind]);
}

export function manifestPath(scope: Scope): string {
  return path.join(claudeRoot(scope), ".ccm-manifest.json");
}

export function settingsPath(scope: Scope): string {
  return path.join(claudeRoot(scope), "settings.json");
}

export function parseKind(input: string): Kind | null {
  return (ALL_KINDS as readonly string[]).includes(input) ? (input as Kind) : null;
}

export function relativeToRoot(scope: Scope, absPath: string): string {
  return path.relative(claudeRoot(scope), absPath);
}
