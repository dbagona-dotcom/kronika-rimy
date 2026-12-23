// Ověří, že hotové stránky obsahují skutečný text i bez JavaScriptu.
// Spouští ji prerender.mjs po každém sestavení, samostatně: node skripty/kontrola-webu.mjs [složka]
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { vsechnyId } from '../src/composables/seznamKapitol.js'
import { WEB, SEKCE, adresy, kapitoly, stanoviste, odstavceKapitoly } from './obsah-webu.mjs'

const entity = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00A0' }
const odkoduj = (t) =>
  t
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n))
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, n) => entity[n])
const mezery = (t) => t.replace(/\s+/g, ' ').trim()

// Nová kapitola má stránku hned, ale odkazy na ni vzniknou až po zapsání do seznamů v aplikaci
const zapsane = kapitoly.filter((k) => vsechnyId.includes(k.adresa))
export const nezapsane = kapitoly.filter((k) => !zapsane.includes(k)).map((k) => k.adresa)

export function kontrolaWebu(slozka) {
  const chyby = []

  for (const adresa of adresy) {
    const chyba = (text) => void chyby.push(`${adresa} ${text}`)
    const soubor = path.join(slozka, adresa, 'index.html')
    if (!fs.existsSync(soubor)) {
      chyba('stránka chybí')
      continue
    }
    const html = fs.readFileSync(soubor, 'utf-8')
    const pocet = (vzor) => (html.match(vzor) ?? []).length
    const telo = (html.match(/<body[^>]*>([\s\S]*)<\/body>/)?.[1] ?? '').replace(
      /<(script|style|noscript)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g,
      '',
    )
    const text = mezery(odkoduj(telo.replace(/<[^>]+>/g, ' ')))
    const odstavce = new Set(
      [...telo.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) =>
        mezery(odkoduj(m[1].replace(/<[^>]+>/g, ''))),
      ),
    )
    const nadpisy = [...telo.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => mezery(m[1]))
    const odkazy = new Set([...telo.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1]))
    const chybiOdstavce = (seznam) => {
      const kolik = seznam.filter((o) => !odstavce.has(mezery(o))).length
      if (kolik) chyba(`chybí ${kolik} z ${seznam.length} odstavců`)
    }

    // Metadata
    for (const [co, vzor] of Object.entries({
      title: /<title>[^<]+<\/title>/g,
      popisek: /<meta[^>]*\sname="?description\b/g,
      canonical: /<link[^>]*\srel="?canonical\b/g,
      'og:title': /property="?og:title\b/g,
      'og:description': /property="?og:description\b/g,
      'og:url': /property="?og:url\b/g,
      'og:type': /property="?og:type\b/g,
      'og:locale': /property="?og:locale\b/g,
      h1: /<h1\b/g,
    }))
      if (pocet(vzor) !== 1) chyba(`${co}: ${pocet(vzor)}×, má být 1×`)
    if (!html.includes(`<link rel="canonical" href="${WEB}${adresa}"`)) chyba('špatný canonical')
    if (!html.includes(`property="og:url" content="${WEB}${adresa}"`)) chyba('špatné og:url')

    let data = {}
    try {
      const bloky = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      if (bloky.length !== 1) throw new Error(`${bloky.length}×`)
      data = JSON.parse(bloky[0][1])
    } catch (e) {
      chyba(`neplatný JSON-LD: ${e.message}`)
    }

    // Obsah
    if (text.length < 500) chyba(`v těle je jen ${text.length} znaků textu`)
    for (const cil of odkazy)
      if (/^\/(?!assets|images|img)/.test(cil) && !adresy.includes(cil))
        chyba(`odkaz ${cil} nevede na existující stránku`)

    const kapitola = kapitoly.find((k) => adresa === `/kapitola/${k.adresa}/`)
    const misto = stanoviste.find((s) => adresa === `/areal/${s.id}/`)
    if (kapitola) {
      chybiOdstavce(odstavceKapitoly(kapitola))
      if (!text.includes(mezery(kapitola.years))) chyba('chybí roky')
      for (const nadpis of Object.values(SEKCE))
        if (!nadpisy.includes(nadpis)) chyba(`chybí sekce ${nadpis}`)
      if (data.articleBody !== odstavceKapitoly(kapitola).join('\n\n')) chyba('neúplné articleBody')
      const i = vsechnyId.indexOf(kapitola.adresa)
      const sousede = i < 0 ? [] : [zapsane[i - 1], zapsane[i + 1]]
      for (const soused of sousede)
        if (soused && !odkazy.has(`/kapitola/${soused.adresa}/`))
          chyba(`chybí odkaz na ${soused.adresa}`)
    }
    if (misto) {
      chybiOdstavce([...misto.dospeli, ...misto.deti])
      if (nadpisy.length < 2) chyba('chybí nadpisy verzí')
    }
    if (adresa === '/casova-osa/')
      for (const k of zapsane)
        if (!odkazy.has(`/kapitola/${k.adresa}/`)) chyba(`chybí odkaz na ${k.adresa}`)
    if (adresa === '/areal/')
      for (const s of stanoviste)
        if (!odkazy.has(`/areal/${s.id}/`)) chyba(`chybí odkaz na stanoviště ${s.id}`)
  }

  // Soubory pro roboty
  const cti = (nazev) => {
    const soubor = path.join(slozka, nazev)
    return fs.existsSync(soubor) ? fs.readFileSync(soubor, 'utf-8') : ''
  }
  const mapa = [...cti('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  if (mapa.join() !== adresy.map((a) => WEB + a).join())
    chyby.push('sitemap.xml nesedí se stránkami')
  if (!cti('robots.txt').includes('Sitemap:')) chyby.push('chybí robots.txt')
  if (!cti('404.html')) chyby.push('chybí 404.html')
  if (/^\/\*\s/m.test(cti('_redirects'))) chyby.push('_redirects skrývá neexistující adresy')

  return chyby
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const chyby = kontrolaWebu(process.argv[2] ?? 'dist/ssr/client')
  chyby.slice(0, 15).forEach((ch) => console.error('✗ ' + ch))
  console.log(chyby.length ? `Chyb: ${chyby.length}` : `V pořádku, stránek: ${adresy.length}`)
  if (chyby.length) process.exit(1)
}
