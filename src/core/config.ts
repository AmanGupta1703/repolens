import { lstat, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { errorCode, errorMessage, record } from './util.js';

export const limits = {
  concurrency: [1, 64],
  maxFileBytes: [1, 67108864],
  maxLineLength: [1, 100000],
  maxFileLines: [1, 1000000],
  historyLimit: [1, 10000],
} as const;

export type NumericKey = keyof typeof limits;
export interface Settings extends Record<NumericKey, number> {
  exclude: string[];
  gitignore: boolean;
  git: boolean;
  defaults: boolean;
}
export const defaults: Settings = {
  concurrency: 8,
  maxFileBytes: 2 * 1024 * 1024,
  maxLineLength: 120,
  maxFileLines: 500,
  historyLimit: 500,
  exclude: [],
  gitignore: true,
  git: true,
  defaults: true,
};

export function integer(key: NumericKey, value: unknown): number {
  const [min, max] = limits[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${key} must be an integer from ${min} to ${max}`);
  }
  return value;
}

export function validate(value: unknown): Partial<Settings> {
  if (!record(value)) throw new Error('Expected a JSON object');
  const settings: Partial<Settings> = {};
  for (const [key, field] of Object.entries(value)) {
    if (key === '$schema' && typeof field === 'string') continue;
    if (key === 'exclude') {
      if (
        !Array.isArray(field) ||
        field.some((p) => typeof p !== 'string' || !p.trim() || /[\r\n\0]/.test(p))
      ) {
        throw new Error('exclude must be an array of non-empty, single-line patterns');
      }
      settings.exclude = [...field];
    } else if (key === 'gitignore' || key === 'git' || key === 'defaults') {
      if (typeof field !== 'boolean') throw new Error(`${key} must be a boolean`);
      settings[key] = field;
    } else if (Object.hasOwn(limits, key)) {
      const name = key as NumericKey;
      settings[name] = integer(name, field);
    } else {
      throw new Error(`Unknown setting "${key}"`);
    }
  }
  return settings;
}

export async function directory(input: string): Promise<string> {
  try {
    const root = await realpath(input);
    if ((await stat(root)).isDirectory()) return root;
    throw new Error('expected a directory');
  } catch (error) {
    throw new Error(`Cannot scan "${input}" (${errorMessage(error)})`);
  }
}

export async function loadSettings(
  root: string,
  overrides: Partial<Settings> = {},
  config?: string | false,
): Promise<Settings> {
  let fromFile: Partial<Settings> = {};
  if (config !== false) {
    const filename =
      config === undefined ? path.join(root, '.repolens.json') : path.resolve(config);
    try {
      const info = await lstat(filename);
      if (!info.isFile() || info.size > 262144)
        throw new Error('Expected a regular file up to 256 KiB');
      fromFile = validate(JSON.parse((await readFile(filename, 'utf8')).replace(/^\uFEFF/, '')));
    } catch (error) {
      if (config !== undefined || errorCode(error) !== 'ENOENT') {
        throw new Error(`Cannot load ${filename} (${errorMessage(error)})`);
      }
    }
  }
  const flags = validate(overrides);
  return {
    ...defaults,
    ...fromFile,
    ...flags,
    exclude: [...(fromFile.exclude ?? []), ...(flags.exclude ?? [])],
  };
}
