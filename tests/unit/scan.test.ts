import { symlink } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  defaults,
  directory,
  loadSettings,
  validate,
  type Settings,
} from '../../src/core/config.js';
import { scan, type ScanHooks } from '../../src/core/scan.js';
import type { Diagnostic } from '../../src/core/util.js';
import { tree } from '../helpers.js';

async function collect(root: string, settings: Partial<Settings> = {}, hooks?: ScanHooks) {
  const files: string[] = [];
  const warnings: Diagnostic[] = [];
  const skipped = await scan(
    root,
    { ...defaults, ...settings },
    (name) => files.push(name),
    warnings,
    hooks,
  );
  return { files: files.sort(), skipped, warnings };
}

describe('configuration', () => {
  it('merges flags without mutating defaults', async () => {
    const root = await tree({
      '.repolens.json': JSON.stringify({ maxFileLines: 250, git: false, exclude: ['secret/'] }),
    });
    expect(await loadSettings(root, { exclude: ['test/'], maxFileLines: 300 })).toEqual({
      ...defaults,
      git: false,
      maxFileLines: 300,
      exclude: ['secret/', 'test/'],
    });
    expect(await loadSettings(root, {}, false)).toEqual(defaults);
    await expect(loadSettings(root, {}, path.join(root, 'absent'))).rejects.toThrow(/Cannot load/);
  });
  it.each([
    null,
    [],
    { unknown: 2 },
    { git: 0 },
    { exclude: [''] },
    { exclude: [1] },
    { concurrency: 0 },
    { concurrency: 1.3 },
    { maxFileBytes: 1e10 },
    JSON.parse('{"__proto__":1}'),
  ])('rejects invalid settings %j', (data) => {
    expect(() => validate(data)).toThrow();
  });
  it('reports paths that cannot be scanned', async () => {
    const root = await tree({ '.repolens.json': '{' });
    await expect(directory(path.join(root, '.repolens.json'))).rejects.toThrow('directory');
    await expect(directory(path.join(root, 'missing'))).rejects.toThrow('Cannot scan');
    await expect(loadSettings(root)).rejects.toThrow('.repolens.json');
  });
});

describe('filesystem traversal', () => {
  it('respects nested rules, negation, dot files, and prunes excluded trees', async () => {
    const root = await tree({
      '.gitignore': '*.log\n/root.js\n',
      'root.js': '',
      'src/root.js': '',
      '.env.example': '',
      'src/.gitignore': '!keep.log\ncache/\n',
      'src/keep.log': '',
      'src/dump.log': '',
      'src/cache/f': '',
      'lib/keep.log': '',
      'src/node_modules/p/index.js': '',
      'lib/a.ts': '',
      '.git/HEAD': '',
    });
    const { files, skipped } = await collect(root, { exclude: ['lib/'] });
    expect(files).toEqual([
      '.env.example',
      '.gitignore',
      'src/.gitignore',
      'src/keep.log',
      'src/root.js',
    ]);
    expect(skipped.excluded).toBe(6);
    expect((await collect(root, { gitignore: false, defaults: false })).files).toContain(
      'src/node_modules/p/index.js',
    );
    expect((await collect(root, { gitignore: false, defaults: false })).files).not.toContain(
      '.git/HEAD',
    );
  });
  it('accounts for zero byte files, size caps, custom filters and progress', async () => {
    const root = await tree({ one: '1', two: '22', empty: '', report: 'abc' });
    const progress: number[] = [];
    const result = await collect(
      root,
      { maxFileBytes: 1 },
      { skip: (f) => f.endsWith('report'), progress: (n) => progress.push(n) },
    );
    expect(result).toEqual({
      files: ['empty', 'one'],
      skipped: { excluded: 1, oversized: 1, unreadable: 0, special: 0 },
      warnings: [],
    });
    expect(progress).toEqual([1, 2]);
  });
  it('skips directory symlinks including cycles', async () => {
    const root = await tree({ 'src/a.ts': '1' });
    await symlink(root, path.join(root, 'loop'), 'junction');
    expect((await collect(root)).skipped.special).toBe(1);
  });
  it('propagates cancellation and visitor errors', async () => {
    const root = await tree({ file: 'a' });
    await expect(collect(root, {}, { signal: AbortSignal.abort() })).rejects.toThrow();
    await expect(
      scan(
        root,
        defaults,
        () => {
          throw new Error('visitor');
        },
        [],
      ),
    ).rejects.toThrow('visitor');
  });
});
