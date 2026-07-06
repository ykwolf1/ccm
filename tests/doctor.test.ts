import { describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import path from "node:path";
import { runDoctor } from "../src/commands/doctor.ts";
import { runInstall } from "../src/commands/install.ts";
import { settingsPath, claudeRoot } from "../src/lib/paths.ts";
import { withTempCwd } from "./_helpers.ts";

describe("runDoctor", () => {
  it("reports all ok when filesystem matches manifest", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });
      await runInstall("agent/explainer", { scope: "project", force: false });

      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await runDoctor({ scope: "project" });
      const out = log.mock.calls.map((c) => c[0]).join("\n");
      log.mockRestore();

      expect(out).toMatch(/✓.*skill:code-reviewer.*1\/1 files/);
      expect(out).toMatch(/✓.*agent:explainer.*1\/1 files/);
      expect(out).toMatch(/Summary: 2 ok, 0 warning\(s\), 0 broken/);
    });
  });

  it("reports broken when an installed file is missing", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });
      await fs.remove(path.join(claudeRoot("project"), "skills", "code-reviewer", "SKILL.md"));

      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await runDoctor({ scope: "project" });
      const out = log.mock.calls.map((c) => c[0]).join("\n");
      log.mockRestore();

      expect(out).toMatch(/✗.*skill:code-reviewer.*all files missing/);
    });
  });

  it("reports orphan files not tracked by manifest", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });

      await fs.ensureDir(path.join(claudeRoot("project"), "skills", "stray"));
      await fs.writeFile(
        path.join(claudeRoot("project"), "skills", "stray", "SKILL.md"),
        "# orphan",
        "utf8"
      );

      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await runDoctor({ scope: "project" });
      const out = log.mock.calls.map((c) => c[0]).join("\n");
      log.mockRestore();

      expect(out).toMatch(/Orphan files/);
      expect(out).toMatch(/skills\/stray\/SKILL\.md/);
    });
  });

  it("reports hook missing from settings.json after manual edit", async () => {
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

      await fs.writeFile(
        settingsPath("project"),
        JSON.stringify({ hooks: {} }, null, 2),
        "utf8"
      );

      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await runDoctor({ scope: "project" });
      const out = log.mock.calls.map((c) => c[0]).join("\n");
      log.mockRestore();

      expect(out).toMatch(/hook:log-bash.*hook missing from settings\.json/);
    });
  });

  it("handles empty manifest gracefully", async () => {
    await withTempCwd(async () => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await runDoctor({ scope: "project" });
      const out = log.mock.calls.map((c) => c[0]).join("\n");
      log.mockRestore();

      expect(out).toMatch(/manifest empty/);
    });
  });
});
