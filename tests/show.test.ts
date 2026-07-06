import { describe, expect, it, vi } from "vitest";
import { runShow } from "../src/commands/show.ts";
import { runInstall } from "../src/commands/install.ts";
import { withTempCwd } from "./_helpers.ts";

describe("runShow", () => {
  it("prints manifest entry and previews first file", async () => {
    await withTempCwd(async () => {
      await runInstall("code-reviewer", { scope: "project", force: false });

      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      try {
        await runShow("skill", "code-reviewer", { scope: "project", lines: 5 });
        const out = log.mock.calls.map((c) => c[0]).join("\n");
        expect(out).toContain("skill:code-reviewer");
        expect(out).toContain("source:");
        expect(out).toContain("installed:");
        expect(out).toContain("--- skills/code-reviewer/SKILL.md ---");
        expect(out).toContain("name: code-reviewer");
        expect(out).toContain("more lines");
      } finally {
        log.mockRestore();
      }
    });
  });

  it("errors when capability is not installed", async () => {
    await withTempCwd(async () => {
      await expect(
        runShow("skill", "nope", { scope: "project" })
      ).rejects.toThrow(/not found/);
    });
  });
});
