# From a clean checkout to a report

This walkthrough uses the included `tests/fixtures/market` workspace. It contains a TypeScript storefront, a shared package and a Python worker. You can reproduce every result without installing any of the shop's dependencies.

## 1. Build the CLI

Use a supported Node.js release from 22.12.0 onward, npm and Git. You need read access to the source repository. From a directory where you keep projects, replace `REPOSITORY_URL` with the Git clone URL of your RepoLens repository.

```sh
git clone REPOSITORY_URL RepoLens
cd RepoLens
node --version
npm ci
npm run build
node dist/cli.js --version
```

If you already have a checkout, begin at `node --version` in its root. `npm ci` installs the exact versions in the lockfile and needs access to an npm registry or a populated cache. The build creates `dist/cli.js`. Version 1.0.0 prints `1.0.0`. After this setup, scanning works offline.

Use `node dist/cli.js` throughout this guide. This also avoids changing global npm settings. The commands work in POSIX shells, PowerShell and Windows Command Prompt.

## 2. Inspect a known workspace

```sh
node dist/cli.js tests/fixtures/market --no-git --limit 3
```

The first line identifies the scan root as `market`. The summary should show **11 files, 45 lines and 1.3 KiB**. Git is disabled so the results do not depend on your checkout history. `--limit 3` shortens the language list on screen. All seven language categories still contribute to the totals.

| Observation              | Where to look                                                   | What to do with it                                                            |
| ------------------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Two ranges for `npm/zod` | `apps/shop/package.json` and `packages/shared/package.json`     | Check whether the packages intentionally target different major versions      |
| 148 redundant bytes      | Both copies of `src/money.ts` under the shop and shared package | Check which copy is imported and whether a shared module would be appropriate |
| One task marker          | `apps/shop/src/cart.ts`, line 4                                 | Review the note about promotional discounts                                   |

These are intentional fixture findings. Leave the files intact to preserve the integration tests.

## 3. Explore the dashboard

```sh
node dist/cli.js dashboard tests/fixtures/market --no-git
```

1. Press `8` to open Dependencies. Type `/zod`, then press Enter. Two rows remain.
2. Use Down to select the second declaration. Press Enter to see its complete manifest path. Escape returns to the list. Press Escape again to clear the filter.
3. Press `6` for Duplicate files. Rows with the same group number have identical bytes.
4. Press `5` for Finding locations. The row points to `apps/shop/src/cart.ts`.
5. Press `q` to restore the previous terminal screen.

For a live project, run `node dist/cli.js dashboard . --watch`. Edit and save a source file in another terminal or editor. Check the time in the header after the next refresh. Use `r` for a manual refresh. A narrower terminal hides the sidebar, while Left and Right still cycle through sections.

## 4. Narrow the scan

```sh
node dist/cli.js tests/fixtures/market --config docs/examples/shop.json
```

The [example configuration](examples/shop.json) skips the worker and turns off Git. Expect **9 files, 36 lines and 4 unique dependencies**. The worker directory counts as one excluded entry even though it contains two files.

Try removing the shared package from this scan as well.

```sh
node dist/cli.js tests/fixtures/market --config docs/examples/shop.json -x "packages/shared/"
```

Now the shop is the only source of the currency formatter and the only manifest declaring `zod`. The duplicate group and version difference disappear. The underlying files have not changed. Compare reports only when the scope and settings are equivalent.

## 5. Save a snapshot

```sh
node dist/cli.js report tests/fixtures/market --no-git -o .repolens-reports/market.json
node dist/cli.js report tests/fixtures/market --no-git -o .repolens-reports/market.md
node dist/cli.js report tests/fixtures/market --no-git -o .repolens-reports/market.html
```

Open the HTML locally in a browser, read the Markdown in a repository viewer, or compare the JSON with the [reference snapshot](examples/market.json). Each invocation sets its own `generatedAt` timestamp. To repeat an export, choose a fresh filename or add `--force` if you want to replace that report.

## 6. Use RepoLens on another project

From this checkout, replace the quoted path below with the directory to analyze.

```sh
node dist/cli.js scan "../my project" --history-limit 100
```

For a command available from any directory, run `npm pack` and `npm install --global ./repolens-1.0.0.tgz` from the RepoLens checkout. Use a writable npm prefix. Confirm with `repolens --version`. To upgrade, rebuild from a trusted revision and install its new tarball. To remove a global installation, run `npm uninstall --global repolens`. No global installation is required for the walkthrough.

**Next steps** · [Configure file selection](configuration.md) · [Automate a scan](automation.md) · [Troubleshoot common issues](development.md#operational-notes)
