import type { Report } from '../core/analyze.js';
import { clean, scope, sections, summary } from './presentation.js';

function escape(value: string) {
  return clean(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]~|#]/g, '\\$&');
}

function table(columns: string[], rows: string[][]): string {
  const row = (cells: string[]) => '| ' + cells.map(escape).join(' | ') + ' |';
  return [row(columns), row(columns.map(() => '---')), ...rows.map(row)].join('\n');
}

export function markdown(r: Report): string {
  const blocks = [
    '# RepoLens · ' + escape(r.repository),
    'Generated ' + r.generatedAt,
    table(['Metric', 'Value'], summary(r)),
    scope(r),
  ];
  for (const section of sections(r)) {
    blocks.push(
      '## ' + section.title,
      escape(section.description),
      section.rows.length ? table(section.columns, section.rows) : section.empty,
    );
  }
  return blocks.join('\n\n') + '\n';
}
