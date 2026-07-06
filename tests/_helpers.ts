import fs from "fs-extra";
import os from "node:os";
import path from "node:path";

export async function withTempCwd<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "ccm-test-"));
  const prev = process.cwd();
  process.chdir(tmp);
  const dir = process.cwd();
  try {
    return await fn(dir);
  } finally {
    process.chdir(prev);
    await fs.remove(tmp);
  }
}

export async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, "utf8"));
}
