import { constants, type Dirent } from 'node:fs';
import { lstat, open, readdir, readFile } from 'node:fs/promises';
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
const builtins = patterns().add(common);

interface Scope {
  prefix: string;
  rules: Ignore;
}
interface Directory {
  prefix: string;
  scopes: Scope[];
}

export function exclusion(settings: Settings) {
  const extra = patterns().add(settings.exclude);
  return (relative: string) => {
    if (/(^|\/)\.(git|hg|svn)(\/|$)/i.test(relative)) return true;
    const match = extra.test(relative);
    return match.ignored || (settings.defaults && !match.unignored && builtins.ignores(relative));
  };
}

function ignored(scopes: Scope[], relative: string): boolean {
  for (let i = scopes.length - 1; i >= 0; i--) {
    const { prefix, rules } = scopes[i]!;
    const result = rules.test(relative.slice(prefix.length));
    if (result.ignored || result.unignored) return result.ignored;
  }
  return false;
}

export interface ScanHooks {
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
    const { size } = await handle.stat();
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
  const stack: Directory[] = [{ prefix: '', scopes: [] }];
  let files = 0;
  function failure(relative: string, error: unknown) {
    skipped.unreadable++;
    warnings.push({ path: relative, message: `Could not read entry (${errorCode(error)})` });
  }
  while (stack.length) {
    hooks.signal?.throwIfAborted();
    const { prefix, scopes } = stack.pop()!;
    let entries: Dirent[];
    try {
      entries = await readdir(path.join(root, prefix), { withFileTypes: true });
    } catch (error) {
      if (!prefix) throw error;
      failure(prefix, error);
      continue;
    }
    let active = scopes;
    if (settings.gitignore && entries.some((e) => e.name === '.gitignore' && e.isFile())) {
      const relative = prefix + '.gitignore';
      const file = path.join(root, relative);
      try {
        if ((await lstat(file)).size > 1048576) throw new Error('Too large');
        active = scopes.concat({ prefix, rules: patterns().add(await readFile(file, 'utf8')) });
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
        if (skip(relative) || ignored(active, relative) || hooks.skip?.(absolute)) {
          skipped.excluded++;
        } else if (entry.isDirectory()) {
          stack.push({ prefix: relative, scopes: active });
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
