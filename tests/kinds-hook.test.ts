import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import { hookStrategy } from "../src/kinds/hook.ts";
import { settingsPath } from "../src/lib/paths.ts";
import { withTempCwd, readJson } from "./_helpers.ts";

describe("hookStrategy", () => {
  describe("resolvePaths", () => {
    it("resolves .sh file under .claude/hooks/", async () => {
      await withTempCwd(async (dir) => {
        const paths = hookStrategy.resolvePaths("project", "block-rm");
        expect(paths).toHaveLength(1);
        expect(paths[0]?.replace(dir + "/", "")).toBe(".claude/hooks/block-rm.sh");
      });
    });
  });

  describe("scaffold", () => {
    it("errors when event is missing", async () => {
      await withTempCwd(async () => {
        await expect(
          hookStrategy.scaffold({ name: "block-rm", scope: "project" })
        ).rejects.toThrow(/requires --event/);
      });
    });

    it("writes executable script and registers in settings.json", async () => {
      await withTempCwd(async () => {
        const result = await hookStrategy.scaffold({
          name: "block-rm",
          scope: "project",
          event: "PreToolUse",
          matcher: "Bash",
        });

        expect(result.files).toEqual(["hooks/block-rm.sh"]);
        expect(result.settingsHookPath).toBe("hooks.PreToolUse[0].hooks[0]");

        const [scriptPath] = hookStrategy.resolvePaths("project", "block-rm");
        const stat = await fs.stat(scriptPath);
        expect(stat.mode & 0o111).not.toBe(0);

        const content = await fs.readFile(scriptPath, "utf8");
        expect(content).toContain("#!/usr/bin/env bash");
        expect(content).toContain("block-rm");
        expect(content).toContain("PreToolUse");

        const settings = (await readJson(settingsPath("project"))) as {
          hooks: { PreToolUse: Array<{ matcher: string; hooks: Array<{ command: string }> }> };
        };
        expect(settings.hooks.PreToolUse[0]?.matcher).toBe("Bash");
        expect(settings.hooks.PreToolUse[0]?.hooks[0]?.command).toContain("block-rm.sh");
        expect(settings.hooks.PreToolUse[0]?.hooks[0]?.command).toContain(
          "${CLAUDE_PROJECT_DIR}"
        );
      });
    });

    it("writes hook without matcher when matcher is omitted", async () => {
      await withTempCwd(async () => {
        await hookStrategy.scaffold({
          name: "log-stop",
          scope: "project",
          event: "Stop",
        });

        const settings = (await readJson(settingsPath("project"))) as {
          hooks: { Stop: Array<{ matcher?: string; hooks: unknown[] }> };
        };
        expect(settings.hooks.Stop[0]?.matcher).toBeUndefined();
      });
    });

    it("throws on conflict without --force", async () => {
      await withTempCwd(async () => {
        await hookStrategy.scaffold({
          name: "block-rm",
          scope: "project",
          event: "PreToolUse",
        });
        await expect(
          hookStrategy.scaffold({
            name: "block-rm",
            scope: "project",
            event: "PreToolUse",
          })
        ).rejects.toThrow(/already exists/);
      });
    });

    it("overwrites script and registers new hook with --force", async () => {
      await withTempCwd(async () => {
        await hookStrategy.scaffold({
          name: "block-rm",
          scope: "project",
          event: "PreToolUse",
          matcher: "Bash",
        });
        const result = await hookStrategy.scaffold({
          name: "block-rm",
          scope: "project",
          event: "PostToolUse",
          matcher: "Read",
          force: true,
        });

        expect(result.warnings.some((w) => w.includes("overwrote"))).toBe(true);

        const [scriptPath] = hookStrategy.resolvePaths("project", "block-rm");
        const content = await fs.readFile(scriptPath, "utf8");
        expect(content).toContain("PostToolUse");

        const settings = (await readJson(settingsPath("project"))) as {
          hooks: {
            PreToolUse: Array<{ matcher: string }>;
            PostToolUse: Array<{ matcher: string }>;
          };
        };
        expect(settings.hooks.PreToolUse[0]?.matcher).toBe("Bash");
        expect(settings.hooks.PostToolUse[0]?.matcher).toBe("Read");
      });
    });
  });
});
