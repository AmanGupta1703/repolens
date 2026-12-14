import { Chalk } from 'chalk';
import stringWidth from 'string-width';
import type { Report } from '../core/analyze.js';
import { amount, clip, count, gitSummary, percent, scope, size } from './presentation.js';

interface TerminalOptions {
  width: number;
  color: boolean;
  limit: number;
}
export function terminal(r: Report, { width, color, limit }: TerminalOptions): string {
  const c = new Chalk({ level: color ? 1 : 0 });
  const w = Math.max(16, Math.min(120, width));
  const lines: string[] = [];
  function row(text: string) {
    lines.push(clip(text, w));
  }
  function section(name: string, detail: string) {
    lines.push('', c.cyan.bold(clip(name, w)) + c.dim(clip('  ' + detail, w - stringWidth(name))));
  }
  function more(n: number) {
    if (n > limit) lines.push(c.dim(clip('  + ' + count(n - limit) + ' more', w)));
  }

  const { totals, languages, quality, duplicates, dependencies, git, warnings } = r;
  lines.push(
    c.bold.cyan('RepoLens') + '   ' + c.bold(clip(r.repository, w - 11)),
    c.dim('─'.repeat(w)),
  );
  row(
    `${amount(totals.files, 'file')}  ·  ${amount(totals.lines, 'line')}  ·  ${size(totals.bytes)}  ·  ${count(totals.binary)} binary`,
  );
  section('Languages', 'by lines');
  if (!languages.length) row('  No text files');
  const length = Math.min(18, Math.max(6, ...languages.map((l) => l.name.length)));
  const barWidth = Math.min(28, Math.max(0, w - length - 35));
  for (const lang of languages.slice(0, limit)) {
    const fraction = totals.lines ? lang.lines / totals.lines : 0;
    const filled = Math.round(fraction * barWidth);
    const bar = barWidth
      ? c.cyan('█'.repeat(filled)) + c.dim('░'.repeat(barWidth - filled)) + '  '
      : '';
    const label = '  ' + lang.name.padEnd(length) + '  ';
    const stats =
      percent(lang.lines, totals.lines).padStart(6) +
      '  ' +
      amount(lang.lines, 'line').padStart(13) +
      '  ' +
      amount(lang.files, 'file');
    if (w < 45) row(`  ${lang.name}  ${percent(lang.lines, totals.lines)}`);
    else lines.push(label + bar + clip(stats, w - label.length - (barWidth ? barWidth + 2 : 0)));
  }
  more(languages.length);

  section(
    'Dependencies',
    `${count(dependencies.unique)} unique · ${amount(dependencies.manifests.length, 'manifest')}`,
  );
  if (!dependencies.drift.length)
    row(dependencies.entries.length ? '  No version differences' : '  No declarations found');
  for (const d of dependencies.drift.slice(0, limit))
    row(`  ${d.name}   ${d.versions.join('  ·  ')}`);
  more(dependencies.drift.length);

  section(
    'Duplicates',
    `${amount(duplicates.groups.length, 'group')} · ${size(duplicates.redundantBytes)} redundant`,
  );
  if (!duplicates.groups.length) row('  No duplicate files');
  for (const group of duplicates.groups.slice(0, limit)) {
    row(
      `  ${size(group.redundantBytes)}  ${group.paths[0]}  =  ${group.paths[1]}${group.paths.length > 2 ? '  +' + (group.paths.length - 2) : ''}`,
    );
  }
  more(duplicates.groups.length);

  section('Quality', `${amount(quality.total, 'finding')}`);
  if (!quality.total) row('  All checks clear');
  for (const check of quality.checks) {
    const first = check.examples[0];
    if (first)
      lines.push(
        c.yellow(
          clip(
            `  ${count(check.count).padStart(4)}  ${check.title}  ·  ${first.path}:${first.line}`,
            w,
          ),
        ),
      );
  }

  section('Git', gitSummary(r).replace(/^Git history /, ''));
  if (git.state === 'available' && git.recent[0]) {
    const commit = git.recent[0];
    row(`  ${commit.hash.slice(0, 8)}  ${commit.author}  ·  ${commit.subject}`);
  }
  if (warnings.length) {
    section('Warnings', count(warnings.length));
    for (const warning of warnings.slice(0, limit))
      lines.push(c.yellow(clip(`  ${warning.path}  ${warning.message}`, w)));
    more(warnings.length);
  }
  lines.push('');
  const details = scope(r).split(' · ');
  let footer = '';
  for (const item of details) {
    if (footer && footer.length + item.length + 3 > w) {
      lines.push(c.dim(clip(footer, w)));
      footer = '';
    }
    footer += (footer ? ' · ' : '') + item;
  }
  lines.push(c.dim(clip(footer, w)));
  return lines.join('\n') + '\n';
}
