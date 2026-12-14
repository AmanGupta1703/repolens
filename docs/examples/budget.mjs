import { readFile } from 'node:fs/promises';

async function check(filename, value) {
  if (!filename || !/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new Error('Usage: node budget.mjs <report.json> <max-redundant-bytes>');
  }
  const report = JSON.parse(await readFile(filename, 'utf8'));
  if (report?.schemaVersion !== 1) throw new Error('Expected report schema version 1');
  const bytes = report.duplicates?.redundantBytes;
  const oversized = report.skipped?.oversized;
  if (![bytes, oversized].every((n) => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Missing or invalid byte and file counts');
  }
  console.log(`${bytes} redundant bytes of ${value} allowed · ${oversized} oversized files`);
  return bytes > Number(value) || oversized > 0 ? 2 : 0;
}

try {
  process.exitCode = await check(process.argv[2], process.argv[3]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
