# Architecture

The unit of work is a snapshot of one local directory. No checkout, package resolution, network connection or database is necessary.

1. The command layer resolves a directory, validates settings and chooses a destination. Flags override the JSON configuration. Exclusion lists accumulate.
2. The scanner prunes directories before descent and limits simultaneous file reads. It delivers relative paths and bounded byte buffers to analyzers. Filesystem races and unreadable entries produce diagnostics. An invalid root or configuration fails the command.
3. The analysis layer reduces file content to counters, dependency declarations, quality locations and content digests. It retains no file bodies. Git history can run independently. Finalization sorts results to remove dependence on filesystem enumeration or asynchronous scheduling.
4. An immutable-by-convention JSON snapshot is the boundary between analysis and presentation. The CLI, Ink dashboard, HTML and Markdown views consume that same model. Untrusted strings are escaped at the rendering boundary.
5. Watch mode coalesces bursts, serializes scans and publishes only complete snapshots. Output files and temporary writes must never trigger feedback loops. Rebuilding from scratch simplifies invalidation after renames, deletion and changes to ignore rules.

Unit tests exercise policies and aggregation. Integration tests use real directories, local Git history and the command process. Benchmarks measure a repeatable generated tree outside the repository. Keep the interactive renderer off the startup path for pipes and automation.
