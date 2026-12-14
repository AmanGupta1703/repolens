# Reports and automation

Use the compiled binary after `npm ci` and `npm run build`. These examples run from the RepoLens checkout. Substitute an installed `repolens` command if you run them elsewhere.

## Choose the output

| Goal                                    | Command                                                           |
| --------------------------------------- | ----------------------------------------------------------------- |
| Print a compact summary in a job log    | `node dist/cli.js scan . --no-color --limit 5`                    |
| Stream one JSON document to a consumer  | `node dist/cli.js report .`                                       |
| Send a Markdown table to stdout         | `node dist/cli.js report . -f markdown`                           |
| Create a local HTML file                | `node dist/cli.js report . -o .repolens-reports/index.html`       |
| Replace a JSON snapshot as files change | `node dist/cli.js watch . -o .repolens-reports/live.json --force` |
| Explore results while saving HTML       | `node dist/cli.js dashboard . -w -o .repolens-reports/live.html`  |

File extensions select the serializer unless you specify `--format`. This lets you use a path without an extension by specifying `-f json`, `-f markdown` or `-f html`. Terminal output requires stdout. In a dashboard or watch session, structured output requires `--output`. Watch mode continually updates one report and does not produce a JSON event stream.

When consuming stdout, keep stderr separate. Shell redirection creates a destination before RepoLens scans the tree. Prefer `--output` for files within the target. It excludes the destination and its temporary files. `--force` permits replacing an existing regular file. Use it only with paths dedicated to generated reports.

## Decide which findings affect exit status

By default, findings are informational. With `--fail-on`, any selected condition makes a completed scan return 2. The full report remains available.

| Flag value   | Condition in the [JSON report](examples/market.json) |
| ------------ | ---------------------------------------------------- |
| `quality`    | `quality.total > 0`                                  |
| `duplicates` | `duplicates.groups.length > 0`                       |
| `versions`   | `dependencies.drift.length > 0`                      |
| `warnings`   | `warnings.length > 0`                                |

Run this example with the bundled fixture. Expect an exit status of 2 from both the duplicate group and the two `zod` ranges. The flags are combined with OR. Each check applies to the whole scan, including findings already present before your change.

```sh
node dist/cli.js report tests/fixtures/market --no-git --fail-on duplicates --fail-on versions -o .repolens-reports/check.json --force
```

Read the exit code immediately using `echo $?` in a POSIX shell, `$LASTEXITCODE` in PowerShell or `echo %ERRORLEVEL%` in Command Prompt. A status of 1 means an operational error. Never treat a report left over from an earlier invocation as evidence that the current run succeeded. Use a fresh working directory or unique filename for each CI run.

`--fail-on` is available only for single scans. Exclusions, large files and special files are counted separately from warnings. A project that must scan all large files needs a separate check on `skipped.oversized`.

## Apply a numeric budget

The [example budget checker](examples/budget.mjs) runs with Node alone. It reads an already generated version 1 report. It returns 2 if redundant bytes exceed the specified budget or if any file exceeded the scanner's size limit. It returns 1 on input errors. This is an example project policy, independent of RepoLens defaults.

```sh
node docs/examples/budget.mjs docs/examples/market.json 148
node docs/examples/budget.mjs docs/examples/market.json 147
```

The first invocation succeeds exactly at the boundary. The second returns 2. Apply thresholds to complete counts, since quality examples, largest files and recent commits are capped.

## Use a CI job

Use the following steps in a job that runs from the RepoLens source repository. The target is the repository's own `src` tree. Replace `src` with another checked-out path when analyzing multiple repositories. A scan requires only read access to that source. It does not need a package install in the target.

```yaml
steps:
  - uses: actions/checkout@v6
    with:
      persist-credentials: false
  - uses: actions/setup-node@v6
    with:
      node-version: '24'
      cache: npm
  - run: npm ci
  - run: npm run build
  - name: Inspect the source tree
    run: node dist/cli.js report src --no-git --fail-on warnings -o .repolens-reports/ci.json
  - name: Check the duplicate budget
    run: node docs/examples/budget.mjs .repolens-reports/ci.json 1024
```

The example leaves the report on the runner and sends no report to an external service. For history analytics, remove `--no-git` and set a sufficient checkout depth. Hosting and runner usage depend on your provider. The included project workflow tests RepoLens itself and does not enforce the example budget.

## Parse a report safely

Read `schemaVersion` first and check `git.state` before accessing history. Preserve unknown fields when passing data through. File paths, author names, branch names, subjects and dependency names can contain untrusted text. Escape them for the destination and avoid interpolating them into shell commands. Prefer JSON for integration, since the terminal can truncate and human-readable formats round values.

- [Field definitions and caveats](analysis.md#json-schema-version-1)
- [JSON Schema for report version 1](report-v1.schema.json)
- [Complete Markdown report](examples/market.md)
- [Privacy and handling untrusted projects](../SECURITY.md)
