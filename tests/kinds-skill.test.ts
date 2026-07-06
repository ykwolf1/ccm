import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import path from "node:path";
import { skillStrategy } from "../src/kinds/skill.ts";
import { withTempCwd } from "./_helpers.ts";

describe("skillStrategy", () => {
  describe("resolvePaths", () => {
    it("resolves skill directory + SKILL.md", async () => {
      await withTempCwd(async (dir) => {
        const paths = skillStrategy.resolvePaths("project", "summarize");
        expect(paths).toHaveLength(1);
        const rel = path.relative(dir, paths[0]!);
        expect(rel).toBe(".claude/skills/summarize/SKILL.md");
      });
    });
  });

  describe("detectConflict", () => {
    it("reports no conflict when file does not exist", async () => {
      await withTempCwd(async () => {
        const info = await skillStrategy.detectConflict("project", "summarize");
        expect(info.exists).toBe(false);
        expect(info.existingFiles).toEqual([]);
      });
    });

    it("reports conflict when file exists", async () => {
      await withTempCwd(async () => {
        const [file] = skillStrategy.resolvePaths("project", "summarize");
        await fs.ensureDir(file.replace(/\/[^/]+$/, ""));
        await fs.writeFile(file, "pre-existing", "utf8");

        const info = await skillStrategy.detectConflict("project", "summarize");
        expect(info.exists).toBe(true);
        expect(info.existingFiles).toEqual([file]);
      });
    });
  });

  describe("scaffold", () => {
    it("writes SKILL.md with rendered frontmatter", async () => {
      await withTempCwd(async () => {
        const result = await skillStrategy.scaffold({
          name: "summarize",
          scope: "project",
          description: "Summarizes documents.",
        });

        expect(result.files).toEqual(["skills/summarize/SKILL.md"]);
        expect(result.settingsHookPath).toBeNull();

        const [path] = skillStrategy.resolvePaths("project", "summarize");
        const content = await fs.readFile(path, "utf8");
        expect(content).toContain("name: summarize");
        expect(content).toContain("description: Summarizes documents.");
        expect(content).toContain("# Summarize");
        expect(content).toContain("allowed-tools: Read, Grep, Glob");
      });
    });

    it("uses TODO placeholder when description missing", async () => {
      await withTempCwd(async () => {
        await skillStrategy.scaffold({ name: "summarize", scope: "project" });
        const [path] = skillStrategy.resolvePaths("project", "summarize");
        const content = await fs.readFile(path, "utf8");
        expect(content).toContain("TODO: describe when Claude should use this skill");
      });
    });

    it("throws on conflict without --force", async () => {
      await withTempCwd(async () => {
        await skillStrategy.scaffold({ name: "summarize", scope: "project" });
        await expect(
          skillStrategy.scaffold({ name: "summarize", scope: "project" })
        ).rejects.toThrow(/already exists/);
      });
    });

    it("overwrites with --force and warns", async () => {
      await withTempCwd(async () => {
        await skillStrategy.scaffold({ name: "summarize", scope: "project", description: "first" });
        const result = await skillStrategy.scaffold({
          name: "summarize",
          scope: "project",
          description: "second",
          force: true,
        });
        expect(result.warnings.some((w) => w.includes("overwrote"))).toBe(true);

        const [path] = skillStrategy.resolvePaths("project", "summarize");
        const content = await fs.readFile(path, "utf8");
        expect(content).toContain("description: second");
      });
    });
  });
});
