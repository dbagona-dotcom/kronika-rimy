// Společné rozměry mapy pro web i pro převodní skript. Výřez se vždy vejde celý.
export const SIRKA = 440
export const VYSKA = 330
const OKRAJ = 24
const NEJMENSI_VYSKA = 3.2 // ve stupních, aby se u jednoho bodu mapa nepřiblížila moc

export function platno({ zapad, vychod, jih, sever, priblizeni }) {
  const stredX = (zapad + vychod) / 2
  const stredY = (jih + sever) / 2
  const zkraceni = Math.cos((stredY * Math.PI) / 180)
  const meritko = Math.min(
    (SIRKA - 2 * OKRAJ) / ((vychod - zapad) * zkraceni),
    (VYSKA - 2 * OKRAJ) / (sever - jih),
    priblizeni ? Infinity : VYSKA / NEJMENSI_VYSKA,
  )
  return {
    naX: (delka) => +(SIRKA / 2 + (delka - stredX) * zkraceni * meritko).toFixed(1),
    naY: (sirka) => +(VYSKA / 2 - (sirka - stredY) * meritko).toFixed(1),
    okraje: {
      zapad: stredX - SIRKA / 2 / zkraceni / meritko,
      vychod: stredX + SIRKA / 2 / zkraceni / meritko,
      jih: stredY - VYSKA / 2 / meritko,
      sever: stredY + VYSKA / 2 / meritko,
    },
  }
}

// Kam vedle bodu napsat název: posun a zarovnání
export const STRANY = {
  vpravo: { dx: 15, dy: 4, 'text-anchor': 'start' },
  vlevo: { dx: -15, dy: 4, 'text-anchor': 'end' },
  nad: { dx: 0, dy: -15, 'text-anchor': 'middle' },
  pod: { dx: 0, dy: 25, 'text-anchor': 'middle' },
  vpravoNad: { dx: 9, dy: -9, 'text-anchor': 'start' },
  vpravoPod: { dx: 9, dy: 18, 'text-anchor': 'start' },
  vlevoNad: { dx: -9, dy: -9, 'text-anchor': 'end' },
  vlevoPod: { dx: -9, dy: 18, 'text-anchor': 'end' },
}
