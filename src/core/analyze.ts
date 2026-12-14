import path from 'node:path';
import { Dependencies } from '../analysis/dependencies.js';
import { Duplicates } from '../analysis/duplicates.js';
import { gitHistory, type Git } from '../analysis/git.js';
import { decode, languageFor } from '../analysis/languages.js';
import { Quality } from '../analysis/quality.js';
import { type Settings } from './config.js';
import { scan, type ScanHooks } from './scan.js';
import { compare, type Diagnostic } from './util.js';

interface Language {
  name: string;
  files: number;
  bytes: number;
  lines: number;
  blank: number;
}

export type Report = Awaited<ReturnType<typeof analyze>>;
export async function analyze(root: string, settings: Settings, hooks: ScanHooks = {}) {
  const warnings: Diagnostic[] = [];
  const duplicates = new Duplicates();
  const dependencies = new Dependencies();
  const quality = new Quality();
  const languages = new Map<string, Language>();
  const totals = { files: 0, bytes: 0, lines: 0, blank: 0, binary: 0 };
  const largest: { path: string; bytes: number; lines: number }[] = [];
  const visit = (file: string, data: Buffer) => {
    const bytes = data.length;
    totals.files++;
    totals.bytes += bytes;
    duplicates.add(file, data);
    const text = decode(data);
    dependencies.inspect(file, text, warnings);
    let lines = 0;
    if (text === undefined) totals.binary++;
    else {
      const name = languageFor(file, text);
      const lang = languages.get(name) ?? { name, files: 0, bytes: 0, lines: 0, blank: 0 };
      const metrics = quality.inspect(file, text, settings);
      lines = metrics.lines;
      totals.lines += lines;
      totals.blank += metrics.blank;
      lang.files++;
      lang.bytes += bytes;
      lang.lines += lines;
      lang.blank += metrics.blank;
      languages.set(name, lang);
    }
    if (largest.length < 10 || bytes >= largest.at(-1)!.bytes) {
      largest.push({ path: file, bytes, lines });
      largest.sort((a, b) => b.bytes - a.bytes || compare(a.path, b.path));
      if (largest.length > 10) largest.pop();
    }
  };
  const [skipped, git] = await Promise.all([
    scan(root, settings, visit, warnings, hooks),
    settings.git
      ? gitHistory(root, settings.historyLimit, warnings, hooks.signal)
      : Promise.resolve<Git>({ state: 'disabled' }),
  ]);
  return {
    schemaVersion: 1 as const,
    repository: path.basename(root) || root,
    generatedAt: new Date().toISOString(),
    settings,
    totals,
    skipped,
    languages: [...languages.values()].sort(
      (a, b) => b.lines - a.lines || b.bytes - a.bytes || compare(a.name, b.name),
    ),
    largest,
    dependencies: dependencies.results(),
    duplicates: duplicates.results(),
    quality: quality.results(),
    git,
    warnings: warnings.sort((a, b) => compare(a.path, b.path) || compare(a.message, b.message)),
  };
}
