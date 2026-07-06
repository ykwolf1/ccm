---
name: code-reviewer
description: Reviews the current diff for bugs, style, and security issues. Use proactively after edits and before commits.
allowed-tools: Read, Grep, Glob, Bash
---

# Code Reviewer

Reviews the current diff for common issues.

## When to use

After the user finishes a code edit and before committing. Trigger when the user says "review this" or after a multi-file change.

## Steps

1. Locate recently modified files via `git status` and `git diff`.
2. For each modified file, read the change and surrounding context.
3. Check for:
   - Bugs: off-by-one, null deref, race conditions, unchecked errors.
   - Security: injection, hardcoded secrets, path traversal.
   - Style: naming, complexity, dead code.
4. Report findings as a prioritized list with `file:line` references.

## Output format

A bulleted list grouped by severity:

- **Blocking** — must fix before merge.
- **Should fix** — worth addressing now.
- **Nitpick** — optional.

End with a one-line verdict: APPROVE / REQUEST_CHANGES / NEEDS_DISCUSSION.
