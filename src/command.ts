import { createRequire } from 'node:module';
import { Command, InvalidArgumentError, Option } from 'commander';
import { directory, integer, loadSettings, type NumericKey, type Settings } from './core/config.js';
import { errorMessage } from './core/util.js';
import { formats, inferFormat, type Format } from './output/report.js';
import { gates, runSession, type Session } from './session.js';

const version: string = createRequire(import.meta.url)('../package.json').version;

interface Flags extends Partial<Settings>, Partial<Omit<Session, 'format'>> {
  config?: string | false;
  format?: Format;
}

function numberOption(key: NumericKey) {
  return (value: string) => {
    try {
      return integer(key, /^\d+$/.test(value) ? Number(value) : NaN);
    } catch (error) {
      throw new InvalidArgumentError(errorMessage(error));
    }
  };
}

function collect(value: string, previous: string[] = []) {
  return [...previous, value];
}

export async function main(argv: string[]): Promise<number> {
  const program = new Command();
  let status = 0;
  program
    .name('repolens')
    .description('Analyze a local software repository. Defaults to scanning the current directory.')
    .usage('[command] [directory] [options]')
    .version(version, '-V, --version')
    .showHelpAfterError('Run repolens --help for usage.')
    .exitOverride()
    .option('-i, --interactive', 'explore results in a keyboard-driven dashboard')
    .option('-w, --watch', 'refresh on filesystem changes')
    .addOption(new Option('-f, --format <type>', 'select an output format').choices(formats))
    .option('-o, --output <file>', 'save a report and infer its format from the extension')
    .option('--force', 'replace an existing report')
    .option('-x, --exclude <pattern>', 'add a Git-style exclusion pattern (repeatable)', collect)
    .option('-c, --config <file>', 'load settings from this file instead of .repolens.json')
    .option('--no-config', 'ignore the repository configuration')
    .option('--no-defaults', 'include generated and dependency directories')
    .option('--no-gitignore', 'ignore .gitignore rules')
    .option('--no-git', 'skip Git analytics')
    .option('--no-color', 'disable color')
    .option(
      '--max-file-bytes <n>',
      'skip larger files (default 2097152)',
      numberOption('maxFileBytes'),
    )
    .option(
      '--max-line-length <n>',
      'quality check column limit (default 120)',
      numberOption('maxLineLength'),
    )
    .option(
      '--max-file-lines <n>',
      'quality check file length limit (default 500)',
      numberOption('maxFileLines'),
    )
    .option(
      '--history-limit <n>',
      'maximum number of commits (default 500)',
      numberOption('historyLimit'),
    )
    .option(
      '--concurrency <n>',
      'parallel file reads, 1–64 (default 8)',
      numberOption('concurrency'),
    )
    .option('--limit <n>', 'terminal rows per list (default 8)', (value) => {
      if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 10000)
        throw new InvalidArgumentError('limit must be an integer from 1 to 10000');
      return Number(value);
    })
    .option(
      '--fail-on <check>',
      `exit 2 for ${gates.join(', ')} (repeatable)`,
      (value, previous: string[] = []) => {
        if (!gates.some((g) => g === value))
          throw new InvalidArgumentError('Expected ' + gates.join(', '));
        return collect(value, previous);
      },
    )
    .addHelpText(
      'after',
      `
Examples
  $ repolens ./project -x 'generated/' -x '*.snap'
  $ repolens dashboard --watch
  $ repolens report . -o reports/overview.html
  $ repolens scan -f json --fail-on quality

Paths default to the current directory. Run with NO_COLOR=1 for plain text.`,
    );

  async function execute(input: string, mode: string) {
    const opts = program.opts<Flags>();
    const root = await directory(input);
    const overrides: Partial<Settings> = {};
    for (const key of [
      'git',
      'defaults',
      'gitignore',
      'exclude',
      'maxFileBytes',
      'maxFileLines',
      'maxLineLength',
      'concurrency',
      'historyLimit',
    ] as const) {
      if (program.getOptionValueSource(key) === 'cli')
        Object.assign(overrides, { [key]: opts[key] });
    }
    const settings = await loadSettings(root, overrides, opts.config);
    const format =
      opts.format ??
      (opts.output ? inferFormat(opts.output) : mode === 'report' ? 'json' : 'terminal');
    if (!format)
      throw new Error('Cannot infer report format. Specify --format json, markdown or html.');
    const color = Boolean(
      opts.color && process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== 'dumb',
    );
    if (!color && (mode === 'dashboard' || opts.interactive)) process.env.NO_COLOR = '1';
    status = await runSession(root, settings, {
      format,
      output: opts.output,
      force: !!opts.force,
      limit: opts.limit ?? 8,
      interactive: mode === 'dashboard' || !!opts.interactive,
      watch: mode === 'watch' || !!opts.watch,
      failOn: opts.failOn ?? [],
      color,
    });
  }

  for (const [name, description] of Object.entries({
    scan: 'print a repository summary (default)',
    dashboard: 'open the interactive dashboard',
    watch: 'rescan when files change',
    report: 'generate a report (default JSON)',
  })) {
    program
      .command(name + ' [directory]', { isDefault: name === 'scan' })
      .description(description)
      .configureHelp({ showGlobalOptions: true })
      .action((input = '.') => execute(input, name));
  }

  await program.parseAsync(argv, { from: 'user' });
  return status;
}
