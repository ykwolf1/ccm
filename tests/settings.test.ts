import { describe, expect, it } from "vitest";
import fs from "fs-extra";
import { addHook, readSettings } from "../src/lib/settings.ts";
import { settingsPath } from "../src/lib/paths.ts";
import type { HookHandler } from "../src/lib/settings.ts";
import { withTempCwd, readJson } from "./_helpers.ts";

const CMD_HANDLER: HookHandler = {
  type: "command",
  command: "${CLAUDE_PROJECT_DIR}/.claude/hooks/foo.sh",
};

async function writeSettings(content: string): Promise<void> {
  const file = settingsPath("project");
  await fs.ensureDir(file.replace(/\/[^/]+$/, ""));
  await fs.writeFile(file, content, "utf8");
}

describe("settings.addHook", () => {
  it("creates settings.json when missing", async () => {
    await withTempCwd(async () => {
      const result = await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });
      expect(result.created).toBe(true);
      expect(result.backupPath).toBeNull();
      expect(result.settingsHookPath).toBe("hooks.PreToolUse[0].hooks[0]");

      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: { PreToolUse: Array<{ matcher: string; hooks: HookHandler[] }> };
      };
      expect(onDisk.hooks.PreToolUse[0]?.matcher).toBe("Bash");
      expect(onDisk.hooks.PreToolUse[0]?.hooks[0]?.command).toContain("foo.sh");
    });
  });

  it("merges into existing settings without losing other fields", async () => {
    await withTempCwd(async () => {
      await writeSettings(
        JSON.stringify({ env: { FOO: "bar" }, permissions: { allow: ["Bash(ls:*)"] } })
      );

      await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });

      const onDisk = (await readJson(settingsPath("project"))) as Record<string, unknown>;
      expect(onDisk.env).toEqual({ FOO: "bar" });
      expect(onDisk.permissions).toEqual({ allow: ["Bash(ls:*)"] });
      expect(onDisk.hooks).toBeDefined();
    });
  });

  it("appends to existing matcher group when command differs", async () => {
    await withTempCwd(async () => {
      await writeSettings(
        JSON.stringify({
          hooks: {
            PreToolUse: [
              {
                matcher: "Bash",
                hooks: [{ type: "command", command: "/old/foo.sh" }],
              },
            ],
          },
        })
      );

      const result = await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });

      expect(result.created).toBe(true);
      expect(result.settingsHookPath).toBe("hooks.PreToolUse[0].hooks[1]");

      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: { PreToolUse: Array<{ hooks: HookHandler[] }> };
      };
      expect(onDisk.hooks.PreToolUse[0]?.hooks).toHaveLength(2);
    });
  });

  it("creates new matcher group when matcher differs", async () => {
    await withTempCwd(async () => {
      await writeSettings(
        JSON.stringify({
          hooks: {
            PreToolUse: [
              { matcher: "Bash", hooks: [{ type: "command", command: "/old.sh" }] },
            ],
          },
        })
      );

      const result = await addHook("project", {
        event: "PreToolUse",
        matcher: "Read",
        handler: CMD_HANDLER,
      });

      expect(result.settingsHookPath).toBe("hooks.PreToolUse[1].hooks[0]");
      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: { PreToolUse: Array<{ matcher?: string }> };
      };
      expect(onDisk.hooks.PreToolUse).toHaveLength(2);
    });
  });

  it("is idempotent when adding identical hook", async () => {
    await withTempCwd(async () => {
      await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });
      const second = await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });

      expect(second.created).toBe(false);
      expect(second.warnings.some((w) => w.includes("identical hook"))).toBe(true);

      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: { PreToolUse: Array<{ hooks: HookHandler[] }> };
      };
      expect(onDisk.hooks.PreToolUse[0]?.hooks).toHaveLength(1);
    });
  });

  it("rejects same-command conflict without --force", async () => {
    await withTempCwd(async () => {
      await writeSettings(
        JSON.stringify({
          hooks: {
            PreToolUse: [
              {
                matcher: "Bash",
                hooks: [{ type: "command", command: CMD_HANDLER.command, args: ["--old"] }],
              },
            ],
          },
        })
      );

      await expect(
        addHook("project", {
          event: "PreToolUse",
          matcher: "Bash",
          handler: { type: "command", command: CMD_HANDLER.command, args: ["--new"] },
        })
      ).rejects.toThrow(/already exists.*Use --force/);
    });
  });

  it("overwrites same-command handler with --force", async () => {
    await withTempCwd(async () => {
      await writeSettings(
        JSON.stringify({
          hooks: {
            PreToolUse: [
              {
                matcher: "Bash",
                hooks: [{ type: "command", command: CMD_HANDLER.command, args: ["--old"] }],
              },
            ],
          },
        })
      );

      const result = await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: { type: "command", command: CMD_HANDLER.command, args: ["--new"] },
        force: true,
      });

      expect(result.created).toBe(false);
      expect(result.warnings.some((w) => w.includes("overwrote"))).toBe(true);

      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: { PreToolUse: Array<{ hooks: Array<{ args: string[] }> }> };
      };
      expect(onDisk.hooks.PreToolUse[0]?.hooks[0]?.args).toEqual(["--new"]);
    });
  });

  it("backs up corrupt JSON and starts fresh", async () => {
    await withTempCwd(async () => {
      await writeSettings("{not valid json");

      const result = await addHook("project", {
        event: "PreToolUse",
        matcher: "Bash",
        handler: CMD_HANDLER,
      });

      expect(result.backupPath).not.toBeNull();
      expect(result.warnings.some((w) => w.includes("invalid JSON"))).toBe(true);

      const backupFiles = await fs.readdir(settingsPath("project").replace(/\/[^/]+$/, ""));
      const bak = backupFiles.find((f) => f.startsWith("settings.json.ccm-bak."));
      expect(bak).toBeDefined();

      const onDisk = (await readJson(settingsPath("project"))) as {
        hooks: unknown;
      };
      expect(onDisk.hooks).toBeDefined();
    });
  });

  it("readSettings returns exists=false when missing", async () => {
    await withTempCwd(async () => {
      const r = await readSettings("project");
      expect(r.exists).toBe(false);
      expect(r.raw).toBeNull();
    });
  });

  it("readSettings returns raw text when file exists", async () => {
    await withTempCwd(async () => {
      await writeSettings('{"hooks":{}}');
      const r = await readSettings("project");
      expect(r.exists).toBe(true);
      expect(r.raw).toBe('{"hooks":{}}');
    });
  });
});
