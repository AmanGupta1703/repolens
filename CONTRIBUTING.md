# Contributing to RepoLens

## Reproduce a problem

For a bug report, include `node --version`, `repolens --version`, operating system, the command, its exit code and the smallest directory layout that reproduces the result. For terminal issues include the terminal dimensions, shell and whether stdin and stdout were attached to a terminal. Replace private paths and data before sharing. Follow the [security guide](SECURITY.md) for sensitive reports.

## Make a change

1. Start with a clean checkout and `npm ci`. Use `npm run dev -- scan tests/fixtures/market --no-git` to exercise the sources.
2. Reproduce the behavior in a test. Unit tests live under `tests/unit` and end-to-end tests under `tests/integration`. Use `tree()` from `tests/helpers.ts` for disposable directories.
3. Keep filesystem traversal and aggregation independent of presentation. Add fields to the shared snapshot first and update any relevant views. The [architecture guide](docs/architecture.md) describes the boundaries.
4. Preserve the fixture's exact bytes, including blank lines and duplicate payloads. Run `npm test` to rebuild the CLI before testing compiled command behavior.
5. Describe the user-visible change, commands used for verification and any compatibility impact in your pull request. For performance changes, include comparable before and after runs from the same machine.

## Keep documentation current

| Change                      | Update together                                                               |
| --------------------------- | ----------------------------------------------------------------------------- |
| Option or default           | Commander help, README, configuration guide, settings schema and tests        |
| New dependency parser       | Supported manifest table, scope examples, valid and malformed cases           |
| Quality rule                | Counting semantics, example locations, thresholds and fixtures                |
| Report shape                | Field reference, report schema, example reports, consumers and version checks |
| Watch or dashboard behavior | Keyboard guide, operational notes and interaction tests                       |

When the fixture or output contract intentionally changes, regenerate both examples from a **single** snapshot. Run these commands from the checkout root. The second command replaces the tracked example Markdown file.

```sh
npm run build
node dist/cli.js report tests/fixtures/market --no-git -o docs/examples/market.json --force
node --input-type=module -e "import { readFileSync, writeFileSync } from 'node:fs'; import { serialize } from './dist/output/report.js'; const report = JSON.parse(readFileSync('docs/examples/market.json', 'utf8')); writeFileSync('docs/examples/market.md', serialize(report, 'markdown'))"
```

Inspect the diff and update walkthrough expectations if the numbers changed. The documentation tests compare these outputs with a live scan while accounting for the timestamp.

## Local verification

```sh
npm run format:check
npm run check
npm run coverage
npm run bench -- --smoke
npm pack --dry-run
```

The coverage command builds before running Vitest. Use `npm run format` if formatting fails. For a targeted check, run `npm test -- tests/integration/cli.test.ts`. The [development guide](docs/development.md) explains platform coverage, performance methodology and troubleshooting.
