import { describe, expect, it } from "vitest";
import { entryId, readManifest, upsertEntry, removeEntry } from "../src/lib/manifest.ts";
import { manifestPath } from "../src/lib/paths.ts";
import fs from "fs-extra";
import { withTempCwd, readJson } from "./_helpers.ts";

describe("manifest", () => {
  describe("entryId", () => {
    it("joins kind and name with colon", () => {
      expect(entryId("skill", "summarize")).toBe("skill:summarize");
      expect(entryId("agent", "reviewer")).toBe("agent:reviewer");
    });
  });

  describe("readManifest", () => {
    it("returns empty manifest when file does not exist", async () => {
      await withTempCwd(async () => {
        const m = await readManifest("project");
        expect(m.version).toBe(1);
        expect(m.entries).toEqual([]);
      });
    });

    it("reads existing manifest", async () => {
      await withTempCwd(async () => {
        const file = manifestPath("project");
        await fs.ensureDir(file.replace(/\/[^/]+$/, ""));
        await fs.writeFile(
          file,
          JSON.stringify({
            version: 1,
            entries: [{ id: "skill:foo", kind: "skill", name: "foo", scope: "project", source: "scaffold", installedAt: "2026-01-01T00:00:00Z", files: ["skills/foo/SKILL.md"] }],
          }),
          "utf8"
        );
        const m = await readManifest("project");
        expect(m.entries).toHaveLength(1);
        expect(m.entries[0]?.name).toBe("foo");
      });
    });

    it("throws on unsupported version", async () => {
      await withTempCwd(async () => {
        const file = manifestPath("project");
        await fs.ensureDir(file.replace(/\/[^/]+$/, ""));
        await fs.writeFile(file, JSON.stringify({ version: 99, entries: [] }), "utf8");
        await expect(readManifest("project")).rejects.toThrow(/unsupported version/);
      });
    });
  });

  describe("upsertEntry", () => {
    it("appends a new entry", async () => {
      await withTempCwd(async () => {
        await upsertEntry("project", {
          id: "skill:foo",
          kind: "skill",
          name: "foo",
          scope: "project",
          source: "scaffold",
          installedAt: "2026-01-01T00:00:00Z",
          files: ["skills/foo/SKILL.md"],
        });
        const onDisk = await readJson(manifestPath("project")) as { entries: unknown[] };
        expect(onDisk.entries).toHaveLength(1);
      });
    });

    it("replaces entry with same id", async () => {
      await withTempCwd(async () => {
        const base = {
          id: "skill:foo",
          kind: "skill" as const,
          name: "foo",
          scope: "project" as const,
          source: "scaffold",
          installedAt: "2026-01-01T00:00:00Z",
          files: ["skills/foo/SKILL.md"],
        };
        await upsertEntry("project", base);
        await upsertEntry("project", { ...base, source: "git:https://example.com", files: ["skills/foo/SKILL.md", "skills/foo/helper.md"] });

        const m = await readManifest("project");
        expect(m.entries).toHaveLength(1);
        expect(m.entries[0]?.source).toBe("git:https://example.com");
        expect(m.entries[0]?.files).toHaveLength(2);
      });
    });
  });

  describe("removeEntry", () => {
    it("removes by id and returns the removed entry", async () => {
      await withTempCwd(async () => {
        await upsertEntry("project", {
          id: "skill:foo",
          kind: "skill",
          name: "foo",
          scope: "project",
          source: "scaffold",
          installedAt: "2026-01-01T00:00:00Z",
          files: ["skills/foo/SKILL.md"],
        });
        const removed = await removeEntry("project", "skill:foo");
        expect(removed?.name).toBe("foo");
        const m = await readManifest("project");
        expect(m.entries).toHaveLength(0);
      });
    });

    it("returns null when entry does not exist", async () => {
      await withTempCwd(async () => {
        const removed = await removeEntry("project", "skill:nope");
        expect(removed).toBeNull();
      });
    });
  });
});
