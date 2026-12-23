// Po "quasar build -m ssr" uloží každou stránku jako hotové HTML s celým textem.
// V prohlížeči na něj aplikace jen naváže. Při jakékoli chybě skončí nenulovým kódem,
// takže Netlify nic nenasadí a zůstane předchozí verze.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderToString } from 'vue/server-renderer'
import { WEB, adresy, kapitoly, stanoviste, odstavceKapitoly } from './skripty/obsah-webu.mjs'
import { kontrolaWebu, nezapsane } from './skripty/kontrola-webu.mjs'

const SSR = path.resolve('dist/ssr')
const VYSTUP = path.join(SSR, 'client')
const nacti = async (soubor) => (await import(pathToFileURL(path.join(SSR, soubor)))).default

const vytvorAplikaci = await nacti('server/server-entry.js')
const sablona = await nacti('render-template.js')
const manifest = JSON.parse(fs.readFileSync(path.join(SSR, 'quasar.manifest.json'), 'utf-8'))

const esc = (t) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Nahradí přesně jedno místo, jinak sestavení spadne
function nahrad(html, vzor, novy, co) {
  const pocet = html.split(vzor).length - 1
  if (pocet !== 1) throw new Error(`Prerender: "${co}" nalezeno ${pocet}×, má být 1×`)
  return html.replace(vzor, () => novy)
}

function zkrat(text, max = 155) {
  if (text.length <= max) return text
  return text.slice(0, text.lastIndexOf(' ', max - 1)).replace(/[\s,;:–-]+$/, '') + '…'
}

// ─── METADATA ─────────────────────────────────────────────────────────────────

const stranky = {
  '/': {
    title: `Kronika Říma — Historie starověkého Říma ve ${kapitoly.length} kapitolách`,
    popis:
      'Šest století válek, triumfů a proher. Příběhy, které formovaly antický svět – vyprávěné tak, abys cítil prach bitevního pole.',
    typ: 'WebSite',
  },
  '/casova-osa/': {
    title: 'Časová osa | Kronika Říma',
    popis: `Chronologický přehled všech ${kapitoly.length} konfliktů Kroniky Říma od republiky po císařství.`,
  },
  '/o-projektu/': {
    title: 'O projektu | Kronika Říma',
    popis:
      'Studentský projekt mapující šest století římských vojenských dějin od první samnitské války po markomanská tažení Marka Aurelia.',
  },
  '/areal/': {
    title: 'Terra Felix — Výzbroj a výstroj legionáře | Kronika Říma',
    popis:
      'Průvodce výstrojí a historií římských legionářů na areálu Terra Felix. Přilby, brnění, meče, štíty a více.',
  },
}
for (const k of kapitoly)
  stranky[`/kapitola/${k.adresa}/`] = {
    title: `${k.title} | Kronika Říma`,
    popis: k.sections.kontext[0],
    text: odstavceKapitoly(k),
  }
for (const s of stanoviste)
  stranky[`/areal/${s.id}/`] = {
    title: `${s.nazev} — ${s.podnadpis} | Terra Felix | Kronika Říma`,
    popis: s.dospeli[0],
    text: [...s.dospeli, ...s.deti],
  }

function hlavicka(adresa, { title, popis, text, typ }) {
  const url = WEB + adresa
  const kratky = zkrat(popis)
  const data = {
    '@context': 'https://schema.org',
    '@type': typ ?? (text ? 'Article' : 'WebPage'),
    name: title,
    ...(text && { headline: title, articleBody: text.join('\n\n') }),
    description: kratky,
    inLanguage: 'cs',
    url,
    publisher: { '@type': 'Organization', name: 'Kronika Říma', url: WEB + '/' },
  }
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(kratky)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(kratky)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="${text ? 'article' : 'website'}">
<meta property="og:site_name" content="Kronika Říma">
<meta property="og:locale" content="cs_CZ">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
}

// ─── VYKRESLENÍ ───────────────────────────────────────────────────────────────

// Styly a skripty, které daná stránka potřebuje hned
function soubory(moduly) {
  const seznam = new Set()
  for (const modul of moduly)
    for (const soubor of manifest[modul] ?? []) {
      for (const zavislost of manifest[path.basename(soubor)] ?? []) seznam.add(zavislost)
      seznam.add(soubor)
    }
  return [...seznam]
}

// Než se spustí aplikace, doplní výšku lišty, počet přečtených a ikonu režimu. Pak se sám odstraní.
const skriptLista = `<script>(function (d) {
  var lista = d.querySelector('.q-header'), html = d.documentElement
  function vyska() { html.style.setProperty('--vyska-listy', lista.offsetHeight + 'px') }
  html.classList.add('ma-listu')
  vyska()
  if (window.ResizeObserver) new ResizeObserver(vyska).observe(lista)
  try {
    if (html.classList.contains('light')) lista.querySelector('.theme-toggle').textContent = '☾'
    var pocet = Object.keys(JSON.parse(localStorage.getItem('kronika_progress')) || {}).length
    var stitek = lista.querySelector('.nav-badge')
    stitek.textContent = stitek.textContent.replace(/\\d+/, pocet)
  } catch (e) {}
  d.currentScript.remove()
})(document)</script>`

async function vykresli(adresa) {
  const ctx = {
    req: { url: adresa, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } },
    _meta: {},
  }
  const poVykresleni = []
  ctx.onRendered = (fn) => poVykresleni.push(fn)
  const aplikace = await vytvorAplikaci(ctx)
  let telo = await renderToString(aplikace, ctx)
  poVykresleni.forEach((fn) => fn())

  const [lista] = telo.match(/<header class="q-header[\s\S]*?<\/header>/) ?? ['horní lišta chybí']
  telo = nahrad(telo, lista, lista + skriptLista, 'horní lišta')
  if (adresa.startsWith('/kapitola/'))
    telo = nahrad(
      telo,
      'class="hero-img"',
      `class="hero-img" onload="this.classList.add('hero-img--loaded');this.previousElementSibling.classList.add('hero-placeholder--hidden')"`,
      'úvodní obrázek',
    )

  ctx._meta.runtimePageContent = telo
  ctx._meta.headTags = ''
  ctx._meta.htmlAttrs = 'lang="cs"'
  const hotove = sablona(ctx)
  // Text kapitoly si aplikace načítá zvlášť, ať na něj nečeká
  const data = Object.keys(manifest).filter(
    (m) =>
      m.startsWith('src/obsah_strany/') && adresa === `/kapitola/${path.basename(m, '.json')}/`,
  )
  const pripojit = soubory([...ctx.modules, ...data])
    .filter((s) => !hotove.includes(`"${s}"`))
    .map((s) =>
      s.endsWith('.css')
        ? `<link rel="stylesheet" crossorigin href="${s}">`
        : s.endsWith('.js')
          ? `<link rel="modulepreload" crossorigin href="${s}">`
          : '',
    )
    .join('\n')
  return nahrad(
    nahrad(hotove, '<title>Kronika Říma</title>', hlavicka(adresa, stranky[adresa]), 'title'),
    '</head>',
    pripojit + '\n</head>',
    'konec hlavičky',
  )
}

for (const adresa of adresy) {
  const html = await vykresli(adresa)
  const slozka = path.join(VYSTUP, adresa)
  fs.mkdirSync(slozka, { recursive: true })
  fs.writeFileSync(path.join(slozka, 'index.html'), html)
}

// ─── OSTATNÍ SOUBORY ──────────────────────────────────────────────────────────

// Neexistující adresy: Netlify pošle 404.html se stavem 404 a aplikace ukáže chybovou stránku
fs.writeFileSync(
  path.join(VYSTUP, '404.html'),
  nahrad(
    sablona({
      _meta: {
        runtimePageContent: '',
        headTags: '',
        htmlAttrs: 'lang="cs"',
        bodyClasses: '',
        bodyAttrs: '',
        bodyTags: `<script id="qmeta-init">window.__Q_META__={title:'',meta:{},link:{},script:{},htmlAttr:{},bodyAttr:{}}</script>`,
      },
    }),
    '<title>Kronika Říma</title>',
    '<title>Stránka nenalezena | Kronika Říma</title>\n<meta name="robots" content="noindex">',
    'title',
  ),
)

fs.writeFileSync(
  path.join(VYSTUP, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${adresy.map((a) => `  <url><loc>${WEB}${a}</loc></url>`).join('\n')}
</urlset>
`,
)

// Zkrácené adresy stanovišť: /areal/1 vede na /areal/01/
fs.writeFileSync(
  path.join(VYSTUP, '_redirects'),
  stanoviste
    .filter((s) => s.id.startsWith('0'))
    .map((s) => `/areal/${Number(s.id)} /areal/${s.id}/ 301\n`)
    .join(''),
)

const chyby = kontrolaWebu(VYSTUP)
if (chyby.length) {
  chyby.slice(0, 30).forEach((ch) => console.error('✗ ' + ch))
  throw new Error(`Kontrola webu našla chyb: ${chyby.length}. Nic se nenasadí.`)
}
if (nezapsane.length)
  console.warn(`! Nejsou v menu webu (seznamKapitol.js, CasovaOsa.vue): ${nezapsane.join(', ')}`)
console.log(`Hotovo, stránek s celým textem: ${adresy.length}`)
