import stringWidth from 'string-width';
import type { Report } from '../core/analyze.js';

export function clean(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ');
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
export function clip(text: string, width: number): string {
  if (width <= 0) return '';
  const safe = clean(text);
  if (stringWidth(safe) <= width) return safe;
  let result = '',
    cells = 0;
  for (const { segment } of segmenter.segment(safe)) {
    cells += stringWidth(segment);
    if (cells >= width) break;
    result += segment;
  }
  return result + '…';
}

const formatter = new Intl.NumberFormat('en-US');
export function count(n: number) {
  return formatter.format(n);
}
export function amount(n: number, noun: string, plural = noun + 's') {
  return count(n) + ' ' + (n === 1 ? noun : plural);
}
export function size(n: number) {
  if (n < 1024) return `${n} B`;
  const i = Math.min(4, Math.floor(Math.log2(n) / 10));
  return `${(n / 1024 ** i).toFixed(1)} ${['B', 'KiB', 'MiB', 'GiB', 'TiB'][i]}`;
}
export function percent(n: number, of: number) {
  return (of ? (n * 100) / of : 0).toFixed(1) + '%';
}

export function summary(r: Report): string[][] {
  return [
    ['Files', count(r.totals.files)],
    ['Lines', count(r.totals.lines)],
    ['Size', size(r.totals.bytes)],
    ['Dependencies', count(r.dependencies.unique)],
    ['Duplicate bytes', size(r.duplicates.redundantBytes)],
    ['Quality findings', count(r.quality.total)],
  ];
}
export function scope(r: Report) {
  const { excluded, oversized, special, unreadable } = r.skipped;
  return `${amount(r.totals.blank, 'blank line')} · ${amount(r.totals.binary, 'binary file')} · ${amount(excluded, 'excluded entry', 'excluded entries')} · ${count(oversized)} oversized · ${count(special)} special · ${count(unreadable)} unreadable`;
}

export function gitSummary(r: Report) {
  const g = r.git;
  if (g.state === 'outside') return 'Outside a Git work tree';
  if (g.state !== 'available') return `Git history ${g.state}`;
  return `${g.branch} · ${g.truncated ? 'latest ' : ''}${amount(g.commits, 'commit')} · ${amount(g.authors.length, 'author')}`;
}

export interface Section {
  id: string;
  title: string;
  description: string;
  columns: string[];
  rows: string[][];
  empty: string;
}

export function sections(r: Report): Section[] {
  const { quality, duplicates, dependencies, git, settings } = r;
  const result: Section[] = [
    {
      id: 'languages',
      title: 'Languages',
      description: 'Share of physical lines across UTF-8 text files, including blanks.',
      columns: ['Language', 'Share', 'Lines', 'Blank', 'Files', 'Size'],
      rows: r.languages.map((l) => [
        l.name,
        percent(l.lines, r.totals.lines),
        count(l.lines),
        count(l.blank),
        count(l.files),
        size(l.bytes),
      ]),
      empty: 'No text files.',
    },
    {
      id: 'largest',
      title: 'Largest files',
      description: 'Up to ten files by size, including binary assets.',
      columns: ['Path', 'Size', 'Lines'],
      rows: r.largest.map((f) => [f.path, size(f.bytes), count(f.lines)]),
      empty: 'No files scanned.',
    },
    {
      id: 'quality',
      title: 'Quality checks',
      description: `Limits of ${count(settings.maxLineLength)} characters per line and ${amount(settings.maxFileLines, 'line')} per file.`,
      columns: ['Check', 'Findings'],
      rows: quality.checks.map((c) => [c.title, count(c.count)]),
      empty: 'No checks.',
    },
    {
      id: 'locations',
      title: 'Finding locations',
      description: 'Up to five examples per file and fifty per check.',
      columns: ['Check', 'Path', 'Line'],
      rows: quality.checks.flatMap((c) => c.examples.map((e) => [c.rule, e.path, String(e.line)])),
      empty: 'No quality findings.',
    },
    {
      id: 'duplicates',
      title: 'Duplicate files',
      description: `${amount(duplicates.groups.length, 'group')} · ${size(duplicates.redundantBytes)} beyond one copy of each file. Grouped by SHA-256.`,
      columns: ['Group', 'Path', 'Size'],
      rows: duplicates.groups.flatMap((g, i) =>
        g.paths.map((p) => [String(i + 1), p, size(g.bytes)]),
      ),
      empty: 'No identical non-empty files.',
    },
    {
      id: 'drift',
      title: 'Version differences',
      description: 'Different declarations for the same package may be compatible.',
      columns: ['Package', 'Declared versions'],
      rows: dependencies.drift.map((d) => [d.name, d.versions.join(' · ')]),
      empty: 'No differing version declarations.',
    },
    {
      id: 'dependencies',
      title: 'Dependencies',
      description: `${amount(dependencies.unique, 'unique package')} · ${amount(dependencies.entries.length, 'declaration')} in ${amount(dependencies.manifests.length, 'manifest')}.`,
      columns: ['Package', 'Version', 'Scope', 'Manifest'],
      rows: dependencies.entries.map((e) => [
        e.ecosystem + '/' + e.name,
        e.version,
        e.scope,
        e.manifest,
      ]),
      empty: 'No dependency declarations.',
    },
    {
      id: 'git',
      title: 'Git history',
      description: gitSummary(r),
      columns: ['Commit', 'Date', 'Author', 'Subject'],
      rows:
        git.state === 'available'
          ? git.recent.map((c) => [c.hash.slice(0, 8), c.date.slice(0, 10), c.author, c.subject])
          : [],
      empty: 'No commits to display.',
    },
  ];
  if (git.state === 'available' && git.commits) {
    result.push(
      {
        id: 'authors',
        title: 'Contributors',
        description: 'Grouped by author name within the history sample.',
        columns: ['Author', 'Commits'],
        rows: git.authors.map((a) => [a.name, count(a.commits)]),
        empty: '',
      },
      {
        id: 'activity',
        title: 'Monthly activity',
        description: 'By committer date within the history sample.',
        columns: ['Month', 'Commits'],
        rows: git.months.map((a) => [a.month, count(a.commits)]),
        empty: '',
      },
    );
  }
  result.push({
    id: 'warnings',
    title: 'Warnings',
    description: 'Read errors and incomplete analysis.',
    columns: ['Path', 'Message'],
    rows: r.warnings.map((w) => [w.path, w.message]),
    empty: 'No warnings.',
  });
  return result;
}
