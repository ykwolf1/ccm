import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import path from "node:path";
import { runInstall } from "../src/commands/install.ts";
import { runRemove } from "../src/commands/remove.ts";
import { readManifest, findEntry } from "../src/lib/manifest.ts";
import { settingsPath } from "../src/lib/paths.ts";
import { registryDir } from "../src/lib/registry.ts";
import { withTempCwd, readJson } from "./_helpers.ts";

describe("runInstall — registry sources", () => {
  it("installs a skill by short name", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });

      const m = await readManifest("project");
      expect(m.entries).toHaveLength(1);
      const e = m.entries[0]!;
      expect(e.kind).toBe("skill");
      expect(e.name).toBe("code-reviewer");
      expect(e.source).toBe("registry:skills/code-reviewer");

      expect(await fs.pathExists(".claude/skills/code-reviewer/SKILL.md")).toBe(true);
    });
  });

  it("installs an agent via kind/name", async () => {
    await withTempCwd(async () => {
      await runInstall("agent/explainer", { scope: "project", force: false });
      expect(await fs.pathExists(".claude/agents/explainer.md")).toBe(true);

      const m = await readManifest("project");
      expect(m.entries[0]?.source).toBe("registry:agents/explainer");
    });
  });

  it("installs a command", async () => {
    await withTempCwd(async () => {
      await runInstall("cleanup", { scope: "project", force: false });
      expect(await fs.pathExists(".claude/commands/cleanup.md")).toBe(true);
    });
  });
});

describe("runInstall — local sources", () => {
  it("installs from a local skill directory", async () => {
    await withTempCwd(async () => {
      const src = path.join(registryDir(), "skills", "code-reviewer");
      await runInstall(src, { scope: "project", force: false });

      const m = await readManifest("project");
      expect(m.entries[0]?.source).toContain("local:");
      expect(await fs.pathExists(".claude/skills/code-reviewer/SKILL.md")).toBe(true);
    });
  });

  it("infers kind from parent directory for single files", async () => {
    await withTempCwd(async () => {
      const src = path.join(registryDir(), "agents", "explainer.md");
      await runInstall(src, {
        scope: "project",
        force: false,
        rename: "explainer-2",
      });
      expect(await fs.pathExists(".claude/agents/explainer-2.md")).toBe(true);
    });
  });

  it("rejects single file without kind or parent hint", async () => {
    await withTempCwd(async (dir) => {
      const src = path.join(dir, "lonely.md");
      await fs.writeFile(src, "# nothing", "utf8");
      await expect(
        runInstall(src, { scope: "project", force: false })
      ).rejects.toThrow(/requires --kind/);
    });
  });
});

describe("runInstall — conflict handling", () => {
  it("rejects install when name already exists without --force", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });
      await expect(
        runInstall("code-reviewer", { scope: "project", force: false })
      ).rejects.toThrow(/already exists/);
    });
  });

  it("overwrites with --force", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });
      await expect(
        runInstall("code-reviewer", { scope: "project", force: true })
      ).resolves.toBeUndefined();
    });
  });

  it("upserts manifest entry on reinstall (no duplicates)", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });
      await runInstall("code-reviewer", { scope: "project", force: true });

      const m = await readManifest("project");
      expect(m.entries).toHaveLength(1);
    });
  });
});

describe("runInstall — error paths", () => {
  it("rejects unresolvable source", async () => {
    await withTempCwd(async () => {
      await expect(
        runInstall("does-not-exist-anywhere", { scope: "project", force: false })
      ).rejects.toThrow(/cannot resolve source/);
    });
  });
});

describe("runRemove", () => {
  it("removes a skill, its directory, and manifest entry", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });

      await runRemove("skill", "code-reviewer", { scope: "project" });

      const m = await readManifest("project");
      expect(m.entries).toHaveLength(0);
      expect(await fs.pathExists(".claude/skills/code-reviewer/SKILL.md")).toBe(false);
      expect(await fs.pathExists(".claude/skills/code-reviewer")).toBe(false);
    });
  });

  it("errors when capability is not installed", async () => {
    await withTempCwd(async () => {
      await expect(runRemove("skill", "nope", { scope: "project" })).rejects.toThrow(
        /not found/
      );
    });
  });

  it("removes hook script and settings.json entry, cleaning empty groups", async () => {
    await withTempCwd(async (dir) => {
      const hooksRoot = path.join(dir, "source", "hooks", "log-bash");
      await fs.ensureDir(hooksRoot);
      await fs.writeFile(
        path.join(hooksRoot, "log-bash.sh"),
        "#!/usr/bin/env bash\necho hi\n",
        "utf8"
      );
      await fs.writeFile(
        path.join(hooksRoot, "ccm.json"),
        JSON.stringify({ event: "PreToolUse", matcher: "Bash" }),
        "utf8"
      );

      await runInstall(path.join(dir, "source"), { scope: "project", force: false });

      let settings = (await readJson(settingsPath("project"))) as {
        hooks?: { PreToolUse?: unknown[] };
      };
      expect(settings.hooks?.PreToolUse).toBeDefined();

      const beforeManifest = await readManifest("project");
      const entry = findEntry(beforeManifest, "hook", "log-bash");
      expect(entry).toBeDefined();
      expect(entry?.settingsHookPath).toMatch(/^hooks\.PreToolUse\[/);

      await runRemove("hook", "log-bash", { scope: "project" });

      expect(await fs.pathExists(".claude/hooks/log-bash.sh")).toBe(false);
      settings = (await readJson(settingsPath("project"))) as {
        hooks?: { PreToolUse?: unknown[] };
      };
      expect(settings.hooks?.PreToolUse).toBeUndefined();

      const afterManifest = await readManifest("project");
      expect(afterManifest.entries).toHaveLength(0);
    });
  });
});
