import path from 'node:path';
import { watch } from 'chokidar';
import type { Settings } from './config.js';
import { exclusion, IgnoreIndex } from './scan.js';

// One owner of the scan and publication lifecycle. Changes arriving during
// a scan mark it dirty, without spawning more simultaneous scans.
export class RefreshQueue {
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private pending = false;
  private closed = false;

  constructor(
    private readonly job: () => Promise<void>,
    private readonly onError: (e: unknown) => void,
    private readonly delay = 180,
  ) {}

  request = () => {
    if (this.closed) return;
    this.pending = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), this.delay);
  };

  run() {
    if (this.closed) return;
    if (this.running) {
      this.pending = true;
      return this.running;
    }
    clearTimeout(this.timer);
    this.pending = false;
    this.running = Promise.resolve()
      .then(this.job)
      .catch(this.onError)
      .finally(() => {
        this.running = undefined;
        if (this.pending) this.request();
      });
    return this.running;
  }

  async close() {
    this.closed = true;
    clearTimeout(this.timer);
    await this.running;
  }
}

export function observe(
  root: string,
  settings: Settings,
  skip: ((absolute: string) => boolean) | undefined,
  request: () => void,
  fail: (error: unknown) => void,
) {
  const exclude = exclusion(settings);
  let rules = new IgnoreIndex();
  const normalize = (filename: string) => path.relative(root, filename).split(path.sep).join('/');
  const watcher = watch(root, {
    ignoreInitial: true,
    followSymlinks: false,
    atomic: 100,
    ignored: (filename, stat) => {
      const relative = normalize(filename);
      if (!relative || relative.startsWith('../') || relative === '..') return false;
      if (skip?.(filename)) return true;
      if (settings.git && (relative === '.git' || relative.startsWith('.git/'))) {
        return !/^\.git(?:\/(?:HEAD|packed-refs|refs(?:\/.*)?))?$/.test(relative);
      }
      return exclude(relative + (stat?.isDirectory() ? '/' : ''));
    },
  });
  watcher.on('error', fail).on('all', (event, filename) => {
    const relative = normalize(filename);
    const dir = event === 'addDir' || event === 'unlinkDir';
    const name = path.basename(filename);
    if (
      !relative ||
      name === '.gitignore' ||
      relative.startsWith('.git/') ||
      !rules.ignores(relative + (dir ? '/' : ''))
    )
      request();
  });
  return {
    setRules: (index: IgnoreIndex) => {
      rules = index;
    },
    ready: new Promise<void>((resolve) => watcher.once('ready', resolve)),
    close: () => watcher.close(),
  };
}
