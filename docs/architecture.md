# Architecture

The unit of work is a snapshot of one local directory. No checkout, package resolution, network connection or database is necessary.

```mermaid
flowchart TD
    CLI[Commander CLI] --> Settings[Resolve root and settings]
    Settings --> Session[Session]
    Session --> Scan[Bounded file traversal]
    Session --> Git[Optional local Git history]
    Scan --> Metrics[Classify, count, hash and parse]
    Metrics --> Report[Versioned snapshot]
    Git --> Report
    Report --> Terminal[Chalk summary]
    Report --> Dashboard[Ink dashboard]
    Report --> Writer[JSON, Markdown or HTML]
    Report --> Status[Single-scan exit checks]
    Watch[Chokidar events] --> Queue[Debounced refresh queue]
    Dashboard -->|Manual refresh| Queue
    Queue --> Session
```

## Snapshot lifecycle

1. The command layer resolves a directory, validates settings and chooses a destination. Flags override the JSON configuration. Exclusion lists accumulate.
2. The scanner prunes directories before descent and limits simultaneous file reads. It delivers relative paths and bounded byte buffers to analyzers. Filesystem races and unreadable entries produce diagnostics. An invalid root or configuration fails the command.
3. The analysis layer reduces file content to counters, dependency declarations, quality locations and content digests. It retains no file bodies. Git history can run independently. Finalization sorts results to remove dependence on filesystem enumeration or asynchronous scheduling.
4. An immutable-by-convention JSON snapshot is the boundary between analysis and presentation. The CLI, Ink dashboard, HTML and Markdown views consume that same model. Untrusted strings are escaped at the rendering boundary.
5. Watch mode coalesces bursts, serializes scans and publishes only complete snapshots. Output files and temporary writes must never trigger feedback loops. Rebuilding from scratch simplifies invalidation after renames, deletion and changes to ignore rules.

Unit tests exercise policies and aggregation. Integration tests use real directories, local Git history and the command process. Benchmarks measure a repeatable generated tree outside the repository. Keep the interactive renderer off the startup path for pipes and automation.

## Code map

| Boundary     | Main modules                                | Responsibility                                                                  |
| ------------ | ------------------------------------------- | ------------------------------------------------------------------------------- |
| Process      | `src/cli.ts`, `src/command.ts`              | Pipe closure, Commander definitions, flag precedence and exit codes             |
| Application  | `src/session.ts`                            | Output selection, cancellation, CI checks and dashboard lifetime                |
| Filesystem   | `src/core/config.ts`, `scan.ts`, `watch.ts` | Settings validation, directory traversal, scoped ignore rules and refresh queue |
| Model        | `src/core/analyze.ts`, `src/analysis/`      | Snapshot assembly, file analyzers and bounded Git subprocesses                  |
| Presentation | `src/output/`, `src/ui/dashboard.tsx`       | Shared metrics, sections, escaping, report publication and interactive state    |

## Failure handling and shutdown

Invalid settings and inaccessible roots fail the initial command. Individual unreadable files, malformed structured manifests and unavailable Git history add diagnostics while other analyzers continue. A refresh failure is reported without clearing the most recent successful result. The observer starts before the initial scan so that concurrent changes can schedule a follow-up.

A refresh builds a new ignore index while the watcher filters events using the previous index. The session replaces that index after the scan completes. Shutdown aborts traversal and Git work, closes the observer, clears queued refresh timers and restores the terminal. A closed output pipe ends the CLI without a stack trace.

## Cost and extension points

The iterator uses a directory stack and a fixed pool of readers per directory. Each included regular file is opened for a bounded read. Its original bytes feed the digest and its decoded text feeds line counts and checks in a single line traversal. Ignore files are additionally read when creating a directory scope. File contents are released after processing. The digest map retains one digest and path list per unique payload through finalization.

Content processing scales with bytes scanned. Path matching also depends on tree depth and ignore patterns. Sorting contributes additional work for dependency entries, duplicate paths, warnings and language groups. The largest-file list and quality example lists are capped. Report renderers create complete strings, so a very large dependency inventory or duplicate list increases peak memory.

To add a manifest, register a parser in `src/analysis/dependencies.ts` and emit scope, name and version. The collector commits a manifest only after successful parsing. Add a valid example and a malformed-input test. To add a check, define its identifier and title in `quality.ts`, emit 1-based locations in the existing pass and document its counting semantics. For breaking changes to the JSON structure, bump `schemaVersion` and update the contract and integration assertions.
