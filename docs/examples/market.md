# RepoLens · market

Generated 2026-12-14T12:21:33.840Z

| Metric | Value |
| --- | --- |
| Files | 11 |
| Lines | 45 |
| Size | 1.3 KiB |
| Dependencies | 6 |
| Duplicate bytes | 148 B |
| Quality findings | 1 |

4 blank lines · 0 binary files · 0 excluded entries · 0 oversized · 0 special · 0 unreadable

## Languages

Share of physical lines across UTF-8 text files, including blanks.

| Language | Share | Lines | Blank | Files | Size |
| --- | --- | --- | --- | --- | --- |
| JSON | 35.6% | 16 | 0 | 3 | 371 B |
| TypeScript | 22.2% | 10 | 1 | 3 | 492 B |
| Python | 13.3% | 6 | 2 | 1 | 86 B |
| XML | 8.9% | 4 | 0 | 1 | 207 B |
| Markdown | 6.7% | 3 | 1 | 1 | 84 B |
| Plain text | 6.7% | 3 | 0 | 1 | 82 B |
| Git ignore | 6.7% | 3 | 0 | 1 | 22 B |

## Largest files

Up to ten files by size, including binary assets.

| Path | Size | Lines |
| --- | --- | --- |
| assets/logo.svg | 207 B | 4 |
| apps/shop/src/cart.ts | 196 B | 6 |
| apps/shop/src/money.ts | 148 B | 2 |
| packages/shared/src/money.ts | 148 B | 2 |
| apps/shop/package.json | 143 B | 5 |
| package.json | 136 B | 6 |
| packages/shared/package.json | 92 B | 5 |
| apps/worker/orders.py | 86 B | 6 |
| README.md | 84 B | 3 |
| apps/worker/requirements.txt | 82 B | 3 |

## Quality checks

Limits of 120 characters per line and 500 lines per file.

| Check | Findings |
| --- | --- |
| Line exceeds column limit | 0 |
| Trailing whitespace | 0 |
| Mixed tabs and spaces | 0 |
| TODO or FIXME marker | 1 |
| File exceeds line limit | 0 |
| Missing final newline | 0 |

## Finding locations

Up to five examples per file and fifty per check.

| Check | Path | Line |
| --- | --- | --- |
| todo | apps/shop/src/cart.ts | 4 |

## Duplicate files

1 group · 148 B beyond one copy of each file. Grouped by SHA-256.

| Group | Path | Size |
| --- | --- | --- |
| 1 | apps/shop/src/money.ts | 148 B |
| 1 | packages/shared/src/money.ts | 148 B |

## Version differences

Different declarations for the same package may be compatible.

| Package | Declared versions |
| --- | --- |
| npm/zod | ^3.23.0 · ^4.0.0 |

## Dependencies

6 unique packages · 7 declarations in 4 manifests.

| Package | Version | Scope | Manifest |
| --- | --- | --- | --- |
| PyPI/httpx | &gt;=0.27,&lt;1 | runtime | apps/worker/requirements.txt |
| PyPI/pydantic | ==2.10.6 | runtime | apps/worker/requirements.txt |
| npm/@market/shared | workspace:\* | runtime | apps/shop/package.json |
| npm/typescript | \~5.7.0 | dev | package.json |
| npm/vite | ^6.1.0 | dev | apps/shop/package.json |
| npm/zod | ^3.23.0 | runtime | apps/shop/package.json |
| npm/zod | ^4.0.0 | runtime | packages/shared/package.json |

## Git history

Git history disabled

No commits to display.

## Warnings

Read errors and incomplete analysis.

No warnings.
