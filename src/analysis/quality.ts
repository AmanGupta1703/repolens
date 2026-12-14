import type { Settings } from '../core/config.js';
import { compare } from '../core/util.js';

export const rules = {
  'long-line': 'Line exceeds column limit',
  'trailing-space': 'Trailing whitespace',
  'mixed-indent': 'Mixed tabs and spaces',
  todo: 'TODO or FIXME marker',
  'large-file': 'File exceeds line limit',
  'final-newline': 'Missing final newline',
} as const;

type Rule = keyof typeof rules;
interface Location {
  path: string;
  line: number;
}
export interface Check {
  rule: Rule;
  title: string;
  count: number;
  examples: Location[];
}

// Keep a deterministic sample even when reads complete out of order.
export class Quality {
  private readonly checks = new Map<Rule, Check>();
  constructor() {
    for (const [rule, title] of Object.entries(rules)) {
      this.checks.set(rule as Rule, { rule: rule as Rule, title, count: 0, examples: [] });
    }
  }
  inspect(file: string, text: string, settings: Settings) {
    const local = new Map<Rule, number>();
    const report = (rule: Rule, line: number) => {
      const check = this.checks.get(rule)!;
      check.count++;
      const hits = local.get(rule) ?? 0;
      if (hits < 5) {
        check.examples.push({ path: file, line });
        local.set(rule, hits + 1);
      }
    };
    const enabled =
      !/(^|\/)(?:[^/]+\.lock|go\.sum|(?:package-lock|npm-shrinkwrap)\.json|pnpm-lock\.yaml|[^/]+\.min\.(js|css)|[^/]+\.map)$/i.test(
        file,
      );
    let lines = 0,
      blank = 0;
    const breaks = /\r\n?|\n/g;
    let start = 0;
    while (start < text.length) {
      const match = breaks.exec(text);
      const line = text.slice(start, match?.index ?? text.length);
      lines++;
      if (!line.trim()) blank++;
      if (enabled) {
        if (line.length > settings.maxLineLength) report('long-line', lines);
        if (/[ \t]$/.test(line)) report('trailing-space', lines);
        if (/^(?: +\t|\t+ )/.test(line)) report('mixed-indent', lines);
        if (/\b(?:TODO|FIXME)\b/i.test(line)) report('todo', lines);
      }
      if (!match) break;
      start = breaks.lastIndex;
    }
    if (enabled && text && !/[\r\n]$/.test(text)) report('final-newline', lines);
    if (enabled && lines > settings.maxFileLines) report('large-file', settings.maxFileLines + 1);
    for (const key of local.keys()) {
      const check = this.checks.get(key)!;
      if (check.examples.length > 100) this.trim(check);
    }
    return { lines, blank };
  }

  private trim(check: Check) {
    check.examples.sort((a, b) => compare(a.path, b.path) || a.line - b.line);
    if (check.examples.length > 50) check.examples.length = 50;
  }

  results() {
    const checks = [...this.checks.values()];
    for (const check of checks) this.trim(check);
    return { total: checks.reduce((sum, c) => sum + c.count, 0), checks };
  }
}
