import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { setTimeout as delay } from 'node:timers/promises';
import { main } from '../../src/command.js';
import { tree } from '../helpers.js';
import { defaults } from '../../src/core/config.js';
import { IgnoreIndex } from '../../src/core/scan.js';
import { observe } from '../../src/core/watch.js';

afterEach(() => vi.restoreAllMocks());

it('keeps invocations independent and releases process handlers', async () => {
  const signalled = process.listenerCount('SIGINT');
  const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const out = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  const root = await tree({ 'package.json': '[', 'a.ts': ' \n', 'copy.ts': ' \n' });
  const json = path.join(root, 'summary.json');
  expect(
    await main([
      root,
      '--no-git',
      '--fail-on',
      'warnings',
      '--fail-on',
      'duplicates',
      '--output',
      json,
    ]),
  ).toBe(2);
  expect(err.mock.calls.flat().join('')).toContain('warnings, duplicates');
  expect(out).not.toHaveBeenCalled();
  expect(JSON.parse(await readFile(json, 'utf8')).warnings).toHaveLength(1);
  expect(await main(['scan', root, '--no-git', '--limit', '1', '--max-file-lines', '500'])).toBe(0);
  expect(String(out.mock.calls[0]?.[0])).toContain('RepoLens');
  expect(await main(['report', root, '--no-git', '-x', 'summary.json', '-x', 'package.json'])).toBe(
    0,
  );
  expect(JSON.parse(String(out.mock.calls[1]?.[0])).totals.files).toBe(2);
  expect(process.listenerCount('SIGINT')).toBe(signalled);
});

it('rejects incompatible modes before creating files', async () => {
  const root = await tree();
  await expect(main(['watch', root, '-f', 'json'])).rejects.toThrow('--output');
  await expect(main([root, '--force'])).rejects.toThrow('--output');
  await expect(main([root, '--output', 'out.csv'])).rejects.toThrow('infer');
  await expect(main([root, '--output', 'out.md', '-f', 'terminal'])).rejects.toThrow('--format');
  await expect(main([root, '--interactive', '--fail-on', 'versions'])).rejects.toThrow();
});

it('filters ignored events with the last complete rule set and accepts rule changes', async () => {
  const root = await tree({
    '.gitignore': '*.log\n',
    'src/debug.log': 'noise',
    'src/live.ts': 'ok',
    'node_modules/pkg/a.js': '42',
  });
  const request = vi.fn(),
    fail = vi.fn();
  const watcher = observe(root, defaults, undefined, request, fail);
  const index = new IgnoreIndex();
  index.add('', '*.log');
  watcher.setRules(index);
  try {
    await watcher.ready;
    await writeFile(path.join(root, 'src/debug.log'), 'ignored change');
    await writeFile(path.join(root, 'node_modules/pkg/a.js'), 'ignored');
    await delay(300);
    expect(request).not.toHaveBeenCalled();
    await writeFile(path.join(root, '.gitignore'), '');
    await vi.waitFor(() => expect(request).toHaveBeenCalled(), { timeout: 4000 });
    watcher.setRules(new IgnoreIndex());
    request.mockClear();
    await writeFile(path.join(root, 'src/debug.log'), 'included');
    await vi.waitFor(() => expect(request).toHaveBeenCalled(), { timeout: 4000 });
    expect(fail).not.toHaveBeenCalled();
  } finally {
    await watcher.close();
  }
});
