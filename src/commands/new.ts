import chalk from "chalk";
import type { Kind, Scope } from "../lib/paths.ts";
import { claudeRoot } from "../lib/paths.ts";
import { entryId, upsertEntry } from "../lib/manifest.ts";
import { validateInput } from "../lib/validate.ts";
import type { NewInput } from "../lib/validate.ts";
import { getStrategy } from "../kinds/index.ts";
import type { ScaffoldInput } from "../kinds/types.ts";
import { scaffoldPlugin } from "../kinds/plugin.ts";

export interface NewOptions {
  scope: Scope;
  description?: string;
  force: boolean;
  event?: string;
  matcher?: string;
}

export async function runNew(
  kind: Kind,
  name: string,
  opts: NewOptions
): Promise<void> {
  if (kind === "plugin") {
    return runNewPlugin(name, opts);
  }

  const input: NewInput = {
    kind,
    name,
    description: opts.description,
  };
  const validation = validateInput(input);
  if (!validation.valid) {
    throw new Error(
      `invalid input:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}`
    );
  }
  for (const w of validation.warnings) {
    console.warn(chalk.yellow(`warning: ${w}`));
  }

  const strategy = getStrategy(kind);
  const scaffoldInput: ScaffoldInput = {
    name,
    scope: opts.scope,
    description: opts.description,
    force: opts.force,
    event: opts.event,
    matcher: opts.matcher,
  };

  const result = await strategy.scaffold(scaffoldInput);

  await upsertEntry(opts.scope, {
    id: entryId(kind, name),
    kind,
    name,
    scope: opts.scope,
    source: "scaffold",
    installedAt: new Date().toISOString(),
    files: result.files,
    settingsHookPath: result.settingsHookPath ?? null,
  });

  for (const w of result.warnings) {
    console.warn(chalk.yellow(`warning: ${w}`));
  }

  console.log(
    chalk.green(`✓ ${kind} "${name}" created at ${claudeRoot(opts.scope)}`)
  );
  for (const f of result.files) {
    console.log(chalk.gray(`  ${f}`));
  }
}

async function runNewPlugin(name: string, opts: NewOptions): Promise<void> {
  const validation = validateInput({ kind: "plugin", name, description: opts.description });
  if (!validation.valid) {
    throw new Error(
      `invalid input:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}`
    );
  }
  for (const w of validation.warnings) {
    console.warn(chalk.yellow(`warning: ${w}`));
  }

  const result = await scaffoldPlugin({
    name,
    description: opts.description,
    force: opts.force,
  });

  for (const w of result.warnings) {
    console.warn(chalk.yellow(`warning: ${w}`));
  }

  console.log(
    chalk.green(`✓ plugin "${name}" scaffolded at ${result.dir}`)
  );
  console.log(chalk.gray(`  This is a publishable plugin project, not a registered capability.`));
  console.log(chalk.gray(`  Develop with: claude --plugin-dir ./${name}`));
  for (const f of result.files) {
    console.log(chalk.gray(`  ${f.replace(result.dir + "/", "")}`));
  }
}
