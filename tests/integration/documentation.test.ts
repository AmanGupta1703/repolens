import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/core/analyze.js';
import { defaults, loadSettings } from '../../src/core/config.js';
import { serialize } from '../../src/output/report.js';

const fixture = path.resolve('tests/fixtures/market');
const sample = 'docs/examples/market.json';
const read = (file: string) => readFileSync(file, 'utf8');

describe('documentation examples', () => {
  it('reproduces both checked-in reports from the market fixture', async () => {
    const report = await analyze(fixture, { ...defaults, git: false });
    const expected = JSON.parse(read(sample));
    expect(Date.parse(expected.generatedAt)).toBeGreaterThan(0);
    const snapshot = { ...report, generatedAt: expected.generatedAt };
    expect(snapshot).toEqual(expected);
    expect(serialize(snapshot, 'markdown')).toEqual(read('docs/examples/market.md'));
    expect(serialize(snapshot, 'json')).toEqual(read(sample));
  });

  it('matches the walkthrough when exclusions are combined', async () => {
    const file = 'docs/examples/shop.json';
    const shop = await analyze(fixture, await loadSettings(fixture, {}, file));
    expect(shop.totals).toMatchObject({ files: 9, lines: 36 });
    expect(shop.dependencies.unique).toBe(4);
    const only = await analyze(
      fixture,
      await loadSettings(fixture, { exclude: ['packages/shared/'] }, file),
    );
    expect(only.totals.files).toBe(7);
    expect(only.duplicates.groups).toEqual([]);
    expect(only.dependencies.drift).toEqual([]);
  });

  it.each([
    ['148', 0],
    ['147', 2],
    ['-1', 1],
    ['oops', 1],
  ])('evaluates a budget of %s bytes', (value, status) => {
    const run = spawnSync(process.execPath, ['docs/examples/budget.mjs', sample, value], {
      encoding: 'utf8',
      timeout: 5000,
    });
    expect(run.status, run.stderr).toBe(status);
  });

  it('keeps the report contract aligned with documented settings and snapshot fields', () => {
    const schema = JSON.parse(read('docs/report-v1.schema.json'));
    const snapshot = JSON.parse(read(sample));
    expect(schema.properties.schemaVersion.const).toEqual(snapshot.schemaVersion);
    expect(schema.required.toSorted()).toEqual(Object.keys(snapshot).sort());
    const config = JSON.parse(read('repolens.schema.json'));
    delete config.properties.$schema;
    expect(schema.properties.settings.properties).toEqual(config.properties);
  });

  it('resolves local Markdown links and section headings', () => {
    const guides = [
      'README.md',
      'CONTRIBUTING.md',
      'SECURITY.md',
      ...readdirSync('docs')
        .filter((f) => f.endsWith('.md'))
        .map((f) => 'docs/' + f),
    ];
    for (const guide of guides) {
      for (const [, link] of read(guide).matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
        if (!link || /^[a-z]+:/i.test(link)) continue;
        const [target, anchor] = link.split('#');
        const file = target ? path.resolve(path.dirname(guide), target) : guide;
        expect(existsSync(file), guide + ' → ' + link).toBe(true);
        if (anchor) {
          const headings = [...read(file).matchAll(/^#+ (.*)$/gm)].map((m) =>
            m[1]!
              .toLowerCase()
              .replace(/[^\w -]/g, '')
              .replaceAll(' ', '-'),
          );
          expect(headings, guide + ' → ' + link).toContain(anchor);
        }
      }
    }
  });
});
