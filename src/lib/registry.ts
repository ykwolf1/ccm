import fs from "fs-extra";
import path from "node:path";
import type { Kind } from "./paths.ts";
import { ALL_KINDS } from "./paths.ts";

const REGISTRY_DIR = path.resolve(import.meta.dirname, "../registry");

export function registryDir(): string {
  return REGISTRY_DIR;
}

export interface RegistryEntry {
  kind: Kind;
  name: string;
  path: string;
}

async function findCandidateForKind(kind: Kind, name: string): Promise<string | null> {
  const kindDir = path.join(REGISTRY_DIR, `${kind}s`);

  const dirCandidate = path.join(kindDir, name);
  if (await fs.pathExists(dirCandidate)) {
    const stat = await fs.stat(dirCandidate).catch(() => null);
    if (stat?.isDirectory()) return dirCandidate;
  }

  const mdCandidate = path.join(kindDir, `${name}.md`);
  if (await fs.pathExists(mdCandidate)) {
    const stat = await fs.stat(mdCandidate).catch(() => null);
    if (stat?.isFile()) return mdCandidate;
  }

  if (kind === "hook") {
    const shCandidate = path.join(kindDir, `${name}.sh`);
    if (await fs.pathExists(shCandidate)) return shCandidate;
    const hookDirCandidate = path.join(kindDir, name);
    if (await fs.pathExists(hookDirCandidate)) return hookDirCandidate;
  }

  return null;
}

export async function resolveRegistryEntry(
  name: string,
  kind?: Kind
): Promise<RegistryEntry | null> {
  const kindsToCheck: Kind[] = kind ? [kind] : ([...ALL_KINDS] as Kind[]);

  const matches: RegistryEntry[] = [];
  for (const k of kindsToCheck) {
    const candidate = await findCandidateForKind(k, name);
    if (candidate) matches.push({ kind: k, name, path: candidate });
  }

  if (matches.length === 0) return null;
  if (matches.length > 1) {
    throw new Error(
      `"${name}" exists in multiple kinds: ${matches
        .map((m) => m.kind)
        .join(", ")}. Use --kind to disambiguate.`
    );
  }
  return matches[0]!;
}

export async function listRegistryEntries(): Promise<RegistryEntry[]> {
  const entries: RegistryEntry[] = [];
  for (const kind of ALL_KINDS) {
    const dir = path.join(REGISTRY_DIR, `${kind}s`);
    if (!(await fs.pathExists(dir))) continue;
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        entries.push({ kind, name: entry.name, path: path.join(dir, entry.name) });
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        entries.push({
          kind,
          name: entry.name.replace(/\.md$/, ""),
          path: path.join(dir, entry.name),
        });
      } else if (entry.isFile() && entry.name.endsWith(".sh")) {
        entries.push({
          kind,
          name: entry.name.replace(/\.sh$/, ""),
          path: path.join(dir, entry.name),
        });
      }
    }
  }
  return entries;
}
