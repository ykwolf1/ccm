#!/usr/bin/env -S npx tsx
import chalk from "chalk";
import { createProgram } from "../src/index.ts";

process.on("unhandledRejection", (err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(chalk.red(`error: ${msg}`));
  process.exit(1);
});

createProgram().parseAsync(process.argv);
