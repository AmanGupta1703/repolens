import { spawnSync, spawn } from 'node:child_process';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tree } from '../helpers.js';
import type { Report } from '../../src/core/analyze.js';

const bin = path.resolve('dist/cli.js');
const fixture = path.resolve('tests/fixtures/market');
function cli(...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], {
    encoding: 'utf8',
    timeout: 10000,
    env: { ...process.env, NO_COLOR: '1' },
  });
}

describe('compiled command', () => {
  it('shows usage and version', () => {
    expect(cli('--help').stdout).toContain('repolens dashboard');
    expect(cli('--version').stdout).toMatch(/^\d+\.\d+\.\d+/);
  });
  it('accepts a path without an explicit subcommand and stays plain in a pipe', () => {
    const result = cli(fixture, '--no-git', '--limit', '1');
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).not.toContain('\x1b');
    expect(result.stdout).toContain('11 files');
    expect(result.stdout).toContain('+ 6 more');
    expect(result.stdout).toContain('npm/zod');
  });
  it('outputs only parseable JSON to stdout on a policy failure', () => {
    const result = cli(
      'report',
      fixture,
      '--no-git',
      '--fail-on',
      'quality',
      '--fail-on',
      'versions',
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('quality, versions');
    expect(JSON.parse(result.stdout)).toMatchObject({
      schemaVersion: 1,
      repository: 'market',
      git: { state: 'disabled' },
    });
  });
  it('combines config and repeated CLI rules and supports bypass', async () => {
    const root = await tree({
      'a.ts': '1\n',
      'b.js': '2\n',
      'c.css': '3\n',
      '.repolens.json': '{"git":false,"maxFileLines":8,"exclude":["a.ts"]}\n',
    });
    const { stdout } = cli(
      'scan',
      root,
      '-f',
      'json',
      '-x',
      '*.js',
      '-x',
      '*.css',
      '--max-file-lines',
      '9',
    );
    expect(JSON.parse(stdout)).toMatchObject({
      settings: { git: false, maxFileLines: 9 },
      totals: { files: 1 },
    });
    expect(JSON.parse(cli(root, '--no-config', '-f', 'json').stdout).totals.files).toBe(4);
  });
  it('writes Markdown and HTML and refuses accidental replacement', async () => {
    const root = await tree({ 'hello.py': 'pass\n' });
    const html = path.join(root, 'summary.html');
    expect(cli(root, '-o', html).status).toBe(0);
    expect(await readFile(html, 'utf8')).toContain('Python');
    expect(cli(root, '-o', html).status).toBe(1);
    expect(cli(root, '-o', html, '--force').stderr).toContain('1 file');
    expect(cli(root, '-f', 'markdown', '-x', '*.html').stdout).toContain('## Languages');
  });
  it.each([
    [['--concurrency', '100'], 'integer'],
    [['--fail-on', 'all'], 'Expected'],
    [['--format', 'csv'], 'invalid'],
    [['--wat'], 'unknown option'],
    [['dashboard'], 'interactive terminal'],
    [['watch', '-f', 'json'], '--output'],
    [['--force'], '--output'],
    [['-o', 'report.jpg'], 'infer'],
    [['-o', 'summary.md', '-f', 'terminal'], '--format'],
    [['watch', '--fail-on', 'warnings'], 'single scan'],
    [['--config', 'not-a-config.json'], 'Cannot load'],
    [['missing-directory-inside-repolens'], 'Cannot scan'],
  ] as const)('reports invalid usage or input (%j)', (args, expected) => {
    const result = cli(...args);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(expected);
    expect(result.stderr).not.toContain('at file:');
  });
});

it('refreshes after changes and deletion without watching its own report', async () => {
  const root = await tree({ 'base.ts': '42\n' });
  const file = path.join(root, 'live.json');
  const source = path.join(root, 'added.ts');
  const child = spawn(process.execPath, [bin, 'watch', root, '-o', file, '--no-git'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stderr.on('data', (data) => {
    log += data;
  });
  const snapshot = async () => JSON.parse(await readFile(file, 'utf8')) as Report;
  const closed = once(child, 'close');
  const timeout = { timeout: 5000, interval: 50 };
  try {
    await vi.waitFor(() => expect(log).toContain('Watching'), timeout);
    expect((await snapshot()).totals.files).toBe(1);
    await writeFile(source, '42\n');
    await vi.waitFor(
      async () => expect((await snapshot()).duplicates.groups).toHaveLength(1),
      timeout,
    );
    await unlink(source);
    await vi.waitFor(async () => expect((await snapshot()).totals.files).toBe(1), timeout);
    await delay(300);
    const stamp = (await snapshot()).generatedAt;
    await delay(500);
    expect((await snapshot()).generatedAt).toBe(stamp);
  } finally {
    child.kill('SIGTERM');
    const [status] = await closed;
    if (process.platform !== 'win32') expect(status).toBe(143);
  }
});
