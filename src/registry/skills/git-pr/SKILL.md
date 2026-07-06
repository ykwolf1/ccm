---
name: git-pr
description: Drafts a GitHub pull request from the current branch's commits and diff. Use when the user says "open a PR" or "create a pull request".
allowed-tools: Bash, Read, Grep, Glob
---

# Git PR Drafter

Turns the current branch's commits + diff into a ready-to-review PR.

## When to use

When the user wants to open a PR for the current branch. Trigger phrases: "open a PR", "create a pull request", "ship this branch".

## Steps

1. Identify the base branch (default: `main`, or detect from `git rev-parse --abbrev-ref HEAD` and the upstream).
2. Collect commits: `git log --pretty=format:"- %s" main..HEAD`
3. Collect file list: `git diff --stat main...HEAD`
4. Read the diff to understand what changed and why.
5. Generate the PR body:
   - **Summary** — 1-3 bullets on the why.
   - **Changes** — grouped by area (feat / fix / refactor).
   - **Test plan** — concrete checklist the reviewer can run.
6. Open the PR via `gh pr create --title "..." --body "..."` (or print the command if `gh` is unavailable).

## Output format

A markdown-formatted PR title + body, plus the `gh` command. End with the PR URL if created.

## Guardrails

- Never push `--force` to main/master.
- Skip the PR if there are no commits ahead of base; tell the user why.
- If the diff includes `.env*`, `secrets.*`, or credentials, refuse and warn before creating.
