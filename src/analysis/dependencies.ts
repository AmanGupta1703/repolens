import path from 'node:path';
import { parse } from 'smol-toml';
import { compare, record, type Diagnostic } from '../core/util.js';

type Ecosystem = 'npm' | 'PyPI' | 'Cargo' | 'Go' | 'Composer';
export interface Dependency {
  ecosystem: Ecosystem;
  manifest: string;
  scope: string;
  name: string;
  version: string;
}

type Emit = (scope: string, name: string, version: string) => void;
type Parser = (text: string, emit: Emit) => void;

function table(value: unknown): Record<string, unknown> {
  if (!record(value)) throw new Error('Expected a table');
  return value;
}

function mappings(value: unknown, scope: string, emit: Emit, allowMetadata = false) {
  if (value === undefined) return;
  for (const [name, spec] of Object.entries(table(value))) {
    if (typeof spec === 'string') emit(scope, name, spec);
    else if (allowMetadata && record(spec)) {
      const constraint =
        typeof spec.version === 'string'
          ? spec.version
          : spec.workspace
            ? 'workspace:*'
            : 'local or remote';
      emit(scope, typeof spec.package === 'string' ? spec.package : name, constraint);
    } else throw new Error('Expected a version string');
  }
}

const npm: Parser = (text, emit) => {
  const config = table(JSON.parse(text));
  for (const [field, scope] of Object.entries({
    dependencies: 'runtime',
    devDependencies: 'dev',
    peerDependencies: 'peer',
    optionalDependencies: 'optional',
  })) {
    mappings(config[field], scope, emit);
  }
};

const composer: Parser = (text, emit) => {
  const config = table(JSON.parse(text));
  mappings(config.require, 'runtime', emit);
  mappings(config['require-dev'], 'dev', emit);
};

function requirement(line: string, scope: string, emit: Emit) {
  const clean = line.trim().split(/\s+#|\s+--hash=|;/, 1)[0]!;
  if (!clean || /^[#-]/.test(clean)) return;
  const match = /^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*(.*)$/.exec(clean);
  if (!match || !/^(?:$|[<>=!~(@])/.test(match[2]!)) return;
  emit(scope, match[1]!, match[2]!.trim());
}

const requirements: Parser = (text, emit) => {
  for (const line of text.replace(/\\\r?\n/g, ' ').split(/\r?\n/))
    requirement(line, 'runtime', emit);
};

const pyproject: Parser = (text, emit) => {
  const doc = parse(text);
  const project = table(doc.project ?? {});
  const list = (scope: string, items: unknown) => {
    if (!Array.isArray(items)) throw new Error('Expected requirement array');
    for (const item of items) {
      if (typeof item === 'string') requirement(item, scope, emit);
    }
  };
  list('runtime', project.dependencies ?? []);
  for (const [group, items] of Object.entries(table(project['optional-dependencies'] ?? {})))
    list('extra/' + group, items);
  for (const [group, items] of Object.entries(table(doc['dependency-groups'] ?? {})))
    list(group, items);
  const poetry = table(table(doc.tool ?? {}).poetry ?? {});
  const add: Emit = (scope, name, version) => {
    if (name !== 'python') emit(scope, name, version);
  };
  mappings(poetry.dependencies, 'runtime', add, true);
  mappings(poetry['dev-dependencies'], 'dev', add, true);
  for (const [group, data] of Object.entries(table(poetry.group ?? {})))
    mappings(table(data).dependencies, group, add, true);
};

const cargo: Parser = (text, emit) => {
  const doc = parse(text);
  function collect(data: Record<string, unknown>, prefix: string) {
    mappings(data.dependencies, prefix + 'runtime', emit, true);
    mappings(data['dev-dependencies'], prefix + 'dev', emit, true);
    mappings(data['build-dependencies'], prefix + 'build', emit, true);
  }
  collect(doc, '');
  mappings(table(doc.workspace ?? {}).dependencies, 'workspace', emit, true);
  for (const target of Object.values(table(doc.target ?? {}))) collect(table(target), 'target/');
};

const goMod: Parser = (text, emit) => {
  let block = false;
  for (const line of text.split(/\r?\n/)) {
    const value = line.split('//', 1)[0]!.trim();
    if (/^require\s*\($/.test(value)) {
      block = true;
      continue;
    }
    if (value === ')') {
      block = false;
      continue;
    }
    if (!block && !value.startsWith('require ') && !value.startsWith('require\t')) continue;
    const [name, version] = value.replace(/^require\s+/, '').split(/\s+/);
    if (name && version)
      emit(/\/\/\s*indirect\b/.test(line) ? 'indirect' : 'runtime', name, version);
  }
};

const parsers = new Map<string, [Ecosystem, Parser]>([
  ['package.json', ['npm', npm]],
  ['composer.json', ['Composer', composer]],
  ['pyproject.toml', ['PyPI', pyproject]],
  ['Cargo.toml', ['Cargo', cargo]],
  ['go.mod', ['Go', goMod]],
]);

// Avoid leaking userinfo, query strings, local paths or tokens from direct references.
function constraint(spec: string) {
  const value = spec.trim();
  if (/^(?:file|link|portal):|^\.{1,2}[/\\]/i.test(value)) return 'local';
  if (/(?:\/\/|@|[?#\\]|^[a-z]+:)/i.test(value) && !/^workspace:[\w.*~^+-]+$/.test(value))
    return 'external';
  return value || '*';
}

export class Dependencies {
  private readonly entries: Dependency[] = [];
  private readonly manifests: string[] = [];

  inspect(manifest: string, text: string | undefined, warnings: Diagnostic[]) {
    const name = path.posix.basename(manifest);
    const match =
      parsers.get(name) ??
      (/^requirements(?:[-.][\w.-]+)?\.txt$/i.test(name)
        ? (['PyPI', requirements] as const)
        : undefined);
    if (!match) return;
    const [ecosystem, parser] = match;
    const pending: Dependency[] = [];
    try {
      if (text === undefined) throw new Error('Binary manifest');
      parser(text, (scope, raw, spec) => {
        const key = ecosystem === 'PyPI' ? raw.toLowerCase().replace(/[-_.]+/g, '-') : raw;
        pending.push({ ecosystem, manifest, scope, name: key, version: constraint(spec) });
      });
      this.manifests.push(manifest);
      for (const entry of pending) this.entries.push(entry);
    } catch {
      warnings.push({ path: manifest, message: `Could not parse ${ecosystem} manifest` });
    }
  }

  results() {
    const entries = this.entries.sort(
      (a, b) =>
        compare(a.ecosystem, b.ecosystem) ||
        compare(a.name, b.name) ||
        compare(a.manifest, b.manifest) ||
        compare(a.scope, b.scope) ||
        compare(a.version, b.version),
    );
    const packages = new Map<string, Set<string>>();
    const drift = [];
    for (const { ecosystem, name, version } of entries) {
      const key = ecosystem + '/' + name;
      if (!packages.has(key)) packages.set(key, new Set());
      if (!['workspace:*', 'external', 'local', 'local or remote'].includes(version))
        packages.get(key)!.add(version);
    }
    for (const [name, versions] of packages) {
      if (versions.size > 1) drift.push({ name, versions: [...versions].sort(compare) });
    }
    return { manifests: this.manifests.sort(compare), unique: packages.size, entries, drift };
  }
}
