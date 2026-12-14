import { createHash } from 'node:crypto';
import { compare } from '../core/util.js';

export class Duplicates {
  private readonly hashes = new Map<string, { bytes: number; paths: string[] }>();
  add(file: string, data: Buffer) {
    if (!data.length) return;
    const hash = createHash('sha256').update(data).digest('hex');
    const entry = this.hashes.get(hash);
    if (entry) entry.paths.push(file);
    else this.hashes.set(hash, { bytes: data.length, paths: [file] });
  }
  results() {
    const groups = [];
    let redundantBytes = 0;
    for (const [sha256, { bytes, paths }] of this.hashes) {
      if (paths.length < 2) continue;
      const savings = bytes * (paths.length - 1);
      redundantBytes += savings;
      groups.push({ sha256, bytes, redundantBytes: savings, paths: paths.sort(compare) });
    }
    groups.sort((a, b) => b.redundantBytes - a.redundantBytes || compare(a.paths[0]!, b.paths[0]!));
    return { redundantBytes, groups };
  }
}
