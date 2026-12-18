import { decode, isValid } from 'js-base64';

import type { PipelineConfig } from '~/lib/api/types';

import type { StepYaml, StepYamlIndex } from './model';

// A textual cut of the pipeline YAML, without a YAML parser: enough to show a step's
// block, the anchor it inherits and whether it is detached.

const SECTIONS = ['steps', 'services'];

interface Block {
  start: number;
  end: number; // exclusive
  indent: number;
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function isBlank(line: string): boolean {
  return line.trim() === '';
}

function isComment(line: string): boolean {
  return line.trimStart().startsWith('#');
}

// Same rule as the server (pipeline/frontend/builder/utils.go SanitizePath).
function workflowName(configName: string): string {
  let name = configName.slice(configName.lastIndexOf('/') + 1);
  for (const suffix of ['.yml', '.yaml']) {
    if (name.endsWith(suffix)) name = name.slice(0, -suffix.length);
  }
  return name.startsWith('.') ? name.slice(1) : name;
}

function scalar(raw: string): string {
  const value = raw.trim();
  const quote = value[0];
  if (quote === '"' || quote === "'") {
    const end = value.indexOf(quote, 1);
    return end > 0 ? value.slice(1, end) : value.slice(1);
  }
  const comment = value.search(/\s#/);
  return (comment >= 0 ? value.slice(0, comment) : value).trim();
}

function keyValue(content: string): { key: string; value: string } | undefined {
  const quote = content[0];
  if (quote === '"' || quote === "'") {
    const end = content.indexOf(quote, 1);
    if (end < 0 || content[end + 1] !== ':') return undefined;
    return { key: content.slice(1, end), value: content.slice(end + 2) };
  }
  const match = /^([^:#]+):(?:\s|$)/.exec(content);
  if (!match) return undefined;
  return { key: match[1].trim(), value: content.slice(match[0].length) };
}

// List item content after the dash, or undefined when the line is not a list item.
function afterDash(line: string): string | undefined {
  const content = line.trimStart();
  if (content === '-') return '';
  return content.startsWith('- ') ? content.slice(2).trimStart() : undefined;
}

// The start line plus every following line that is blank or indented deeper.
function cut(lines: string[], start: number, limit = lines.length): Block {
  const indent = indentOf(lines[start]);
  let end = start + 1;
  while (end < limit && (isBlank(lines[end]) || indentOf(lines[end]) > indent)) end++;
  while (end > start + 1 && isBlank(lines[end - 1])) end--;
  return { start, end, indent };
}

function text(lines: string[], block: Block): string {
  return lines
    .slice(block.start, block.end)
    .map((line) => (isBlank(line) ? '' : line.slice(Math.min(block.indent, indentOf(line)))))
    .join('\n');
}

// Keys at the first level of a block, with their raw values.
function props(lines: string[], block: Block): Map<string, string> {
  const result = new Map<string, string>();
  let level: number | undefined;
  const dash = afterDash(lines[block.start]);
  if (dash !== undefined && dash !== '') {
    const kv = keyValue(dash);
    if (kv) {
      result.set(kv.key, kv.value);
      level = lines[block.start].length - dash.length;
    }
  }
  for (let i = block.start + 1; i < block.end; i++) {
    const line = lines[i];
    if (isBlank(line) || isComment(line)) continue;
    level ??= indentOf(line);
    if (indentOf(line) !== level) continue;
    const kv = keyValue(line.trimStart());
    if (kv && !result.has(kv.key)) result.set(kv.key, kv.value);
  }
  return result;
}

function aliases(mergeValue: string | undefined): string[] {
  if (mergeValue === undefined) return [];
  return [...mergeValue.matchAll(/\*([^\s,\]]+)/g)].map((match) => match[1]);
}

function anchorDefinitions(lines: string[]): Map<string, number[]> {
  const result = new Map<string, number[]>();
  lines.forEach((line, i) => {
    if (isBlank(line) || isComment(line)) return;
    let value = afterDash(line) ?? line.trimStart();
    const kv = keyValue(value);
    if (kv) value = kv.value.trimStart();
    if (!value.startsWith('&')) return;
    const name = value.slice(1).split(/\s/)[0];
    if (name === '') return;
    result.set(name, [...(result.get(name) ?? []), i]);
  });
  return result;
}

function sectionItems(lines: string[], header: number): Block[] {
  let end = header + 1;
  let itemIndent: number | undefined;
  let listForm = false;
  for (; end < lines.length; end++) {
    const line = lines[end];
    if (isBlank(line) || isComment(line)) continue;
    if (itemIndent === undefined) {
      itemIndent = indentOf(line);
      listForm = afterDash(line) !== undefined;
    }
    if (indentOf(line) === 0 && !(listForm && itemIndent === 0 && afterDash(line) !== undefined)) break;
  }
  if (itemIndent === undefined) return [];

  const items: Block[] = [];
  for (let i = header + 1; i < end; i++) {
    const line = lines[i];
    if (isBlank(line) || isComment(line) || indentOf(line) !== itemIndent) continue;
    items.push(cut(lines, i, end));
  }
  return items;
}

function stepName(lines: string[], block: Block, listForm: boolean): string | undefined {
  if (listForm) {
    const name = props(lines, block).get('name');
    return name === undefined ? undefined : scalar(name);
  }
  return keyValue(lines[block.start].trimStart())?.key;
}

function indexConfig(yaml: string): Map<string, StepYaml> {
  const lines = yaml.split(/\r?\n/);
  const anchors = anchorDefinitions(lines);
  const steps = new Map<string, StepYaml>();

  const inherited = (block: Block): Block[] => {
    const found: Block[] = [];
    const seen = new Set<number>();
    const visit = (from: Block) => {
      for (const alias of aliases(props(lines, from).get('<<'))) {
        const definition = (anchors.get(alias) ?? []).filter((line) => line < from.start).at(-1);
        if (definition === undefined || seen.has(definition)) continue;
        seen.add(definition);
        const anchorBlock = cut(lines, definition);
        found.push(anchorBlock);
        visit(anchorBlock);
      }
    };
    visit(block);
    return found.sort((a, b) => a.start - b.start);
  };

  lines.forEach((line, header) => {
    const kv = indentOf(line) === 0 ? keyValue(line) : undefined;
    if (!kv || !SECTIONS.includes(kv.key)) return;
    for (const block of sectionItems(lines, header)) {
      const name = stepName(lines, block, afterDash(lines[block.start]) !== undefined);
      if (name === undefined || steps.has(name)) continue;
      const parents = inherited(block);
      const detach = [block, ...parents].map((b) => props(lines, b).get('detach')).find((v) => v !== undefined);
      steps.set(name, {
        text: text(lines, block),
        anchor: parents.length > 0 ? parents.map((b) => text(lines, b)).join('\n\n') : undefined,
        detached: detach !== undefined && scalar(detach) === 'true',
      });
    }
  });
  return steps;
}

export function indexStepBlocks(configs: PipelineConfig[]): StepYamlIndex {
  const index: StepYamlIndex = new Map();
  for (const config of configs) {
    if (!isValid(config.data)) continue;
    let steps: Map<string, StepYaml>;
    try {
      steps = indexConfig(decode(config.data));
    } catch {
      continue;
    }
    if (steps.size > 0) index.set(workflowName(config.name), steps);
  }
  return index;
}

export function stepBlock(index: StepYamlIndex, workflow: string, step: string): StepYaml | undefined {
  return index.get(workflow)?.get(step);
}
