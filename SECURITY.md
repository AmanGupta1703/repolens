# Security and privacy

## What a scan reads

RepoLens reads local files below the selected root and optionally runs the installed Git executable to obtain local history. It does not install the scanned project's dependencies, execute its build or test scripts, or contact a package registry during analysis. Installing RepoLens itself may use the npm registry.

The initial path is resolved to its real directory. The walker skips symlinks, junctions and non-regular files it encounters. A scan spans multiple filesystem operations. Concurrent changes may produce stale results or read warnings. Run against a stable copy when exact reproducibility matters.

## Before scanning an unfamiliar project

- Use a trusted installation of RepoLens and Git. Work as a regular user with the minimum filesystem access required. A repository analyzer is not a sandbox.
- Consider `--no-config --no-git`. This disables repository-selected configuration and Git history. Nested `.gitignore` rules still apply unless `--no-gitignore` is also supplied.
- Check the scope before raising `--max-file-bytes` or `--concurrency`. Malformed manifests, large trees and excessive watcher counts can consume substantial memory and I/O.
- Dotfiles, untracked files and local credentials can be inside the scan root. Exclude private directories and files explicitly. For example, `-x ".env" -x ".env.*" -x "secrets/"` covers several common names. These examples cannot identify every sensitive file.
- Save output to a trusted directory. An explicit output path can be outside the scan root. Use `--force` only for a file you intend to replace. A live session continues updating the same destination.

## Before sharing a report

Reports can reveal repository and file names, software versions, exclusion patterns, author names, commit subjects and SHA-256 hashes of duplicated files. Recognized direct dependency references are summarized, but this behavior does not guarantee secret removal. Review reports and job logs before granting access. Use `--no-git` to omit history and choose the narrowest useful scan root.

HTML reports are standalone and include a restrictive content security policy. Treat JSON strings and paths as untrusted data in custom consumers. Avoid embedding values directly into HTML, commands or workflow expressions.

## Reporting a concern

If the repository offers private vulnerability reporting, use its **Security** tab. Otherwise contact the repository owner privately through an established channel. Include the affected version, Node version, OS, expected behavior, observed impact and a small sanitized reproduction. Keep private source, tokens, personal data and full production reports out of public issues.
