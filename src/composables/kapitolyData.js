// Texty kapitol se načítají jednotlivě, ještě před zobrazením stránky (viz router)
const soubory = import.meta.glob('../obsah_strany/*_n_l/*.json')
const mapy = import.meta.glob('../mapy/kapitoly/*.json')
const pamet = {}

async function nacti(klic, zdroj, konec) {
  if (klic in pamet) return
  const cesta = Object.keys(zdroj).find((c) => c.endsWith(konec))
  pamet[klic] = cesta ? (await zdroj[cesta]()).default : null
}

export async function nactiKapitolu(id, dalsi) {
  const ukoly = [nacti(id, soubory, `/${id}.json`)]
  if (dalsi) ukoly.push(nacti(dalsi, soubory, `/${dalsi}.json`))
  // Mapa se kreslí až v prohlížeči, do hotového HTML nepatří
  if (!process.env.SERVER) ukoly.push(nacti('mapa ' + id, mapy, `/${id}.json`))
  await Promise.all(ukoly.map((u) => u.catch((e) => console.error('Načtení kapitoly:', e))))
}

export const kapitolaZPameti = (id) => pamet[id] ?? null
export const mapaZPameti = (id) => pamet['mapa ' + id] ?? null
