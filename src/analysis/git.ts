import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { compare, errorCode, type Diagnostic } from '../core/util.js';

const exec = promisify(execFile);
interface Commit {
  hash: string;
  author: string;
  date: string;
  subject: string;
}
export interface History {
  state: 'available';
  branch: string;
  commits: number;
  truncated: boolean;
  authors: { name: string; commits: number }[];
  months: { month: string; commits: number }[];
  recent: Commit[];
}
export type Git = History | { state: 'disabled' | 'unavailable' | 'outside' };

export function aggregateHistory(branch: string, log: string, limit: number): History {
  const parts = log.split('\0');
  const authors = new Map<string, number>();
  const months = new Map<string, number>();
  const recent: Commit[] = [];
  const count = Math.floor(parts.length / 4);
  const commits = Math.min(limit, count);
  for (let i = 0; i < commits; i++) {
    const offset = i * 4;
    const author = parts[offset + 1]!;
    const date = parts[offset + 2]!;
    const month = date.slice(0, 7);
    authors.set(author, (authors.get(author) ?? 0) + 1);
    months.set(month, (months.get(month) ?? 0) + 1);
    if (i < 10) recent.push({ hash: parts[offset]!, author, date, subject: parts[offset + 3]! });
  }
  return {
    state: 'available',
    branch,
    commits,
    truncated: count > limit,
    recent,
    authors: [...authors]
      .map(([name, commits]) => ({ name, commits }))
      .sort((a, b) => b.commits - a.commits || compare(a.name, b.name)),
    months: [...months]
      .map(([month, commits]) => ({ month, commits }))
      .sort((a, b) => compare(a.month, b.month)),
  };
}

export async function gitHistory(
  root: string,
  limit: number,
  warnings: Diagnostic[],
  signal?: AbortSignal,
): Promise<Git> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    LC_ALL: 'C',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_ALLOW_PROTOCOL: '',
  };
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_COMMON_DIR',
    'GIT_OBJECT_DIRECTORY',
    'GIT_PREFIX',
  ])
    delete env[key];
  const git = async (...args: string[]) => {
    const result = await exec(
      'git',
      [
        '--no-pager',
        '-c',
        'color.ui=false',
        '-c',
        'core.fsmonitor=false',
        '-c',
        'log.showSignature=false',
        ...args,
      ],
      {
        cwd: root,
        timeout: 15000,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
        env,
        signal,
      },
    );
    return result.stdout;
  };
  try {
    const location = await git('rev-parse', '--is-inside-work-tree', '--show-prefix');
    const [inside, prefix] = location.split(/\r?\n/);
    if (inside !== 'true') return { state: 'outside' };
    const branch = (await git('branch', '--show-current')).trim() || 'detached HEAD';
    try {
      await git('rev-parse', '--verify', '--quiet', 'HEAD');
    } catch (error) {
      if (Number(errorCode(error)) === 1 && branch !== 'detached HEAD')
        return aggregateHistory(branch, '', limit);
      throw error;
    }
    const log = await git(
      'log',
      '--no-patch',
      '--no-notes',
      '--no-show-signature',
      '--no-decorate',
      '--no-ext-diff',
      '--no-textconv',
      '--encoding=UTF-8',
      '-z',
      '--format=%H%x00%an%x00%cI%x00%s',
      '-n',
      String(limit + 1),
      'HEAD',
      // A root-level pathspec would simplify history and drop empty commits.
      '--',
      ...(prefix ? ['.'] : []),
    );
    return aggregateHistory(branch, log, limit);
  } catch (error) {
    signal?.throwIfAborted();
    if (/not a git repository/i.test((error as { stderr?: string }).stderr ?? ''))
      return { state: 'outside' };
    warnings.push({
      path: '.',
      message:
        errorCode(error) === 'ENOENT'
          ? 'Git executable not found'
          : 'Git history unavailable. Check permissions, history size and repository integrity.',
    });
    return { state: 'unavailable' };
  }
}
