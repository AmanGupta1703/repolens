import type { Report } from '../core/analyze.js';
import { clean, scope, sections, summary, type Section } from './presentation.js';

function escape(text: string): string {
  return clean(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const style = `
:root{color-scheme:light dark;--paper:#f5f6f2;--panel:white;--ink:#172c32;--muted:#54686d;--line:#d8e0de;--accent:#006958;--tint:#e4f3ed}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{width:min(1100px,94%);margin:36px auto 60px}
header{background:#102d34;color:white;border-radius:16px;padding:clamp(18px,4vw,46px);overflow-wrap:anywhere}
.brand{color:#84eed4;text-transform:uppercase;font-size:13px;letter-spacing:.18em;font-weight:750}
h1{font-size:clamp(26px,5vw,48px);line-height:1.16;letter-spacing:-.035em;margin:14px 0 10px}
time{color:#c8dada;font-size:14px}
dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:28px 0 0;gap:18px}
dl div{padding-top:12px;border-top:1px solid #456066}
dt{color:#d0e3e1;font-size:14px}
dd{margin:2px 0 0;font-weight:660;font-size:clamp(20px,3vw,29px)}
nav{display:flex;gap:8px;flex-wrap:wrap;margin:24px 0 32px}
a{color:var(--accent);font-size:14px;font-weight:600;text-decoration:none}
nav a{padding:6px 12px;background:var(--tint);border-radius:7px}
a:hover{text-decoration:underline}
section{background:var(--panel);border:1px solid var(--line);border-radius:12px;margin:16px 0;padding:clamp(16px,3vw,30px);scroll-margin:16px}
h2{font-size:22px;letter-spacing:-.02em;margin:0}
p{color:var(--muted);margin:5px 0 16px;overflow-wrap:anywhere}
p:last-child{margin:12px 0 0}
.scroll{overflow-x:auto}
table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
td,th{padding:10px 12px;vertical-align:top;border-bottom:1px solid var(--line);overflow-wrap:anywhere;min-width:84px}
th{background:var(--paper);font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
td:first-child{font-weight:550}
tr:last-child td{border:none}
tbody tr:hover{background:var(--tint)}
meter{width:clamp(60px,10vw,125px);margin-left:12px;accent-color:var(--accent)}
footer{text-align:right}
@media(prefers-color-scheme:dark){:root{--paper:#101b20;--panel:#18292e;--ink:#eef6f7;--muted:#afc3c8;--accent:#93f1d2;--tint:#23413e;--line:#314a4d}}
@media(max-width:650px){main{margin-top:12px}dl{grid-template-columns:1fr 1fr}td,th{min-width:94px}meter{display:none}}
@media print{nav,footer{display:none}main{width:100%;margin:0}section{padding:12px;border:0}tr,h2,p{break-inside:avoid}h2,p{break-after:avoid}*{background:white!important;color:black!important}.scroll{overflow:visible}td,th{min-width:0;padding:4px}table{font-size:11px}}
`;

function table(section: Section): string {
  if (!section.rows.length) return `<p>${escape(section.empty)}</p>`;
  const heads = section.columns.map((v) => `<th scope="col">${escape(v)}</th>`).join('');
  const rows = section.rows
    .map(
      (row) =>
        '<tr>' +
        row
          .map((v, i) => {
            const meter =
              section.id === 'languages' && i === 1
                ? `<meter min="0" max="100" value="${Number.parseFloat(v)}" aria-label="Line share"></meter>`
                : '';
            return `<td>${escape(v)}${meter}</td>`;
          })
          .join('') +
        '</tr>',
    )
    .join('\n');
  return `<div class="scroll" role="region" tabindex="0" aria-label="${section.title}"><table><thead><tr>${heads}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function html(r: Report): string {
  const views = sections(r);
  const title = escape(r.repository);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${title} · RepoLens</title>
<style>${style}</style>
</head>
<body>
<main id="top">
<header><div class="brand">RepoLens / Repository report</div>
<h1>${title}</h1><time datetime="${r.generatedAt}">${r.generatedAt.replace('T', ' ').slice(0, 19)} UTC</time>
<dl>${summary(r)
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
    .join('')}</dl>
</header>
<p>${scope(r)}</p>
<nav aria-label="Report sections">${views.map((s) => `<a href="#${s.id}">${s.title}</a>`).join('')}</nav>
${views.map((s) => `<section id="${s.id}"><h2>${s.title}</h2><p>${escape(s.description)}</p>${table(s)}</section>`).join('\n')}
<footer><a href="#top">Back to top ↑</a></footer>
</main>
</body>
</html>
`;
}
