<!-- Mapa tažení. Data vytváří skripty/preved-mapy.mjs do src/mapy/kapitoly/. -->
<template>
  <figure class="mapa">
    <svg :viewBox="`0 0 ${SIRKA} ${VYSKA}`" role="img" :aria-label="'Mapa: ' + mapa.nazev">
      <g :key="cisloVyrezu" class="obraz">
        <path class="zeme" :d="pevnina" />
        <path class="reky" :d="reky" />
        <path
          v-for="(t, i) in trasy"
          :key="i"
          class="trasa"
          :class="{ dolozena: t.dolozena, kreslena: krok >= t.krok, stara: krok > t.konec }"
          :pathLength="t.dolozena ? 1 : null"
          :d="t.d"
        />
        <g
          v-for="(m, i) in mista"
          :key="i"
          class="misto"
          :class="[
            m.stav.vysledek,
            m.jistota,
            { videt: m.videt, ted: m.ted, vedlejsi: m.vedlejsi, orientacni: m.orientacni },
          ]"
        >
          <circle class="prstenec" :cx="m.x" :cy="m.y" r="12" />
          <circle class="poloha" :cx="m.x" :cy="m.y" r="8" />
          <circle class="bod" :cx="m.x" :cy="m.y" :r="m.orientacni ? 2.5 : m.vedlejsi ? 3 : 4.5" />
          <text :x="m.x" :y="m.y" v-bind="STRANY[m.strana]">{{ m.stav.nazev }}</text>
        </g>
      </g>
    </svg>

    <figcaption>
      <div v-if="ovladani" class="ovladani">
        <button :disabled="krok < 0" aria-label="Předchozí krok" @click="$emit('krok', krok - 1)">
          ←
        </button>
        <span>{{ krok + 1 }} / {{ mapa.kroky.length }}</span>
        <button
          :disabled="krok >= mapa.kroky.length - 1"
          aria-label="Další krok"
          @click="$emit('krok', krok + 1)"
        >
          →
        </button>
      </div>

      <!-- Všechny popisky leží přes sebe, aby se při přepnutí neměnila výška -->
      <div class="popisky" :aria-live="ovladani ? 'polite' : null">
        <div v-for="(k, i) in popisky" :key="i" class="popis" :class="{ videt: i === krok + 1 }">
          <p>
            <b v-if="k.rok">{{ k.rok }}</b> {{ k.popisek }}
          </p>
          <p v-if="k.trasa" class="poznamka">Trasa: {{ k.trasa }}</p>
          <p v-for="p in k.poznamky" :key="p" class="poznamka">{{ p }}</p>
        </div>
      </div>

      <ul class="legenda">
        <li v-for="l in legenda" :key="l.text">
          <svg viewBox="0 0 22 18" aria-hidden="true">
            <g v-if="l.misto" class="misto" :class="l.misto">
              <circle class="poloha" cx="11" cy="9" r="7.5" />
              <circle class="bod" cx="11" cy="9" r="4" />
            </g>
            <path v-else class="trasa kreslena" :class="l.trasa" d="M1 9H21" />
          </svg>
          {{ l.text }}
        </li>
      </ul>
    </figcaption>
  </figure>
</template>

<script setup>
import { computed } from 'vue'
// Pobřeží a řeky celého římského světa: Natural Earth 1:50m (volné dílo)
import svet from '../mapy/svet.json'
import { platno, STRANY, SIRKA, VYSKA } from '../mapy/platno'

const props = defineProps({
  mapa: { type: Object, required: true },
  krok: { type: Number, default: -1 },
  ovladani: Boolean,
})
defineEmits(['krok'])

const kroky = props.mapa.kroky

// U některých kroků se mapa přiblíží
const cisloVyrezu = computed(() => (kroky[props.krok] ?? kroky[0]).vyrez)
const pohled = computed(() => platno(props.mapa.vyrezy[cisloVyrezu.value]))

function cary(seznam, konec) {
  const { naX, naY } = pohled.value
  let d = ''
  for (const c of seznam) {
    for (let i = 0; i < c.length; i += 2) d += (i ? 'L' : 'M') + naX(c[i]) + ' ' + naY(c[i + 1])
    d += konec
  }
  return d
}
const pevnina = computed(() => cary(svet.pevnina, 'Z'))
const reky = computed(() => cary(svet.reky, ''))

function krivka(b) {
  let d = `M${b[0]}`
  for (let i = 0; i < b.length - 1; i++) {
    const [p, a, c, n] = [b[i - 1] ?? b[i], b[i], b[i + 1], b[i + 2] ?? b[i + 1]]
    const r = (z, u, v) => (z + (v - u) / 6).toFixed(1)
    d += `C${r(a[0], p[0], c[0])} ${r(a[1], p[1], c[1])} ${r(c[0], n[0], a[0])} ${r(c[1], n[1], a[1])} ${c}`
  }
  return d
}

// Souřadnice jsou [šířka, délka] jako v Google Maps
const useky = props.mapa.trasy.map((t) => {
  // Trasa svítí naplno i během celé bitvy, ke které vede
  const jine = kroky.findIndex(
    (k, i) => i > t.krok && String(k.mista) !== String(kroky[t.krok].mista),
  )
  return {
    ...t,
    konec: jine < 0 ? kroky.length : jine - 1,
  }
})

const trasy = computed(() => {
  const { naX, naY } = pohled.value
  return useky.map((t) => ({
    ...t,
    d: krivka(t.body.map(([sirka, delka]) => [naX(delka), naY(sirka)])),
  }))
})

const mista = computed(() => {
  const { naX, naY } = pohled.value
  return props.mapa.mista.map((m, i) => {
    const strana = m.strany[cisloVyrezu.value]
    return {
      ...m,
      strana,
      x: naX(m.gps[1]),
      y: naY(m.gps[0]),
      stav: m.stavy.findLast((s) => s.krok <= props.krok) ?? m.stavy[0],
      videt: strana && (m.odZacatku || m.stavy[0].krok <= props.krok),
      ted: kroky[props.krok]?.mista.includes(i),
    }
  })
})

const popisky = [{ popisek: props.mapa.nazev }, ...kroky]

const zastavky = props.mapa.mista.filter((m) => !m.orientacni)
const vysledky = zastavky.flatMap((m) => m.stavy.map((s) => s.vysledek))
const legenda = [
  vysledky.includes('vitezstvi') && { misto: 'vitezstvi', text: 'římské vítězství' },
  vysledky.includes('porazka') && { misto: 'porazka', text: 'římská porážka' },
  vysledky.includes('obcanska_valka') && {
    misto: 'jine',
    text: 'občanská válka nebo jiná událost',
  },
  !vysledky.includes('obcanska_valka') &&
    vysledky.some((v) => v === null || v === 'nerozhodne') && {
      misto: 'jine',
      text: 'jiná událost',
    },
  zastavky.some((m) => m.jistota === 'priblizna') && {
    misto: 'jine priblizna',
    text: 'přibližná poloha',
  },
  zastavky.some((m) => m.jistota === 'sporna') && { misto: 'jine sporna', text: 'sporná poloha' },
  useky.some((t) => t.dolozena) && { trasa: 'dolozena', text: 'doložená trasa' },
  useky.some((t) => !t.dolozena) && { trasa: '', text: 'ukazuje jen směr' },
].filter(Boolean)
</script>

<style scoped>
.mapa {
  margin: 0;
}
.mapa > svg {
  display: block;
  width: 100%;
  border: 1px solid var(--border-gold-hover);
}
.zeme {
  fill: rgba(201, 168, 76, 0.13);
  stroke: rgba(201, 168, 76, 0.5);
  stroke-width: 0.8;
}
.reky {
  fill: none;
  stroke: rgba(201, 168, 76, 0.28);
  stroke-width: 0.8;
}

/* Prolnutí při změně přiblížení */
.obraz {
  animation: obraz 0.6s ease-out;
}
@keyframes obraz {
  from {
    opacity: 0;
  }
}

/* ── TRASY ── */
.trasa {
  fill: none;
  stroke: var(--text-red);
  stroke-width: 2.2;
  stroke-dasharray: 5 4;
  opacity: 0;
  transition: opacity 0.8s;
}
.trasa.dolozena {
  stroke-linecap: round;
  stroke-dasharray: 1 1;
  stroke-dashoffset: 1;
  transition:
    stroke-dashoffset 1.2s ease-in-out,
    opacity 0.4s;
}
.trasa.kreslena {
  stroke-dashoffset: 0;
  opacity: 1;
}
.trasa.stara {
  opacity: 0.4;
}
.legenda .dolozena {
  stroke-dasharray: none;
}

/* ── MÍSTA ── */
.misto {
  --barva: var(--text-gold);
}
.misto.vitezstvi,
.misto.porazka {
  --barva: var(--text-red);
}
.mapa > svg .misto {
  opacity: 0;
  transition: opacity 0.5s;
}
.mapa > svg .videt {
  opacity: 1;
}
.bod {
  fill: var(--barva);
  stroke: var(--barva);
  stroke-width: 2;
}
.porazka .bod {
  fill: var(--bg-primary);
}
.orientacni .bod {
  fill: var(--text-muted);
  stroke: none;
}
.poloha,
.prstenec {
  fill: none;
  stroke: none;
}
.priblizna .poloha {
  stroke: var(--barva);
  stroke-width: 1;
  opacity: 0.55;
}
.sporna .poloha {
  stroke: var(--barva);
  stroke-width: 1.6;
  stroke-dasharray: 3 3.2;
}
.prstenec {
  stroke: var(--text-gold);
  stroke-width: 1.5;
  opacity: 0;
  transition: opacity 0.5s;
}
.ted .prstenec {
  opacity: 1;
}
text {
  font-family: 'Cinzel', serif;
  font-size: 13px;
  font-weight: 600;
  fill: var(--text-body);
  paint-order: stroke;
  stroke: var(--bg-primary);
  stroke-width: 4px;
  stroke-linejoin: round;
  transition: fill 0.5s;
}
.vedlejsi text,
.orientacni text {
  font-size: 11.5px;
  fill: var(--text-muted);
}
.ted text {
  fill: var(--text-primary);
}

/* ── POPISEK, OVLÁDÁNÍ, LEGENDA ── */
figcaption {
  margin-top: 0.9rem;
  font-family: 'EB Garamond', serif;
}
.popisky {
  display: grid;
}
.popis {
  grid-area: 1 / 1;
  visibility: hidden;
}
.popis.videt {
  visibility: visible;
}
.popis p {
  margin: 0;
  font-size: 1.1rem;
  line-height: 1.4;
  color: var(--text-body);
}
.popis b {
  margin-right: 0.3rem;
  font-family: 'Cinzel', serif;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-gold);
}
.popis .poznamka {
  margin-top: 0.35rem;
  font-size: 0.95rem;
  font-style: italic;
  color: var(--text-muted);
}
.ovladani {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.8rem;
  color: var(--text-muted);
}
.ovladani button {
  width: 44px;
  height: 44px;
  border: 1px solid var(--border-gold-hover);
  background: none;
  font-size: 1.1rem;
  color: var(--text-gold);
  cursor: pointer;
}
.ovladani button:disabled {
  opacity: 0.3;
  cursor: default;
}
.legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 1rem;
  margin: 0.9rem 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.95rem;
  color: var(--text-muted);
}
.legenda li {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.legenda svg {
  width: 22px;
  height: 18px;
}
@media (prefers-reduced-motion: reduce) {
  .obraz {
    animation: none;
  }
  .trasa,
  .trasa.dolozena,
  .mapa > svg .misto,
  .prstenec,
  text {
    transition: none;
  }
}
</style>
