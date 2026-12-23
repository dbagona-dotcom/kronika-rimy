// Seznam stránek webu načtený přímo z dat. Nová kapitola se přidá sama.
import fs from 'node:fs'
import path from 'node:path'
import { vyzboj, historie } from '../src/obsah_areal/areal-data.js'

export const WEB = 'https://kronika-rima.com'

const slozkaKapitol = path.join(import.meta.dirname, '../src/obsah_strany')

export const kapitoly = fs
  .readdirSync(slozkaKapitol)
  .filter((slozka) => slozka.endsWith('_n_l'))
  .flatMap((slozka) =>
    fs
      .readdirSync(path.join(slozkaKapitol, slozka))
      .filter((soubor) => soubor.endsWith('.json'))
      .map((soubor) => {
        const text = fs.readFileSync(path.join(slozkaKapitol, slozka, soubor), 'utf-8')
        return {
          ...JSON.parse(text.replace(/^\uFEFF/, '')),
          adresa: path.basename(soubor, '.json'),
        }
      }),
  )
  .sort((a, b) => a.id - b.id)

export const stanoviste = [...vyzboj, ...historie]

export const SEKCE = {
  kontext: 'Historický kontext',
  armada: 'Armáda a vojenství',
  konflikt: 'Konflikt a jeho průběh',
  pribeh: 'Osobní příběh',
}

export const odstavceKapitoly = (k) => Object.keys(SEKCE).flatMap((s) => k.sections[s])

// Všechny adresy končí lomítkem, protože tak je Netlify vrací bez přesměrování
export const adresy = [
  '/',
  '/casova-osa/',
  '/o-projektu/',
  '/areal/',
  ...kapitoly.map((k) => `/kapitola/${k.adresa}/`),
  ...stanoviste.map((s) => `/areal/${s.id}/`),
]
