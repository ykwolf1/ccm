import type { Kind } from "./paths.ts";

export interface NewInput {
  kind: Kind;
  name: string;
  description?: string;
  [key: string]: unknown;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

export function validateName(name: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!name) {
    errors.push("name is required");
  } else if (!NAME_PATTERN.test(name)) {
    errors.push(
      `name "${name}" is invalid: must start with lowercase letter and contain only lowercase letters, digits, and hyphens`
    );
  }

  if (name.startsWith("-") || name.endsWith("-")) {
    errors.push("name cannot start or end with a hyphen");
  }
  if (name.includes("--")) {
    warnings.push("name contains consecutive hyphens; consider simplifying");
  }
  if (name.length > 64) {
    warnings.push("name longer than 64 chars may be truncated by Claude Code");
  }

  return { valid: errors.length === 0, errors, warnings };
}

const DESCRIPTION_MAX = 1024;

export function validateInput(input: NewInput): ValidationResult {
  const nameCheck = validateName(input.name);
  const errors = [...nameCheck.errors];
  const warnings = [...nameCheck.warnings];

  if (input.description && input.description.length > DESCRIPTION_MAX) {
    warnings.push(
      `description longer than ${DESCRIPTION_MAX} chars will be truncated by Claude Code`
    );
  }

  if (input.kind === "agent") {
    const tools = input.tools as unknown;
    if (
      tools !== undefined &&
      !(Array.isArray(tools) && tools.every((t) => typeof t === "string"))
    ) {
      errors.push("agent `tools` must be an array of strings when provided");
    }
    const model = input.model as unknown;
    if (
      model !== undefined &&
      !["sonnet", "opus", "haiku", "inherit", "string"].includes(typeof model) &&
      typeof model !== "string"
    ) {
      errors.push("agent `model` must be a string when provided");
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
