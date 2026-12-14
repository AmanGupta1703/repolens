# How to read a snapshot

[Language statistics](#language-and-line-counting) · [Dependencies](#dependency-analysis) · [Quality and duplicates](#duplicates-and-quality) · [Git](#git-history) · [JSON fields](#json-schema-version-1)

## Scope and privacy

A scan walks the selected local directory, including untracked files and dotfiles that pass the filters. It resolves the starting directory once and skips symbolic links, junctions and non-regular entries inside the tree. File paths in reports are relative and use forward slashes. Git commands run locally with a history limit, optional locks and lazy fetching disabled. Use `--no-git` to skip them entirely.

No source bodies or code snippets are embedded in reports. File paths, package metadata, configuration patterns, Git author names and commit subjects can still identify people, projects or private systems. Direct URL dependencies are summarized when recognized. Review the output before sharing it. Use `--no-config`, `--no-git` and explicit exclusions when appropriate. A scan is a best-effort view of a working tree that can change during the run. It provides no isolation from concurrent filesystem changes.

## Language and line counting

Language detection uses common filenames, extensions and a fallback for Python, Ruby, Node and shell shebangs. For example, `.tsx` is TypeScript, `.m` is Objective-C and `.h` is C. Unknown UTF-8 content is grouped as Other. Invalid UTF-8 or any zero byte marks a file as binary. This includes most UTF-16 files. A UTF-8 byte order mark is stripped for text processing only.

Every physical line counts, including comments and blanks. CRLF, LF and lone CR each terminate a line. A trailing separator adds no extra line. Empty files have zero lines. A line consisting only of whitespace is blank. The language share is the language's physical lines divided by all text lines, rounded to one decimal in human-readable outputs. The largest-file list includes binary files with a line count of zero. Bytes always refer to the original content.

## Dependency analysis

| Ecosystem | Manifests                                                      | Supported declarations                                                                      |
| --------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| npm       | `package.json`                                                 | Runtime, development, peer and optional dependencies                                        |
| PyPI      | `requirements.txt`, `requirements-*.txt`, `requirements.*.txt` | Named requirements, extras and version specifiers                                           |
| PyPI      | `pyproject.toml`                                               | Project dependencies, extras, string entries in dependency groups, Poetry groups and tables |
| Cargo     | `Cargo.toml`                                                   | Runtime, dev, build, workspace and target tables, including package aliases                 |
| Go        | `go.mod`                                                       | Single and grouped `require` directives, including indirect declarations                    |
| Composer  | `composer.json`                                                | `require` and `require-dev`, including platform requirements                                |

Each matching file is analyzed independently, including nested packages. Paths, include directives and workspace globs are never followed by a package manager. Python names are normalized to lowercase with runs of dots, underscores or hyphens folded to a hyphen. Python environment markers are stripped. Requirements options, recursive includes, editable installs and unsupported lines are ignored. Go replacements and exclusions are outside the parser's scope. Malformed JSON or TOML produces a warning and no partial declarations from that file.

A package's identity combines ecosystem and name. Two distinct version strings for that identity create a version difference, even if the ranges can overlap. Local and external placeholders and `workspace:*` do not contribute to differences. A missing specifier is `*`. Version analysis is lexical. The tool does not resolve a dependency tree, process lockfiles for packages, check licenses, fetch current versions or assess vulnerabilities.

## Duplicates and quality

All nonempty in-scope files are hashed with SHA-256, including binaries. Files with equal digests form a group. Three identical 1 KiB files yield 2 KiB of redundant bytes. This is a logical estimate. Hard links, sparse storage, compression and filesystem deduplication can change disk usage. RepoLens never deletes a copy.

The following checks apply to UTF-8 text. To reduce noise, the checker skips `*.lock`, `go.sum`, `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `*.min.js`, `*.min.css` and `*.map`. These files can still affect language and duplicate metrics.

| Rule             | Counts                                                                        |
| ---------------- | ----------------------------------------------------------------------------- |
| `long-line`      | Each line above `maxLineLength` UTF-16 code units, with a tab counting as one |
| `trailing-space` | Each line ending with an ASCII space or tab                                   |
| `mixed-indent`   | Each line starting with indentation containing both tabs and spaces           |
| `todo`           | Each line with a standalone TODO or FIXME, case insensitive                   |
| `large-file`     | Once for each file above `maxFileLines`, located at the first excess line     |
| `final-newline`  | Once for a nonempty file missing a terminating newline                        |

Rules are independent. A line can trigger several findings. Checks inspect plain text including documentation and strings. They do not parse program syntax. Counts are complete for inspected content. Examples retain the first five locations per file per rule and up to fifty per rule overall, sorted by path and line.

## Git history

Git analysis follows the current HEAD. At the worktree root this includes merges and empty commits. In a subdirectory it restricts the history to that path. The file scanner's exclusions do not filter history. Git's own history simplification and a shallow clone can affect the sample. A repository with an unborn branch returns zero commits. A detached checkout is labeled `detached HEAD`. Non-repository directories remain usable. Missing Git and unexpected Git errors generate a warning.

The history sample is bounded by `historyLimit`. One additional commit is requested to determine truncation. The report retains the latest ten subjects in the sample. Contributor counts group by raw author name, so users with equal names are merged. Monthly totals use each commit's committer date in its recorded time zone. The Git subprocess timeout is 15 seconds per invocation and captured output is capped at 16 MiB. Lower the sample size if history is too large.

## JSON schema version 1

The command `repolens report . --no-git` prints one UTF-8 JSON document to stdout. The schema version is independent of the CLI version. Check it before consuming the document. Ignore unknown fields for forward compatibility.

| Field                                        | Meaning                                                                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`, `repository`, `generatedAt` | Integer 1, root basename and ISO 8601 UTC completion timestamp                                                                                                |
| `settings`                                   | Effective scan settings, including merged exclusions                                                                                                          |
| `totals`                                     | `files`, `bytes`, `lines`, `blank` and `binary` for successfully analyzed files                                                                               |
| `skipped`                                    | Counts of `excluded`, `oversized`, `special` and `unreadable` entries. A pruned directory counts once                                                         |
| `languages[]`                                | `name`, `files`, `bytes`, `lines` and `blank`, sorted by lines, then bytes, then name                                                                         |
| `largest[]`                                  | Up to ten objects with `path`, `bytes` and `lines`                                                                                                            |
| `dependencies`                               | `manifests` paths, `unique` count, `entries` with ecosystem, name, version, scope and manifest, and `drift` with package name and distinct versions           |
| `duplicates`                                 | Total `redundantBytes` and `groups` containing `sha256`, `bytes`, `redundantBytes` and sorted `paths`                                                         |
| `quality`                                    | `total` and `checks` containing `rule`, `title`, `count` and `examples` with `path` and `line`                                                                |
| `git`                                        | `state` is `available`, `outside`, `disabled` or `unavailable`. Available history includes `branch`, `commits`, `truncated`, `authors`, `months` and `recent` |
| `warnings[]`                                 | `path` and `message`, sorted by path and message                                                                                                              |

### Validate and interpret a report

Use the standalone [Draft 2020-12 JSON Schema](report-v1.schema.json) with a compatible validator. It describes the generated **report**. The separate [configuration schema](../repolens.schema.json) describes the optional input file. The [sample JSON](examples/market.json) has Git disabled. Consumers should branch on the state before accessing optional history fields.

| Git state     | Meaning                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| `available`   | The sample contains zero or more commits. `truncated` means at least one more matching commit exists |
| `outside`     | The scan root is outside a Git worktree                                                              |
| `disabled`    | Effective settings turned off Git analytics                                                          |
| `unavailable` | Git analytics failed. Inspect the warnings array                                                     |

A few checks help when importing the data into another system.

- The sum of `languages[].files` plus `totals.binary` equals `totals.files`. Language byte counts omit binary bytes.
- The sum of `languages[].lines` equals `totals.lines`. Subtract `totals.blank` to get nonblank lines, which still include comments.
- Each duplicate group contributes `bytes × (paths.length − 1)` redundant bytes.
- `quality.total` sums the counts of all rules. It can exceed the number of files and the number of retained examples.
- For available history, the sums of contributor and monthly counts each equal `git.commits`. `git.recent` contains up to ten entries with `hash`, `author`, `date` and `subject`.

This POSIX shell example prints sampled finding locations using jq if it is installed.

```sh
repolens report . | jq -r '.quality.checks[] | .rule as $rule | .examples[] | "\(.path):\(.line) \($rule)"'
```
