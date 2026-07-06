import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import { runNew } from "../src/commands/new.ts";
import { runList } from "../src/commands/list.ts";
import { readManifest } from "../src/lib/manifest.ts";
import { withTempCwd } from "./_helpers.ts";

describe("runNew + runList integration", () => {
  it("creates skill, agent, command and lists them grouped", async () => {
    await withTempCwd(async () => {
      await runNew("skill", "summarize", { scope: "project", force: false });
      await runNew("agent", "reviewer", {
        scope: "project",
        description: "Code reviewer",
        force: false,
      });
      await runNew("command", "lint", { scope: "project", force: false });

      const m = await readManifest("project");
      expect(m.entries.map((e) => e.id).sort()).toEqual([
        "agent:reviewer",
        "command:lint",
        "skill:summarize",
      ]);

      expect(await fs.pathExists(".claude/skills/summarize/SKILL.md")).toBe(true);
      expect(await fs.pathExists(".claude/agents/reviewer.md")).toBe(true);
      expect(await fs.pathExists(".claude/commands/lint.md")).toBe(true);

      const agentContent = await fs.readFile(".claude/agents/reviewer.md", "utf8");
      expect(agentContent).toContain("name: reviewer");
      expect(agentContent).toContain("description: Code reviewer");
    });
  });

  it("rejects invalid kind", async () => {
    await withTempCwd(async () => {
      await expect(
        runNew("unknown" as never, "foo", { scope: "project", force: false })
      ).rejects.toThrow(/not supported yet/);
    });
  });

  it("rejects invalid name", async () => {
    await withTempCwd(async () => {
      await expect(
        runNew("skill", "Foo Bar", { scope: "project", force: false })
      ).rejects.toThrow(/invalid input/);
    });
  });

  it("updates manifest with files relative to claude root", async () => {
    await withTempCwd(async () => {
      await runNew("skill", "summarize", { scope: "project", force: false });
      const m = await readManifest("project");
      expect(m.entries[0]?.files).toEqual(["skills/summarize/SKILL.md"]);
      expect(m.entries[0]?.source).toBe("scaffold");
      expect(m.entries[0]?.settingsHookPath).toBeNull();
    });
  });

  it("runList does not throw on empty manifest", async () => {
    await withTempCwd(async () => {
      await expect(runList({ scope: "project" })).resolves.toBeUndefined();
    });
  });
});
