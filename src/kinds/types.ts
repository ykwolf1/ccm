import type { Kind, Scope } from "../lib/paths.ts";
import type { ManifestEntry } from "../lib/manifest.ts";

export interface ScaffoldInput {
  name: string;
  scope: Scope;
  description?: string;
  force?: boolean;
  [key: string]: unknown;
}

export interface InstallInput {
  sourcePath: string;
  scope: Scope;
  name?: string;
  force?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CapabilityResult {
  files: string[];
  settingsHookPath?: string | null;
  warnings: string[];
}

export type ScaffoldResult = CapabilityResult;
export type InstallResult = CapabilityResult;

export interface ConflictInfo {
  exists: boolean;
  existingFiles: string[];
}

export interface UninstallResult {
  removedFiles: string[];
  warnings: string[];
}

export interface KindStrategy {
  readonly kind: Kind;
  resolvePaths(scope: Scope, name: string): string[];
  detectConflict(scope: Scope, name: string): Promise<ConflictInfo>;
  scaffold(input: ScaffoldInput): Promise<ScaffoldResult>;
  install(input: InstallInput): Promise<InstallResult>;
  uninstall(entry: ManifestEntry, scope: Scope): Promise<UninstallResult>;
}
