import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import {
  copyFile,
  link,
  lstat,
  mkdir,
  realpath,
  rename,
  unlink,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import type { Report } from '../core/analyze.js';
import { errorCode, errorMessage } from '../core/util.js';
import { html } from './html.js';
import { markdown } from './markdown.js';

export const formats = ['terminal', 'json', 'markdown', 'html'] as const;
export type Format = (typeof formats)[number];

export function inferFormat(file: string): Format | undefined {
  switch (path.extname(file).toLowerCase()) {
    case '.json':
      return 'json';
    case '.md':
    case '.markdown':
      return 'markdown';
    case '.html':
    case '.htm':
      return 'html';
  }
}

export function serialize(report: Report, format: Exclude<Format, 'terminal'>) {
  switch (format) {
    case 'json':
      return JSON.stringify(report, null, 2) + '\n';
    case 'markdown':
      return markdown(report);
    case 'html':
      return html(report);
  }
}

async function checkTarget(target: string, overwrite: boolean) {
  try {
    const info = await lstat(target);
    if (!info.isFile()) throw new Error('Destination must be a regular file');
    if (!overwrite) throw new Error('File exists. Use --force to replace it');
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') throw error;
  }
}

export async function destination(file: string, force: boolean) {
  const parent = path.dirname(path.resolve(file));
  const name = path.basename(file);
  await mkdir(parent, { recursive: true });
  const target = path.join(await realpath(parent), name);
  const prefix = target + '.repolens-tmp-';
  const canonical = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const matches = (p: string) =>
    canonical(p) === canonical(target) || canonical(p).startsWith(canonical(prefix));
  let written = false;
  try {
    await checkTarget(target, force);
  } catch (error) {
    throw new Error(`Cannot write ${file} (${errorMessage(error)})`);
  }
  return {
    matches,
    async write(data: string) {
      const temp = prefix + randomUUID();
      try {
        await writeFile(temp, data, { flag: 'wx', mode: 0o600 });
        if (force || written) {
          await checkTarget(target, true);
          await rename(temp, target);
        } else {
          // Exclusive publication protects a destination that appeared mid-scan.
          try {
            await link(temp, target);
          } catch (error) {
            if (!['EPERM', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP'].includes(errorCode(error)))
              throw error;
            await copyFile(temp, target, constants.COPYFILE_EXCL);
          }
        }
        written = true;
      } catch (error) {
        throw new Error(`Cannot write ${file} (${errorMessage(error)})`);
      } finally {
        await unlink(temp).catch(() => {});
      }
    },
  };
}
