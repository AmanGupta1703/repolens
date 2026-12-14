import { once } from 'node:events';
import type { Report } from './core/analyze.js';
import { analyze } from './core/analyze.js';
import type { Settings } from './core/config.js';
import { errorMessage } from './core/util.js';
import { IgnoreIndex } from './core/scan.js';
import { observe, RefreshQueue } from './core/watch.js';
import { clean, clip, amount } from './output/presentation.js';
import { destination, serialize, type Format } from './output/report.js';
import { terminal } from './output/terminal.js';
import type { openDashboard } from './ui/dashboard.js';

export const gates = ['quality', 'duplicates', 'warnings', 'versions'] as const;
type Gate = (typeof gates)[number];
export interface Session {
  format: Format;
  output?: string;
  interactive: boolean;
  watch: boolean;
  limit: number;
  force: boolean;
  color: boolean;
  failOn: Gate[];
}

function failures(report: Report, requested: Gate[]) {
  const metrics: Record<Gate, number> = {
    quality: report.quality.total,
    duplicates: report.duplicates.groups.length,
    warnings: report.warnings.length,
    versions: report.dependencies.drift.length,
  };
  return requested.filter((key) => metrics[key] > 0);
}

export async function runSession(
  root: string,
  settings: Settings,
  options: Session,
): Promise<number> {
  const { format, output, interactive, watch, limit, color } = options;
  if (interactive && (!process.stdin.isTTY || !process.stdout.isTTY))
    throw new Error('Dashboard requires an interactive terminal. Use scan for piped output.');
  if (format === 'terminal' && output)
    throw new Error('Choose --format json, markdown or html for file output');
  if (format !== 'terminal' && !output && (watch || interactive))
    throw new Error('Use --output for a report in watch or dashboard mode');
  if ((watch || interactive) && options.failOn.length)
    throw new Error('--fail-on requires a single scan');
  if (options.force && !output) throw new Error('--force requires --output');
  const writer = output ? await destination(output, options.force) : undefined;
  const abort = new AbortController();
  const stopped = Promise.withResolvers<void>();
  let failure: unknown;
  let exitCode = 0;
  let watcher: ReturnType<typeof observe> | undefined;
  let app: ReturnType<typeof openDashboard> | undefined;
  let last: Report | undefined;
  const stop = () => {
    abort.abort();
    stopped.resolve();
  };
  const fatal = (error: unknown) => {
    failure = error;
    stop();
  };
  const interrupt = () => {
    exitCode = 130;
    stop();
  };
  const terminate = () => {
    exitCode = 143;
    stop();
  };
  const props = (report: Report, status?: string) => ({
    report,
    color,
    watch,
    status,
    onRefresh: queue.request,
  });
  const note = (message: string) => process.stderr.write(clean(message) + '\n');

  async function refresh() {
    if (abort.signal.aborted) return;
    if (last && app) app.update(props(last, 'Refreshing…'));
    const progressAllowed = process.stderr.isTTY && !app;
    let files = 0;
    let shown = false;
    const timer = progressAllowed
      ? setInterval(() => {
          shown = true;
          process.stderr.write(
            '\r\x1b[2K' + clip(`RepoLens  Scanning…  ${files} files`, process.stderr.columns || 80),
          );
        }, 120)
      : undefined;
    let report: Report;
    const ignores = new IgnoreIndex();
    try {
      report = await analyze(root, settings, {
        ignores,
        skip: writer?.matches,
        signal: abort.signal,
        progress: (n) => {
          files = n;
        },
      });
    } finally {
      clearInterval(timer);
      if (shown) process.stderr.write('\r\x1b[2K');
    }
    if (abort.signal.aborted) return;
    watcher?.setRules(ignores);
    if (format !== 'terminal') {
      const data = serialize(report, format);
      if (writer) {
        await writer.write(data);
        if (!interactive)
          note(
            `RepoLens  Wrote ${output}  ·  ${amount(report.totals.files, 'file')}  ·  ${amount(report.warnings.length, 'warning')}`,
          );
      } else if (!process.stdout.write(data)) await once(process.stdout, 'drain');
    }
    if (interactive) {
      if (!app) {
        const ui = await import('./ui/dashboard.js');
        if (abort.signal.aborted) return;
        app = ui.openDashboard(props(report));
        app.done.then(() => stop(), fatal);
      } else app.update(props(report));
    } else if (format === 'terminal') {
      const text = terminal(report, { color, width: process.stdout.columns || 100, limit });
      if (watch && process.stdout.isTTY) process.stdout.write('\x1b[2J\x1b[H');
      if (!process.stdout.write(text)) await once(process.stdout, 'drain');
    }
    if (watch && !interactive && !last) note('RepoLens  Watching for changes · Ctrl+C to stop');
    last = report;
    const failed = failures(report, options.failOn);
    if (failed.length) {
      exitCode = 2;
      note('RepoLens  Checks failed · ' + failed.join(', '));
    }
  }

  const queue = new RefreshQueue(refresh, (error) => {
    if (abort.signal.aborted) return;
    if (!last) {
      fatal(error);
      return;
    }
    const message = 'Refresh failed · ' + errorMessage(error);
    if (app) app.update(props(last, message));
    else note(message);
  });

  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  try {
    if (watch) {
      watcher = observe(root, settings, writer?.matches, queue.request, fatal);
      await Promise.race([watcher.ready, stopped.promise]);
    }
    if (!abort.signal.aborted) await queue.run();
    if (watch || interactive) await stopped.promise;
    if (failure) throw failure;
    return exitCode;
  } finally {
    stop();
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', terminate);
    app?.close();
    await Promise.all([queue.close(), watcher?.close(), app?.done]);
  }
}
