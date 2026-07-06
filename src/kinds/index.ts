import type { Kind } from "../lib/paths.ts";
import type { KindStrategy } from "./types.ts";
import { skillStrategy } from "./skill.ts";
import { agentStrategy } from "./agent.ts";
import { commandStrategy } from "./command.ts";
import { hookStrategy } from "./hook.ts";

export const STRATEGIES: Partial<Record<Kind, KindStrategy>> = {
  skill: skillStrategy,
  agent: agentStrategy,
  command: commandStrategy,
  hook: hookStrategy,
};

export function getStrategy(kind: Kind): KindStrategy {
  const s = STRATEGIES[kind];
  if (!s) {
    throw new Error(
      `kind "${kind}" is not supported yet. Supported kinds: ${Object.keys(STRATEGIES).join(", ")}`
    );
  }
  return s;
}
