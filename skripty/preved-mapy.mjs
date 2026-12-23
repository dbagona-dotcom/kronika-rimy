// Převede podklady map do tvaru pro web: src/mapy/kapitoly/<kapitola>.json
// Spuštění: node skripty/preved-mapy.mjs 05 12 21   (bez čísel převede všechny)
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  existsSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { platno, STRANY, SIRKA, VYSKA } from '../src/mapy/platno.js'

const DATA = resolve('../kronika_rima_mapa/data')
const CIL = resolve('src/mapy/kapitoly')
const SVET = { zapad: -14, vychod: 57, jih: 21, sever: 62 } // co pokrývá src/mapy/svet.json

const DOPLNKY = JSON.parse(readFileSync('skripty/doplnky-map.json', 'utf8'))

const vyber = process.argv.slice(2)
const data = readdirSync(DATA)
  .filter((f) => f.endsWith('.json'))
  .map((f) => doplnena(f, JSON.parse(readFileSync(join(DATA, f), 'utf8').replace(/^\uFEFF/, ''))))

// Kontroluje se až výsledek po doplnění. S chybou se nepřevádí nic.
const docasna = mkdtempSync(join(tmpdir(), 'mapy-'))
for (const d of data) writeFileSync(join(docasna, d.kapitola + '.json'), JSON.stringify(d))
try {
  execFileSync(process.execPath, ['skripty/kontrola-map.mjs', docasna], { stdio: 'inherit' })
} finally {
  rmSync(docasna, { recursive: true })
}

// Přidá k podkladům výřezy, místa a trasy ze souboru doplnky-map.json
function doplnena(soubor, d) {
  const x = DOPLNKY[soubor.slice(0, 2)]
  if (!x) return d
  const slozka = readdirSync('src/obsah_strany').find((s) =>
    existsSync(join('src/obsah_strany', s, soubor)),
  )
  const text = JSON.parse(
    readFileSync(join('src/obsah_strany', slozka, soubor), 'utf8').replace(/^\uFEFF/, ''),
  ).sections.konflikt.join('\n')

  for (const nova of x.zastavky ?? []) {
    // Nová zastávka nahradí fázi se stejnou kotvou a převezme její popisek
    let popisek = nova.popisek
    for (const z of d.zastavky) {
      popisek ??= z.faze.find((f) => f.kotva === nova.kotva)?.popisek
      z.faze = z.faze.filter((f) => f.kotva !== nova.kotva)
    }
    const predtim = d.zastavky.findLast((z) => text.indexOf(z.kotva) < text.indexOf(nova.kotva))
    d.zastavky.push({
      ...predtim,
      jistota: nova.lat === null ? 'neznama' : 'sporna',
      uroven: 'hlavni',
      faze: [],
      ...nova,
      popisek,
    })
  }
  d.zastavky.sort((a, b) => text.indexOf(a.kotva) - text.indexOf(b.kotva))
  d.zastavky.forEach((z, i) => (z.poradi = i + 1))
  return {
    ...d,
    vyrez: x.vyrez ?? d.vyrez,
    vyrezy: x.vyrezy ?? [],
    orientacni_mista: [...d.orientacni_mista, ...(x.orientacni_mista ?? [])],
    trasy: [...d.trasy, ...(x.trasy ?? [])],
  }
}

function preved(d) {
  const kroky = []
  const mista = []
  const krokZastavky = {}

  for (const z of d.zastavky) {
    // Stejná kotva = jeden krok
    let krok = kroky.findIndex((k) => k.kotva === z.kotva)
    if (krok < 0) {
      krok =
        kroky.push({
          kotva: z.kotva,
          rok: z.rok_text,
          popisek: z.popisek,
          poznamky: [],
          mista: [],
        }) - 1
    }
    krokZastavky[z.id] = krok
    const k = kroky[krok]
    if (z.poloha_poznamka && !k.poznamky.includes(z.poloha_poznamka))
      k.poznamky.push(z.poloha_poznamka)

    if (z.lat !== null) {
      // Stejné souřadnice, nebo stejný název hned vedle = jeden bod
      let m = mista.findIndex(
        (x) =>
          (x.gps[0] === z.lat && x.gps[1] === z.lon) ||
          (x.stavy[0].nazev === z.nazev_na_mape &&
            Math.hypot(x.gps[0] - z.lat, x.gps[1] - z.lon) < 0.1),
      )
      if (m < 0)
        m =
          mista.push({
            gps: [z.lat, z.lon],
            jistota: z.jistota,
            vedlejsi: true,
            jenVyrez: z.jen_vyrez,
            stavy: [],
          }) - 1
      if (z.uroven === 'hlavni') mista[m].vedlejsi = false
      mista[m].stavy.push({ krok, nazev: z.nazev_na_mape, vysledek: z.vysledek_pro_rim })
      k.mista.push(m)
    }
    for (const f of z.faze) kroky.push({ ...k, kotva: f.kotva, popisek: f.popisek })
  }
  for (const o of d.orientacni_mista) {
    // Když je orientační místo zároveň zastávkou, stačí ho ukázat jednou, ale od začátku
    const stejne = mista.find(
      (m) =>
        m.stavy[0].nazev === o.nazev_na_mape &&
        Math.hypot(m.gps[0] - o.lat, m.gps[1] - o.lon) < 0.1,
    )
    if (stejne) stejne.odZacatku = true
    else
      mista.push({
        gps: [o.lat, o.lon],
        orientacni: true,
        jenVyrez: o.jen_vyrez,
        stavy: [{ krok: -1, nazev: o.nazev_na_mape }],
      })
  }

  const poloha = Object.fromEntries(
    [...d.zastavky, ...d.orientacni_mista].map((x) => [x.id, [x.lat, x.lon]]),
  )
  const trasy = d.trasy.map((t) => ({
    // Trasa se ukáže s cílem. Když cíl není zastávka, tak se začátkem.
    krok: krokZastavky[t.ukaz_u] ?? krokZastavky[t.do] ?? krokZastavky[t.z],
    kdo: t.kdo,
    dolozena: t.jistota === 'dolozena',
    body: [poloha[t.z], ...t.body, poloha[t.do]],
  }))

  // Každý krok použije nejmenší výřez, do kterého se vejdou jeho místa i trasy
  const vyrezy = [d.vyrez, ...(d.vyrezy ?? [])]
  const uvnitr = (v, [lat, lon]) =>
    lat >= v.jih && lat <= v.sever && lon >= v.zapad && lon <= v.vychod
  let minuly = 0
  kroky.forEach((k, i) => {
    const body = [
      ...k.mista.map((m) => mista[m].gps),
      ...trasy.filter((t) => t.krok === i).flatMap((t) => t.body),
    ]
    if (body.length) minuly = vyrezy.findLastIndex((v) => body.every((b) => uvnitr(v, b)))
    k.vyrez = minuly
    const vojska = [...new Set(trasy.filter((t) => t.krok === i).map((t) => t.kdo))]
    if (vojska.length) k.trasa = vojska.join(', ')
  })

  mista.forEach((m) => (m.strany = []))
  vyrezy.forEach((v, i) => umistiPopisky(d.kapitola, v, i, mista, trasy))
  return { nazev: d.nazev, vyrezy, kroky, mista, trasy }
}

// ── NÁZVY MÍST: vybere strany tak, aby se co nejmíň překrývaly ──
function umistiPopisky(kapitola, vyrez, cisloVyrezu, vsechna, trasy) {
  const { naX, naY, okraje } = platno(vyrez)
  const mista = vsechna.filter(({ gps: [lat, lon], jenVyrez }) => {
    if ((jenVyrez ?? cisloVyrezu) !== cisloVyrezu) return false
    const [x, y] = [naX(lon), naY(lat)]
    return x >= 0 && x <= SIRKA && y >= 0 && y <= VYSKA
  })
  if (
    okraje.zapad < SVET.zapad ||
    okraje.vychod > SVET.vychod ||
    okraje.jih < SVET.jih ||
    okraje.sever > SVET.sever
  )
    console.log(`  ! ${kapitola}/${cisloVyrezu}: mapa sahá mimo podkladové pobřeží`)

  const body = mista.map((m) => ({ x: naX(m.gps[1]), y: naY(m.gps[0]) }))
  const cary = trasy.flatMap(({ body: b }) =>
    b.slice(1).flatMap((c, i) =>
      Array.from({ length: 12 }, (_, n) => ({
        x: naX(b[i][1] + ((c[1] - b[i][1]) * n) / 12),
        y: naY(b[i][0] + ((c[0] - b[i][0]) * n) / 12),
      })),
    ),
  )
  const jmena = Object.keys(STRANY)
  const ramecek = (i, strana) => {
    const { dx, dy, 'text-anchor': kotva } = STRANY[strana]
    const mensi = mista[i].vedlejsi || mista[i].orientacni
    const w = Math.max(...mista[i].stavy.map((s) => s.nazev.length)) * (mensi ? 8.4 : 9.6)
    const x = body[i].x + dx - { start: 0, end: w, middle: w / 2 }[kotva]
    return { x, y: body[i].y + dy - 11, w, h: 14 }
  }
  const prekryv = (a, b) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const volba = mista.map(() => 'vpravo')
  const kolize = (i, r) =>
    volba.reduce((s, v, j) => (j === i ? s : s + prekryv(r, ramecek(j, v))), 0) +
    body.reduce(
      (s, b, j) => (j === i ? s : s + 2 * prekryv(r, { x: b.x - 12, y: b.y - 12, w: 24, h: 24 })),
      0,
    )
  const cena = (i, strana) => {
    const r = ramecek(i, strana)
    const ven =
      Math.max(0, 4 - r.x) +
      Math.max(0, r.x + r.w - SIRKA + 4) +
      Math.max(0, 4 - r.y) +
      Math.max(0, r.y + r.h - VYSKA + 4)
    const pres = cary.filter(
      (c) => c.x > r.x && c.x < r.x + r.w && c.y > r.y && c.y < r.y + r.h,
    ).length
    return kolize(i, r) + ven * 60 + pres * 6 + jmena.indexOf(strana)
  }
  // Zkusí to z mnoha různých začátků a nechá nejlepší výsledek (vždy stejný, bez náhody)
  let nejlepsi = { cena: Infinity }
  for (let start = 0; start < 300; start++) {
    mista.forEach(
      (_, i) => (volba[i] = jmena[(start * (i + 1) + ((start * i) >> 3)) % jmena.length]),
    )
    for (let kolo = 0; kolo < 8; kolo++)
      mista.forEach((_, i) => {
        volba[i] = jmena.reduce((a, b) => (cena(i, b) < cena(i, a) ? b : a))
      })
    const celkem = volba.reduce((s, v, i) => s + cena(i, v), 0)
    if (celkem < nejlepsi.cena) nejlepsi = { cena: celkem, volba: [...volba] }
  }
  nejlepsi.volba.forEach((v, i) => (volba[i] = v))
  mista.forEach((m, i) => {
    m.strany[cisloVyrezu] = volba[i]
    if (kolize(i, ramecek(i, volba[i])) > 12)
      console.log(`  ! ${kapitola}/${cisloVyrezu}: název ${m.stavy[0].nazev} se s něčím překrývá`)
  })
}

mkdirSync(CIL, { recursive: true })
for (const d of data.filter((d) => !vyber.length || vyber.includes(d.kapitola.slice(0, 2)))) {
  const m = preved(d)
  writeFileSync(join(CIL, d.kapitola + '.json'), JSON.stringify(m) + '\n')
  console.log(
    `${d.kapitola}: kroků ${m.kroky.length}, míst ${m.mista.length}, tras ${m.trasy.length}`,
  )
}
