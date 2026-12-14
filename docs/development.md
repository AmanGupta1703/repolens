# Development and operations

## Local workflow

Use an active Node release at or above 22.12.0. Install the locked dependencies with `npm ci`. Git must be available on PATH for the integration tests. The application itself tolerates missing Git. No user credentials or remote repository are required.

| Command                                     | Purpose                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run dev -- scan tests/fixtures/market` | Run the TypeScript sources with tsx                                                     |
| `npm run build`                             | Compile ESM to `dist/` and set executable permission on the CLI                         |
| `npm start -- --help`                       | Run the compiled entry point                                                            |
| `npm run check`                             | Strict type checking for source, tests, benchmark and Vitest setup                      |
| `npm run format:check` / `npm run format`   | Check or apply Prettier formatting                                                      |
| `npm test`                                  | Build and run the full Vitest suite                                                     |
| `npm run test:watch`                        | Build once and watch tests. Rebuild after source edits when testing the compiled binary |
| `npm run coverage`                          | Build and produce text, HTML and summary coverage reports in `coverage/`                |
| `npm run bench`                             | Generate temporary trees, benchmark scans and remove the trees                          |
| `npm pack`                                  | Build and create an installable npm tarball                                             |

Tests use an included multi-package fixture, generated binary and text files, temporary directories with live watchers, temporary Git repositories and Ink's testing library. The Git tests set identity and signing preferences per command. The permission test skips Windows and root users. File-level coverage is collected within Vitest. Subprocess-only code such as the CLI bootstrap runs in integration tests and is outside the coverage counters.

The GitHub Actions workflow tests Linux on Node 22.12.0, 24 and 26, plus macOS and Windows on Node 24. Its Linux Node 24 job enforces 88% line, 85% function, 85% statement and 75% branch coverage. The smoke benchmark checks results on all platforms. CI has read-only repository access and no publish step.

## Benchmark method

`npm run bench` creates deterministic TypeScript files in packages of 50, with a shared file every tenth entry and a pruned dependency directory. It exercises the real filesystem, SHA-256, decoding, language classification, dependency detection, quality checks and aggregation. The benchmark disables Git and excludes file creation, terminal startup and serialization from timings. Each case gets one warm-up and five measured scans. Assertions cover file and line counts, duplicates, findings and warnings. An assertion failure aborts the run.

Use `npm run --silent bench` for JSON output or `npm run bench -- --smoke` for the 200-file, two-sample smoke run. Compare medians on the same machine with similar filesystem cache state. Results below are a local reference run on Linux x64 and Node 24.22.3. Disk speed, antivirus software and CPU contention can change results substantially.

| Files | Lines per file | Concurrency |   Median | Files/s | MiB/s |
| ----: | -------------: | ----------: | -------: | ------: | ----: |
| 3,000 |             20 |           1 | 461.3 ms |   6,504 |   5.4 |
| 3,000 |             20 |           8 | 209.6 ms |  14,313 |  11.9 |
| 3,000 |             20 |          32 | 239.5 ms |  12,525 |  10.4 |
|   150 |          5,000 |           1 | 312.8 ms |     480 | 102.9 |
|   150 |          5,000 |           8 | 209.4 ms |     716 | 153.7 |
|   150 |          5,000 |          32 | 229.2 ms |     654 | 140.4 |

Peak resident memory for the entire benchmark process was 222.4 MiB, including the TypeScript runner, data generation and every case. It is a high-water mark across runs. The default of eight readers balances throughput and memory in these samples. Avoid hard timing thresholds on shared CI runners.

## Operational notes

- **Large trees** — Narrow scope with `-x` or choose a subdirectory. Filenames, digest records, declaration lists, example locations and the final report use memory. Approximate the maximum simultaneous file buffer allocation as `concurrency × maxFileBytes`. Decoding, parsing and rendering need additional memory. Lower concurrency when increasing the size limit.
- **Missing files** — Inspect `skipped`, `warnings` and `settings` in the JSON report. Check the size limit and every ignore layer. A parent excluded before descent prevents matching descendants.
- **Watch mode** — RepoLens starts the observer before the first scan. Changes settle for 180 ms. A burst during an active scan schedules a single follow-up after it finishes. Each refresh rebuilds the snapshot and reloads nested ignore rules. Configuration settings remain fixed until restart. Watching a repository root includes ordinary Git HEAD and ref changes. External Git directories, linked worktrees and subdirectory-only watches can require a manual refresh after Git-only changes.
- **Watcher limits** — Built-in and explicit exclusions prune watched paths. Git-ignored files can still consume native watches, with events filtered using the completed scan's rules. If the OS reports ENOSPC or EMFILE, add explicit directory exclusions or watch a smaller root. On network shares where native notifications are unreliable, try `CHOKIDAR_USEPOLLING=1`. Polling consumes extra I/O.
- **Unavailable Git** — Check `git --version`, local worktree ownership and read access. Try `--history-limit 50` for very large history entries or `--no-git` to omit history. RepoLens does not change Git trust settings.
- **Dashboard or color issues** — Use a real TTY and a Unicode-capable font. Widen the terminal or press Enter on a row to reveal clipped fields. Use `--no-color` to disable color or a noninteractive scan for logs. A dashboard request with piped input or output fails explicitly.
- **Output errors** — Check write access, parent paths, free space and extension. The tool refuses directories and symlinks as targets. An existing file requires `--force` for the first write. Use a dedicated report path. The initial write prefers an exclusive hard link and falls back to an exclusive copy on filesystems without link support. Refreshes replace via rename in the same directory. Review generated reports before posting them externally.
