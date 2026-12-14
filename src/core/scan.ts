import { constants, type Dirent } from 'node:fs';
import { open, readdir } from 'node:fs/promises';
import path from 'node:path';
import ignore, { type Ignore } from 'ignore';
import type { Settings } from './config.js';
import { errorCode, type Diagnostic } from './util.js';

const common = [
  'node_modules/',
  'bower_components/',
  'vendor/',
  'dist/',
  'build/',
  'coverage/',
  '.next/',
  '.nuxt/',
  '.cache/',
  'target/',
  '.turbo/',
  '.venv/',
  'venv/',
  '__pycache__/',
  '.pytest_cache/',
  '.gradle/',
  '.idea/',
  '.vscode/',
  '.DS_Store',
  '.repolens-reports/',
];
const patterns = () => ignore({ ignorecase: process.platform === 'win32' });
export function exclusion(settings: Settings) {
  const builtins = patterns().add(common);
  const extra = patterns().add(settings.exclude);
  return (relative: string) => {
    if (/(^|\/)\.(git|hg|svn)(\/|$)/i.test(relative)) return true;
    const match = extra.test(relative);
    return match.ignored || (settings.defaults && !match.unignored && builtins.ignores(relative));
  };
}

// One index per snapshot. Watch events use the last completed scan's rules
// while a new scan builds its replacement, including any new negations.
export class IgnoreIndex {
  private readonly scopes = new Map<string, Ignore>();
  add(prefix: string, source: string) {
    this.scopes.set(prefix, patterns().add(source));
  }
  ignores(relative: string): boolean {
    if (!this.scopes.size) return false;
    let end = relative.length - 1;
    for (;;) {
      const start = relative.lastIndexOf('/', end - 1) + 1;
      const rules = this.scopes.get(relative.slice(0, start));
      if (rules) {
        const result = rules.test(relative.slice(start));
        if (result.ignored || result.unignored) return result.ignored;
      }
      if (!start) return false;
      end = start - 1;
    }
  }
}

export interface ScanHooks {
  ignores?: IgnoreIndex;
  skip?: (absolute: string) => boolean;
  progress?: (files: number) => void;
  signal?: AbortSignal;
}

export interface Skipped {
  excluded: number;
  special: number;
  oversized: number;
  unreadable: number;
}

// Use an opened handle for both metadata and reads. A growing file cannot
// allocate past the configured limit, even if it changes after stat().
async function readBounded(filename: string, limit: number): Promise<Buffer | undefined> {
  const handle = await open(
    filename,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw new Error('Not a regular file');
    const { size } = stat;
    if (size > limit) return;
    const buffer = Buffer.allocUnsafe(size);
    let offset = 0;
    while (offset < size) {
      const { bytesRead } = await handle.read(buffer, offset, size - offset, offset);
      if (!bytesRead) throw new Error('File changed during scan');
      offset += bytesRead;
    }
    return buffer;
  } finally {
    await handle.close();
  }
}

export async function scan(
  root: string,
  settings: Settings,
  visit: (relative: string, data: Buffer) => void,
  warnings: Diagnostic[],
  hooks: ScanHooks = {},
): Promise<Skipped> {
  const skip = exclusion(settings);
  const skipped: Skipped = { excluded: 0, special: 0, oversized: 0, unreadable: 0 };
  const stack = [''];
  const ignores = hooks.ignores ?? new IgnoreIndex();
  let files = 0;
  function failure(relative: string, error: unknown) {
    skipped.unreadable++;
    warnings.push({ path: relative, message: `Could not read entry (${errorCode(error)})` });
  }
  while (stack.length) {
    hooks.signal?.throwIfAborted();
    const prefix = stack.pop()!;
    let entries: Dirent[];
    try {
      entries = await readdir(path.join(root, prefix), { withFileTypes: true });
    } catch (error) {
      if (!prefix) throw error;
      failure(prefix, error);
      continue;
    }
    if (settings.gitignore && entries.some((e) => e.name === '.gitignore' && e.isFile())) {
      const relative = prefix + '.gitignore';
      const file = path.join(root, relative);
      try {
        const data = await readBounded(file, 1048576);
        if (!data) warnings.push({ path: relative, message: 'Ignore rules exceed 1 MiB' });
        else ignores.add(prefix, data.toString('utf8'));
      } catch (error) {
        warnings.push({
          path: relative,
          message: `Could not load ignore rules (${errorCode(error)})`,
        });
      }
    }
    let next = 0;
    async function worker() {
      while (next < entries.length) {
        hooks.signal?.throwIfAborted();
        const entry = entries[next++]!;
        const relative = prefix + entry.name + (entry.isDirectory() ? '/' : '');
        const absolute = path.join(root, relative);
        if (skip(relative) || ignores.ignores(relative) || hooks.skip?.(absolute)) {
          skipped.excluded++;
        } else if (entry.isDirectory()) {
          stack.push(relative);
        } else if (entry.isFile()) {
          let data;
          try {
            data = await readBounded(absolute, settings.maxFileBytes);
          } catch (error) {
            failure(relative, error);
            continue;
          }
          if (!data) {
            skipped.oversized++;
            continue;
          }
          visit(relative, data);
          hooks.progress?.(++files);
        } else {
          skipped.special++;
        }
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(settings.concurrency, entries.length) }, worker),
    );
  }
  return skipped;
}
