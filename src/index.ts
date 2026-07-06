import { Command } from "commander";
import { ALL_KINDS, parseKind } from "./lib/paths.ts";
import type { Scope } from "./lib/paths.ts";
import { runNew } from "./commands/new.ts";
import { runList } from "./commands/list.ts";
import { runInstall } from "./commands/install.ts";
import { runRemove } from "./commands/remove.ts";
import { runShow } from "./commands/show.ts";
import { runDoctor } from "./commands/doctor.ts";

type ListScope = Scope | "all";

const SCOPES: readonly string[] = ["project", "user"] as const;
const LIST_SCOPES: readonly string[] = ["project", "user", "all"] as const;

function isScope(v: string): v is Scope {
  return (SCOPES as readonly string[]).includes(v);
}

function isListScope(v: string): v is ListScope {
  return (LIST_SCOPES as readonly string[]).includes(v);
}

export function createProgram(): Command {
  const program = new Command();

  program
    .name("ccm")
    .description(
      `Claude Code Capability Manager (CCM)

Install, scaffold, and manage Claude Code capabilities — skills, agents,
hooks, commands, and plugins. Capabilities land in .claude/ where Claude
Code auto-discovers and executes them.`
    )
    .version("0.1.0");

  program
    .command("new <kind> <name>")
    .description(
      `scaffold a new capability. kind ∈ {${ALL_KINDS.join(",")}}. writes to .claude/<kind>s/.`
    )
    .option("-s, --scope <scope>", "project | user", "project")
    .option("-d, --description <text>", "frontmatter description")
    .option("-f, --force", "overwrite if already exists")
    .option("-E, --event <name>", "hook event (e.g. PreToolUse, PostToolUse, Stop)")
    .option("-M, --matcher <pattern>", "hook tool matcher (e.g. Bash, Read)")
    .action(async (kindRaw: string, name: string, opts: {
      scope: string;
      description?: string;
      force?: boolean;
      event?: string;
      matcher?: string;
    }) => {
      const kind = parseKind(kindRaw);
      if (!kind) {
        throw new Error(
          `invalid kind "${kindRaw}". Must be one of: ${ALL_KINDS.join(", ")}`
        );
      }
      if (!isScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project or user.`);
      }
      await runNew(kind, name, {
        scope: opts.scope,
        description: opts.description,
        force: opts.force ?? false,
        event: opts.event,
        matcher: opts.matcher,
      });
    });

  program
    .command("list")
    .description("list installed capabilities")
    .option("-s, --scope <scope>", "project | user | all", "all")
    .action(async (opts: { scope: string }) => {
      if (!isListScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project, user, or all.`);
      }
      await runList({ scope: opts.scope });
    });

  program
    .command("install <source>")
    .description(
      "install a capability from git url, local path, or built-in registry name"
    )
    .option("-s, --scope <scope>", "project | user", "project")
    .option("-k, --kind <kind>", `disambiguate kind: ${ALL_KINDS.join(",")}`)
    .option("-f, --force", "overwrite if already exists")
    .option("-r, --rename <name>", "install under a different name")
    .option("-E, --event <name>", "override hook event")
    .option("-M, --matcher <pattern>", "override hook matcher")
    .action(async (source: string, opts: {
      scope: string;
      kind?: string;
      force?: boolean;
      rename?: string;
      event?: string;
      matcher?: string;
    }) => {
      if (!isScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project or user.`);
      }
      const kind = opts.kind ? parseKind(opts.kind) ?? undefined : undefined;
      if (opts.kind && !kind) {
        throw new Error(`invalid kind "${opts.kind}". Must be one of: ${ALL_KINDS.join(", ")}`);
      }
      await runInstall(source, {
        scope: opts.scope,
        kind,
        force: opts.force ?? false,
        rename: opts.rename,
        event: opts.event,
        matcher: opts.matcher,
      });
    });

  program
    .command("remove <kind> <name>")
    .description("uninstall a capability (deletes files, settings.json entries, and manifest entry)")
    .option("-s, --scope <scope>", "project | user", "project")
    .action(async (kindRaw: string, name: string, opts: { scope: string }) => {
      const kind = parseKind(kindRaw);
      if (!kind) {
        throw new Error(`invalid kind "${kindRaw}". Must be one of: ${ALL_KINDS.join(", ")}`);
      }
      if (!isScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project or user.`);
      }
      await runRemove(kind, name, { scope: opts.scope });
    });

  program
    .command("show <kind> <name>")
    .description("show manifest entry and preview the first file of a capability")
    .option("-s, --scope <scope>", "project | user", "project")
    .option("-n, --lines <n>", "preview lines", "30")
    .action(async (kindRaw: string, name: string, opts: { scope: string; lines: string }) => {
      const kind = parseKind(kindRaw);
      if (!kind) {
        throw new Error(`invalid kind "${kindRaw}". Must be one of: ${ALL_KINDS.join(", ")}`);
      }
      if (!isScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project or user.`);
      }
      const lines = Number(opts.lines);
      await runShow(kind, name, { scope: opts.scope, lines: Number.isFinite(lines) ? lines : undefined });
    });

  program
    .command("doctor")
    .description("check manifest vs filesystem for missing files, broken hooks, and orphans")
    .option("-s, --scope <scope>", "project | user | all", "all")
    .action(async (opts: { scope: string }) => {
      if (!isListScope(opts.scope)) {
        throw new Error(`invalid scope "${opts.scope}". Must be project, user, or all.`);
      }
      await runDoctor({ scope: opts.scope });
    });

  return program;
}
