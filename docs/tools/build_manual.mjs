// Writes the manual pages from their Markdown, one page per language.
//
//   node <this file>            writes the pages
//   node <this file> --check    writes nothing; exits 1 when a page is stale or a link is broken
//
// The words live in the Markdown. The look and the paths live in manual.shell.mjs, beside this file.
// The two languages must have the same section ids: the apps and the language switch link to them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PAGES, shell } from './manual.shell.mjs';

const here = import.meta.dirname;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bold, code, links and bare e-mails inside one line. */
function inline(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  const out = esc(text)
    .replace(/`([^`]+)`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `${keep(`<a href="${u}">`)}${t}${keep('</a>')}`)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]*\w/g, (m) => keep(`<a href="mailto:${m}">${m}</a>`))
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  let html = out;
  while (/\u0000\d+\u0000/.test(html)) html = html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  return html;
}

/** Width and height of a PNG, so the page does not jump while the pictures load. */
function pngSize(file) {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const HEAD = /^(#{1,3}) (.+?)(?: \{#([\w-]+)\})?$/;
const START = /^(#{1,3} |[-] |\d+\. |```|\||!\[)/;

/** The Markdown the manuals use: titles with ids, paragraphs, lists, tables, code and pictures. */
export function parse(md, page) {
  const lines = md.replace(/\r/g, '').split('\n');
  const doc = { title: '', lead: [], sections: [], ids: new Set(), links: [] };
  let sink = doc.lead;
  let i = 0;
  const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    const head = line.match(HEAD);
    if (head) {
      const [, marks, text, id] = head;
      if (marks.length === 1) doc.title = text;
      else {
        if (!id) throw new Error(`${page.md}:${i + 1}: title without an id: ${text}`);
        if (doc.ids.has(id)) throw new Error(`${page.md}:${i + 1}: id used twice: ${id}`);
        doc.ids.add(id);
        if (marks.length === 2) {
          const section = { id, title: text, subs: [], html: [] };
          doc.sections.push(section);
          sink = section.html;
        } else {
          doc.sections.at(-1).subs.push({ id, title: text });
          sink.push(`<h3 id="${id}">${inline(text)}</h3>`);
        }
      }
      i += 1;
    } else if (line.startsWith('```')) {
      const code = [];
      for (i += 1; i < lines.length && !lines[i].startsWith('```'); i += 1) code.push(lines[i]);
      i += 1;
      sink.push(`<pre tabindex="0"><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (line.startsWith('![')) {
      const m = line.match(/^!\[(.*)\]\(img\/([\w-]+)\.png\)$/);
      if (!m) throw new Error(`${page.md}:${i + 1}: bad picture: ${line}`);
      const file = resolve(here, page.img, `${m[2]}.png`);
      if (existsSync(file)) {
        const [w, h] = pngSize(file);
        sink.push(`<figure class="${h > w ? 'alta' : 'larga'}"><img src="${page.imgUrl}${m[2]}.png" width="${w}" height="${h}" loading="lazy" alt="${esc(m[1])}"><figcaption>${inline(m[1])}</figcaption></figure>`);
      } else if (process.argv.includes('--check')) throw new Error(`picture missing: ${file}`);
      else console.warn(`picture missing: ${file}`);
      i += 1;
    } else if (line.startsWith('|')) {
      const rows = [];
      for (; i < lines.length && lines[i].startsWith('|'); i += 1) rows.push(lines[i]);
      const [top, , ...body] = rows;
      const names = cells(top);
      sink.push(`<div class="tabela"><table><thead><tr>${names.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body
        .map((r) => `<tr>${cells(r).map((c, n) => `<td data-h="${names[n].replace(/<[^>]+>/g, '')}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d/.test(line);
      const first = ordered ? Number.parseInt(line, 10) : 1;
      const mark = ordered ? /^\d+\. / : /^- /;
      const items = [];
      while (i < lines.length) {
        if (mark.test(lines[i])) items.push(lines[i].replace(mark, ''));
        else if (/^ {2,}\S/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`;
        else break;
        i += 1;
      }
      const tag = ordered ? 'ol' : 'ul';
      sink.push(`<${tag}${first > 1 ? ` start="${first}" style="--de:${first - 1}"` : ''}>${items.map((t) => `<li><span>${inline(t)}</span></li>`).join('')}</${tag}>`);
    } else {
      const text = [line.trim()];
      for (i += 1; i < lines.length && lines[i].trim() && !START.test(lines[i]); i += 1) text.push(lines[i].trim());
      sink.push(`<p>${inline(text.join(' '))}</p>`);
    }
  }
  for (const m of md.matchAll(/\]\(#([\w-]+)\)/g)) if (!doc.ids.has(m[1])) throw new Error(`${page.md}: link to a missing section: #${m[1]}`);
  return doc;
}

const check = process.argv.includes('--check');
const docs = PAGES.map((page) => ({ page, doc: parse(readFileSync(resolve(here, page.md), 'utf8'), page) }));
const [a, b] = docs.map(({ doc }) => [...doc.ids]);
if (a.join() !== b.join()) {
  const lack = [...a.filter((id) => !b.includes(id)), ...b.filter((id) => !a.includes(id))];
  throw new Error(`the languages have different sections: ${lack.join(', ') || 'another order'}`);
}
let stale = 0;
for (const { page, doc } of docs) {
  const out = resolve(here, page.out);
  const html = shell(page, doc, { esc, inline });
  if (check) {
    if (!existsSync(out) || readFileSync(out, 'utf8').replace(/\r/g, '') !== html) { console.error(`stale: ${out}`); stale = 1; }
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html);
    console.log(`${page.out}: ${doc.sections.length} sections`);
  }
}
process.exit(stale);
