---
description: Removes build artifacts and disposable files. Use cautiously — checks for --dry-run first.
argument-hint: [--dry-run]
allowed-tools: Bash
---

# Cleanup

Removes disposable artifacts from the working tree.

## Arguments

$ARGUMENTS

## Steps

1. If `$ARGUMENTS` contains `--dry-run`, list what would be removed and **exit without deleting**.
2. Otherwise, remove:
   - `node_modules/`
   - `dist/`, `build/`, `out/`
   - `*.log`, `.DS_Store`
   - `coverage/`, `.next/`, `.turbo/`
3. Report files removed and approximate disk space freed.

## Safety

Never delete: `.git/`, `.env*`, `package.json`, source files. If unsure about a path, skip it and report.
