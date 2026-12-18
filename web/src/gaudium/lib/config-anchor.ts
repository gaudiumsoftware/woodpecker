import type { RouteLocationRaw } from 'vue-router';

// The line anchors of a configuration file in the Config tab are prefixed with its name, so the
// files of a pipeline keep their lines apart: `#.woodpecker/build.yaml:L12`.
export function configAnchorPrefix(file: string): string {
  return `${file}:`;
}

export function configLineLocation(file: string, line = 1): RouteLocationRaw {
  return { name: 'repo-pipeline-config', hash: `#${configAnchorPrefix(file)}L${line}` };
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

// The key a line opens, after an optional list dash: `  - name: build` gives `name` and the
// list item value `build`.
function keyOf(line: string): { key: string; dashValue?: string } | undefined {
  let rest = line.trimStart();
  const dash = /^-\s+/.exec(rest);
  if (dash) rest = rest.slice(dash[0].length);

  let key: string;
  let after: string;
  const quote = rest[0];
  if (quote === '"' || quote === "'") {
    const end = rest.indexOf(quote, 1);
    if (end < 0 || rest[end + 1] !== ':') return undefined;
    key = rest.slice(1, end);
    after = rest.slice(end + 2);
  } else {
    const colon = /:(?:\s|$)/.exec(rest);
    if (!colon) return undefined;
    key = rest.slice(0, colon.index).trim();
    after = rest.slice(colon.index + 1);
  }
  if (key === '' || key.startsWith('#')) return undefined;
  return { key, dashValue: dash ? after.trim() || undefined : undefined };
}

// The 1-based line of a linter field (`steps.build.image`, `steps[0].image`) in a YAML file,
// following the keys by indentation without a YAML parser; the deepest key found wins, so an
// unknown leaf still points at its parent. Undefined when not even the first key is there.
export function fieldLine(yaml: string, field: string): number | undefined {
  const segments = field
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter((s) => s !== '');
  const lines = yaml.split('\n');
  let found: number | undefined;
  let from = 0;
  let parentIndent = -1;

  for (const segment of segments) {
    let match: number | undefined;
    let listIndex = 0;
    let childIndent: number | undefined;
    for (let i = from; i < lines.length; i++) {
      const line = lines[i];
      if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
      const indent = indentOf(line);
      if (indent <= parentIndent) break;
      // Only the direct children of the parent key.
      childIndent ??= indent;
      if (indent !== childIndent) continue;
      const key = keyOf(line);
      const isItem = line.trimStart().startsWith('-');
      if (/^\d+$/.test(segment) && isItem) {
        if (listIndex === Number(segment)) {
          match = i;
          break;
        }
        listIndex++;
        continue;
      }
      if (key && (key.key === segment || (key.key === 'name' && key.dashValue === segment))) {
        match = i;
        break;
      }
    }
    if (match === undefined) break;
    found = match;
    parentIndent = indentOf(lines[match]);
    from = match + 1;
  }

  return found === undefined ? undefined : found + 1;
}
