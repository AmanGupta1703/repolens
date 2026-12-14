import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { analyze } from '../src/core/analyze.js';
import { defaults } from '../src/core/config.js';

const small = process.argv.includes('--smoke');
const repeats = small ? 2 : 5;
const cases = small
  ? [{ files: 200, lines: 15 }]
  : [
      { files: 3000, lines: 20 },
      { files: 150, lines: 5000 },
    ];

async function generate(root: string, files: number, lines: number) {
  const body = 'export const greeting = "Hello, repository";\n'.repeat(lines - 1);
  await mkdir(path.join(root, 'node_modules'));
  await writeFile(path.join(root, 'node_modules', 'ignored.js'), 'ignored');
  for (let i = 0; i < files; i += 50) {
    const dir = path.join(root, 'packages', String(i / 50), 'src');
    await mkdir(dir, { recursive: true });
    await Promise.all(
      Array.from({ length: 50 }, (_, index) => {
        const id = i + index;
        const content = `// module ${id % 10 === 0 ? 'shared' : id}\n` + body;
        return writeFile(path.join(dir, id + '.ts'), content);
      }),
    );
  }
}

async function measure(root: string, files: number, lines: number, concurrency: number) {
  const timings: number[] = [];
  let bytes = 0;
  for (let i = 0; i <= repeats; i++) {
    const start = performance.now();
    const r = await analyze(root, { ...defaults, git: false, concurrency });
    const elapsed = performance.now() - start;
    if (i !== 0) timings.push(elapsed);
    assert.equal(r.totals.files, files);
    assert.equal(r.totals.lines, files * lines);
    assert.equal(r.warnings.length, 0);
    assert.equal(r.duplicates.groups.length, 1);
    assert.equal(r.duplicates.groups[0]!.paths.length, files / 10);
    assert.equal(r.quality.total, lines > defaults.maxFileLines ? files : 0);
    bytes = r.totals.bytes;
  }
  const sorted = timings.toSorted((a, b) => a - b);
  const median = (sorted[Math.floor((repeats - 1) / 2)]! + sorted[Math.floor(repeats / 2)]!) / 2;
  return {
    files,
    linesPerFile: lines,
    concurrency,
    medianMs: +median.toFixed(1),
    minMs: +sorted[0]!.toFixed(1),
    maxMs: +sorted.at(-1)!.toFixed(1),
    filesPerSec: Math.round((files * 1000) / median),
    MiBPerSec: +(((bytes / 1048576) * 1000) / median).toFixed(1),
  };
}

const results = [];
for (const { files, lines } of cases) {
  const root = await mkdtemp(path.join(tmpdir(), 'repolens-bench-'));
  try {
    await generate(root, files, lines);
    for (const concurrency of small ? [8] : [1, 8, 32])
      results.push(await measure(root, files, lines, concurrency));
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
console.log(
  JSON.stringify(
    {
      node: process.version,
      os: process.platform,
      arch: process.arch,
      repeats,
      peakRssMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(1),
      results,
    },
    null,
    2,
  ),
);
