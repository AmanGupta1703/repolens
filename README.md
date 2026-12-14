# RepoLens

RepoLens is a local repository analyzer for the terminal and CI. Scan a working tree, explore the results with a keyboard, or save a shareable report. It reads files and local Git history without running package scripts from the scanned project. Analysis needs no registry, account, API key, telemetry, server or database.

[Quick start](#run-from-source) · [CLI reference](#commands-and-options) · [Keyboard controls](#keyboard-controls) · [Configuration](#configuration) · [Automation](docs/automation.md) · [Sample report](docs/examples/market.md)

## Try the sample repository

The bundled shop contains a Python worker, a TypeScript storefront and a shared package. This excerpt comes from `node dist/cli.js tests/fixtures/market --no-git`.

```text
RepoLens   market
11 files  ·  45 lines  ·  1.3 KiB  ·  0 binary

Dependencies  6 unique · 4 manifests
  npm/zod   ^3.23.0  ·  ^4.0.0

Duplicates  1 group · 148 B redundant
  148 B  apps/shop/src/money.ts  =  packages/shared/src/money.ts

Quality  1 finding
     1  TODO or FIXME marker  ·  apps/shop/src/cart.ts:4
```

See the [full Markdown report](docs/examples/market.md) or inspect the [same snapshot as JSON](docs/examples/market.json).

## Run from source

Use Node.js 22.12.0 or later on a supported release line, npm and optionally Git. Node 24 LTS is a good default. Run these commands from the repository root.

```sh
npm ci
npm run build
node dist/cli.js tests/fixtures/market --no-git
node dist/cli.js dashboard tests/fixtures/market
```

Press `8` in the dashboard, type `/zod` and press Enter. Move between the two declarations with the arrow keys. Press Enter again to see the full manifest path. Press `q` to exit.

Follow the [guided walkthrough](docs/getting-started.md) to reproduce the results, change the scan scope and export all three report formats.

For a command on your PATH, run `npm pack` followed by `npm install --global ./repolens-1.0.0.tgz` if your npm prefix is writable. You can keep using `node dist/cli.js` in place of `repolens` without a global install. The tarball contains the compiled CLI. npm installs its runtime dependencies separately. Check `repolens --version` to confirm the installation.

## Common tasks

These examples use the installed command. From a source checkout, substitute `node dist/cli.js` for `repolens`.

```sh
# Scan the current directory or a specific project
repolens
repolens scan ../project --limit 12

# Explore changes as you edit
repolens dashboard ../project --watch

# Exclude generated files and adjust a quality threshold
repolens ../project -x 'generated/' -x '*.snap' --max-line-length 100

# Write reports outside the normal scan scope
repolens report ../project -o .repolens-reports/overview.html
repolens ../project -o .repolens-reports/summary.md
repolens ../project --format json

# Maintain a single JSON snapshot during development
repolens watch ../project -o .repolens-reports/live.json --force

# Return exit status 2 on duplicate groups or inconsistent declarations
repolens scan ../project --fail-on duplicates --fail-on versions
```

Use double quotes around patterns in Windows Command Prompt. Quote paths containing spaces. Use `./watch`, `./scan`, `./dashboard` or `./report` to scan a directory with a command name. A path defaults to the working directory.

## What a scan tells you

- **Languages** — file, byte, physical line and blank line counts by language. The report includes the ten largest files and separate binary totals.
- **Dependencies** — package declarations, scopes, versions and source manifests for npm, Python, Cargo, Go and Composer. Differences in declared versions are review prompts. No packages are fetched.
- **Duplicates** — matching SHA-256 digests of nonempty files, with paths and redundant bytes. Binary assets participate.
- **Git** — current branch, commit count in the sampled history, contributors, monthly activity and recent commit subjects. A folder outside Git works too.
- **Quality** — long lines, long files, trailing whitespace, mixed indentation, task markers and missing final newlines. Examples have file paths and 1-based line numbers.
- **Scan coverage** — excluded entries, skipped large files, special files, unreadable entries and warnings. Review these before interpreting the totals.

See [measurement rules and the JSON contract](docs/analysis.md) for exact definitions and limitations.

## Commands and options

| Command                          | Behavior                                       |
| -------------------------------- | ---------------------------------------------- |
| `repolens [scan] [directory]`    | Print a single terminal summary by default     |
| `repolens dashboard [directory]` | Start the interactive Ink dashboard            |
| `repolens watch [directory]`     | Publish an initial scan and refresh on changes |
| `repolens report [directory]`    | Emit JSON to stdout by default                 |

All commands accept the same options. Use `repolens --help` for the short reference.

| Option                        | Effect                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `-i, --interactive`           | Open the dashboard. Requires a terminal for stdin and stdout                    |
| `-w, --watch`                 | Coalesce filesystem events and refresh results                                  |
| `-f, --format <type>`         | Choose `terminal`, `json`, `markdown` or `html`                                 |
| `-o, --output <file>`         | Create missing parent directories and save a report                             |
| `--force`                     | Allow replacement of the named regular file                                     |
| `-x, --exclude <pattern>`     | Append a Git-style exclusion. Repeat to add more                                |
| `-c, --config <file>`         | Use a specific JSON configuration                                               |
| `--no-config`                 | Bypass `.repolens.json`                                                         |
| `--no-defaults`               | Disable common directory and file exclusions                                    |
| `--no-gitignore`              | Disable repository ignore rules                                                 |
| `--no-git`                    | Skip all Git commands                                                           |
| `--no-color`                  | Disable color. `NO_COLOR=1` also works                                          |
| `--limit <n>`                 | Show up to this many rows per terminal list, 1–10,000, default 8                |
| `--max-file-bytes <n>`        | Skip files above this size                                                      |
| `--max-line-length <n>`       | Report lines longer than this limit                                             |
| `--max-file-lines <n>`        | Report files longer than this limit                                             |
| `--history-limit <n>`         | Bound Git history sampling                                                      |
| `--concurrency <n>`           | Limit simultaneous file reads                                                   |
| `--fail-on <check>`           | Exit 2 for `quality`, `duplicates`, `warnings` or `versions`. Repeat to combine |
| `-h, --help`, `-V, --version` | Show help or the installed version                                              |

## Keyboard controls

| Key                                        | Action                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Left / Right, `h` / `l`, Shift+Tab / Tab   | Change section                                                                                                      |
| `1` to `9`                                 | Jump to overview, languages, largest files, checks, locations, duplicates, version differences, dependencies or Git |
| Up / Down, `k` / `j`                       | Move through rows                                                                                                   |
| Page Up / Page Down, Home / End, `g` / `G` | Move a page or jump to an endpoint                                                                                  |
| `/`, then type                             | Filter rows in the current section, case insensitive                                                                |
| Enter                                      | Apply a filter or toggle row details                                                                                |
| Escape                                     | Back out of details or clear the filter                                                                             |
| `r`                                        | Refresh the snapshot manually                                                                                       |
| `q` or Ctrl+C                              | Exit and restore the terminal                                                                                       |

The dashboard uses the alternate screen. It adapts to resizing and shows a sidebar in wide terminals. The minimum useful size is 36 columns by 12 rows. While editing a filter, printable shortcut keys enter text. Press Escape first to resume navigation. Use a plain scan in pipes or CI. For screen readers, try `INK_SCREEN_READER=true` with the dashboard.

## Configuration

Place `.repolens.json` in the **directory being scanned**. The scanner never searches parent directories for this file. An explicit `--config` path and the output path are resolved relative to the shell working directory. The optional `$schema` field is for editors. Point it at a local copy of [repolens.schema.json](repolens.schema.json).

```json
{
  "$schema": "./repolens.schema.json",
  "exclude": ["generated/", "**/*.snap", "docs/drafts/"],
  "concurrency": 8,
  "maxFileBytes": 2097152,
  "maxLineLength": 100,
  "maxFileLines": 500,
  "historyLimit": 250,
  "gitignore": true,
  "git": true,
  "defaults": true
}
```

| Setting                        |   Default | Accepted values                        |
| ------------------------------ | --------: | -------------------------------------- |
| `concurrency`                  |         8 | 1–64                                   |
| `maxFileBytes`                 | 2,097,152 | 1–67,108,864                           |
| `maxLineLength`                |       120 | 1–100,000                              |
| `maxFileLines`                 |       500 | 1–1,000,000                            |
| `historyLimit`                 |       500 | 1–10,000                               |
| `git`, `gitignore`, `defaults` |      true | Booleans                               |
| `exclude`                      |        [] | Array of nonempty single-line patterns |

Unknown fields, invalid JSON, invalid values and non-regular configuration files fail with an explanation. The file limit is 256 KiB. Command-line settings override JSON values. Patterns from `--exclude` follow those from the JSON file.

### Exclusion rules

Write patterns with `/` on every platform. A bare `*.log` matches at any depth. `/build-output/` targets a top-level directory. `generated/` targets matching directories anywhere. The last matching custom rule wins. Prefix a rule with `!` to undo a previous match in that list. Keep parent directories traversable when re-including children.

RepoLens always skips `.git`, `.hg` and `.svn` metadata. With defaults on, it also excludes common dependencies, build output, caches and local editor directories. See the [complete list of exclusions and precedence rules](docs/configuration.md#complete-default-exclusions). Use `--no-defaults` to inspect those directories. Repository `.gitignore` files form a separate filter with nested scopes. Use `--no-gitignore` to bypass it. Tracked files that match these rules are also skipped. Global Git excludes and ignore files above the scan root have no effect.

## Reports and automation

Choose `.json`, `.md`, `.markdown`, `.html` or `.htm` to infer a format. An explicit format wins. HTML contains inline styles and works offline, including dark mode and print. Markdown uses GitHub-style tables. Standard output contains only the chosen report when no file is supplied. Progress and file confirmations go to stderr. Report files are excluded from their own scans. Use `-o` instead of shell redirection into the scanned tree.

RepoLens refuses to overwrite an existing file unless given `--force`. Report publication uses a temporary file in the destination directory and replaces the target on subsequent refreshes. Keep other writers away from that path while watching. Structured output in watch or interactive mode requires a file. Press Ctrl+C to stop a non-interactive watcher. A failed refresh leaves the previous successful snapshot visible.

| Exit code | Meaning                                                    |
| --------: | ---------------------------------------------------------- |
|         0 | Completed successfully, including ordinary findings        |
|         1 | Invalid input or operational failure                       |
|         2 | One or more requested checks fired after a successful scan |
| 130 / 143 | SIGINT / SIGTERM handled by the running session            |

`--fail-on` is for single scans. Multiple checks use OR semantics. The report is written before the failure status is returned. Warnings include unreadable entries and invalid structured manifests. Oversized and deliberately excluded files have separate counters. For a stricter CI policy, check those counters in JSON too.

## Documentation

| Goal                                      | Guide                                                                                           |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Build, install or remove the CLI          | [Getting started](docs/getting-started.md)                                                      |
| Control scan scope and performance        | [Configuration and exclusions](docs/configuration.md) · [Settings schema](repolens.schema.json) |
| Interpret metrics and supported manifests | [Analysis rules and limitations](docs/analysis.md)                                              |
| Use reports in scripts or CI              | [Automation guide](docs/automation.md) · [JSON report schema](docs/report-v1.schema.json)       |
| Understand which data is collected        | [Security and privacy](SECURITY.md)                                                             |
| Understand the implementation             | [Architecture and data flow](docs/architecture.md)                                              |
| Test, benchmark or troubleshoot RepoLens  | [Development and operations](docs/development.md)                                               |
| Submit a change or report a bug           | [Contributing](CONTRIBUTING.md)                                                                 |
