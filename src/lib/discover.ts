import fs from "fs-extra";
import path from "node:path";
import type { Kind } from "./paths.ts";

export interface DiscoveredItem {
  kind: Kind;
  name: string;
  sourcePath: string;
  metadata?: Record<string, unknown>;
}

async function readdir(dir: string): Promise<fs.Dirent[]> {
  try {
    return await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function tryReadJson<T = unknown>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export async function discoverCapabilities(rootDir: string): Promise<DiscoveredItem[]> {
  const items: DiscoveredItem[] = [];

  const rootSkill = path.join(rootDir, "SKILL.md");
  if (await fs.pathExists(rootSkill)) {
    items.push({
      kind: "skill",
      name: path.basename(path.resolve(rootDir)),
      sourcePath: rootDir,
    });
  }

  const skillsDir = path.join(rootDir, "skills");
  for (const entry of await readdir(skillsDir)) {
    if (!entry.isDirectory()) continue;
    const skillFile = path.join(skillsDir, entry.name, "SKILL.md");
    if (await fs.pathExists(skillFile)) {
      items.push({
        kind: "skill",
        name: entry.name,
        sourcePath: path.join(skillsDir, entry.name),
      });
    }
  }

  const agentsDir = path.join(rootDir, "agents");
  for (const entry of await readdir(agentsDir)) {
    if (entry.isFile() && entry.name.endsWith(".md")) {
      items.push({
        kind: "agent",
        name: entry.name.replace(/\.md$/, ""),
        sourcePath: path.join(agentsDir, entry.name),
      });
    }
  }

  const commandsDir = path.join(rootDir, "commands");
  for (const entry of await readdir(commandsDir)) {
    if (entry.isFile() && entry.name.endsWith(".md")) {
      items.push({
        kind: "command",
        name: entry.name.replace(/\.md$/, ""),
        sourcePath: path.join(commandsDir, entry.name),
      });
    }
  }

  const hooksDir = path.join(rootDir, "hooks");
  for (const entry of await readdir(hooksDir)) {
    if (entry.isDirectory()) {
      const scriptFile = path.join(hooksDir, entry.name, `${entry.name}.sh`);
      const ccmJson = path.join(hooksDir, entry.name, "ccm.json");
      if (await fs.pathExists(scriptFile)) {
        const metadata = await tryReadJson<Record<string, unknown>>(ccmJson);
        items.push({
          kind: "hook",
          name: entry.name,
          sourcePath: path.join(hooksDir, entry.name),
          metadata,
        });
      }
    } else if (entry.isFile() && entry.name.endsWith(".sh")) {
      items.push({
        kind: "hook",
        name: entry.name.replace(/\.sh$/, ""),
        sourcePath: path.join(hooksDir, entry.name),
      });
    }
  }

  return items;
}

export async function findSingleCapability(
  rootDir: string,
  filterKind?: Kind
): Promise<DiscoveredItem | null> {
  const items = await discoverCapabilities(rootDir);
  const filtered = filterKind ? items.filter((i) => i.kind === filterKind) : items;
  return filtered[0] ?? null;
}
