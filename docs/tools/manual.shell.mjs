// The look and the paths of the RC Surface manual. build_manual.mjs, beside this file, reads the
// Markdown and calls shell() once per language. The styles are in ../assets/manual.css.
// One manual serves the Live and the LUNA editions, so the bar links both landings.
//
// Paths in PAGES are relative to this folder; `root`, `home`, `luna` and `other` are as the page links them.

const BASE = 'https://ntworm.github.io/rc-surface/';

export const PAGES = [
  { lang: 'en', md: '../manual/manual.en.md', out: '../manual/index.html', img: '../manual/img/en', imgUrl: 'img/en/', root: '../', home: '../', luna: '../luna/', other: 'pt-br.html', url: 'manual/' },
  { lang: 'pt-BR', md: '../manual/manual.pt-BR.md', out: '../manual/pt-br.html', img: '../manual/img/pt-BR', imgUrl: 'img/pt-BR/', root: '../', home: '../pt-br.html', luna: '../luna/pt-br.html', other: './', url: 'manual/pt-br.html' },
];

const SITE = {
  name: 'RC Surface',
  words: {
    en: { made: 'Made by', editions: 'Editions', live: 'RC Surface for Ableton Live', forLuna: 'RC Surface for LUNA', note: 'Independent project · not affiliated with Ableton AG or Universal Audio. Ableton and Live are trademarks of Ableton AG. LUNA is a trademark of Universal Audio, Inc.' },
    'pt-BR': { made: 'Feito por', editions: 'Edições', live: 'RC Surface para Ableton Live', forLuna: 'RC Surface para LUNA', note: 'Projeto independente · sem vínculo com a Ableton AG nem com a Universal Audio. Ableton e Live são marcas da Ableton AG. LUNA é marca da Universal Audio, Inc.' },
  },
  head: (page) => `<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#141414">
<link rel="canonical" href="${BASE}${page.url}">
${PAGES.map((p) => `<link rel="alternate" hreflang="${p.lang}" href="${BASE}${p.url}">`).join('\n')}
<link rel="icon" type="image/svg+xml" href="${page.root}favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="${page.root}favicon-32.png">
<link rel="apple-touch-icon" href="${page.root}apple-touch-icon.png">
<link rel="stylesheet" href="${page.root}assets/manual.css">`,
  open: '<div class="sheet">',
  close: '</div>',
  top: (page, t, lang) => `<div class="mast">
<a class="m-brand" href="${page.home}" aria-label="${t.live}"><img src="${page.root}rc-mark.svg" alt="RC " width="40" height="32">Surface</a>
<span class="m-what">${t.manual}</span>
<span class="grow"></span>
<span class="m-ed" role="group" aria-label="${t.editions}"><a href="${page.home}" title="${t.live}">Live</a><a href="${page.luna}" title="${t.forLuna}">LUNA</a></span>
${lang}
</div>`,
  foot: (page, t) => `<span>${t.made} <b>Gabriel Worm</b></span>
<span>${t.support}: <a href="mailto:gabwormtrad@gmail.com">gabwormtrad@gmail.com</a></span>
<span><a href="${page.home}">${t.live}</a></span>
<span><a href="${page.luna}">${t.forLuna}</a></span>
<span class="note">${t.note}</span>`,
  num: (n) => `<i>${String(n + 1).padStart(2, '0')}</i>`,
  tone: () => '',
};

// ---- From here down the three manuals share the same code: the page frame, the contents list, the script.

const WORDS = {
  en: { skip: 'Skip to the text', manual: 'Manual', contents: 'Contents', filter: 'Filter titles', none: 'No title has these letters.', language: 'Language', other: 'Português (Brasil)', close: 'Close', picture: 'Picture at full size', support: 'Support' },
  'pt-BR': { skip: 'Ir para o texto', manual: 'Manual', contents: 'Conteúdo', filter: 'Filtrar títulos', none: 'Nenhum título tem essas letras.', language: 'Idioma', other: 'English', close: 'Fechar', picture: 'Figura em tamanho real', support: 'Suporte' },
};
const SHORT = { en: 'EN', 'pt-BR': 'PT' };

/** The two languages; the other one is a link that the script completes with the section being read. */
function langs(page, t) {
  const items = PAGES.map((p) => (p.lang === page.lang
    ? `<b aria-current="true" lang="${p.lang}">${SHORT[p.lang]}</b>`
    : `<a href="${page.other}" data-other="${page.other}" lang="${p.lang}" hreflang="${p.lang}" title="${t.other}" aria-label="${t.other}">${SHORT[p.lang]}</a>`));
  return `<span class="m-lang" role="group" aria-label="${t.language}">${items.join('')}</span>`;
}

// Runs after the page is whole. Without it the page still reads: the contents stay open at the top.
const SCRIPT = String.raw`(function () {
  var d = document, toc = d.getElementById('m-toc'), nav = toc.parentNode, box = toc.querySelector('.m-toc-b');
  var wide = matchMedia('(min-width: 960px)'), now = toc.querySelector('.m-toc-now');
  var links = [].slice.call(box.querySelectorAll('.m-list a'));
  var marks = links.map(function (a) { return d.getElementById(a.getAttribute('href').slice(1)); });
  var cur = -1, pin = -1, wait = 0;
  function each(list, fn) { [].forEach.call(list, fn); }

  // Contents: always open beside the text, an opener above it on a narrow screen.
  function fit() { toc.open = wide.matches; }
  fit();
  wide.addEventListener('change', fit);
  toc.addEventListener('toggle', function () { if (wide.matches && !toc.open) toc.open = true; });
  box.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a) return;
    pin = links.indexOf(a);
    if (!wide.matches) toc.open = false;
  });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wide.matches && toc.open) { toc.open = false; toc.firstElementChild.focus(); } });
  d.addEventListener('click', function (e) { if (!wide.matches && toc.open && !nav.contains(e.target)) toc.open = false; });
  each(['wheel', 'touchmove', 'keydown'], function (n) { addEventListener(n, function () { pin = -1; }, { passive: true }); });

  // Which title is being read.
  function spy() {
    wait = 0;
    var line = parseFloat(getComputedStyle(d.documentElement).scrollPaddingTop) + 12 || 80, k = -1, i;
    for (i = 0; i < marks.length; i++) if (marks[i].getBoundingClientRect().top <= line) k = i;
    if (pin >= 0 && innerHeight + scrollY >= d.documentElement.scrollHeight - 4) k = pin;
    if (k === cur) return;
    if (cur >= 0) links[cur].removeAttribute('aria-current');
    each(box.querySelectorAll('.in'), function (a) { a.classList.remove('in'); });
    cur = k;
    var name = '';
    if (k >= 0) {
      var a = links[k], top = a.closest('.m-list > li').firstElementChild;
      a.setAttribute('aria-current', 'true');
      if (top !== a) top.classList.add('in');
      name = [].map.call(top.children, function (c) { return c.textContent; }).join(' ');
      if (wide.matches) {
        var r = a.getBoundingClientRect(), b = nav.getBoundingClientRect();
        if (r.top < b.top + 48 || r.bottom > b.bottom - 16) nav.scrollTop += r.top - b.top - b.height / 3;
      }
    }
    now.textContent = name;
  }
  function soon() { if (!wait) wait = requestAnimationFrame(spy); }
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  addEventListener('hashchange', soon);
  spy();

  // The other language opens at the section being read.
  each(d.querySelectorAll('a[data-other]'), function (a) {
    a.addEventListener('click', function () {
      var id = cur >= 0 ? marks[cur].id : location.hash.slice(1);
      a.href = a.getAttribute('data-other') + (id ? '#' + id : '');
    });
  });

  // Filter over the titles of the contents list. It does not search the text.
  var q = d.getElementById('m-q'), none = box.querySelector('.m-none');
  function plain(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  q.parentNode.hidden = false;
  q.addEventListener('input', function () {
    var v = plain(q.value.trim()), any = false;
    each(box.querySelectorAll('.m-list > li'), function (li) {
      var own = plain(li.firstElementChild.textContent).indexOf(v) >= 0, hit = own;
      each(li.querySelectorAll('li'), function (s) {
        var ok = own || plain(s.textContent).indexOf(v) >= 0;
        s.hidden = !ok;
        if (ok) hit = true;
      });
      li.hidden = !hit;
      if (hit) any = true;
    });
    none.hidden = any;
  });
  q.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var first = links.filter(function (a) { return a.offsetParent; })[0];
    if (first) { e.preventDefault(); first.click(); }
  });

  // A picture drawn smaller than it is opens at full size.
  var dlg = d.querySelector('.m-zoom');
  if (dlg.showModal) {
    var pics = d.querySelectorAll('.m-text figure img');
    function mark() { each(pics, function (im) { im.classList.toggle('m-big', im.clientWidth > 0 && +im.getAttribute('width') > im.clientWidth + 8); }); }
    each(pics, function (im) {
      im.addEventListener('load', mark);
      im.addEventListener('click', function () {
        if (!im.classList.contains('m-big')) return;
        var big = dlg.querySelector('img');
        big.src = im.currentSrc || im.src;
        big.alt = im.alt;
        dlg.showModal();
      });
    });
    dlg.addEventListener('click', function () { dlg.close(); });
    addEventListener('resize', mark);
    mark();
  }

  addEventListener('beforeprint', function () { toc.open = true; });
})();`;

/** One page of the manual. `doc` comes from build_manual.mjs; nothing here depends on the clock. */
export function shell(page, doc, { esc, inline }) {
  const t = { ...WORDS[page.lang], ...SITE.words[page.lang] };
  const bare = (html) => html.replace(/<[^>]+>/g, '');
  const title = doc.title || `${SITE.name} ${t.manual}`;
  const about = bare(doc.lead[0] || title).slice(0, 300).replace(/&\w*$/, '');
  const numbered = doc.sections.every((s) => !/^\d/.test(s.title));
  const num = (n) => (numbered ? SITE.num(n) : '');
  const contents = doc.sections.map((s, n) => {
    const subs = s.subs.map((u) => `<li><a href="#${u.id}">${inline(u.title)}</a></li>`).join('');
    return `<li${SITE.tone(n)}><a href="#${s.id}">${num(n)}<span>${inline(s.title)}</span></a>${subs ? `<ol>${subs}</ol>` : ''}</li>`;
  });
  const sections = doc.sections.map((s, n) => `<section class="m-sec" id="${s.id}"${SITE.tone(n)}>
<h2>${num(n)}<span>${inline(s.title)}</span></h2>
${s.html.join('\n')}
</section>`);
  return `<!doctype html>
<html lang="${page.lang}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${about}">
${SITE.head(page)}
<script>document.documentElement.className = 'js';</script>
</head>
<body class="m">
<a class="skip" href="#m-text">${t.skip}</a>
${SITE.open}
<header class="m-top">
${SITE.top(page, t, langs(page, t))}
</header>
<p class="m-print">${esc(title)}</p>
<div class="m-wrap">
<nav class="m-toc" aria-label="${t.contents}">
<details id="m-toc" open>
<summary><span class="m-toc-l">${t.contents}</span><span class="m-toc-now" aria-hidden="true"></span><span class="m-toc-x" aria-hidden="true"></span></summary>
<div class="m-toc-b">
<p class="m-filter" hidden><label for="m-q">${t.filter}</label><input id="m-q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false"></p>
<ol class="m-list">
${contents.join('\n')}
</ol>
<p class="m-none" hidden>${t.none}</p>
</div>
</details>
</nav>
<main class="m-text" id="m-text">
<header class="m-head">
<h1>${inline(title)}</h1>
${doc.lead.join('\n')}
</header>
${sections.join('\n')}
</main>
</div>
<footer class="m-foot">
${SITE.foot(page, t)}
</footer>
${SITE.close}
<dialog class="m-zoom" aria-label="${t.picture}"><img alt=""><form method="dialog"><button>${t.close}</button></form></dialog>
<script>
${SCRIPT}
</script>
</body>
</html>
`;
}
