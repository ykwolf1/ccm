export type TemplateVars = Record<string, string | undefined>;

function toPascalCase(s: string): string {
  return s
    .split(/[-_\s]+/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");
}

function toKebabCase(s: string): string {
  return s
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((p) => p.toLowerCase())
    .join("-");
}

export function render(input: string, vars: TemplateVars): string {
  const name = vars.name ?? "";
  const expanded: TemplateVars = {
    ...vars,
    name,
    pascalName: toPascalCase(name),
    kebabName: toKebabCase(name),
    date: vars.date ?? new Date().toISOString().slice(0, 10),
  };
  return input.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const v = expanded[key];
    return v === undefined ? match : v;
  });
}
