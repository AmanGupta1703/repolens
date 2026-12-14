import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { it, expect } from 'vitest';
import { tree } from '../helpers.js';
import { defaults } from '../../src/core/config.js';
import { analyze } from '../../src/core/analyze.js';

it('analyzes a mixed-language workspace deterministically', async () => {
  const root = path.resolve('tests/fixtures/market');
  const result = await analyze(root, { ...defaults, git: false });
  expect(result.totals.files).toBe(11);
  expect(result.languages.find((l) => l.name === 'TypeScript')?.files).toBe(3);
  expect(result.dependencies).toMatchObject({
    unique: 6,
    drift: [{ name: 'npm/zod', versions: ['^3.23.0', '^4.0.0'] }],
  });
  expect(result.duplicates.groups[0]?.paths).toEqual([
    'apps/shop/src/money.ts',
    'packages/shared/src/money.ts',
  ]);
  expect(result.quality.total).toBe(1);
  expect(result.git.state).toBe('disabled');
  const again = await analyze(root, { ...defaults, git: false, concurrency: 1 });
  expect({ ...again, generatedAt: result.generatedAt, settings: result.settings }).toEqual(result);
});

it('handles malformed manifests, binary duplicates, and absent Git', async () => {
  const bytes = Buffer.from([0xff, 0, 1]);
  const root = await tree({ 'app/package.json': '{', 'logo.bin': bytes, 'copy.png': bytes });
  const result = await analyze(root, defaults);
  expect(result.git.state).toBe('outside');
  expect(result.totals).toMatchObject({ files: 3, lines: 1, binary: 2 });
  expect(result.duplicates.redundantBytes).toBe(3);
  expect(result.warnings[0]?.path).toBe('app/package.json');
});

it('supports empty directories', async () => {
  const result = await analyze(await tree(), defaults);
  expect(result.languages).toEqual([]);
  expect(result.totals.files).toBe(0);
  expect(result.quality.total).toBe(0);
});

it('handles unborn branches, limited and detached history and path scoping', async () => {
  const root = await tree({ 'service/orders.ts': '1', 'notes.md': 'hello' });
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Dev',
        '-c',
        'user.email=test@example.org',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: root, stdio: 'pipe' },
    );
  git('init', '-b', 'main');
  expect((await analyze(root, defaults)).git).toMatchObject({
    state: 'available',
    commits: 0,
    branch: 'main',
  });
  git('add', '.');
  git('commit', '-m', 'first');
  await writeFile(path.join(root, 'notes.md'), 'new');
  git('commit', '-am', 'docs | <html>');
  expect((await analyze(root, { ...defaults, historyLimit: 1 })).git).toMatchObject({
    branch: 'main',
    commits: 1,
    truncated: true,
    recent: [{ subject: 'docs | <html>' }],
  });
  expect((await analyze(path.join(root, 'service'), defaults)).git).toMatchObject({
    commits: 1,
    truncated: false,
    recent: [{ subject: 'first' }],
  });
  git('commit', '--allow-empty', '-m', 'release marker');
  git('checkout', '--detach');
  expect((await analyze(root, defaults)).git).toMatchObject({
    commits: 3,
    authors: [{ name: 'Dev', commits: 3 }],
    branch: 'detached HEAD',
  });
});
