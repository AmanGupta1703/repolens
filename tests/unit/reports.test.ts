import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { it, expect, describe, beforeAll } from 'vitest';
import stringWidth from 'string-width';
import { analyze, type Report } from '../../src/core/analyze.js';
import { defaults } from '../../src/core/config.js';
import { clip, size, percent, sections } from '../../src/output/presentation.js';
import { destination, inferFormat, serialize } from '../../src/output/report.js';
import { terminal } from '../../src/output/terminal.js';
import { tree } from '../helpers.js';

let report: Report;
beforeAll(async () => {
  report = await analyze(path.resolve('tests/fixtures/market'), { ...defaults, git: false });
  report.repository = '<script>alert("x")</script> | [link](x)\u001b[2J\n';
  report.warnings.push({ path: 'x|y', message: '<img src="foo">' });
});

describe('report serialization', () => {
  it('round trips the entire JSON object without terminal formatting', () => {
    const json = serialize(report, 'json');
    expect(JSON.parse(json)).toEqual(report);
    expect(json).not.toContain('\u001b');
  });
  it('escapes markup and control characters in self-contained HTML', () => {
    const html = serialize(report, 'html');
    expect(html).not.toMatch(/<script|<img|\u001b/);
    expect(html).toContain('&lt;img');
    expect(html).toContain("default-src 'none'");
    for (const section of sections(report)) expect(html).toContain('id="' + section.id + '"');
  });
  it('escapes Markdown table delimiters and link syntax', () => {
    const md = serialize(report, 'markdown');
    expect(md).toContain('x\\|y');
    expect(md).not.toMatch(/<script|\[link\]|\u001b/);
    expect(md).toContain('## Dependencies');
  });
  it.each([18, 38, 48, 80, 120])(
    'respects a %i column budget without control injection',
    (width) => {
      const output = terminal(report, { width, color: false, limit: 3 });
      expect(output).not.toContain('\u001b');
      expect(output).toContain('RepoLens');
      for (const line of output.split('\n')) expect(stringWidth(line)).toBeLessThanOrEqual(width);
    },
  );
  it('handles wide graphemes, zero lines and file units', () => {
    expect(clip('東京foo', 4)).toBe('東…');
    expect(clip('🎉party', 3)).toBe('🎉…');
    expect(percent(1, 0)).toBe('0.0%');
    expect(size(2048)).toBe('2.0 KiB');
    expect(terminal(report, { width: 90, color: true, limit: 5 })).toContain('\x1b[');
  });
  it('infers report formats', () => {
    expect(['a.json', 'doc.md', 'REPORT.HTML', 'a.xyz'].map(inferFormat)).toEqual([
      'json',
      'markdown',
      'html',
      undefined,
    ]);
  });
});

describe('output files', () => {
  it('creates parent directories and refreshes only its own output', async () => {
    const root = await tree();
    const file = path.join(root, 'reports', 'report.md');
    const writer = await destination(file, false);
    await writer.write('one');
    await writer.write('two');
    expect(writer.matches(file)).toBe(true);
    expect(await readFile(file, 'utf8')).toBe('two');
    expect(await readdir(path.dirname(file))).toEqual(['report.md']);
    await expect(destination(file, false)).rejects.toThrow('--force');
    await (await destination(file, true)).write('three');
    expect(await readFile(file, 'utf8')).toBe('three');
    await expect(destination(root, true)).rejects.toThrow('regular file');
  });
  it('refuses a file created between validation and first publication', async () => {
    const file = path.join(await tree(), 'out.json');
    const writer = await destination(file, false);
    await writeFile(file, 'preserve me');
    await expect(writer.write('oops')).rejects.toThrow('Cannot write');
    expect(await readFile(file, 'utf8')).toBe('preserve me');
  });
});
