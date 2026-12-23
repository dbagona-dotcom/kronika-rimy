// Kontrola podkladů pro mapy bitev. Nic nemění, jen čte.
// Spuštění ze složky projektu: node skripty/kontrola-map.mjs [složka s daty]
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DATA = resolve(process.argv[2] ?? '../kronika_rima_mapa/data')
const KAPITOLY = resolve('src/obsah_strany')
const HODNOTY = {
  uroven: ['hlavni', 'vedlejsi'],
  jistota: ['presna', 'priblizna', 'sporna', 'neznama'],
  vysledek_pro_rim: [null, 'vitezstvi', 'porazka', 'nerozhodne', 'obcanska_valka'],
}

const nactiJson = (cesta) => JSON.parse(readFileSync(cesta, 'utf8').replace(/^\uFEFF/, ''))

const texty = {}
for (const slozka of readdirSync(KAPITOLY).filter((s) => s.endsWith('_n_l')))
  for (const soubor of readdirSync(join(KAPITOLY, slozka)))
    if (/^\d\d_.*\.json$/.test(soubor)) texty[soubor] = join(KAPITOLY, slozka, soubor)

const chyby = []
const upozorneni = []
const pocty = { souboru: 0, zastavek: 0, kotev: 0, bodu: 0, tras: 0, bezPolohy: 0 }

function pozice(text, kotva) {
  const nalezy = []
  for (let i = text.indexOf(kotva); i >= 0; i = text.indexOf(kotva, i + 1)) nalezy.push(i)
  return nalezy
}

function zkontroluj(soubor) {
  const chyba = (co) => void chyby.push(`${soubor}: ${co}`)
  const pozor = (co) => upozorneni.push(`${soubor}: ${co}`)

  let d
  try {
    d = nactiJson(join(DATA, soubor))
  } catch (e) {
    return chyba(`neplatný JSON (${e.message})`)
  }
  if (!texty[soubor]) return chyba('na webu není kapitola se stejným názvem souboru')
  if (d.kapitola !== soubor.replace('.json', '')) chyba(`klíč kapitola je „${d.kapitola}“`)
  pocty.souboru++

  // Konec odstavce je \n, kotva tedy nemůže přesahovat do dalšího odstavce
  const konflikt = nactiJson(texty[soubor]).sections.konflikt.join('\n')

  function kotva(text, kde) {
    pocty.kotev++
    if (!text) return chyba(`${kde}: chybí kotva`)
    const n = pozice(konflikt, text)
    if (n.length !== 1) return chyba(`${kde}: kotva „${text}“ je v textu ${n.length}×`)
    if (n[0] > 0 && !/(^|\n|[.!?:…“”"]\s*)$/.test(konflikt.slice(0, n[0])))
      pozor(`${kde}: kotva „${text}“ nezačíná na začátku věty`)
    return n[0]
  }

  const v = d.vyrez
  if (!(v.zapad < v.vychod && v.jih < v.sever)) chyba('výřez má prohozené strany')
  function bod(lat, lon, kde) {
    pocty.bodu++
    if (typeof lat !== 'number' || typeof lon !== 'number')
      return chyba(`${kde}: souřadnice nejsou čísla`)
    if (lat < v.jih || lat > v.sever || lon < v.zapad || lon > v.vychod)
      chyba(`${kde}: bod ${lat}, ${lon} leží mimo výřez`)
  }

  const id = new Set()
  const bezPolohy = new Set()
  const pridejId = (x) => (id.has(x) ? chyba(`id „${x}“ je dvakrát`) : id.add(x))

  let minulaPozice = -1
  const popisky = new Map()
  d.zastavky.forEach((z, i) => {
    const kde = `zastávka ${z.id}`
    pocty.zastavek++
    pridejId(z.id)
    if (z.poradi !== i + 1) chyba(`${kde}: pořadí je ${z.poradi}, čekám ${i + 1}`)
    for (const [klic, povolene] of Object.entries(HODNOTY))
      if (!povolene.includes(z[klic])) chyba(`${kde}: neznámá hodnota ${klic} = ${z[klic]}`)
    if (!z.popisek) chyba(`${kde}: chybí popisek`)

    const p = kotva(z.kotva, kde)
    if (p < minulaPozice) pozor(`${kde}: v textu je dřív než předchozí zastávka`)
    if (p !== undefined) minulaPozice = p

    if (popisky.has(z.kotva) && popisky.get(z.kotva) !== z.popisek)
      pozor(`${kde}: stejná kotva jako jiná zastávka, ale jiný popisek`)
    popisky.set(z.kotva, z.popisek)

    if (z.lat === null && z.lon === null) {
      pocty.bezPolohy++
      bezPolohy.add(z.id)
      if (z.jistota !== 'neznama') chyba(`${kde}: nemá souřadnice, ale jistota je ${z.jistota}`)
      if (!z.poloha_poznamka) pozor(`${kde}: nemá souřadnice ani poznámku k poloze`)
    } else {
      bod(z.lat, z.lon, kde)
      if (z.jistota === 'neznama') chyba(`${kde}: jistota je neznama, ale má souřadnice`)
    }

    const dalsi = d.zastavky.slice(i + 1).find((x) => x.kotva !== z.kotva)
    const konec = dalsi ? konflikt.indexOf(dalsi.kotva) : Infinity
    let minulaFaze = p
    for (const f of z.faze) {
      const q = kotva(f.kotva, `${kde}, fáze`)
      if (!f.popisek) chyba(`${kde}: fáze bez popisku`)
      if (q < minulaFaze) pozor(`${kde}: fáze „${f.kotva}“ je v textu dřív, než má`)
      if (q > konec) pozor(`${kde}: fáze „${f.kotva}“ je v textu až za další zastávkou`)
      minulaFaze = q
    }
  })

  for (const m of d.orientacni_mista) {
    pridejId(m.id)
    bod(m.lat, m.lon, `orientační místo ${m.id}`)
  }

  for (const t of d.trasy) {
    const kde = `trasa ${t.z} → ${t.do}`
    pocty.tras++
    for (const x of [t.z, t.do]) {
      if (!id.has(x)) chyba(`${kde}: id „${x}“ neexistuje`)
      if (bezPolohy.has(x)) chyba(`${kde}: místo „${x}“ nemá souřadnice`)
    }
    if (!['dolozena', 'schematicka'].includes(t.jistota))
      chyba(`${kde}: neznámá jistota ${t.jistota}`)
    for (const [lat, lon] of t.body) bod(lat, lon, kde)
  }
}

if (!existsSync(DATA)) {
  console.error(`Složka ${DATA} neexistuje.`)
  process.exit(1)
}
const soubory = readdirSync(DATA).filter((f) => f.endsWith('.json'))
soubory.forEach(zkontroluj)
for (const s of Object.keys(texty)) if (!soubory.includes(s)) chyby.push(`${s}: chybí podklady`)

console.log(
  `Souborů ${pocty.souboru}, zastávek ${pocty.zastavek} (bez polohy ${pocty.bezPolohy}), kotev ${pocty.kotev}, tras ${pocty.tras}, bodů ${pocty.bodu}`,
)
console.log(`\nCHYBY: ${chyby.length}`)
chyby.forEach((x) => console.log('  ✗ ' + x))
console.log(`\nUPOZORNĚNÍ: ${upozorneni.length}`)
upozorneni.forEach((x) => console.log('  ! ' + x))
process.exitCode = chyby.length ? 1 : 0
