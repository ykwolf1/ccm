import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import simpleGit from "simple-git";

export function isGitUrl(input: string): boolean {
  return (
    input.startsWith("github:") ||
    input.startsWith("https://") ||
    input.startsWith("git@") ||
    input.startsWith("file://") ||
    input.startsWith("ssh://") ||
    input.endsWith(".git") ||
    /\.git($|\/)/.test(input)
  );
}

export function normalizeGitUrl(input: string): string {
  if (input.startsWith("github:")) {
    return `https://github.com/${input.slice("github:".length)}.git`;
  }
  return input;
}

export interface ClonedRepo {
  dir: string;
  cleanup: () => Promise<void>;
}

export async function cloneToTemp(url: string): Promise<ClonedRepo> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ccm-clone-"));
  const fullUrl = normalizeGitUrl(url);
  try {
    await simpleGit().clone(fullUrl, dir);
  } catch (err) {
    await fs.remove(dir);
    throw new Error(
      `git clone failed for ${fullUrl}: ${(err as Error).message}`
    );
  }
  return {
    dir,
    cleanup: () => fs.remove(dir),
  };
}
