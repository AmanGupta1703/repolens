import { chmod } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { aggregateHistory, gitHistory } from '../../src/analysis/git.js';
import { defaults } from '../../src/core/config.js';
import { analyze } from '../../src/core/analyze.js';
import { IgnoreIndex } from '../../src/core/scan.js';
import type { Diagnostic } from '../../src/core/util.js';
import { sections } from '../../src/output/presentation.js';
import { tree } from '../helpers.js';

afterEach(() => vi.unstubAllEnvs());

it('uses deterministic ordering for authors and months and preserves delimiters in subjects', async () => {
  const log =
    [
      ['1', 'Dev Z', '2026-02-01T00:00:00Z', 'Unicode → | ok'],
      ['2', 'Dev A', '2026-01-02T00:00:00Z', ''],
      ['3', 'Dev B', '2026-01-01T00:00:00Z', 'first'],
    ]
      .flat()
      .join('\0') + '\0';
  const git = aggregateHistory('main', log, 3);
  expect(git.authors.map((a) => a.name)).toEqual(['Dev A', 'Dev B', 'Dev Z']);
  expect(git.months).toEqual([
    { month: '2026-01', commits: 2 },
    { month: '2026-02', commits: 1 },
  ]);
  const report = await analyze(await tree(), { ...defaults, git: false });
  const views = sections({ ...report, git });
  expect(views.find((s) => s.id === 'git')?.rows[0]?.at(-1)).toBe('Unicode → | ok');
  expect(views.find((s) => s.id === 'authors')?.rows.length).toBe(3);
});

it('returns a warning and retains analytics if git is missing', async () => {
  const root = await tree();
  vi.stubEnv('PATH', root);
  const warnings: Diagnostic[] = [];
  expect(await gitHistory(root, 2, warnings)).toEqual({ state: 'unavailable' });
  expect(warnings[0]?.message).toContain('not found');
});

it('distinguishes similarly named nested directories', () => {
  const index = new IgnoreIndex();
  index.add('', '*.txt');
  index.add('a/b/', '!yes.txt\nout/');
  expect(index.ignores('a/b/c/yes.txt')).toBe(false);
  expect(index.ignores('a/bb/yes.txt')).toBe(true);
  expect(index.ignores('a/b/out/')).toBe(true);
  expect(index.ignores('a/b/outside/')).toBe(false);
});

it('warns for oversized ignore rules without treating them as instructions', async () => {
  const root = await tree({ '.gitignore': '*'.repeat(1048577), 'src/ok.ts': 'x\n' });
  const result = await analyze(root, { ...defaults, git: false, maxFileBytes: 2048 });
  expect(result.skipped.oversized).toBe(1);
  expect(result.totals.files).toBe(1);
  expect(result.warnings[0]?.message).toContain('1 MiB');
});

it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
  'continues past denied files and directories',
  async () => {
    const root = await tree({ denied: 'x', 'hidden/secret': 'x', visible: 'y' });
    const file = path.join(root, 'denied'),
      dir = path.join(root, 'hidden');
    try {
      await chmod(file, 0);
      await chmod(dir, 0);
      const result = await analyze(root, { ...defaults, git: false });
      expect(result.skipped.unreadable).toBe(2);
      expect(result.warnings.map((w) => w.path)).toEqual(['denied', 'hidden/']);
      expect(result.totals.files).toBe(1);
    } finally {
      await chmod(file, 0o600);
      await chmod(dir, 0o700);
    }
  },
);
