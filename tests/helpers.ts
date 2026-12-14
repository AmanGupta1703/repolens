import { realpath, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach } from 'vitest';

const temporary = new Set<string>();
export async function tree(files: Record<string, string | Buffer> = {}): Promise<string> {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'repolens-test-')));
  temporary.add(root);
  for (const [relative, data] of Object.entries(files)) {
    const filename = path.join(root, relative);
    await mkdir(path.dirname(filename), { recursive: true });
    await writeFile(filename, data);
  }
  return root;
}
afterEach(async () => {
  await Promise.all(
    [...temporary].map((root) => rm(root, { recursive: true, force: true, maxRetries: 3 })),
  );
  temporary.clear();
});
