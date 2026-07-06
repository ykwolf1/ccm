import path from "node:path";
import fs from "fs-extra";
import { render } from "../lib/render.ts";

export interface PluginScaffoldInput {
  name: string;
  description?: string;
  outDir?: string;
  force?: boolean;
}

export interface PluginScaffoldResult {
  dir: string;
  files: string[];
  warnings: string[];
}

const PLUGIN_JSON = `{
  "name": "{{name}}",
  "version": "0.1.0",
  "description": "{{description}}"
}
`;

const README = `# {{pascalName}}

A Claude Code plugin.

## What's inside

- \`skills/<name>/SKILL.md\` — drop skill folders here
- \`agents/*.md\` — drop agent definitions here
- \`commands/*.md\` — drop slash command definitions here
- \`hooks/hooks.json\` — register lifecycle hooks here
- \`.mcp.json\` — declare MCP servers (optional)

## Develop locally

Run Claude Code with this plugin loaded:

\`\`\`bash
claude --plugin-dir ./{{name}}
\`\`\`

## Publish

Bundle this directory and ship via a marketplace. See:
https://code.claude.com/docs/en/plugins-reference.md
`;

export async function scaffoldPlugin(input: PluginScaffoldInput): Promise<PluginScaffoldResult> {
  const { name, force } = input;
  const outDir = input.outDir ?? path.resolve(process.cwd(), name);
  const description = input.description?.trim() || "TODO: describe this plugin";

  if (await fs.pathExists(outDir)) {
    const contents = await fs.readdir(outDir).catch(() => []);
    if (contents.length > 0 && !force) {
      throw new Error(
        `target directory ${outDir} is not empty. Use --force to overwrite.`
      );
    }
  }

  const files: string[] = [];
  const warnings: string[] = [];

  const writes: Array<[string, string]> = [
    [path.join(outDir, ".claude-plugin", "plugin.json"), render(PLUGIN_JSON, { name, description })],
    [path.join(outDir, "README.md"), render(README, { name })],
    [path.join(outDir, "skills", ".gitkeep"), ""],
    [path.join(outDir, "agents", ".gitkeep"), ""],
    [path.join(outDir, "commands", ".gitkeep"), ""],
    [path.join(outDir, "hooks", ".gitkeep"), ""],
  ];

  for (const [file, content] of writes) {
    await fs.ensureDir(path.dirname(file));
    if ((await fs.pathExists(file)) && !force) {
      warnings.push(`skipped existing file: ${path.relative(outDir, file)}`);
      continue;
    }
    await fs.writeFile(file, content, "utf8");
    files.push(file);
  }

  if ((await fs.pathExists(outDir)) && (await fs.readdir(outDir)).length > 0 && force) {
    warnings.push(`overwrote contents of ${outDir}`);
  }

  return { dir: outDir, files, warnings };
}
