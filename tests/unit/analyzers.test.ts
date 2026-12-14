import { describe, expect, it } from 'vitest';
import { decode, languageFor } from '../../src/analysis/languages.js';
import { Quality } from '../../src/analysis/quality.js';
import { Duplicates } from '../../src/analysis/duplicates.js';
import { Dependencies } from '../../src/analysis/dependencies.js';
import { defaults } from '../../src/core/config.js';
import type { Diagnostic } from '../../src/core/util.js';

describe('language inference', () => {
  it.each([
    ['icons/button.TSX', '', 'TypeScript'],
    ['main.go', '', 'Go'],
    ['Dockerfile.prod', '', 'Dockerfile'],
    ['Makefile', '', 'Makefile'],
    ['scripts/task', '#!/usr/bin/env python3', 'Python'],
    ['run', '#!/bin/sh', 'Shell'],
    ['run', '#!/usr/bin/node', 'JavaScript'],
    ['odd.xyz', 'echo', 'Other'],
  ])('%s %s', (file, text, language) => {
    expect(languageFor(file, text)).toBe(language);
  });
  it('removes UTF-8 BOM and distinguishes binary files', () => {
    expect(decode(Buffer.from('\uFEFFélan'))).toBe('élan');
    expect(decode(Buffer.from([255]))).toBeUndefined();
    expect(decode(Buffer.from([0, 97]))).toBeUndefined();
  });
});

describe('physical lines and quality', () => {
  it.each([
    ['', 0, 0],
    ['\n', 1, 1],
    ['a\r\nb\r\n', 2, 0],
    ['a\rb\r\t', 3, 1],
    ['a\n\nb', 3, 1],
  ])('counts %j', (text, lines, blank) => {
    expect(new Quality().inspect('src/a.ts', text, defaults)).toEqual({ lines, blank });
  });
  it('counts each violation, uses 1-based locations and ignores generated files', () => {
    const q = new Quality();
    const source = ' \tTODO! \r\nabcdef';
    q.inspect('src/app.ts', source, { ...defaults, maxLineLength: 5, maxFileLines: 1 });
    q.inspect('dist/asset.min.js', source, defaults);
    expect(q.results().total).toBe(7);
    for (const check of q.results().checks) {
      expect(check.examples[0]?.path).toBe('src/app.ts');
      expect(check.examples[0]?.line).toBe(
        ['large-file', 'final-newline'].includes(check.rule) ? 2 : 1,
      );
    }
  });
  it('limits examples independently of total and traversal order', () => {
    const q = new Quality();
    for (let i = 100; i >= 0; i--) q.inspect(String(i), 'TODO\n'.repeat(6), defaults);
    const check = q.results().checks.find((c) => c.rule === 'todo')!;
    expect(check.count).toBe(606);
    expect(check.examples).toHaveLength(50);
    expect(check.examples[0]).toEqual({ path: '0', line: 1 });
  });
});

it('hashes identical byte sequences and omits empty files', () => {
  const d = new Duplicates();
  for (const [i, content] of ['café', 'café', 'café', '', '', 'ab', 'ba'].entries())
    d.add(String(i), Buffer.from(content));
  expect(d.results()).toMatchObject({
    redundantBytes: 10,
    groups: [{ paths: ['0', '1', '2'], bytes: 5, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) }],
  });
});

describe('dependency manifests', () => {
  const warnings: Diagnostic[] = [];
  it('recognizes development, optional, peer and runtime scopes', () => {
    const d = new Dependencies();
    d.inspect(
      'package.json',
      JSON.stringify({
        devDependencies: { vite: '^6' },
        optionalDependencies: { sharp: '1' },
        dependencies: { react: '^19' },
        peerDependencies: { zod: '^4' },
      }),
      warnings,
    );
    expect(d.results().entries.map((e) => e.scope)).toEqual(['runtime', 'optional', 'dev', 'peer']);
  });
  it('parses Python extras, normalized names, groups, markers and direct references', () => {
    const d = new Dependencies();
    d.inspect(
      'requirements-dev.txt',
      '-r more.txt\nSome_Pkg[io]>=1.0 ; python_version>"3"\nhttpx @ https://user:token@example.com/pkg\n',
      warnings,
    );
    d.inspect(
      'pyproject.toml',
      '[project]\ndependencies=["some.pkg>=2"]\n[project.optional-dependencies]\ndev=["ruff"]\n[tool.poetry.dependencies]\npython="^3.11"\npendulum={version="^3"}',
      warnings,
    );
    const result = d.results();
    expect(result.unique).toBe(4);
    expect(JSON.stringify(result)).not.toContain('token');
    expect(result.drift).toEqual([{ name: 'PyPI/some-pkg', versions: ['>=1.0', '>=2'] }]);
    expect(result.entries).toContainEqual(
      expect.objectContaining({ name: 'ruff', scope: 'extra/dev' }),
    );
  });
  it('understands Go blocks, Cargo aliases and Composer sections', () => {
    const d = new Dependencies();
    d.inspect(
      'go.mod',
      'module x\nrequire (\n example.com/a v2.0.0 // indirect\n)\nrequire b v1.0.0',
      warnings,
    );
    d.inspect(
      'Cargo.toml',
      '[dependencies]\njson={package="serde_json",version="1"}\n[dev-dependencies]\nrand="0.9"',
      warnings,
    );
    d.inspect(
      'lib/composer.json',
      '{"require":{"php":">=8"},"require-dev":{"phpunit/phpunit":"11"}}',
      warnings,
    );
    expect(d.results().entries.map((e) => [e.name, e.scope])).toEqual([
      ['rand', 'dev'],
      ['serde_json', 'runtime'],
      ['php', 'runtime'],
      ['phpunit/phpunit', 'dev'],
      ['b', 'runtime'],
      ['example.com/a', 'indirect'],
    ]);
    expect(warnings).toEqual([]);
  });
  it.each([
    ['Cargo.toml', '['],
    ['package.json', '{"dependencies":{"valid":"1","x":0}}'],
    ['pyproject.toml', '[project]\ndependencies=3'],
    ['composer.json', undefined],
  ])('diagnoses invalid %s without partial results', (file, text) => {
    const d = new Dependencies();
    const issues: Diagnostic[] = [];
    d.inspect(file, text, issues);
    expect(issues).toHaveLength(1);
    expect(d.results().entries).toEqual([]);
  });
});
