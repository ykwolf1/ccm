import fs from "fs-extra";
import path from "node:path";
import type { Kind, Scope } from "./paths.ts";
import { manifestPath, claudeRoot } from "./paths.ts";

export interface ManifestEntry {
  id: string;
  kind: Kind;
  name: string;
  scope: Scope;
  source: string;
  version?: string;
  installedAt: string;
  files: string[];
  settingsHookPath?: string | null;
}

export interface Manifest {
  version: 1;
  entries: ManifestEntry[];
}

export const EMPTY_MANIFEST: Manifest = { version: 1, entries: [] };

export function entryId(kind: Kind, name: string): string {
  return `${kind}:${name}`;
}

export function findEntry(
  manifest: Manifest,
  kind: Kind,
  name: string
): ManifestEntry | undefined {
  return manifest.entries.find((e) => e.id === entryId(kind, name));
}

export async function readManifest(scope: Scope): Promise<Manifest> {
  const file = manifestPath(scope);
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as Manifest;
    if (parsed.version !== 1 || !Array.isArray(parsed.entries)) {
      throw new Error(`manifest at ${file} has unsupported version or shape`);
    }
    return parsed;
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { ...EMPTY_MANIFEST, entries: [] };
    }
    throw err;
  }
}

export async function writeManifest(scope: Scope, manifest: Manifest): Promise<void> {
  const file = manifestPath(scope);
  await fs.ensureDir(path.dirname(file));
  await fs.writeFile(file, JSON.stringify(manifest, null, 2) + "\n", "utf8");
}

export async function upsertEntry(scope: Scope, entry: ManifestEntry): Promise<void> {
  const manifest = await readManifest(scope);
  const idx = manifest.entries.findIndex((e) => e.id === entry.id);
  if (idx >= 0) {
    manifest.entries[idx] = entry;
  } else {
    manifest.entries.push(entry);
  }
  await writeManifest(scope, manifest);
}

export async function removeEntry(
  scope: Scope,
  id: string
): Promise<ManifestEntry | null> {
  const manifest = await readManifest(scope);
  const idx = manifest.entries.findIndex((e) => e.id === id);
  if (idx < 0) return null;
  const [removed] = manifest.entries.splice(idx, 1);
  await writeManifest(scope, manifest);
  return removed ?? null;
}

export function listEntries(manifest: Manifest): ManifestEntry[] {
  return [...manifest.entries].sort((a, b) =>
    a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind.localeCompare(b.kind)
  );
}

export function entryRelativeFiles(entry: ManifestEntry, scope: Scope): string[] {
  return entry.files.map((f) => path.resolve(claudeRoot(scope), f));
}
