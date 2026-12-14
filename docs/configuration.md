# Configuration and file selection

A scan has one root and one effective settings object. To see the settings chosen for a run, use `repolens report .` and inspect `settings` near the top. Substitute `node dist/cli.js` for `repolens` when working from source.

## Which file is read?

1. `--no-config` skips the repository configuration. Use it when diagnosing an invalid file or inspecting a project whose settings you do not trust.
2. `--config my-settings.json` selects one file relative to your current working directory. An absolute path works too. The selected file replaces the automatic file.
3. With neither flag, RepoLens looks only for `.repolens.json` immediately inside the scan root. Its absence is normal. An explicitly named missing file fails.
4. RepoLens starts from built-in defaults, applies file settings, then applies explicit CLI flags. Exclusions concatenate in that order. An absent CLI option leaves the configured value intact.

Use just one configuration selector. Supply a UTF-8 JSON object without comments or trailing commas. Regular files up to 256 KiB are accepted. The optional `$schema` string is for editor tooling. RepoLens performs runtime validation locally and never fetches a schema URL.

## Settings reference

| JSON field      | Command-line override           | Default   | Allowed values                         |
| --------------- | ------------------------------- | --------- | -------------------------------------- |
| `exclude`       | `-x` or `--exclude`, repeatable | `[]`      | Array of nonempty, single-line strings |
| `defaults`      | `--no-defaults`                 | `true`    | Boolean                                |
| `gitignore`     | `--no-gitignore`                | `true`    | Boolean                                |
| `git`           | `--no-git`                      | `true`    | Boolean                                |
| `concurrency`   | `--concurrency`                 | 8         | Integer 1–64                           |
| `maxFileBytes`  | `--max-file-bytes`              | 2,097,152 | Integer 1–67,108,864                   |
| `maxLineLength` | `--max-line-length`             | 120       | Integer 1–100,000                      |
| `maxFileLines`  | `--max-file-lines`              | 500       | Integer 1–1,000,000                    |
| `historyLimit`  | `--history-limit`               | 500       | Integer 1–10,000                       |

The three boolean overrides turn settings off. To restore a setting disabled by a file, edit the file or bypass it. Presentation and delivery options such as `--limit`, `--format`, `--watch` and `--output` are CLI-only. An unknown JSON field makes the configuration invalid. A file exactly at a byte or line limit is within that limit.

## Patterns and precedence

Patterns use forward slashes on every platform. Quote patterns at the shell so the CLI receives them unchanged. In JSON, escape a literal backslash as `\\`.

| Pattern                | Matched paths                                                                |
| ---------------------- | ---------------------------------------------------------------------------- |
| `*.snap`               | Basenames ending in `.snap` at any depth                                     |
| `/generated/`          | The top-level `generated` directory                                          |
| `generated/`           | A directory named `generated` at any depth                                   |
| `apps/*/dist/`         | The output directory one level below `apps`                                  |
| `**/fixtures/*.json`   | JSON files directly in any `fixtures` directory                              |
| `!public/example.snap` | An exception to an earlier matching custom rule if its parents are reachable |

The scanner applies these filters before descending into a directory.

- **Repository metadata.** `.git`, `.hg` and `.svn` are always excluded as tree entries. Git history uses a separate local subprocess.
- **Custom and built-in rules.** The last matching custom pattern wins. A negated match can override a built-in exclusion for that path. A pattern cannot bring back a child after the scanner has skipped its parent.
- **Nested ignore rules.** Each `.gitignore` is relative to its directory. The closest matching scope wins. A negated custom pattern does not bypass this independent filter. A regular ignore file over 1 MiB adds a warning and its rules are skipped. Global excludes, `.git/info/exclude` and files above the scan root are outside the search.
- **Destination.** The report path selected by `--output` and its temporary publications are excluded. Other reports can still be scanned. Keep them in `.repolens-reports/` or outside the target directory.
- **File eligibility.** Symlinks and special entries are skipped. Oversized regular files are omitted from all content metrics, including duplicate detection.

Configuration files and ignore files themselves contribute to file statistics if they pass these filters. A Git-tracked path is subject to the same filters as an untracked path.

### Complete default exclusions

| Group                         | Entries                                                            |
| ----------------------------- | ------------------------------------------------------------------ |
| Dependencies and environments | `node_modules/`, `bower_components/`, `vendor/`, `.venv/`, `venv/` |
| Build and test output         | `dist/`, `build/`, `coverage/`, `.next/`, `.nuxt/`, `target/`      |
| Caches                        | `.cache/`, `.turbo/`, `__pycache__/`, `.pytest_cache/`, `.gradle/` |
| Editors and local files       | `.idea/`, `.vscode/`, `.DS_Store`                                  |
| Reports                       | `.repolens-reports/`                                               |

### Example project configuration

Save this as `.repolens.json` in the target directory. The two snapshot patterns keep one example visible. The terms in `exclude` are relative to the target, even when the configuration file is supplied from another location.

```json
{
  "exclude": ["generated/", "*.snap", "!public/example.snap"],
  "maxLineLength": 100,
  "maxFileLines": 400,
  "historyLimit": 200,
  "concurrency": 4
}
```

For a one-off comparison, run `repolens report . --no-config --no-gitignore`. Built-in exclusions remain active. Adding `--no-defaults` can significantly expand a scan. Review the scope before sharing that report.

Watch sessions reread ignore rules during scans. Restart the session after changing `.repolens.json` or an explicitly supplied configuration file.

[Editor schema](../repolens.schema.json) · [Worked example](getting-started.md#4-narrow-the-scan) · [Measurement rules](analysis.md)
