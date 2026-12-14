import { isUtf8 } from 'node:buffer';
import path from 'node:path';

const extensions: Record<string, string> = {
  TypeScript: 'ts tsx mts cts',
  JavaScript: 'js jsx mjs cjs',
  Python: 'py pyi pyw',
  Rust: 'rs',
  Go: 'go',
  Java: 'java',
  Kotlin: 'kt kts',
  Swift: 'swift',
  Dart: 'dart',
  PHP: 'php phtml',
  Ruby: 'rb rake gemspec',
  C: 'c h',
  'C++': 'cpp cxx cc c++ hpp hxx hh',
  'C#': 'cs csx',
  'F#': 'fs fsi fsx',
  'Objective-C': 'm mm',
  R: 'r rmd',
  Zig: 'zig',
  Scala: 'scala sc',
  Haskell: 'hs lhs',
  Lua: 'lua',
  Elixir: 'ex exs',
  Erlang: 'erl hrl',
  Perl: 'pl pm',
  Julia: 'jl',
  Clojure: 'clj cljs cljc',
  Solidity: 'sol',
  Vue: 'vue',
  Svelte: 'svelte',
  Astro: 'astro',
  CSS: 'css',
  Sass: 'scss sass',
  Less: 'less',
  HTML: 'html htm',
  XML: 'xml xsl csproj svg',
  JSON: 'json jsonc jsonl ndjson ipynb',
  YAML: 'yaml yml',
  TOML: 'toml',
  Markdown: 'md mdx markdown',
  Shell: 'sh bash zsh fish',
  PowerShell: 'ps1 psm1',
  Batch: 'bat cmd',
  SQL: 'sql',
  GraphQL: 'graphql gql',
  Terraform: 'tf tfvars',
  'Protocol Buffers': 'proto',
  INI: 'ini cfg properties',
  'Plain text': 'txt log',
  CSV: 'csv tsv',
  LaTeX: 'tex',
  'Vim Script': 'vim',
};
const byExtension = new Map(
  Object.entries(extensions).flatMap(([language, names]) =>
    names.split(' ').map((name) => [name, language] as const),
  ),
);
const filenames = new Map(
  Object.entries({
    makefile: 'Makefile',
    gnumakefile: 'Makefile',
    gemfile: 'Ruby',
    rakefile: 'Ruby',
    '.bashrc': 'Shell',
    '.zshrc': 'Shell',
    'cmakelists.txt': 'CMake',
    '.gitignore': 'Git ignore',
    'go.mod': 'Go modules',
    'go.sum': 'Go modules',
  }),
);

export function decode(data: Buffer): string | undefined {
  if (data.includes(0) || !isUtf8(data)) return;
  return data.toString('utf8').replace(/^\uFEFF/, '');
}

export function languageFor(file: string, text: string): string {
  const base = path.posix.basename(file).toLowerCase();
  if (/^(dockerfile|containerfile)(\.|$)/.test(base)) return 'Dockerfile';
  const language = filenames.get(base) ?? byExtension.get(path.posix.extname(base).slice(1));
  if (language) return language;
  if (text.startsWith('#!')) {
    const line = text.slice(0, 256).split(/[\r\n]/, 1)[0]!;
    if (/\bpython[\d.]*\b/.test(line)) return 'Python';
    if (/\b(node|nodejs|bun)\b/.test(line)) return 'JavaScript';
    if (/\b(sh|bash|zsh|fish|dash)\b/.test(line)) return 'Shell';
    if (/\bruby\b/.test(line)) return 'Ruby';
  }
  return 'Other';
}
