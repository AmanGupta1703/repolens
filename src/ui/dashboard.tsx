import { useMemo, useState } from 'react';
import { Box, Text, render, useInput, useWindowSize, useApp } from 'ink';
import stringWidth from 'string-width';
import type { Report } from '../core/analyze.js';
import {
  clean,
  clip,
  sections,
  summary,
  count,
  gitSummary,
  amount,
  type Section,
} from '../output/presentation.js';

export interface DashboardProps {
  report: Report;
  watch: boolean;
  color: boolean;
  onRefresh: () => void;
  status?: string;
}

function views(r: Report): Section[] {
  return [
    {
      id: 'overview',
      title: 'Overview',
      description: gitSummary(r),
      empty: '',
      columns: ['Metric', 'Value'],
      rows: [
        ...summary(r),
        ['Languages', String(r.languages.length)],
        ['Duplicate groups', String(r.duplicates.groups.length)],
        ['Version differences', String(r.dependencies.drift.length)],
        ['Warnings', String(r.warnings.length)],
        ['Blank lines', count(r.totals.blank)],
        ['Binary files', count(r.totals.binary)],
        ['Excluded entries', count(r.skipped.excluded)],
        ['Oversized files', count(r.skipped.oversized)],
        ['Special entries', count(r.skipped.special)],
        ['Unreadable entries', count(r.skipped.unreadable)],
      ],
    },
    ...sections(r),
  ];
}

function cell(text: string, width: number): string {
  const short = clip(text, width);
  return short + ' '.repeat(Math.max(0, width - stringWidth(short)));
}

function widths(section: Section, total: number) {
  const preferred: number[] = section.columns.map((column) => {
    switch (column) {
      case 'Size':
      case 'Files':
      case 'Lines':
      case 'Blank':
      case 'Share':
      case 'Line':
      case 'Group':
        return 9;
      case 'Commit':
      case 'Date':
      case 'Findings':
      case 'Commits':
        return 12;
      case 'Scope':
        return 13;
      case 'Language':
        return 19;
      case 'Version':
        return 16;
      default:
        return 0;
    }
  });
  const available = total - 2 * (preferred.length - 1);
  const fixed = preferred.reduce((sum, item) => sum + item, 0);
  const flexible = preferred.filter((n) => !n).length;
  if (fixed + flexible * 12 > available)
    return preferred.map(() => Math.floor(available / preferred.length));
  return preferred.map((n) => n || Math.floor((available - fixed) / flexible));
}

export function Dashboard({ report, watch, color, onRefresh, status }: DashboardProps) {
  const { exit } = useApp();
  const { columns, rows } = useWindowSize();
  const all = useMemo(() => views(report), [report]);
  const [id, setId] = useState('overview');
  const [cursor, setCursor] = useState(0);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const index = Math.max(
    0,
    all.findIndex((s) => s.id === id),
  );
  const current = all[index]!;
  const filtered = useMemo(
    () =>
      query
        ? current.rows.filter((row) => row.join(' ').toLowerCase().includes(query.toLowerCase()))
        : current.rows,
    [query, current],
  );
  const selected = Math.max(0, Math.min(cursor, filtered.length - 1));
  const wide = columns >= 96 && rows >= 22;
  const width = Math.max(12, columns - (wide ? 26 : 4));
  const page = Math.max(1, rows - 10);
  const start = Math.floor(selected / page) * page;
  const accent = color ? 'cyan' : undefined;

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      exit();
      return;
    }
    if (editing) {
      if (key.escape) {
        setQuery('');
        setEditing(false);
      } else if (key.return) setEditing(false);
      else if (key.backspace || key.delete) setQuery((q) => [...q].slice(0, -1).join(''));
      else if (!key.ctrl && !key.meta) setQuery((q) => (q + clean(input)).slice(0, 128));
      setCursor(0);
      return;
    }
    if (input === 'q') {
      exit();
      return;
    }
    if (input === 'r') {
      onRefresh();
      return;
    }
    if (key.escape) {
      if (details) setDetails(false);
      else {
        setQuery('');
        setCursor(0);
      }
      return;
    }
    if (input === '/') {
      setEditing(true);
      setDetails(false);
      return;
    }
    if (key.return && filtered.length) {
      setDetails(!details);
      return;
    }
    const step =
      key.leftArrow || input === 'h' || (key.tab && key.shift)
        ? -1
        : key.rightArrow || input === 'l' || key.tab
          ? 1
          : 0;
    if (step || /^[1-9]$/.test(input)) {
      const next = step ? (index + all.length + step) % all.length : Number(input) - 1;
      setId(all[next]!.id);
      setCursor(0);
      setQuery('');
      setDetails(false);
      return;
    }
    const delta =
      key.upArrow || input === 'k'
        ? -1
        : key.downArrow || input === 'j'
          ? 1
          : key.pageUp
            ? -page
            : key.pageDown
              ? page
              : 0;
    if (delta) setCursor(Math.max(0, Math.min(selected + delta, filtered.length - 1)));
    if (key.home || input === 'g') setCursor(0);
    if (key.end || input === 'G') setCursor(Math.max(0, filtered.length - 1));
  });

  if (columns < 36 || rows < 12)
    return <Text>{clip('RepoLens · enlarge terminal · q quit', columns)}</Text>;
  const sizes = widths(current, width - 2);
  const format = (row: string[]) =>
    row
      .map((item, i) => cell(item, sizes[i]!))
      .join('  ')
      .trimEnd();
  const detail = filtered[selected];
  const hint =
    columns >= 83
      ? '← → section   ↑ ↓ row   / filter   enter detail   esc back   r refresh   q quit'
      : columns >= 67
        ? '← → view  ↑ ↓ row  / find  enter detail  esc back  r refresh  q quit'
        : '← → view  ↑ ↓ row  / find  q quit';
  const stamp = report.generatedAt.slice(11, 19) + ' UTC';
  const description = editing || query ? `/ ${query}${editing ? '▏' : ''}` : current.description;
  const label = `${index + 1}/${all.length}  ${current.title}  ·  ${filtered.length ? selected + 1 : 0}/${filtered.length}`;
  return (
    <Box flexDirection="column" width={columns} paddingX={1}>
      <Box justifyContent="space-between">
        <Text bold color={accent}>
          RepoLens <Text color={undefined}>{clip(report.repository, columns - 32)}</Text>
        </Text>
        <Text dimColor>
          {watch ? 'LIVE' : 'SCAN'} {stamp}
        </Text>
      </Box>
      <Text dimColor>{'─'.repeat(columns - 2)}</Text>
      <Box height={rows - 6}>
        {wide && (
          <Box flexDirection="column" width={22} marginTop={1}>
            {all.map((view, i) => (
              <Text key={view.id} color={index === i ? accent : undefined} bold={index === i}>
                {index === i ? '› ' : '  '}
                {view.title}
              </Text>
            ))}
          </Box>
        )}
        <Box flexDirection="column" width={width}>
          <Text color={accent} bold>
            {clip(label, width)}
          </Text>
          <Text dimColor>{clip(description, width)}</Text>
          {details && detail ? (
            <Box flexDirection="column" height={page + 1} overflow="hidden">
              {current.columns.map((name, i) => (
                <Text key={name}>
                  <Text bold color={accent}>
                    {name}{' '}
                  </Text>
                  {clean(detail[i]!)}
                </Text>
              ))}
            </Box>
          ) : (
            <>
              <Text bold>{'  ' + format(current.columns)}</Text>
              {!filtered.length && (
                <Text dimColor>{clip(query ? 'No matching rows' : current.empty, width)}</Text>
              )}
              {filtered.slice(start, start + page).map((row, i) => (
                <Text key={i} inverse={start + i === selected}>
                  {(start + i === selected ? '› ' : '  ') + format(row)}
                </Text>
              ))}
            </>
          )}
        </Box>
      </Box>
      <Text color={color && (status || report.warnings.length) ? 'yellow' : accent}>
        {clip(
          status ||
            `${amount(report.totals.files, 'file')}  ·  ${amount(report.quality.total, 'finding')}  ·  ${amount(report.warnings.length, 'warning')}`,
          columns - 2,
        )}
      </Text>
      <Text dimColor>{'─'.repeat(columns - 2)}</Text>
      <Text>{clip(editing ? 'Type to filter   enter apply   esc clear' : hint, columns - 2)}</Text>
    </Box>
  );
}

export function openDashboard(props: DashboardProps) {
  const app = render(<Dashboard {...props} />, {
    alternateScreen: true,
    interactive: true,
    incrementalRendering: true,
    exitOnCtrlC: false,
  });
  return {
    update: (next: DashboardProps) => app.rerender(<Dashboard {...next} />),
    done: app.waitUntilExit(),
    close: () => app.unmount(),
  };
}
