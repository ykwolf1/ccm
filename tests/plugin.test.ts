import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import path from "node:path";
import { scaffoldPlugin } from "../src/kinds/plugin.ts";
import { runNew } from "../src/commands/new.ts";
import { readManifest } from "../src/lib/manifest.ts";
import { withTempCwd } from "./_helpers.ts";

describe("scaffoldPlugin", () => {
  it("creates standard plugin directory layout", async () => {
    await withTempCwd(async (dir) => {
      const result = await scaffoldPlugin({
        name: "my-plugin",
        description: "demo",
      });

      expect(result.dir).toBe(path.join(dir, "my-plugin"));

      expect(await fs.pathExists(path.join(result.dir, ".claude-plugin", "plugin.json"))).toBe(true);
      expect(await fs.pathExists(path.join(result.dir, "README.md"))).toBe(true);
      expect(await fs.pathExists(path.join(result.dir, "skills", ".gitkeep"))).toBe(true);
      expect(await fs.pathExists(path.join(result.dir, "agents", ".gitkeep"))).toBe(true);
      expect(await fs.pathExists(path.join(result.dir, "commands", ".gitkeep"))).toBe(true);
      expect(await fs.pathExists(path.join(result.dir, "hooks", ".gitkeep"))).toBe(true);

      const pluginJson = JSON.parse(
        await fs.readFile(path.join(result.dir, ".claude-plugin", "plugin.json"), "utf8")
      ) as { name: string; version: string; description: string };
      expect(pluginJson.name).toBe("my-plugin");
      expect(pluginJson.version).toBe("0.1.0");
      expect(pluginJson.description).toBe("demo");

      const readme = await fs.readFile(path.join(result.dir, "README.md"), "utf8");
      expect(readme).toContain("MyPlugin");
      expect(readme).toContain("--plugin-dir");
    });
  });

  it("rejects when target directory is not empty", async () => {
    await withTempCwd(async (dir) => {
      const target = path.join(dir, "my-plugin");
      await fs.ensureDir(target);
      await fs.writeFile(path.join(target, "junk"), "x", "utf8");

      await expect(
        scaffoldPlugin({ name: "my-plugin" })
      ).rejects.toThrow(/not empty/);
    });
  });

  it("overwrites with --force", async () => {
    await withTempCwd(async (dir) => {
      const target = path.join(dir, "my-plugin");
      await fs.ensureDir(target);
      await fs.writeFile(path.join(target, "junk"), "x", "utf8");

      await scaffoldPlugin({ name: "my-plugin", force: true });
      expect(await fs.pathExists(path.join(target, ".claude-plugin", "plugin.json"))).toBe(true);
    });
  });
});

describe("runNew('plugin', ...)", () => {
  it("scaffolds plugin but does not register in manifest", async () => {
    await withTempCwd(async (dir) => {
      await runNew("plugin", "my-plugin", {
        scope: "project",
        force: false,
        description: "test",
      });

      expect(await fs.pathExists(path.join(dir, "my-plugin", ".claude-plugin", "plugin.json"))).toBe(true);

      const manifest = await readManifest("project");
      expect(manifest.entries).toHaveLength(0);
    });
  });
});
